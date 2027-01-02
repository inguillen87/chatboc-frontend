import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { ArrowLeft, DoorOpen, Gift, Lightbulb, Award, BadgeCheck, Home, Package, Building2, CalendarPlus, FolderOpen, Store, HardHat, ImageIcon, CalendarDays, CheckCircle2, ChevronDown, Megaphone, Phone, ReceiptText, Sparkles, Trees, Trophy, Vote, Wallet, Wrench } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { useTenantWebAppManifest } from '@/hooks/useTenantWebAppManifest';
import { CHATBOC_AGENT_AVATAR } from '@/utils/brandAssets';
import { dinero } from '@/pages/admin/comunidades/ComunidadExpensas';
import Contador from '@/pages/admin/comunidades/Contador';
import { vocabularioDe } from '@/pages/admin/comunidades/vocabulario';
import { abrirFoto, COLOR_ESTADO } from '@/pages/admin/comunidades/ObrasComunidad';
import type { Obra } from '@/pages/admin/comunidades/ObrasComunidad';
import MercadoVecinal from '@/pages/vecino/MercadoVecinal';
import OficiosConfianza from '@/pages/vecino/OficiosConfianza';
import Festejo from '@/pages/vecino/Festejo';
import MiUnidad from '@/pages/vecino/MiUnidad';
import PieVecino from '@/pages/vecino/PieVecino';
import BienvenidaVecino from '@/pages/vecino/BienvenidaVecino';
import type { Registro } from '@/pages/vecino/MiUnidad';
import MisVisitas from '@/pages/vecino/MisVisitas';
import Propuestas from '@/pages/vecino/Propuestas';
import Beneficios from '@/pages/vecino/Beneficios';
import Actividades from '@/pages/vecino/Actividades';
import type { Actividad } from '@/pages/vecino/Actividades';
import type { Beneficio, Canje } from '@/pages/vecino/Beneficios';
import ComparadorPresupuestos from '@/pages/vecino/ComparadorPresupuestos';
import type { Propuesta } from '@/pages/vecino/Propuestas';
import type { Visita } from '@/pages/vecino/MisVisitas';
import { fechaCorta, guardarIdioma, IDIOMAS, IdiomaContext, idiomaInicial, traducir, useT, VOCABULARIO } from '@/pages/vecino/idioma';
import type { Idioma } from '@/pages/vecino/idioma';
import { fondoDeMarca, tintaSobre } from '@/pages/vecino/tinta';

import ContenidoPrincipal from '@/components/layout/ContenidoPrincipal';
export interface Lugar {
  comunidad_id: number; unidad_id: number; comunidad: string; tipo: string; moneda: string; unidad: string; rol: string;
  whatsapp?: string | null;
  cuenta: { saldo: string; texto: string | null; explicada: string | null; como_pagar: string | null;
    plan: { cuotas: number; importe_cuota: string; cuotas_pagadas: number; atrasado: boolean; proxima: { numero: number; vence: string } | null } | null };
  cuentas_claras: string;
  avisos: { id: number; titulo: string; cuerpo: string; publicado_en: string | null; leido?: boolean }[];
  reclamos: { asunto: string; numero: string; abierto: boolean; estado: string | null; fecha: string | null }[];
  reservas: { espacio: string; fecha: string; turno: string }[];
  votaciones: { id: number; pregunta: string; participacion_pct: string | null; opciones: string[]; mi_voto: number | null; mayoria_texto?: string | null }[];
  participacion?: Participacion;
  telefonos: { nombre: string; telefono: string }[];
  registros?: Registro[];
  visitas?: Visita[];
  propuestas?: Propuesta[];
  beneficios?: Beneficio[];
  actividades?: Actividad[];
  canjes?: Canje[];
  paquetes?: { id: number; descripcion: string; recibida_en?: string | null; codigo: string }[];
  documentos?: { id: number; titulo: string; emoji?: string; categoria_texto?: string; tipo?: string; tamano_kb?: number }[];
  eventos?: { id: number; titulo: string; emoji?: string; fecha: string; hora: string; inicio: string; fin: string | null; lugar: string | null }[];
  calendario?: string | null;
  obras?: Obra[];
}
export interface Participacion {
  total: number;
  disponibles?: number;
  canjeados?: number;
  nivel: { nombre: string; emoji: string; siguiente: string | null; faltan: number; avance_pct: number };
  medallas: { id: string; emoji: string; titulo: string; como: string; ganada: boolean }[];
  movimientos: { fecha: string; tipo: string; puntos: number; texto: string }[];
  comparacion: { texto: string; caso?: string; pct_arriba?: number; promedio: number; unidades: number } | null;
  reglas: { tipo: string; puntos: number; texto: string }[];
}
interface Portal { nombre: string; administracion: string | null; lugares: Lugar[]; marca?: { logo: string | null; color: string | null }; idioma_sugerido?: string; renovado?: string }

const OPCIONES = { skipAuth: true, omitCredentials: true, omitTenant: true, isWidgetRequest: false, omitEntityToken: true,
  omitChatSessionId: true, cache: 'no-store' as const };
const TIPOS: Record<string, { Icono: typeof Building2; color: string; fondo: string }> = {
  consorcio: { Icono: Building2, color: 'bg-sky-500', fondo: 'from-sky-500 to-indigo-600' },
  barrio_cerrado: { Icono: Trees, color: 'bg-emerald-500', fondo: 'from-emerald-500 to-teal-600' },
  complejo: { Icono: Home, color: 'bg-amber-500', fondo: 'from-amber-500 to-orange-600' },
  club: { Icono: Trophy, color: 'bg-violet-500', fondo: 'from-violet-500 to-fuchsia-600' },
};

export const ENLACE_GUARDADO = 'chatboc.vecino.enlace';

/** One event as a calendar file the phone opens with its own calendar app. */
export const icsEvento = (e: { id: number; titulo: string; inicio: string; fin: string | null; lugar: string | null }) => {
  const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const fin = e.fin ?? new Date(new Date(e.inicio).getTime() + 3600000).toISOString();
  const limpio = (t: string) => t.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chatboc//Comunidades//ES', 'BEGIN:VEVENT', `UID:com-evento-${e.id}@chatboc.ar`,
    `DTSTAMP:${utc(new Date().toISOString())}`, `DTSTART:${utc(e.inicio)}`, `DTEND:${utc(fin)}`, `SUMMARY:${limpio(e.titulo)}`,
    ...(e.lugar ? [`LOCATION:${limpio(e.lugar)}`] : []), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
};

