/**
 * Lab: a fake OpenAI Realtime peer plays a whole after-hours conversation inside
 * the real panel. No network, no microphone, no cost.
 * Script: greeting → person asks → model says «dame un segundo» and calls
 * buscar_informacion → page searches the backend → model answers from it.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));
import PublicNightVoice from './PublicNightVoice';

const ui = { open: 'Probar por voz', title: 'Hablá con el asistente por voz', teaser: 'Fuera de horario', description: 'IA', consent: 'Acepto',
  start: 'Empezar a hablar', stop: 'Terminar', mute: 'Silenciar', unmute: 'Activar', idle: 'Listo', connecting: 'Conectando…',
  live: 'Te escucho', listening: 'Te escucho…', speaking: 'Respondiendo…', ended: 'Terminada', error: 'Error', pending: 'Pendiente',
  captions: 'Subtítulos', you: 'Vos', assistant: 'Asistente', time_left: 'Tiempo restante', limit_notice: '3 min',
  avatar_notice: 'Ilustración', disabled: 'No disponible', busy: 'Ocupado', play: 'Escuchar' };
const SESSION = 'b'.repeat(32);
let channel: any;
let peer: any;
const sent: any[] = [];

const emit = (event: unknown) => act(() => { channel.onmessage({ data: JSON.stringify(event) }); });

beforeEach(() => {
  sent.length = 0;
  const track = { stop: vi.fn(), enabled: true };
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track], getAudioTracks: () => [track] }) } });
  channel = { readyState: 'connecting', onmessage: null, onopen: null, close: vi.fn(), send: vi.fn((raw: string) => sent.push(JSON.parse(raw))) };
  peer = { addTrack: vi.fn(), createDataChannel: vi.fn(() => channel), close: vi.fn(), connectionState: 'connecting',
    createOffer: vi.fn().mockResolvedValue({ type: 'offer', sdp: 'v=0\r\nm=audio 9 X\r\n' }),
    setLocalDescription: vi.fn().mockResolvedValue(undefined), setRemoteDescription: vi.fn().mockResolvedValue(undefined) };
  vi.stubGlobal('RTCPeerConnection', function () { return peer; });
  HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  HTMLMediaElement.prototype.pause = vi.fn();
  apiFetch.mockImplementation(async (url: string, init?: { method?: string; body?: any }) => {
    if (url.endsWith('/capabilities')) return { contract_version: 'public.realtime_voice.v1', enabled: true, revision: 'r1',
      tenant: { slug: 'tdf' }, ui, limits: { client_duration_seconds: 180 } };
    if (url.endsWith('/sessions')) return { session_id: SESSION, sdp: 'v=0 answer', limits: { client_duration_seconds: 180 } };
    if (url.endsWith('/search')) {
      expect(init?.body).toEqual({ consulta: 'dni río grande' });
      return { resultados: [{ titulo: 'DNI: nuevo ejemplar', informacion: 'Elcano 110, de 08:30 a 14:00, sin turno.' }] };
    }
    if (url.endsWith('/stop')) return { stopped: true, provider_close_accepted: true };
    throw new Error('unexpected ' + url);
  });
});
afterEach(() => { vi.unstubAllGlobals(); apiFetch.mockReset(); });

describe('voice lab: full after-hours conversation with a simulated model', () => {
  it('greets, searches the published knowledge when asked, answers with it and hangs up cleanly', async () => {
    render(<PublicNightVoice tenantSlug="tdf" />);
    await userEvent.click(await screen.findByRole('button', { name: /Probar por voz/ }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Acepto' }));
    await userEvent.click(screen.getByRole('button', { name: /Empezar a hablar/ }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(expect.stringMatching(/\/sessions$/), expect.anything()));
    await waitFor(() => expect(peer.setRemoteDescription).toHaveBeenCalled());
    await act(async () => { peer.connectionState = 'connected'; channel.readyState = 'open'; channel.onopen(); });
    expect(await screen.findByText('Te escucho')).toBeInTheDocument();

    // 1. The model greets (audio + transcript).
    emit({ type: 'output_audio_buffer.started' });
    emit({ type: 'response.output_audio_transcript.done', item_id: 'a1', transcript: 'Hola, soy una inteligencia artificial. ¿En qué te ayudo?' });
    expect(screen.getByText('Respondiendo…')).toBeInTheDocument();
    emit({ type: 'output_audio_buffer.stopped' });
    emit({ type: 'response.done', response: { output: [] } });

    // 2. The person asks.
    emit({ type: 'input_audio_buffer.speech_started' });
    expect(screen.getByText('Te escucho…')).toBeInTheDocument();
    emit({ type: 'input_audio_buffer.speech_stopped' });
    emit({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'Perdí el DNI, ¿dónde lo saco en Río Grande?' });
    expect(screen.getByText(/Perdí el DNI/)).toBeInTheDocument();

    // 3. «Dame un segundo» + function call, delivered in response.done (GA shape).
    emit({ type: 'response.output_audio_transcript.done', item_id: 'a2', transcript: 'Dame un segundo, lo busco.' });
    emit({ type: 'response.function_call_arguments.done', call_id: 'call_7', item_id: 'f1', arguments: '{"consulta":"dni río grande"}' });
    emit({ type: 'response.done', response: { output: [
      { type: 'message', role: 'assistant' },
      { type: 'function_call', call_id: 'call_7', name: 'buscar_informacion', arguments: '{"consulta":"dni río grande"}' }] } });

    // 4. The page searched the backend and handed the result back, then asked to continue.
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[0]).toMatchObject({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: 'call_7' } });
    expect(JSON.parse(sent[0].item.output).resultados[0].titulo).toBe('DNI: nuevo ejemplar');
    expect(sent[1]).toEqual({ type: 'response.create' });

    // A recoverable provider complaint does not end the call.
    emit({ type: 'error', error: { code: 'conversation_already_has_active_response' } });
    // Any other provider warning is reported, never ends the call (the connection decides).
    emit({ type: 'error', error: { code: 'invalid_value', message: 'whatever' } });
    expect(screen.getByRole('button', { name: /Terminar/ })).toBeInTheDocument();

    // 5. The model answers from the search result.
    emit({ type: 'response.output_audio_transcript.done', item_id: 'a3', transcript: 'En Río Grande, en Elcano 110, de 8:30 a 14, sin turno.' });
    expect(screen.getByText(/Elcano 110/)).toBeInTheDocument();
    expect(screen.getByText(/Tiempo restante/)).toBeInTheDocument();

    // 6. Hang up: the server stop is called once.
    await userEvent.click(screen.getByRole('button', { name: /Terminar/ }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(expect.stringMatching(/\/stop$/), expect.objectContaining({ body: { reason: 'user' } })));
    expect(await screen.findByText('Terminada')).toBeInTheDocument();
  });
});
