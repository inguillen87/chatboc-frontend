/** Native, voluntary audio transport. No API key, recording or browser storage. */
export type OwnerVoiceState = 'idle' | 'connecting' | 'live' | 'ended' | 'error' | 'pending';
export type VoiceCaption = { id: string; speaker: 'you' | 'assistant'; text: string };
export type VoiceAnswer = { session_id: string; sdp: string; limits: { client_duration_seconds: number } };
export type OwnerVoiceOptions = {
  exchange: (sdp: string) => Promise<VoiceAnswer>;
  /** reason: technical code of why the call ended (never conversation content). */
  stop: (id: string, reason?: string) => Promise<{ provider_close_accepted: boolean }>;
  audio: HTMLAudioElement;
  state: (state: OwnerVoiceState) => void;
  captions: (captions: VoiceCaption[]) => void;
  speaking: (speaking: boolean) => void;
  playbackBlocked: () => void;
  /** Contracted call length; the owner trial is 120 s, the public night trial 180 s. */
  durationSeconds?: number;
  /** The person started/stopped talking (server VAD). Optional, for avatar feedback. */
  listening?: (listening: boolean) => void;
  /** Public voice: provider error events are reported, not fatal; the connection state decides. */
  tolerateProviderErrors?: boolean;
  /** Answers a model function call (public voice knowledge search). Returns the JSON text to hand back. */
  tool?: (name: string, args: string, sessionId: string) => Promise<string>;
};

const RECOVERABLE = new Set(['conversation_already_has_active_response', 'response_cancel_not_active']);

