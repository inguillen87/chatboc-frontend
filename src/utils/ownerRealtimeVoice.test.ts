import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOwnerVoiceTransport, type VoiceAnswer } from './ownerRealtimeVoice';

const answer: VoiceAnswer = { session_id: 'a'.repeat(32), sdp: 'v=0\r\nm=audio 9 X\r\n', limits: { client_duration_seconds: 120 } };
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };
let track: { stop: ReturnType<typeof vi.fn>; enabled: boolean };
let channel: any;
let peer: any;
let media: any;
let getMedia: ReturnType<typeof vi.fn>;

function fixture(overrides: Record<string, unknown> = {}) {
  const options = {
    exchange: vi.fn().mockResolvedValue(answer), stop: vi.fn().mockResolvedValue({ provider_close_accepted: true }),
    audio: { pause: vi.fn(), play: vi.fn().mockResolvedValue(undefined), srcObject: null } as unknown as HTMLAudioElement,
    state: vi.fn(), captions: vi.fn(), speaking: vi.fn(), playbackBlocked: vi.fn(), ...overrides,
  };
  return { options, transport: createOwnerVoiceTransport(options) };
}
beforeEach(() => {
  vi.useFakeTimers();
  track = { stop: vi.fn(), enabled: true };
  media = { getTracks: () => [track], getAudioTracks: () => [track] };
  getMedia = vi.fn().mockResolvedValue(media);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: getMedia } });
  channel = { close: vi.fn(), readyState: 'connecting', onmessage: null, onopen: null };
  peer = { addTrack: vi.fn(), createDataChannel: vi.fn(() => channel), createOffer: vi.fn().mockResolvedValue({ type: 'offer', sdp: answer.sdp }),
    setLocalDescription: vi.fn().mockResolvedValue(undefined), setRemoteDescription: vi.fn().mockResolvedValue(undefined), close: vi.fn(), connectionState: 'connecting' };
  vi.stubGlobal('RTCPeerConnection', function () { return peer; });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('owner voice browser transport (offline)', () => {
  it('does not start a microphone or exchange before an explicit start', () => {
    const { options } = fixture();
    expect(getMedia).not.toHaveBeenCalled(); expect(options.exchange).not.toHaveBeenCalled();
  });
  it('requires the real peer and channel before announcing connected', async () => {
    const { transport, options } = fixture(); await transport.start();
    expect(getMedia).toHaveBeenCalledWith({ audio: true, video: false });
    expect(options.state).not.toHaveBeenCalledWith('live');
    peer.connectionState = 'connected'; peer.onconnectionstatechange();
    expect(options.state).not.toHaveBeenCalledWith('live');
    channel.readyState = 'open'; channel.onopen();
    expect(options.state).toHaveBeenCalledWith('live');
    expect(options.speaking).not.toHaveBeenCalledWith(true);
    await transport.close();
  });
  it('actually mutes the audio track, then immediately closes mic before awaiting hangup', async () => {
    const hangup = deferred<{ provider_close_accepted: boolean }>();
    const { transport, options } = fixture({ stop: vi.fn(() => hangup.promise) }); await transport.start();
    transport.mute(true); expect(track.enabled).toBe(false);
    transport.mute(false); expect(track.enabled).toBe(true);
    const closing = transport.close();
    expect(track.stop).toHaveBeenCalledOnce(); expect(peer.close).toHaveBeenCalledOnce();
    hangup.resolve({ provider_close_accepted: true }); await closing;
    await transport.close(); expect(options.stop).toHaveBeenCalledOnce();
  });
  it.each([true, false])('announces local release while a single deferred server close is pending, accepted=%s', async accepted => {
    const hangup = deferred<{ provider_close_accepted: boolean }>();
    const { transport, options } = fixture({ stop: vi.fn(() => hangup.promise) });
    await transport.start();
    peer.connectionState = 'connected'; channel.readyState = 'open'; channel.onopen();
    expect(options.state).toHaveBeenLastCalledWith('live');
    const first = transport.close();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(options.audio.pause).toHaveBeenCalledOnce();
    expect(options.audio.srcObject).toBeNull();
    expect(options.speaking).toHaveBeenLastCalledWith(false);
    expect(options.state).toHaveBeenLastCalledWith('pending');
    expect(options.state).not.toHaveBeenCalledWith('ended');
    const duplicate = transport.close();
    await Promise.resolve();
    expect(options.stop).toHaveBeenCalledOnce();
    hangup.resolve({ provider_close_accepted: accepted });
    expect(await first).toBe(accepted); expect(await duplicate).toBe(accepted);
    expect(options.state).toHaveBeenLastCalledWith(accepted ? 'ended' : 'pending');
    const states = options.state.mock.calls.length;
    expect(await transport.close()).toBe(accepted);
    expect(options.stop).toHaveBeenCalledOnce();
    expect(options.audio.pause).toHaveBeenCalledOnce();
    expect(options.state.mock.calls).toHaveLength(states);
    expect(options.exchange).toHaveBeenCalledOnce();
  });
  it('keeps local release pending after a delayed rejection and does not retry or restart', async () => {
    let reject!: (reason: Error) => void;
    const hangup = new Promise<{ provider_close_accepted: boolean }>((_, fail) => { reject = fail; });
    const { transport, options } = fixture({ stop: vi.fn(() => hangup) });
    await transport.start();
    peer.connectionState = 'connected'; channel.readyState = 'open'; channel.onopen();
    const closing = transport.close();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(options.state).toHaveBeenLastCalledWith('pending');
    reject(new Error('synthetic-response-lost'));
    expect(await closing).toBe(false);
    expect(await transport.close()).toBe(false);
    await transport.start();
    expect(options.state).toHaveBeenLastCalledWith('pending');
    expect(options.state).not.toHaveBeenCalledWith('ended');
    expect(options.stop).toHaveBeenCalledOnce(); expect(options.exchange).toHaveBeenCalledOnce();
    expect(getMedia).toHaveBeenCalledOnce();
  });
  it('stops microphone tracks that arrive after cancellation without issuing a call', async () => {
    const permission = deferred<MediaStream>(); getMedia.mockReturnValue(permission.promise);
    const { transport, options } = fixture(); const starting = transport.start(); await transport.close();
    permission.resolve(media); await starting;
    expect(track.stop).toHaveBeenCalledOnce(); expect(options.exchange).not.toHaveBeenCalled();
    expect(options.stop).not.toHaveBeenCalled(); expect(options.state).toHaveBeenLastCalledWith('ended');
    expect(options.state).not.toHaveBeenCalledWith('pending');
  });
  it('closes a late server-created call once and never attaches its answer', async () => {
    const exchange = deferred<VoiceAnswer>();
    const hangup = deferred<{ provider_close_accepted: boolean }>();
    const { transport, options } = fixture({ exchange: vi.fn(() => exchange.promise), stop: vi.fn(() => hangup.promise) });
    const starting = transport.start(); await vi.waitFor(() => expect(options.exchange).toHaveBeenCalledOnce());
    expect(await transport.close()).toBe(false); expect(await transport.close()).toBe(false);
    expect(options.state).toHaveBeenLastCalledWith('pending'); expect(options.stop).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalledOnce();
    exchange.resolve(answer);
    await vi.waitFor(() => expect(options.stop).toHaveBeenCalledOnce());
    expect(options.state).toHaveBeenLastCalledWith('pending');
    const duplicate = transport.close();
    hangup.resolve({ provider_close_accepted: true }); await starting; expect(await duplicate).toBe(true);
    expect(options.stop).toHaveBeenCalledOnce(); expect(peer.setRemoteDescription).not.toHaveBeenCalled();
    expect(options.state).toHaveBeenLastCalledWith('ended');
    expect(getMedia).toHaveBeenCalledOnce(); expect(options.exchange).toHaveBeenCalledOnce();
  });
  it('memoizes a synchronous close rejection without repeating the dispatch', async () => {
    const { transport, options } = fixture({ stop: vi.fn(() => { throw new Error('synthetic-closed-transport'); }) });
    await transport.start(); const closing = transport.close();
    expect(options.state).toHaveBeenLastCalledWith('pending');
    expect(await closing).toBe(false); expect(await transport.close()).toBe(false);
    expect(options.stop).toHaveBeenCalledOnce(); expect(options.state).not.toHaveBeenCalledWith('ended');
  });
  it('keeps unknown hangup pending without retrying', async () => {
    const { transport, options } = fixture({ stop: vi.fn().mockRejectedValue(new Error('offline')) });
    await transport.start(); await transport.close(); await transport.close();
    expect(options.stop).toHaveBeenCalledOnce(); expect(options.state).toHaveBeenLastCalledWith('pending');
  });
  it('does not recreate timers after cancellation during remote SDP attachment', async () => {
    const attach=deferred<void>(); peer.setRemoteDescription.mockReturnValue(attach.promise);
    const { transport, options }=fixture(); const starting=transport.start();
    await vi.waitFor(() => expect(peer.setRemoteDescription).toHaveBeenCalledOnce());
    await transport.close(); const count=options.state.mock.calls.length;
    attach.resolve(undefined); await starting;
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(120000);
    expect(options.state.mock.calls).toHaveLength(count);
    expect(options.stop).toHaveBeenCalledOnce(); expect(options.exchange).toHaveBeenCalledOnce();
  });
  it('collects full captions, never sends tool or session updates, and uses actual speaking events', async () => {
    const { transport, options } = fixture(); await transport.start();
    const send = (event: unknown) => channel.onmessage({ data: JSON.stringify(event) });
    send({ type: 'response.output_audio_transcript.delta', item_id: '1', delta: 'Hola ' });
    send({ type: 'response.output_audio_transcript.delta', item_id: '1', delta: '¿cómo estás?' });
    expect(options.captions).toHaveBeenLastCalledWith([{ id: 'assistant:1', speaker: 'assistant', text: 'Hola ¿cómo estás?' }]);
    send({ type: 'conversation.item.input_audio_transcription.completed', item_id: '2', transcript: 'Quiero información' });
    expect(options.captions.mock.calls.at(-1)?.[0]).toHaveLength(2);
    send({ type: 'output_audio_buffer.started' }); expect(options.speaking).toHaveBeenCalledWith(true);
    send({ type: 'output_audio_buffer.stopped' }); expect(options.speaking).toHaveBeenLastCalledWith(false);
    await transport.close();
  });
  it('bounds events and ignores captions after local close', async () => {
    const { transport, options } = fixture(); await transport.start();
    const handler = channel.onmessage;
    handler({ data: 'x'.repeat(20000) }); handler({ data: '{' });
    expect(options.captions).not.toHaveBeenCalled();
    await transport.close();
    handler({ data: JSON.stringify({ type: 'response.output_audio_transcript.delta', item_id: '1', delta: 'late' }) });
    expect(options.captions).not.toHaveBeenCalled();
  });
  it('uses the explicit UX duration and connection timeout without restarting', async () => {
    const { transport, options } = fixture(); await transport.start();
    peer.connectionState = 'connected'; channel.readyState = 'open'; channel.onopen();
    await vi.advanceTimersByTimeAsync(120000);
    expect(track.stop).toHaveBeenCalledOnce(); expect(options.stop).toHaveBeenCalledOnce();
    expect(options.exchange).toHaveBeenCalledOnce();
  });
  it('answers a function call with the tool output and asks the model to continue', async () => {
    const tool = vi.fn().mockResolvedValue('{"resultados":[{"titulo":"DNI"}]}');
    const { transport, options } = fixture({ tool }); await transport.start();
    channel.readyState = 'open'; channel.send = vi.fn();
    const done = { type: 'response.done', response: { output: [{ type: 'function_call', call_id: 'call_1',
      name: 'buscar_informacion', arguments: '{"consulta":"dni"}' }] } };
    channel.onmessage({ data: JSON.stringify(done) });
    channel.onmessage({ data: JSON.stringify(done) });
    channel.onmessage({ data: JSON.stringify({ type: 'error', error: { code: 'conversation_already_has_active_response' } }) });
    await vi.waitFor(() => expect(channel.send).toHaveBeenCalledTimes(2));
    expect(tool).toHaveBeenCalledWith('buscar_informacion', '{"consulta":"dni"}', answer.session_id);
    expect(JSON.parse(channel.send.mock.calls[0][0])).toEqual({ type: 'conversation.item.create',
      item: { type: 'function_call_output', call_id: 'call_1', output: '{"resultados":[{"titulo":"DNI"}]}' } });
    expect(JSON.parse(channel.send.mock.calls[1][0])).toEqual({ type: 'response.create' });
    expect(tool).toHaveBeenCalledOnce();
    expect(options.state).not.toHaveBeenCalledWith('error');
    await transport.close();
  });
});