const COLOR_OPCION = ['bg-emerald-500', 'bg-rose-500', 'bg-sky-500', 'bg-amber-500', 'bg-violet-500', 'bg-teal-500'];

/** Points as a sentence the neighbour can act on. */
export const proximoPaso = (p: Participacion, idioma: Idioma = 'es') => (p.nivel.siguiente
  ? traducir(idioma, 'faltan', { n: p.nivel.faltan, s: p.nivel.siguiente }) : traducir(idioma, 'maximo'));

/** The comparison with the community, said in the neighbour's language. */
export const comparacionTexto = (c: NonNullable<Participacion['comparacion']>, idioma: Idioma = 'es') =>
  c.caso === 'sin_puntos' ? traducir(idioma, 'sinPuntos') : c.caso === 'arriba' ? traducir(idioma, 'arriba', { p: c.pct_arriba ?? 1 })
    : c.caso === 'sumando' ? traducir(idioma, 'sumando') : c.texto;

function MisPuntos({ p, reducir }: { p: Participacion; reducir: boolean | null }) {
  const [abierto, setAbierto] = useState(false);
  const { t, idioma } = useT();
  const fecha = (iso: string | null) => fechaCorta(iso, idioma);
  return <section id="puntos" aria-labelledby="puntos-t" className="scroll-mt-24 overflow-hidden rounded-3xl bg-gradient-to-br from-orange-700 via-rose-700 to-pink-700 p-5 text-white shadow-sm">
    <div className="flex items-center justify-between gap-3">
      <div>
        <h2 id="puntos-t" className="flex items-center gap-2 text-lg font-bold"><Award className="h-5 w-5" aria-hidden="true" />{t('misPuntos')}</h2>
        <p className="mt-1 text-sm">{p.nivel.emoji} {p.nivel.nombre}</p>
      </div>
      <motion.p className="text-5xl font-black tabular-nums drop-shadow" key={p.total}
        {...(reducir ? {} : { initial: { scale: 1.25 }, animate: { scale: 1 }, transition: { type: 'spring', stiffness: 220, damping: 14 } })}><Contador valor={p.total} /></motion.p>
    </div>
    <div className="mt-3 h-3 overflow-hidden rounded-full bg-black/25" role="progressbar" aria-valuenow={p.nivel.avance_pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('avanceNivel')}>
      <motion.div className="h-full rounded-full bg-white" initial={reducir ? false : { width: 0 }} animate={{ width: `${p.nivel.avance_pct}%` }} transition={{ duration: 0.8 }} />
    </div>
    <p className="mt-2 text-sm font-semibold">{proximoPaso(p, idioma)}</p>
    {p.comparacion && <p className="mt-1 text-sm">{comparacionTexto(p.comparacion, idioma)}</p>}
    <ul className="mt-4 grid grid-cols-3 gap-2" aria-label={t('medallas')}>{p.medallas.map((m) =>
      <li key={m.id} title={m.ganada ? m.titulo : m.como} className={`rounded-2xl p-2 text-center text-xs font-semibold ${m.ganada ? 'bg-white text-orange-800' : 'bg-black/20 text-white'}`}>
        <span className={`block text-2xl ${m.ganada ? '' : 'grayscale opacity-60'}`} aria-hidden="true">{m.emoji}</span>{m.titulo}
        {!m.ganada && <span className="mt-0.5 block text-[10px] font-normal leading-tight">{m.como}</span>}</li>)}</ul>
    <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto}
      className="mt-4 flex min-h-11 w-full items-center justify-center gap-1 rounded-2xl bg-black/20 py-2 text-sm font-semibold hover:bg-black/30">
      {t('comoSume')}<ChevronDown className={`h-4 w-4 transition ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" /></button>
    {abierto && <div className="mt-3 rounded-2xl bg-white p-4 text-sm text-slate-800">
      <p className="font-semibold">{t('comoSeSuman')}</p>
      <ul className="mt-1 grid grid-cols-2 gap-1">{p.reglas.map((r) => <li key={r.tipo}>{r.texto}: <b>+{r.puntos}</b></li>)}</ul>
      <p className="mt-3 font-semibold">{t('loUltimo')}</p>
      {!p.movimientos.length ? <p className="text-slate-500">{t('todaviaNada')}</p>
        : <ul className="mt-1 space-y-1">{p.movimientos.map((m, i) => <li key={i} className="flex justify-between gap-2">
          <span className="min-w-0 truncate">{m.texto}</span><span className="shrink-0 tabular-nums text-slate-500">{fecha(m.fecha)} · <b className="text-emerald-600">+{m.puntos}</b></span></li>)}</ul>}
      <p className="mt-3 text-xs text-slate-500">{t('nadieACarga')}</p>
    </div>}
  </section>;
}

/** How a balance reads at a glance: green when up to date, amber when there is something to pay. */
export const estadoCuenta = (saldo: string, idioma: Idioma = 'es') => {
  const n = Number(saldo);
  return n <= 0 ? { al_dia: true, titulo: traducir(idioma, n < 0 ? 'aFavor' : 'alDia') } : { al_dia: false, titulo: traducir(idioma, 'paraPagar') };
};

/** Press feedback for the big buttons: a small squeeze, never with reduced motion. */
const TOQUE = 'transition active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none';

/** While the portal opens: the shape of what is coming, instead of a blank page. */
export function EsqueletoPortal({ texto }: { texto: string }) {
  const bloque = 'animate-pulse rounded-3xl bg-slate-200 motion-reduce:animate-none dark:bg-slate-800';
  return <ContenidoPrincipal aria-busy="true" className="min-h-screen bg-gradient-to-b from-slate-100 to-background pb-16 dark:from-slate-900">
    <div className="bg-gradient-to-br from-slate-300 to-slate-200 px-5 pb-16 pt-8 dark:from-slate-800 dark:to-slate-700">
      <div className="mx-auto flex max-w-2xl items-center gap-4">
        <img src={CHATBOC_AGENT_AVATAR} alt="" className="h-20 w-20 shrink-0 animate-bounce motion-reduce:animate-none" />
        <div className="flex-1 space-y-2"><div className="h-3 w-32 animate-pulse rounded bg-white/60 motion-reduce:animate-none" />
          <div className="h-7 w-48 animate-pulse rounded bg-white/70 motion-reduce:animate-none" /></div>
      </div>
    </div>
    <div className="mx-auto -mt-10 max-w-2xl space-y-4 px-4">
      <div className={`h-40 ${bloque}`} />
      <div className="grid grid-cols-4 gap-2 sm:gap-3">{Array.from({ length: 8 }, (_, i) => <div key={i} className={`h-20 ${bloque} rounded-2xl`} />)}</div>
      <div className={`h-56 ${bloque}`} />
      <p role="status" className="text-center text-sm text-muted-foreground">{texto}</p>
    </div>
  </ContenidoPrincipal>;
}

function Seccion({ id, titulo, Icono, color, children }: { id: string; titulo: string; Icono: typeof Building2; color: string; children: React.ReactNode }) {
  return <section id={id} aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-3xl bg-card p-5 shadow-sm">
    <h2 id={`${id}-t`} className="flex items-center gap-2 text-lg font-bold">
      <span className={`flex h-9 w-9 items-center justify-center rounded-xl text-white ${color}`}><Icono className="h-5 w-5" aria-hidden="true" /></span>{titulo}</h2>
    <div className="mt-3">{children}</div>
  </section>;
}

/** The neighbour's portal: every place of theirs, and in each one what they owe, what was spent, what is going on. */
export default function VecinoPortalPage() {
  const { token = '' } = useParams();
  const reducir = useMovimientoReducido();
  const [portal, setPortal] = useState<Portal | null>(null);
  const [fallo, setFallo] = useState<'vencido' | 'otro' | null>(null);
  const [elegido, setElegido] = useState(0);
  const [pagar, setPagar] = useState(false);
  const [votando, setVotando] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [festejo, setFestejo] = useState<{ clave: number; texto: string } | null>(null);
  const avisosRef = useRef<HTMLDivElement | null>(null);
  const volver = useRef<HTMLButtonElement | null>(null);
  // The open part lives in the address (#reservas): the phone's own «back» closes it, and a link can open it.
  const [parte, setParte] = useState<string | null>(() => (typeof window === 'undefined' ? null : window.location.hash.slice(1) || null));
  useEffect(() => {
    const alCambiar = () => setParte(window.location.hash.slice(1) || null);
    window.addEventListener('hashchange', alCambiar);
    window.addEventListener('popstate', alCambiar);
    return () => { window.removeEventListener('hashchange', alCambiar); window.removeEventListener('popstate', alCambiar); };
  }, []);
  useEffect(() => {
    if (!parte || !portal) return;
    window.scrollTo?.({ top: 0 });
    volver.current?.focus({ preventScroll: true });
  }, [parte, portal !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const irAlInicio = () => {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
    setParte(null); window.scrollTo?.({ top: 0 });
  };
  const enviados = useRef(new Set<number>());
  const [idioma, setIdioma] = useState<Idioma>(() => idiomaInicial());
  const t = (clave: Parameters<typeof traducir>[1], vars?: Record<string, string | number>) => traducir(idioma, clave, vars);
  const fecha = (iso: string | null) => fechaCorta(iso, idioma);
  const cambiarIdioma = (nuevo: Idioma) => { setIdioma(nuevo); guardarIdioma(nuevo); };

  const cambiarLugar = (nuevo: Lugar) => setPortal((actual) => actual && ({ ...actual,
    lugares: actual.lugares.map((l) => (l.comunidad_id === nuevo.comunidad_id && l.unidad_id === nuevo.unidad_id ? nuevo : l)) }));

  const votar = async (l: Lugar, votacion_id: number, opcion: number) => {
    setVotando(votacion_id); setAviso(null);
    try {
      const data = await apiFetch<{ lugar: Lugar }>(`/api/v1/comunidades/vecino/${encodeURIComponent(token)}/votar?idioma=${idioma}`,
        { ...OPCIONES, method: 'POST', body: { comunidad_id: l.comunidad_id, votacion_id, opcion } });
      const antes = l.participacion;
      cambiarLugar(data.lugar);
      setAviso(t('votoOk'));
      // Celebrate what changed: a new badge beats a level, a level beats the points of a first vote.
      const despues = data.lugar.participacion;
      const nueva = despues?.medallas.find((m) => m.ganada && !antes?.medallas.find((x) => x.id === m.id)?.ganada);
      const sumo = (despues?.total ?? 0) - (antes?.total ?? 0);
      if (nueva) setFestejo({ clave: Date.now(), texto: `${nueva.emoji} ${nueva.titulo}` });
      else if (despues && antes && despues.nivel.nombre !== antes.nivel.nombre) setFestejo({ clave: Date.now(), texto: `${despues.nivel.emoji} ${despues.nivel.nombre}` });
      else if (sumo > 0) setFestejo({ clave: Date.now(), texto: `+${sumo} ⭐` });
    } catch {
      setAviso(t('votoMal'));
    } finally { setVotando(null); }
  };

  // Notices count as read once the neighbour actually scrolls to them, as in the chat.
  useEffect(() => {
    const nodo = avisosRef.current;
    const actual = portal?.lugares[Math.min(elegido, portal.lugares.length - 1)];
    if (!nodo || !actual || typeof IntersectionObserver === 'undefined') return undefined;
    const pendientes = actual.avisos.filter((a) => !a.leido && !enviados.current.has(a.id)).map((a) => a.id);
    if (!pendientes.length) return undefined;
    const obs = new IntersectionObserver((entradas) => {
      if (!entradas.some((e) => e.isIntersecting)) return;
      obs.disconnect();
      pendientes.forEach((id) => enviados.current.add(id));
      apiFetch(`/api/v1/comunidades/vecino/${encodeURIComponent(token)}/leidos`,
        { ...OPCIONES, method: 'POST', body: { comunidad_id: actual.comunidad_id, avisos: pendientes } }).catch(() => undefined);
    }, { threshold: 0.4 });
    obs.observe(nodo);
    return () => obs.disconnect();
  }, [portal, elegido, token]);

  useEffect(() => {
    apiFetch<{ portal: Portal }>(`/api/v1/comunidades/vecino/${encodeURIComponent(token)}?idioma=${idioma}`, OPCIONES)
      .then((data) => {
        setPortal(data.portal);
        // A fresh link each visit: keep it in the address bar and on the phone, so the portal never expires while used.
        if (data.portal.renovado && data.portal.renovado !== token) {
          try {
            window.history.replaceState(window.history.state, '', `/vecino/${data.portal.renovado}${window.location.search}`);
            window.localStorage.setItem(ENLACE_GUARDADO, data.portal.renovado);
          } catch { /* private mode: the current link still works */ }
        }
        // The community's country suggests a language the first time, unless the neighbour already chose one.
        const sugerido = idiomaInicial(data.portal.idioma_sugerido);
        if (sugerido !== idioma) setIdioma(sugerido);
      })
      .catch((error: { status?: number }) => setFallo(error?.status === 410 ? 'vencido' : 'otro'));
  }, [token, idioma]);

  // The tab and the home-screen icon carry the administration's name, logo and colour, not the platform's.
  // The app starts at /vecino, which opens the latest personal link kept on this phone: no link is written into it.
  const marcaDe = portal ? (portal.administracion?.trim() || portal.lugares[0]?.comunidad || null) : null;
  useTenantWebAppManifest(React.useMemo(() => marcaDe ? { slug: 'vecino', id: '/vecino', name: marcaDe, logoUrl: portal?.marca?.logo ?? null,
    themeColor: portal?.marca?.color ?? null, startPath: '/vecino', description: `Tu portal en ${marcaDe}.` } : null,
  [marcaDe, portal?.marca?.logo, portal?.marca?.color]));
  const comunidadActual = portal?.lugares[Math.min(elegido, (portal?.lugares.length ?? 1) - 1)]?.comunidad ?? null;
  useEffect(() => {
    if (!marcaDe) return;
    const anterior = document.title;
    document.title = comunidadActual && comunidadActual !== marcaDe ? `${comunidadActual} · ${marcaDe}` : marcaDe;
    return () => { document.title = anterior; };
  }, [marcaDe, comunidadActual]);

  if (fallo) return <ContenidoPrincipal className="mx-auto max-w-md px-6 py-16 text-center">
    <img src={CHATBOC_AGENT_AVATAR} alt="" className="mx-auto h-32 w-32" />
    <h1 className="mt-4 text-xl font-bold">{fallo === 'vencido' ? t('vencido') : t('noAbre')}</h1>
    <p className="mt-2 text-muted-foreground">{t('pedirOtro')}</p></ContenidoPrincipal>;
  if (!portal) return <EsqueletoPortal texto={t('abriendo')} />;

  const lugar = portal.lugares[Math.min(elegido, portal.lugares.length - 1)];
  const vocEs = vocabularioDe(lugar.tipo);
  const voc = idioma === 'es' ? vocEs : { ...vocEs, ...(VOCABULARIO[idioma][lugar.tipo] ?? VOCABULARIO[idioma].consorcio) };
  const unidadDe = (tipoL: string) => (idioma === 'es' ? vocabularioDe(tipoL).Unidad : (VOCABULARIO[idioma][tipoL] ?? VOCABULARIO[idioma].consorcio).Unidad);
  const tipo = TIPOS[lugar.tipo] ?? TIPOS.consorcio;
  const estado = estadoCuenta(lugar.cuenta.saldo, idioma);
  const abiertos = lugar.reclamos.filter((r) => r.abierto).length;
  const sinVotar = lugar.votaciones.filter((v) => v.mi_voto == null).length;
  const entrar = (i: number) => reducir ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 * i, duration: 0.3 } };
  const atajos = ([
    ['reclamos', t('misReclamos'), Wrench, 'bg-amber-600', abiertos || null],
    ['reservas', t('misReservas'), CalendarDays, 'bg-violet-500', lugar.reservas.length || null],
    ['mis-visitas', t('visitas'), DoorOpen, 'bg-violet-700', lugar.visitas?.length || null],
    ['votaciones', t('votar'), Vote, 'bg-pink-500', sinVotar || null],
    ['propuestas', t('ideas'), Lightbulb, 'bg-amber-500', lugar.propuestas?.length || null],
    ['puntos', t('misPuntos'), Sparkles, 'bg-orange-500', lugar.participacion ? lugar.participacion.total : null],
    lugar.actividades?.length ? ['actividades', t('actividades'), CalendarPlus, 'bg-emerald-600', lugar.actividades.length] : null,
    lugar.beneficios?.length || lugar.canjes?.length ? ['beneficios', t('beneficiosCorto'), Gift, 'bg-rose-500', null] : null,
    ['avisos', t('avisos'), Megaphone, 'bg-sky-500', lugar.avisos.filter((a) => !a.leido).length || null],
    ['agenda', t('agenda'), CalendarPlus, 'bg-sky-600', (lugar.eventos ?? []).length || null],
    lugar.obras?.length ? ['obras', t('obras'), HardHat, 'bg-yellow-500', lugar.obras.filter((o) => o.estado === 'en_curso').length || null] : null,
    ['oficios', t('oficios'), BadgeCheck, 'bg-indigo-500', null],
    ['mercado', t('mercado'), Store, 'bg-teal-600', null],
    ['mi-unidad', t('miLugar'), Home, 'bg-slate-700', null],
    ['documentos', t('documentos'), FolderOpen, 'bg-slate-600', null],
    ['telefonos', t('telefonos'), Phone, 'bg-teal-500', null],
  ] as ([string, string, typeof Building2, string, string | number | null] | null)[]).filter((a): a is [string, string, typeof Building2, string, string | number | null] => a !== null);
  // Like an app: a short start with what matters today, and each button opens only its own part.
  const abierta = atajos.some(([ancla]) => ancla === parte) ? parte : null;
  const enInicio = ['paquetes', ...(lugar.avisos.length ? ['avisos'] : []), ...(sinVotar ? ['votaciones'] : [])];
  const seVe = (ancla: string) => abierta ? abierta === ancla : enInicio.includes(ancla);

  const tinta = tintaSobre(portal.marca?.color);
  return <IdiomaContext.Provider value={idioma}><Festejo clave={festejo?.clave ?? null} texto={festejo?.texto ?? ''} onFin={() => setFestejo(null)} />
    <BienvenidaVecino nombre={portal.nombre} comunidad={lugar.comunidad} />
    <ContenidoPrincipal className="min-h-screen bg-gradient-to-b from-slate-100 to-background pb-16 dark:from-slate-900">
    {/* Painted with the administration's colour; the letters take whichever ink reads on it. */}
    <header className={`relative bg-gradient-to-br ${portal.marca?.color ? '' : tipo.fondo} px-5 pb-16 pt-14 ${tinta === 'blanca' ? 'text-white' : 'text-slate-950'} sm:pt-8`}
      style={portal.marca?.color ? { backgroundImage: fondoDeMarca(portal.marca.color) } : undefined}>
      {/* On a phone the language switch sits in the corner above: beside the name it left one word per line. */}
      <div className="mx-auto flex max-w-2xl items-center gap-3 sm:gap-4">
        <motion.img src={CHATBOC_AGENT_AVATAR} alt="" className="h-14 w-14 shrink-0 drop-shadow-xl sm:h-20 sm:w-20"
          {...(reducir ? {} : { initial: { y: 30, opacity: 0, rotate: -8 }, animate: { y: 0, opacity: 1, rotate: 0 }, transition: { type: 'spring', stiffness: 160, damping: 12 } })} />
        <div className="min-w-0 flex-1">
          <p className={`flex items-center gap-2 text-sm ${portal.marca?.color ? '' : 'text-white/85'}`}>
            {portal.marca?.logo && <img src={portal.marca.logo} alt="" className="h-7 max-w-[7rem] rounded-md bg-white object-contain p-0.5" />}
            {portal.administracion ?? t('tuAdministracion')}</p>
          <h1 className="text-2xl font-bold sm:text-3xl">{t('hola', { n: portal.nombre })}</h1>
          <p className={`text-sm ${portal.marca?.color ? '' : 'text-white/90'}`}>{lugar.comunidad} · {voc.Unidad} {lugar.unidad}</p>
          {/* The community's own WhatsApp line, when it has one: one tap to write to it. */}
          {lugar.whatsapp && <a href={`https://wa.me/${lugar.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"
            className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-emerald-700 shadow-sm hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
            <Phone className="h-4 w-4" aria-hidden="true" />{t('whatsappComunidad', { c: lugar.comunidad })}</a>}
        </div>
        <div className={`ml-auto flex shrink-0 self-start rounded-full ${tinta === 'blanca' ? 'bg-white/20' : 'bg-slate-950/10'} p-0.5 text-xs font-bold max-sm:absolute max-sm:right-4 max-sm:top-3`} role="group" aria-label="Idioma / Language">
          {IDIOMAS.map((i) => <button key={i.clave} type="button" aria-pressed={idioma === i.clave} onClick={() => cambiarIdioma(i.clave)}
            className={`rounded-full px-2 py-1 max-sm:min-h-9 max-sm:px-3 ${idioma === i.clave ? 'bg-white text-slate-900' : tinta === 'blanca' ? 'text-white' : 'text-slate-950'}`}>{i.texto}</button>)}
        </div>
      </div>
    </header>

    <div className="relative mx-auto -mt-10 max-w-2xl space-y-4 px-4">
      {portal.lugares.length > 1 && <nav aria-label={t('misLugares')} className="flex gap-2 overflow-x-auto rounded-2xl bg-card p-2 shadow-sm">
        {portal.lugares.map((l, i) => {
          const t = TIPOS[l.tipo] ?? TIPOS.consorcio;
          return <button key={`${l.comunidad_id}-${l.unidad_id}`} type="button" aria-pressed={i === elegido} onClick={() => { setElegido(i); setPagar(false); }}
            className={`relative flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors active:scale-[0.97] motion-reduce:transform-none ${i === elegido ? 'text-white' : 'bg-muted'}`}>
            {i === elegido && <motion.span layoutId={reducir ? undefined : 'lugar-elegido'} className={`absolute inset-0 rounded-xl ${t.color}`} aria-hidden="true"
              transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
            <t.Icono className="relative h-4 w-4" aria-hidden="true" /><span className="relative">{l.comunidad}<span className="block text-xs font-normal opacity-80">{unidadDe(l.tipo)} {l.unidad}</span></span></button>;
        })}</nav>}

      {abierta && <button ref={volver} type="button" onClick={irAlInicio}
        className={`flex min-h-12 w-full items-center gap-2 rounded-2xl bg-card px-4 text-left font-bold shadow-sm ${TOQUE}`}>
        <ArrowLeft className="h-5 w-5 text-primary" aria-hidden="true" />{t('volverInicio')}</button>}

      <div hidden={abierta !== null}>
      <motion.section key={`cuenta-${elegido}`} {...entrar(0)} id="cuenta" aria-label={t('miCuenta')} className={`scroll-mt-24 rounded-3xl p-5 shadow-sm ${estado.al_dia ? 'bg-emerald-50 dark:bg-emerald-950' : 'bg-amber-50 dark:bg-amber-950'}`}>
        <p className="text-sm font-semibold text-muted-foreground">{estado.titulo}</p>
        <p className={`mt-1 text-4xl font-bold tabular-nums ${estado.al_dia ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-200'}`}>
          {estado.al_dia && Number(lugar.cuenta.saldo) === 0 ? <motion.span className="inline-block" {...(reducir ? {} : { initial: { scale: 0, rotate: -30 }, animate: { scale: 1, rotate: 0 }, transition: { type: 'spring', stiffness: 260, damping: 12, delay: 0.2 } })}>✅</motion.span>
            : <Contador valor={Math.abs(Number(lugar.cuenta.saldo))} formato={(n) => dinero(n.toFixed(2), lugar.moneda)} />}</p>
        {idioma === 'es' && lugar.cuenta.texto && <p className="mt-2 whitespace-pre-line text-sm">{lugar.cuenta.texto.split('\n').slice(1).join('\n')}</p>}
        {lugar.cuenta.plan && <div className="mt-3 rounded-2xl bg-white/70 p-3 text-sm dark:bg-black/20">
          <p className="font-semibold">{t('planCuotas', { c: lugar.cuenta.plan.cuotas, i: dinero(lugar.cuenta.plan.importe_cuota, lugar.moneda) })}</p>
          <div className="mt-2 flex gap-1" aria-hidden="true">{Array.from({ length: lugar.cuenta.plan.cuotas }, (_, i) =>
            <span key={i} className={`h-2 flex-1 rounded-full ${i < lugar.cuenta.plan!.cuotas_pagadas ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`} />)}</div>
          <p className="mt-1">{t('pagas', { n: lugar.cuenta.plan.cuotas_pagadas })}{lugar.cuenta.plan.proxima ? t('proximaVence', { f: fecha(lugar.cuenta.plan.proxima.vence) }) : ''}</p></div>}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {lugar.cuenta.como_pagar && <button type="button" onClick={() => setPagar((v) => !v)} aria-expanded={pagar}
            className={`flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3 font-bold text-white hover:bg-emerald-800 ${TOQUE}`}>
            <Wallet className="h-5 w-5" aria-hidden="true" />{t('comoPagar')}<ChevronDown className={`h-4 w-4 transition-transform duration-300 motion-reduce:transition-none ${pagar ? 'rotate-180' : ''}`} aria-hidden="true" /></button>}
          <a href={`/cuentas/${lugar.cuentas_claras}`} className={`flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 font-bold text-white hover:bg-indigo-700 ${TOQUE}`}>
            <ReceiptText className="h-5 w-5" aria-hidden="true" />{t('enQueSeGasto')}</a>
        </div>
        <AnimatePresence initial={false}>{pagar && lugar.cuenta.como_pagar && <motion.div key="pagar" className="overflow-hidden"
          initial={reducir ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reducir ? undefined : { height: 0, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}>
          <p className="mt-3 whitespace-pre-line rounded-2xl bg-white/80 p-4 text-sm dark:bg-black/30">{lugar.cuenta.como_pagar}</p></motion.div>}</AnimatePresence>
        {idioma === 'es' && lugar.cuenta.explicada && <details className="mt-3 text-sm"><summary className="cursor-pointer py-3 font-semibold">Tu {voc.expensa} explicada</summary>
          <p className="mt-2 whitespace-pre-line">{lugar.cuenta.explicada}</p></details>}
      </motion.section>
      </div>

      {aviso && <p role="status" className="rounded-2xl bg-emerald-700 p-3 text-center text-sm font-semibold text-white">{aviso}</p>}

      <div hidden={abierta !== null}><nav aria-label={t('atajos')} className="grid grid-cols-4 gap-2 sm:gap-3">{atajos.map(([ancla, texto, Icono, color, n], i) =>
        <motion.a key={ancla} href={`#${ancla}`} {...entrar(i + 1)} {...(reducir ? {} : { whileHover: { y: -3 }, whileTap: { scale: 0.92 } })}
          className="relative flex flex-col items-center gap-1.5 rounded-2xl bg-card px-1 py-3 text-center text-xs font-semibold leading-tight shadow-sm transition-shadow hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm">
          <span className={`flex h-11 w-11 items-center justify-center rounded-2xl text-white ${color}`}><Icono className="h-6 w-6" aria-hidden="true" /></span>{texto}
          {n ? <motion.span className="absolute right-2 top-2 rounded-full bg-rose-600 px-1.5 text-xs font-bold text-white"
            {...(reducir ? {} : { initial: { scale: 0 }, animate: { scale: 1 }, transition: { type: 'spring', stiffness: 400, damping: 15, delay: 0.3 + 0.04 * i } })}>{n}</motion.span> : null}</motion.a>)}</nav></div>

      <div hidden={!seVe('paquetes')}>
      {!!lugar.paquetes?.length && <motion.section {...entrar(2)} id="paquetes" aria-labelledby="paquetes-t" className="rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 p-5 text-white shadow-sm">
        <h2 id="paquetes-t" className="flex items-center gap-2 text-lg font-bold"><Package className="h-6 w-6" aria-hidden="true" />{t('paquetes')}</h2>
        <ul className="mt-3 space-y-2">{lugar.paquetes.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white/20 p-3">
          <span className="min-w-0"><span className="block font-semibold">{p.descripcion}</span><span className="text-xs text-white/90">{t('codigoRetiro')}</span></span>
          <span className="shrink-0 rounded-2xl bg-white px-4 py-2 font-mono text-3xl font-black tracking-[0.3em] text-orange-600 shadow" aria-label={p.codigo.split('').join(' ')}>{p.codigo}</span></li>)}</ul>
      </motion.section>}
      </div>

      <div hidden={!seVe('puntos')}>
      {lugar.participacion && <MisPuntos p={lugar.participacion} reducir={reducir} />}
      </div>

      <div hidden={!seVe('votaciones')}>
      <Seccion id="votaciones" titulo={t('votaDesdeAca')} Icono={Vote} color="bg-pink-500">
        {!lugar.votaciones.length ? <p className="text-sm text-muted-foreground">{t('sinVotaciones')}</p>
          : <ul className="space-y-4">{lugar.votaciones.map((v) => <li key={v.id} className="rounded-2xl bg-pink-50 p-4 dark:bg-pink-950/30">
            <p className="font-semibold">{v.pregunta}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">{v.opciones.map((texto, i) => {
              const mia = v.mi_voto === i;
              return <button key={i} type="button" disabled={votando === v.id} aria-pressed={mia} onClick={() => votar(lugar, v.id, i)}
                className={`flex items-center justify-center gap-2 rounded-2xl px-4 py-3 font-bold transition disabled:opacity-60 ${mia ? `${COLOR_OPCION[i % COLOR_OPCION.length]} text-white ring-4 ring-offset-2 ring-pink-300` : 'bg-white text-slate-800 shadow-sm hover:shadow-md dark:bg-slate-800 dark:text-slate-100'}`}>
                {mia && <CheckCircle2 className="h-5 w-5" aria-hidden="true" />}{texto}</button>;
            })}</div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{v.mi_voto == null ? t('noVotaste') : t('yaVotaste')}
              {v.participacion_pct ? t('participo', { p: Number(v.participacion_pct).toLocaleString('es-AR') }) : ''}</p></li>)}</ul>}
      </Seccion>
      </div>

      <div hidden={!seVe('actividades')}>
      <Actividades key={`a-${lugar.comunidad_id}-${lugar.unidad_id}`} token={token} comunidadId={lugar.comunidad_id} actividades={lugar.actividades ?? []}
        moneda={lugar.moneda} opciones={OPCIONES} idioma={idioma} onCambio={(lista) => cambiarLugar({ ...lugar, actividades: lista })}
        onFestejo={(texto) => setFestejo({ clave: Date.now(), texto })} />
      </div>

      <div hidden={!seVe('beneficios')}>
      <Beneficios<Lugar> key={`b-${lugar.comunidad_id}-${lugar.unidad_id}`} token={token} comunidadId={lugar.comunidad_id} beneficios={lugar.beneficios ?? []}
        canjes={lugar.canjes ?? []} disponibles={lugar.participacion?.disponibles ?? lugar.participacion?.total ?? 0} opciones={OPCIONES} idioma={idioma}
        onLugar={cambiarLugar} onFestejo={(texto) => setFestejo({ clave: Date.now(), texto })} />
      </div>

      <div hidden={!seVe('propuestas')}>
      <Propuestas key={`p-${lugar.comunidad_id}-${lugar.unidad_id}`} token={token} comunidadId={lugar.comunidad_id} propuestas={lugar.propuestas ?? []}
        opciones={OPCIONES} idioma={idioma} onCambio={(lista) => cambiarLugar({ ...lugar, propuestas: lista })}
        onFestejo={(texto) => setFestejo({ clave: Date.now(), texto })} />
      </div>

      <div hidden={!seVe('agenda')}>
      <Seccion id="agenda" titulo={t('agenda')} Icono={CalendarPlus} color="bg-sky-600">
        {!lugar.eventos?.length ? <p className="text-sm text-muted-foreground">{t('sinAgenda')}</p>
          : <ul className="space-y-2">{lugar.eventos.map((e) => { const d = new Date(`${e.fecha}T12:00:00`); return <li key={e.id} className="flex items-center gap-3 rounded-2xl bg-sky-50 p-3 dark:bg-sky-950/30">
            <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-sky-700 text-white shadow-sm">
              <span className="text-xl font-black leading-none">{d.getDate()}</span><span className="text-[10px] uppercase">{d.toLocaleDateString(idioma === 'en' ? 'en-US' : idioma === 'pt' ? 'pt-BR' : 'es-AR', { month: 'short' }).replace('.', '')}</span></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold">{e.emoji} {e.titulo}</span>
              <span className="text-xs text-muted-foreground">{e.hora} h{e.lugar ? ` · ${e.lugar}` : ''}</span></span>
            <a href={`data:text/calendar;charset=utf-8,${encodeURIComponent(icsEvento(e))}`} download={`${e.titulo}.ics`}
              className="shrink-0 rounded-xl bg-white px-3 py-2 text-xs font-bold text-sky-700 shadow-sm dark:bg-slate-800 dark:text-sky-300">{t('guardarEvento')}</a></li>; })}</ul>}
        {lugar.calendario && <a href={lugar.calendario.replace(/^https?:/, 'webcal:')}
          className="mt-3 flex items-center justify-center gap-2 rounded-2xl bg-sky-700 px-4 py-3 text-sm font-bold text-white hover:bg-sky-800">
          <CalendarPlus className="h-5 w-5" aria-hidden="true" />{t('suscribirme')}</a>}
      </Seccion>
      </div>

      <div hidden={!seVe('obras')}>
      {!!lugar.obras?.length && <Seccion id="obras" titulo={t('obras')} Icono={HardHat} color="bg-yellow-500">
        <ul className="space-y-4">{lugar.obras.map((o) => <li key={o.id} className="rounded-2xl bg-yellow-50 p-4 dark:bg-yellow-950/30">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold">{o.titulo}</p>
            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold text-white ${COLOR_ESTADO[o.estado] ?? 'bg-slate-500'}`}>{o.estado_texto}</span>
          </div>
          {o.descripcion && <p className="mt-1 text-sm">{o.descripcion}</p>}
          <ComparadorPresupuestos presupuestos={o.presupuestos ?? []} moneda={lugar.moneda} idioma={idioma} />
          <div className="mt-3 flex items-center gap-3">
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-white dark:bg-black/30" role="progressbar" aria-valuenow={o.avance} aria-valuemin={0} aria-valuemax={100} aria-label={t('avanceDe', { n: o.titulo })}>
              <motion.div className={`h-full rounded-full ${COLOR_ESTADO[o.estado] ?? 'bg-slate-500'}`} initial={reducir ? false : { width: 0 }} animate={{ width: `${o.avance}%` }} transition={{ duration: 0.8 }} /></div>
            <span className="text-sm font-bold tabular-nums">{o.avance} %</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{[o.proveedor, o.presupuesto ? t('presupuesto', { m: dinero(o.presupuesto, lugar.moneda) }) : null,
            o.decidida_en ? t('seVoto', { p: o.decidida_en }) : null, o.terminada_en ? t('terminadaEl', { f: fecha(o.terminada_en) })
              : o.fin_estimado ? t('finEstimado', { f: fecha(o.fin_estimado) }) : null].filter(Boolean).join(' · ')}</p>
          {o.fotos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{o.fotos.map((f) => <button key={f.n} type="button"
            onClick={() => void abrirFoto(() => apiFetch<{ url: string }>(`/api/v1/comunidades/vecino/${encodeURIComponent(token)}/obras/${lugar.comunidad_id}/${o.id}/fotos/${f.n}`, OPCIONES))}
            className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold shadow-sm dark:bg-slate-800">
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />{t('foto', { m: f.momento_texto.toLowerCase() })}</button>)}</div>}
          {o.novedades.length > 0 && <ol className="mt-3 space-y-2 border-l-2 border-yellow-400 pl-3 text-sm">{o.novedades.slice(0, 4).map((n, i) =>
            <li key={i}><span className="text-xs text-muted-foreground">{fecha(n.fecha)} · {n.avance} %</span><span className="block">{n.texto}</span></li>)}</ol>}
        </li>)}</ul>
      </Seccion>}
      </div>

      <div hidden={!seVe('mercado')}>
      <MercadoVecinal idioma={idioma} key={`${lugar.comunidad_id}-${lugar.unidad_id}`} token={token} comunidadId={lugar.comunidad_id} moneda={lugar.moneda} opciones={OPCIONES} />
      </div>

      <div hidden={!seVe('oficios')}>
      <OficiosConfianza idioma={idioma} key={`o-${lugar.comunidad_id}-${lugar.unidad_id}`} token={token} comunidadId={lugar.comunidad_id} opciones={OPCIONES} />
      </div>

      <div ref={avisosRef} hidden={!seVe('avisos')}><Seccion id="avisos" titulo={t('avisos')} Icono={Megaphone} color="bg-sky-500">
        {!lugar.avisos.length ? <p className="text-sm text-muted-foreground">{t('sinAvisos')}</p>
          : <ul className="space-y-3">{lugar.avisos.map((a) => <li key={a.id} className="rounded-2xl border-l-4 border-sky-500 bg-sky-50 p-3 dark:bg-sky-950/30">
            <p className="flex items-start justify-between gap-2 font-semibold">{a.titulo}{!a.leido && <span className="shrink-0 rounded-full bg-sky-700 px-2 py-0.5 text-xs text-white">{t('nuevo')}</span>}</p>
            <p className="mt-1 whitespace-pre-line text-sm">{a.cuerpo}</p>
            {a.publicado_en && <p className="mt-1 text-xs text-muted-foreground">{fecha(a.publicado_en)}</p>}</li>)}</ul>}
      </Seccion></div>

      <div hidden={!seVe('mi-unidad')}>
      <MiUnidad key={`u-${lugar.comunidad_id}-${lugar.unidad_id}`} token={token} comunidadId={lugar.comunidad_id} registros={lugar.registros ?? []}
        opciones={OPCIONES} idioma={idioma} onCambio={(lista) => cambiarLugar({ ...lugar, registros: lista })} />
      </div>

      <div hidden={!seVe('mis-visitas')}>
      <MisVisitas key={`v-${lugar.comunidad_id}-${lugar.unidad_id}`} token={token} comunidadId={lugar.comunidad_id} comunidad={lugar.comunidad}
        visitas={lugar.visitas ?? []} opciones={OPCIONES} idioma={idioma} onCambio={(lista) => cambiarLugar({ ...lugar, visitas: lista })} />
      </div>

      <div hidden={!seVe('documentos')}>
      <Seccion id="documentos" titulo={t('documentos')} Icono={FolderOpen} color="bg-slate-600">
        {!lugar.documentos?.length ? <p className="text-sm text-muted-foreground">{t('sinDocumentos')}</p>
          : <ul className="grid gap-2 sm:grid-cols-2">{lugar.documentos.map((d) => <li key={d.id}>
            <button type="button" onClick={() => void abrirFoto(() => apiFetch<{ url: string }>(`/api/v1/comunidades/vecino/${encodeURIComponent(token)}/documentos/${lugar.comunidad_id}/${d.id}`, OPCIONES))}
              className="flex w-full items-center gap-3 rounded-2xl bg-muted/60 p-3 text-left hover:bg-muted">
              <span className="text-2xl" aria-hidden="true">{d.emoji}</span>
              <span className="min-w-0"><span className="block truncate font-semibold">{d.titulo}</span>
                <span className="text-xs text-muted-foreground">{d.categoria_texto} · {d.tipo === 'pdf' ? 'PDF' : 'IMG'} · {d.tamano_kb} KB</span></span></button></li>)}</ul>}
      </Seccion>
      </div>

      <div hidden={!seVe('reclamos')}>
      <Seccion id="reclamos" titulo={t('misReclamos')} Icono={Wrench} color="bg-amber-600">
        {!lugar.reclamos.length ? <p className="text-sm text-muted-foreground">{t('sinReclamos')}</p>
          : <ul className="space-y-2">{lugar.reclamos.map((r) => <li key={r.numero} className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 p-3">
            <span className="min-w-0"><span className="block truncate font-semibold">{r.asunto}</span><span className="text-xs text-muted-foreground">{t('numero', { n: r.numero })}{r.fecha ? ` · ${fecha(r.fecha)}` : ''}</span></span>
            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${r.abierto ? 'bg-orange-700 text-white' : 'bg-emerald-700 text-white'}`}>
              {r.abierto ? (idioma === 'es' ? (r.estado || t('enCurso')) : t('enCurso')) : <><CheckCircle2 className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />{t('resuelto')}</>}</span></li>)}</ul>}
      </Seccion>
      </div>

      <div hidden={!seVe('reservas')}>
      <Seccion id="reservas" titulo={t('misReservas')} Icono={CalendarDays} color="bg-violet-500">
        {!lugar.reservas.length ? <p className="text-sm text-muted-foreground">{t('sinReservas')}</p>
          : <ul className="space-y-2">{lugar.reservas.map((r, i) => <li key={i} className="rounded-2xl bg-violet-50 p-3 text-sm dark:bg-violet-950/30"><b>{r.espacio}</b> · {fecha(r.fecha)} · {r.turno}</li>)}</ul>}
      </Seccion>
      </div>



      <div hidden={!seVe('telefonos')}>
      <Seccion id="telefonos" titulo={t('telefonosUtiles')} Icono={Phone} color="bg-teal-500">
        <ul className="grid gap-2 sm:grid-cols-2">{lugar.telefonos.map((t) => <li key={`${t.nombre}-${t.telefono}`}><a href={`tel:${t.telefono.replace(/[^\d+]/g, '')}`} className="flex items-center justify-between rounded-2xl bg-teal-50 p-3 text-sm hover:bg-teal-100 dark:bg-teal-950/30">
            <span className="font-semibold">{t.nombre}</span><span className="tabular-nums text-teal-700 dark:text-teal-300">{t.telefono}</span></a></li>)}</ul>
      </Seccion>
      </div>

      <p className="px-2 text-center text-xs text-slate-600 dark:text-slate-300">{t('enlacePersonal')}</p>
      <PieVecino privacidad={t('privacidad')} hechoCon={t('hechoCon')} />
    </div>
  </ContenidoPrincipal></IdiomaContext.Provider>;
}
