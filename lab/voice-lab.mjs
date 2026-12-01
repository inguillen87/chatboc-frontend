// Lab 3: real browser, simulated microphone + OpenAI + backend. Screenshots of every state.
import { chromium } from 'playwright';
const BASE = process.env.LAB_URL ?? 'http://127.0.0.1:5199/lab/voice-lab.html';
const OUT = process.env.LAB_OUT ?? '/home/claude/lab/shots';
const ui = { open: 'Probar por voz', title: '¿Preferís conversar? Probá el asistente por voz', teaser: 'Fuera del horario de atención podés hablar con el asistente virtual, con subtítulos.',
  description: 'Es una inteligencia artificial: responde solo con la información publicada por el organismo, con subtítulos en pantalla. No reemplaza a una persona ni a una emergencia.',
  consent: 'Acepto activar el micrófono y que mi voz se procese con OpenAI solo durante esta conversación. No voy a decir datos personales, médicos ni sensibles.',
  start: 'Empezar a hablar', stop: 'Terminar', mute: 'Silenciar micrófono', unmute: 'Activar micrófono', text: 'Seguir por texto',
  idle: 'Listo para hablar', connecting: 'Conectando…', live: 'Te escucho', listening: 'Te escucho…', speaking: 'Respondiendo…', searching: 'Buscando en la información oficial…',
  ended: 'Conversación terminada. ¡Gracias! Podés seguir por texto cuando quieras.', error: 'No se pudo conectar la voz.', pending: 'Cerrando…',
  captions: 'Subtítulos de la conversación', you: 'Vos', assistant: 'Asistente', time_left: 'Tiempo restante',
  limit_notice: 'Cada conversación dura hasta 3 minutos.', avatar_notice: 'Personaje ilustrado; no es una persona ni un video.',
  disabled: 'No disponible', busy: 'Ocupado', play: 'Escuchar respuesta' };
const problems = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [name, viewport] of [['celular', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 900 }]]) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  page.on('pageerror', e => problems.push(`${name}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`${name} console: ${m.text()}`); });
  let searched = null;
  await page.route('**/api/public/tenants/*/realtime/voice/**', async route => {
    const url = new URL(route.request().url()).pathname;
    if (url.endsWith('/capabilities')) return route.fulfill({ json: { contract_version: 'public.realtime_voice.v1', enabled: true, revision: 'r1', tenant: { slug: 'tierra-del-fuego' }, ui, limits: { client_duration_seconds: 180 } } });
    if (url.endsWith('/sessions')) return route.fulfill({ json: { session_id: 'c'.repeat(32), sdp: 'v=0 answer', limits: { client_duration_seconds: 180 } } });
    if (url.endsWith('/search')) { searched = route.request().postDataJSON(); return route.fulfill({ json: { resultados: [{ titulo: 'DNI: nuevo ejemplar', informacion: 'Río Grande: Elcano 110, de 08:30 a 14:00, sin turno.' }] } }); }
    if (url.endsWith('/stop')) return route.fulfill({ json: { stopped: true, provider_close_accepted: true } });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.addInitScript(() => {
    const sent = []; window.__sent = sent;
    const track = { stop() {}, enabled: true, kind: 'audio' };
    navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [track], getAudioTracks: () => [track] });
    window.RTCPeerConnection = function () {
      const channel = { readyState: 'connecting', onopen: null, onmessage: null, close() {}, send: raw => sent.push(JSON.parse(raw)) };
      const peer = { connectionState: 'connecting', addTrack() {}, close() {}, createDataChannel: () => channel,
        createOffer: async () => ({ type: 'offer', sdp: 'v=0\r\nm=audio 9 X\r\n' }), setLocalDescription: async () => {},
        setRemoteDescription: async () => { setTimeout(() => { peer.connectionState = 'connected'; channel.readyState = 'open'; channel.onopen?.(); peer.onconnectionstatechange?.(); }, 300); } };
      window.__emit = event => channel.onmessage?.({ data: JSON.stringify(event) });
      return peer;
    };
    HTMLMediaElement.prototype.play = async () => {};
  });
  await page.goto(BASE);
  const shot = async step => page.screenshot({ path: `${OUT}/${name}-${step}.png`, fullPage: true });
  await page.getByRole('heading', { name: ui.title }).waitFor();
  await shot('0-plegado');
  await page.getByRole('button', { name: ui.open }).click();
  await shot('1-oferta');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: ui.start }).click();
  await page.getByText('Te escucho', { exact: true }).waitFor();
  await shot('2-conectado');
  await page.evaluate(() => { window.__emit({ type: 'output_audio_buffer.started' }); window.__emit({ type: 'response.output_audio_transcript.done', item_id: 'a1', transcript: 'Hola, soy una inteligencia artificial del gobierno. ¿En qué te puedo ayudar?' }); });
  await page.waitForTimeout(400); await shot('3-hablando');
  await page.evaluate(() => { window.__emit({ type: 'output_audio_buffer.stopped' }); window.__emit({ type: 'response.done', response: { output: [] } }); window.__emit({ type: 'input_audio_buffer.speech_started' }); window.__emit({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'Perdí el DNI, ¿dónde lo saco en Río Grande?' }); });
  await page.waitForTimeout(400); await shot('4-escuchando');
  await page.evaluate(() => { window.__emit({ type: 'input_audio_buffer.speech_stopped' }); window.__emit({ type: 'response.output_audio_transcript.done', item_id: 'a2', transcript: 'Dame un segundo, lo busco.' }); window.__emit({ type: 'response.done', response: { output: [{ type: 'function_call', call_id: 'call_1', name: 'buscar_informacion', arguments: '{"consulta":"dni río grande"}' }] } }); });
  await page.waitForFunction(() => window.__sent.length >= 2, null, { timeout: 5000 });
  await page.getByText(ui.searching).waitFor();
  await shot('4b-buscando');
  const sent = await page.evaluate(() => window.__sent);
  if (!searched || sent[1]?.type !== 'response.create') problems.push(`${name}: la búsqueda no volvió al modelo`);
  await page.evaluate(() => { window.__emit({ type: 'output_audio_buffer.started' }); window.__emit({ type: 'response.output_audio_transcript.done', item_id: 'a3', transcript: 'En Río Grande lo hacés en Elcano 110, de 8:30 a 14, sin turno. Llevá tu DNI si lo tenés.' }); });
  await page.waitForTimeout(400); await shot('5-respuesta');
  await page.getByRole('button', { name: ui.stop }).click();
  await page.getByText(ui.ended).waitFor(); await shot('6-fin');
  console.log(`${name}: búsqueda=${JSON.stringify(searched)} eventos_enviados=${sent.map(e => e.type).join(',')}`);
  await page.close();
}
await browser.close();
console.log(problems.length ? 'PROBLEMAS:\n' + problems.join('\n') : 'Sin errores de consola ni de página.');