export function createOwnerVoiceTransport(options: OwnerVoiceOptions) {
  let peer: RTCPeerConnection | null = null;
  let stream: MediaStream | null = null;
  let channel: RTCDataChannel | null = null;
  let closed = false;
  let issued = false;
  let exchangeIssued = false;
  let sessionId: string | null = null;
  let stopAttempt: Promise<boolean> | null = null;
  let duration: ReturnType<typeof setTimeout> | undefined;
  let connectionDeadline: ReturnType<typeof setTimeout> | undefined;
  const captions = new Map<string, VoiceCaption>();
  const answered = new Set<string>();
  let endReason = 'user';
  let lastProviderError = '';
  const ending = (reason: string) => { if (endReason === 'user') endReason = reason; };

  const stopOnce = async () => {
    if (!sessionId) return !exchangeIssued;
    if (!stopAttempt) {
      const id = sessionId;
      // Memoize before dispatch so a rejection (including a synchronous one)
      // remains one attempt and never reopens local media.
      stopAttempt = Promise.resolve().then(() => options.stop(id, endReason))
        .then(result => result?.provider_close_accepted === true, () => false);
    }
    return stopAttempt;
  };
  const release = () => {
    clearTimeout(duration);
    clearTimeout(connectionDeadline);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    channel?.close();
    if (peer) {
      peer.onconnectionstatechange = null;
      peer.ontrack = null;
      peer.close();
    }
    peer = null;
    channel = null;
    options.audio.pause();
    options.audio.srcObject = null;
    options.speaking(false);
  };
  const close = async () => {
    if (closed) return stopOnce();
    closed = true;
    release(); // Mic turns off immediately, before waiting for the server.
    // Local closure is observable now; an issued call still needs a server ACK.
    // If its ID arrives later, start() closes that same call once.
    if (sessionId || exchangeIssued) options.state('pending');
    const stopped = await stopOnce();
    options.state(stopped ? 'ended' : 'pending');
    return stopped;
  };
  const fail = async () => {
    const stopped = await close();
    if (stopped) options.state('error');
  };
  const ready = () => {
    if (closed || peer?.connectionState !== 'connected' || channel?.readyState !== 'open') return;
    clearTimeout(connectionDeadline);
    options.state('live');
  };
  const caption = (event: Record<string, unknown>) => {
    if (closed || typeof event.type !== 'string') return;
    if (event.type === 'input_audio_buffer.speech_started') options.listening?.(true);
    if (event.type === 'input_audio_buffer.speech_stopped') options.listening?.(false);
    if (event.type === 'output_audio_buffer.started') options.speaking(true);
    if (['output_audio_buffer.stopped', 'output_audio_buffer.cleared', 'response.done'].includes(event.type)) options.speaking(false);
    if (event.type === 'response.done' && options.tool && sessionId) {
      // The finished response lists every function call with its name, id and
      // arguments. Answering here also avoids starting a new response while the
      // previous one is still active.
      const output = (event.response as { output?: unknown } | undefined)?.output;
      const calls = (Array.isArray(output) ? output : []).filter((item): item is { call_id: string; name: string; arguments: string } => {
        const value = item as Record<string, unknown>;
        return value?.type === 'function_call' && typeof value.call_id === 'string' && value.call_id.length <= 200
          && typeof value.name === 'string' && value.name.length <= 64
          && typeof value.arguments === 'string' && value.arguments.length <= 2000 && !answered.has(value.call_id);
      }).slice(0, 3);
      if (calls.length) {
        calls.forEach(call => answered.add(call.call_id));
        const id = sessionId;
        void Promise.all(calls.map(call => Promise.resolve().then(() => options.tool!(call.name, call.arguments, id))
          .catch(() => JSON.stringify({ resultados: [], nota: 'La búsqueda no está disponible ahora.' }))
          .then(text => ({ call, text }))))
          .then(results => {
            if (closed || channel?.readyState !== 'open') return;
            for (const { call, text } of results) {
              channel.send(JSON.stringify({ type: 'conversation.item.create',
                item: { type: 'function_call_output', call_id: call.call_id, output: text.slice(0, 12_000) } }));
            }
            channel.send(JSON.stringify({ type: 'response.create' }));
          });
      }
    }
    if (event.type === 'error') {
      // A rejected client event (for example a response requested while another
      // is active) is recoverable; only other provider errors end the call.
      const code = (event.error as { code?: unknown } | undefined)?.code;
      if (typeof code === 'string' && RECOVERABLE.has(code)) return;
    }
    if (event.type === 'error') {
      const code = (event.error as { code?: unknown } | undefined)?.code;
      const label = typeof code === 'string' && /^[a-z0-9_.-]{1,60}$/.test(code) ? code : 'unknown';
      if (options.tolerateProviderErrors) { lastProviderError = label; return; }
      ending('provider_error:' + label); void fail(); return;
    }
    const user = event.type === 'conversation.item.input_audio_transcription.completed';
    const delta = event.type === 'response.output_audio_transcript.delta';
    const done = event.type === 'response.output_audio_transcript.done';
    if (!user && !delta && !done) return;
    if (typeof event.item_id !== 'string' || event.item_id.length > 180) return;
    const text = delta ? event.delta : event.transcript;
    if (typeof text !== 'string' || text.length > 4000) return;
    const id = `${user ? 'you' : 'assistant'}:${event.item_id}`;
    const previous = captions.get(id)?.text || '';
    captions.set(id, { id, speaker: user ? 'you' : 'assistant', text: (delta ? previous + text : text).slice(0, 4000) });
    while (captions.size > 20) captions.delete(captions.keys().next().value!);
    options.captions([...captions.values()]);
  };
  return {
    async start() {
      if (issued || closed) return;
      issued = true;
      options.state('connecting');
      try {
        if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') throw new Error('unsupported');
        const received = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (closed) { received.getTracks().forEach(track => track.stop()); return; }
        stream = received;
        peer = new RTCPeerConnection();
        for (const track of stream.getAudioTracks()) peer.addTrack(track, stream);
        peer.ontrack = event => {
          if (closed) return;
          options.audio.srcObject = event.streams[0] || new MediaStream([event.track]);
          void options.audio.play().catch(() => { if (!closed) options.playbackBlocked(); });
        };
        peer.onconnectionstatechange = () => {
          if (closed) return;
          if (peer?.connectionState === 'failed' || peer?.connectionState === 'closed') { ending(`peer_${peer.connectionState}${lastProviderError ? ':' + lastProviderError : ''}`); void fail(); }
          else ready();
        };
        channel = peer.createDataChannel('oai-events');
        channel.onopen = ready;
        channel.onmessage = event => {
          if (typeof event.data !== 'string' || event.data.length > 16 * 1024) return;
          try { caption(JSON.parse(event.data)); } catch { /* Ignore malformed event, never log voice data. */ }
        };
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        if (closed) return;
        // Do not abort an issued exchange: receive the ID and close a late call.
        exchangeIssued = true;
        const answer = await options.exchange(offer.sdp || '');
        sessionId = answer.session_id;
        if (closed) { const stopped = await stopOnce(); options.state(stopped ? 'ended' : 'pending'); return; }
        if (!/^[a-f0-9]{32}$/.test(sessionId) || answer.sdp.length > 48 * 1024
            || answer.limits.client_duration_seconds !== (options.durationSeconds ?? 120)) throw new Error('invalid_contract');
        await peer!.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
        if (closed) return;
        connectionDeadline = setTimeout(() => { ending('connect_timeout'); void fail(); }, 15_000);
        // UX duration only. The server contract explicitly denies a billing guarantee.
        duration = setTimeout(() => { ending('time_limit'); void close(); }, (options.durationSeconds ?? 120) * 1000);
        ready();
      } catch {
        ending('start_failed');
        if (!closed) await fail();
      }
    },
    close,
    mute(value: boolean) { stream?.getAudioTracks().forEach(track => { track.enabled = !value; }); },
  };
}
