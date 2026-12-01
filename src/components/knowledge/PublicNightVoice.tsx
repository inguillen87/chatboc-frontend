import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { createOwnerVoiceTransport, type OwnerVoiceState, type VoiceAnswer, type VoiceCaption } from '@/utils/ownerRealtimeVoice';
import VoiceAvatar, { type AvatarMood } from './VoiceAvatar';

type Capability = { contract_version: string; enabled: boolean; revision?: string; reason_code?: string;
  ui: Record<string, string>; tenant: { slug: string }; limits?: { client_duration_seconds: number } };

const CONTRACT = 'public.realtime_voice.v1';
const SHOW_WHEN_UNAVAILABLE = new Set(['browser_voice_public_busy', 'browser_voice_hourly_cap', 'browser_voice_daily_cap']);
const isCapability = (value: unknown, slug: string): value is Capability => {
  const v = value as Capability | null;
  return Boolean(v && v.contract_version === CONTRACT && v.tenant?.slug === slug && v.ui && typeof v.ui === 'object'
    && typeof v.enabled === 'boolean' && (!v.enabled || (typeof v.revision === 'string' && v.revision.length > 0)));
};

const options = (slug: string) => ({ tenantSlug: slug, cache: 'no-store' as RequestCache, singleAttempt: true,
  omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false, persistTenantSlug: false,
  skipAuth: true, omitCredentials: true });

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * After-hours voice chat with the organization's assistant. The server decides
 * whether it is offered (trial enabled, desk closed, budget left) and sends every text.
 */
export default function PublicNightVoice({ tenantSlug }: { tenantSlug: string }) {
  const [capability, setCapability] = useState<Capability | null>(null);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<OwnerVoiceState>('idle');
  const [captions, setCaptions] = useState<VoiceCaption[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [searching, setSearching] = useState(false);
  const [muted, setMuted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const transport = useRef<ReturnType<typeof createOwnerVoiceTransport> | null>(null);
  const generation = useRef(0);
  const base = `/api/public/tenants/${encodeURIComponent(tenantSlug)}/realtime/voice`;
  const duration = capability?.limits?.client_duration_seconds ?? 180;

  useEffect(() => {
    const current = ++generation.current;
    void Promise.resolve().then(() => apiFetch<Capability>(`${base}/capabilities`, options(tenantSlug))).then(value => {
      if (current === generation.current && isCapability(value, tenantSlug)) setCapability(value);
    }, () => { /* Not offered: the page stays text-only. */ });
    return () => {
      generation.current++;
      const previous = transport.current; transport.current = null;
      if (previous) void Promise.resolve(previous.close()).catch(() => {});
    };
  }, [tenantSlug, base]);

  const active = state === 'connecting' || state === 'live';
  useEffect(() => {
    if (state !== 'live') { if (!active) setLeft(null); return undefined; }
    const started = Date.now();
    setLeft(duration);
    const timer = window.setInterval(() => setLeft(Math.max(0, duration - Math.floor((Date.now() - started) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [state, duration, active]);

  if (!capability || (!capability.enabled && !SHOW_WHEN_UNAVAILABLE.has(capability.reason_code ?? ''))) return null;
  const ui = capability.ui;

  const start = async () => {
    if (!capability.enabled || !consent || active || !audio.current) return;
    const current = ++generation.current;
    setCaptions([]); setMuted(false); setSpeaking(false); setListening(false); setSearching(false); setBlocked(false); setState('connecting');
    let fresh: Capability;
    try {
      fresh = await apiFetch<Capability>(`${base}/capabilities`, options(tenantSlug));
      if (current !== generation.current) return;
      if (!isCapability(fresh, tenantSlug) || !fresh.enabled) {
        if (isCapability(fresh, tenantSlug)) setCapability(fresh);
        setState('idle'); return;
      }
    } catch { if (current === generation.current) setState('error'); return; }
    const guard = <T,>(set: (value: T) => void) => (value: T) => { if (current === generation.current) set(value); };
    const instance = createOwnerVoiceTransport({
      audio: audio.current,
      durationSeconds: fresh.limits?.client_duration_seconds ?? 180,
      exchange: sdp => apiFetch<VoiceAnswer>(`${base}/sessions`, { ...options(tenantSlug), method: 'POST',
        body: { sdp, revision: fresh.revision, consent: true } }),
      tolerateProviderErrors: true,
      stop: (id, reason) => apiFetch(`${base}/sessions/${encodeURIComponent(id)}/stop`, { ...options(tenantSlug), method: 'POST', body: reason ? { reason } : {} }),
      state: guard(setState), captions: guard(setCaptions),
      speaking: guard((value: boolean) => { setSpeaking(value); if (value) setSearching(false); }), listening: guard(setListening),
      playbackBlocked: () => { if (current === generation.current) setBlocked(true); },
      tool: async (name, args, sessionId) => {
        if (current === generation.current) {
          setSearching(true);
          // Until the assistant starts talking with the answer (or 15 s at most).
          window.setTimeout(() => { if (current === generation.current) setSearching(false); }, 15_000);
        }
        return search(name, args, sessionId);
      },
    });
    const search = async (name: string, args: string, sessionId: string) => {
        if (name !== 'buscar_informacion') return JSON.stringify({ resultados: [], nota: 'Función desconocida.' });
        let consulta = '';
        try { consulta = String((JSON.parse(args) as { consulta?: unknown }).consulta ?? '').slice(0, 200); } catch { /* invalid */ }
        if (!consulta.trim()) return JSON.stringify({ resultados: [], nota: 'Consulta vacía.' });
        const found = await apiFetch<{ resultados: unknown[]; nota?: string }>(
          `${base}/sessions/${encodeURIComponent(sessionId)}/search`,
          { ...options(tenantSlug), method: 'POST', body: { consulta } });
        return JSON.stringify({ resultados: found?.resultados ?? [], nota: found?.nota ?? '' });
    };
    transport.current = instance;
    void instance.start();
  };
  const stop = async () => { const instance = transport.current; transport.current = null; if (instance) await instance.close(); setConsent(false); };

  const thinking = searching && !speaking;
  // Discreet by default: one line the person can open. Never pushes itself on the page.
  if (!open && !active && state !== 'ended' && state !== 'pending' && state !== 'error') {
    return (
      <section aria-labelledby="public-voice-title" className="flex flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-card-foreground sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
        <VoiceAvatar mood="idle" size={44} still />
        <div className="min-w-0 flex-1">
          <h2 id="public-voice-title" className="text-base font-semibold leading-snug">{ui.title}</h2>
          <p className="text-sm text-muted-foreground">{capability.enabled ? ui.teaser : (capability.reason_code === 'browser_voice_public_busy' ? ui.busy : ui.disabled)}</p>
        </div>
        </div>
        {capability.enabled ? <button type="button" aria-expanded={false} onClick={() => setOpen(true)}
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-full sm:w-auto border border-border px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring">
          <Mic aria-hidden="true" className="h-4 w-4" />{ui.open ?? ui.start}</button> : null}
      </section>
    );
  }

  const mood: AvatarMood = state === 'connecting' || (state === 'live' && thinking) ? 'connecting' : state === 'ended' ? 'ended'
    : state === 'live' ? (speaking ? 'speaking' : listening ? 'listening' : 'idle') : 'idle';
  const status = state === 'live'
    ? (speaking ? ui.speaking : thinking ? (ui.searching ?? ui.connecting) : listening ? ui.listening : ui.live) : ui[state];
  const last = captions[captions.length - 1];

  return (
    <section aria-labelledby="public-voice-title"
      className={`overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-sm ${active ? 'ring-2 ring-primary/40' : ''}`}>
      <div className={`flex gap-4 p-4 sm:p-5 ${active || state === 'ended' ? 'flex-col items-center text-center' : 'items-center'}`}>
        <div className={`shrink-0 rounded-full bg-primary/10 ${active ? 'p-4' : 'p-2'}`}>
          <VoiceAvatar mood={mood} audio={audio.current} size={active || state === 'ended' ? 168 : 76} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="public-voice-title" className="text-lg font-semibold leading-snug">{ui.title}</h2>
          {!active && state !== 'ended' ? <p className="mt-1 text-base leading-relaxed">{ui.teaser}</p> : null}
          <p role="status" aria-live="polite" className={`mt-1 font-medium ${active ? 'text-xl text-primary' : 'text-sm text-muted-foreground'}`}>
            {capability.enabled ? status : (ui[capability.reason_code === 'browser_voice_public_busy' ? 'busy' : 'disabled'] ?? ui.disabled)}
          </p>
          {active && left !== null ? <p className="mt-1 text-sm tabular-nums text-muted-foreground">
            <span className="sr-only">{ui.time_left}: </span><span aria-hidden="true">{clock(left)}</span></p> : null}
        </div>
      </div>

      {last ? <div role="log" aria-live="polite" aria-label={ui.captions} tabIndex={0}
        className="mx-4 mb-3 max-h-40 overflow-auto rounded-2xl bg-muted p-3 text-lg leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {(active ? captions.slice(-2) : captions).map(line => <p key={line.id} className="mb-1 whitespace-pre-wrap break-words">
          <strong>{ui[line.speaker]}: </strong>{line.text}</p>)}
      </div> : null}

      {capability.enabled ? <div className="border-t border-border px-4 py-4 sm:px-5">
        {!active ? <>
          <p className="text-sm leading-relaxed">{ui.description}</p>
          <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
            <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[hsl(var(--primary))]" />
            <span>{ui.consent}</span>
          </label>
          <button type="button" disabled={!consent} onClick={() => { void start(); }}
            className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground disabled:opacity-50 sm:w-auto focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring">
            <Mic aria-hidden="true" className="h-5 w-5" />{ui.start}</button>
          <p className="mt-3 text-xs text-muted-foreground">{ui.limit_notice} {ui.avatar_notice}</p>
        </> : <div className="flex flex-wrap items-center justify-center gap-3">
          <button type="button" aria-pressed={muted} onClick={() => { transport.current?.mute(!muted); setMuted(!muted); }}
            className="inline-flex min-h-12 items-center gap-2 rounded-full border border-border px-5 text-base font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring">
            {muted ? <MicOff aria-hidden="true" className="h-5 w-5" /> : <Mic aria-hidden="true" className="h-5 w-5" />}{muted ? ui.unmute : ui.mute}</button>
          {blocked ? <button type="button" onClick={() => { void audio.current?.play().then(() => setBlocked(false), () => {}); }}
            className="inline-flex min-h-12 items-center gap-2 rounded-full border border-border px-5 text-base font-medium">
            <Volume2 aria-hidden="true" className="h-5 w-5" />{ui.play}</button> : null}
          <button type="button" onClick={() => { void stop(); }}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-red-700 px-6 text-base font-semibold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-300">
            <PhoneOff aria-hidden="true" className="h-5 w-5" />{ui.stop}</button>
        </div>}
      </div> : null}
      <audio ref={audio} />
    </section>
  );
}
