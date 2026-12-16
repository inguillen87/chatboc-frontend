import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Building2, CalendarDays, CheckCircle2, ChevronDown, Megaphone, Phone, ReceiptText, Trees, Trophy, Vote, Wallet, Wrench } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { CHATBOC_AGENT_AVATAR } from '@/utils/brandAssets';
import { dinero } from '@/pages/admin/comunidades/ComunidadExpensas';
import { vocabularioDe } from '@/pages/admin/comunidades/vocabulario';

export interface Lugar {
  comunidad_id: number; unidad_id: number; comunidad: string; tipo: string; moneda: string; unidad: string; rol: string;
  cuenta: { saldo: string; texto: string | null; explicada: string | null; como_pagar: string | null;
    plan: { cuotas: number; importe_cuota: string; cuotas_pagadas: number; atrasado: boolean; proxima: { numero: number; vence: string } | null } | null };
  cuentas_claras: string;
  avisos: { id: number; titulo: string; cuerpo: string; publicado_en: string | null }[];
  reclamos: { asunto: string; numero: string; abierto: boolean; estado: string | null; fecha: string | null }[];
  reservas: { espacio: string; fecha: string; turno: string }[];
  votaciones: { pregunta: string; participacion_pct: string | null }[];
  telefonos: { nombre: string; telefono: string }[];
}
interface Portal { nombre: string; administracion: string | null; lugares: Lugar[] }

const OPCIONES = { skipAuth: true, omitCredentials: true, omitTenant: true, isWidgetRequest: false, omitEntityToken: true,
  omitChatSessionId: true, cache: 'no-store' as const };
const TIPOS: Record<string, { Icono: typeof Building2; color: string; fondo: string }> = {
  consorcio: { Icono: Building2, color: 'bg-sky-500', fondo: 'from-sky-500 to-indigo-600' },
  barrio_cerrado: { Icono: Trees, color: 'bg-emerald-500', fondo: 'from-emerald-500 to-teal-600' },
  club: { Icono: Trophy, color: 'bg-violet-500', fondo: 'from-violet-500 to-fuchsia-600' },
};
const fecha = (iso: string | null) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '');

/** How a balance reads at a glance: green when up to date, amber when there is something to pay. */
export const estadoCuenta = (saldo: string) => {
  const n = Number(saldo);
  return n <= 0 ? { al_dia: true, titulo: n < 0 ? 'Tenés saldo a favor' : 'Estás al día' } : { al_dia: false, titulo: 'Para pagar' };
};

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
  const reducir = useReducedMotion();
  const [portal, setPortal] = useState<Portal | null>(null);
  const [fallo, setFallo] = useState<'vencido' | 'otro' | null>(null);
  const [elegido, setElegido] = useState(0);
  const [pagar, setPagar] = useState(false);

  useEffect(() => {
    apiFetch<{ portal: Portal }>(`/api/v1/comunidades/vecino/${encodeURIComponent(token)}`, OPCIONES)
      .then((data) => setPortal(data.portal))
      .catch((error: { status?: number }) => setFallo(error?.status === 410 ? 'vencido' : 'otro'));
  }, [token]);

  if (fallo) return <main className="mx-auto max-w-md px-6 py-16 text-center">
    <img src={CHATBOC_AGENT_AVATAR} alt="" className="mx-auto h-32 w-32" />
    <h1 className="mt-4 text-xl font-bold">{fallo === 'vencido' ? 'Este enlace ya venció' : 'No pudimos abrir tu portal'}</h1>
    <p className="mt-2 text-muted-foreground">Escribile «mi portal» al WhatsApp de tu administración y te llega uno nuevo al instante.</p></main>;
  if (!portal) return <main className="mx-auto max-w-md px-6 py-16 text-center text-muted-foreground">Abriendo tu portal…</main>;

  const lugar = portal.lugares[Math.min(elegido, portal.lugares.length - 1)];
  const voc = vocabularioDe(lugar.tipo);
  const tipo = TIPOS[lugar.tipo] ?? TIPOS.consorcio;
  const estado = estadoCuenta(lugar.cuenta.saldo);
  const abiertos = lugar.reclamos.filter((r) => r.abierto).length;
  const entrar = (i: number) => reducir ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 * i, duration: 0.3 } };
  const atajos: [string, string, typeof Building2, string, string | number | null][] = [
    ['cuenta', `Mis ${voc.expensas}`, Wallet, 'bg-emerald-500', null],
    ['avisos', 'Avisos', Megaphone, 'bg-sky-500', lugar.avisos.length || null],
    ['reclamos', 'Mis reclamos', Wrench, 'bg-orange-500', abiertos || null],
    ['reservas', 'Reservas', CalendarDays, 'bg-violet-500', lugar.reservas.length || null],
    ['votaciones', 'Votaciones', Vote, 'bg-pink-500', lugar.votaciones.length || null],
    ['telefonos', 'Teléfonos', Phone, 'bg-teal-500', null],
  ];

  return <main className="min-h-screen bg-gradient-to-b from-slate-100 to-background pb-16 dark:from-slate-900">
    <header className={`bg-gradient-to-br ${tipo.fondo} px-5 pb-16 pt-8 text-white`}>
      <div className="mx-auto flex max-w-2xl items-center gap-4">
        <motion.img src={CHATBOC_AGENT_AVATAR} alt="" className="h-20 w-20 shrink-0 drop-shadow-xl"
          {...(reducir ? {} : { initial: { y: 30, opacity: 0, rotate: -8 }, animate: { y: 0, opacity: 1, rotate: 0 }, transition: { type: 'spring', stiffness: 160, damping: 12 } })} />
        <div className="min-w-0">
          <p className="text-sm text-white/85">{portal.administracion ?? 'Tu administración'}</p>
          <h1 className="text-2xl font-bold sm:text-3xl">Hola, {portal.nombre} 👋</h1>
          <p className="text-sm text-white/90">{lugar.comunidad} · {voc.Unidad} {lugar.unidad}</p>
        </div>
      </div>
    </header>

    <div className="mx-auto -mt-10 max-w-2xl space-y-4 px-4">
      {portal.lugares.length > 1 && <nav aria-label="Mis lugares" className="flex gap-2 overflow-x-auto rounded-2xl bg-card p-2 shadow-sm">
        {portal.lugares.map((l, i) => {
          const t = TIPOS[l.tipo] ?? TIPOS.consorcio;
          return <button key={`${l.comunidad_id}-${l.unidad_id}`} type="button" aria-pressed={i === elegido} onClick={() => { setElegido(i); setPagar(false); }}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${i === elegido ? `${t.color} text-white` : 'bg-muted'}`}>
            <t.Icono className="h-4 w-4" aria-hidden="true" /><span>{l.comunidad}<span className="block text-xs font-normal opacity-80">{vocabularioDe(l.tipo).Unidad} {l.unidad}</span></span></button>;
        })}</nav>}

      <motion.section {...entrar(0)} id="cuenta" aria-label={`Mis ${voc.expensas}`} className={`scroll-mt-24 rounded-3xl p-5 shadow-sm ${estado.al_dia ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-amber-50 dark:bg-amber-950/40'}`}>
        <p className="text-sm font-semibold text-muted-foreground">{estado.titulo}</p>
        <p className={`mt-1 text-4xl font-bold tabular-nums ${estado.al_dia ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-200'}`}>
          {estado.al_dia && Number(lugar.cuenta.saldo) === 0 ? '✅' : dinero(String(Math.abs(Number(lugar.cuenta.saldo))), lugar.moneda)}</p>
        {lugar.cuenta.texto && <p className="mt-2 whitespace-pre-line text-sm">{lugar.cuenta.texto.split('\n').slice(1).join('\n')}</p>}
        {lugar.cuenta.plan && <div className="mt-3 rounded-2xl bg-white/70 p-3 text-sm dark:bg-black/20">
          <p className="font-semibold">Plan de {lugar.cuenta.plan.cuotas} cuotas de {dinero(lugar.cuenta.plan.importe_cuota, lugar.moneda)}</p>
          <div className="mt-2 flex gap-1" aria-hidden="true">{Array.from({ length: lugar.cuenta.plan.cuotas }, (_, i) =>
            <span key={i} className={`h-2 flex-1 rounded-full ${i < lugar.cuenta.plan!.cuotas_pagadas ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`} />)}</div>
          <p className="mt-1">{lugar.cuenta.plan.cuotas_pagadas} pagas{lugar.cuenta.plan.proxima ? ` · la próxima vence el ${fecha(lugar.cuenta.plan.proxima.vence)}` : ''}</p></div>}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {lugar.cuenta.como_pagar && <button type="button" onClick={() => setPagar((v) => !v)} aria-expanded={pagar}
            className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 font-bold text-white hover:bg-emerald-700">
            <Wallet className="h-5 w-5" aria-hidden="true" />Cómo pagar<ChevronDown className={`h-4 w-4 transition ${pagar ? 'rotate-180' : ''}`} aria-hidden="true" /></button>}
          <a href={`/cuentas/${lugar.cuentas_claras}`} className="flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 font-bold text-white hover:bg-indigo-700">
            <ReceiptText className="h-5 w-5" aria-hidden="true" />¿En qué se gastó?</a>
        </div>
        {pagar && lugar.cuenta.como_pagar && <p className="mt-3 whitespace-pre-line rounded-2xl bg-white/80 p-4 text-sm dark:bg-black/30">{lugar.cuenta.como_pagar}</p>}
        {lugar.cuenta.explicada && <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold">Tu {voc.expensa} explicada</summary>
          <p className="mt-2 whitespace-pre-line">{lugar.cuenta.explicada}</p></details>}
      </motion.section>

      <nav aria-label="Atajos" className="grid grid-cols-3 gap-3">{atajos.map(([ancla, texto, Icono, color, n], i) =>
        <motion.a key={ancla} href={`#${ancla}`} {...entrar(i + 1)} className="relative flex flex-col items-center gap-2 rounded-2xl bg-card p-3 text-center text-sm font-semibold shadow-sm hover:shadow-md">
          <span className={`flex h-12 w-12 items-center justify-center rounded-2xl text-white ${color}`}><Icono className="h-6 w-6" aria-hidden="true" /></span>{texto}
          {n ? <span className="absolute right-2 top-2 rounded-full bg-rose-500 px-1.5 text-xs font-bold text-white">{n}</span> : null}</motion.a>)}</nav>

      <Seccion id="avisos" titulo="Avisos" Icono={Megaphone} color="bg-sky-500">
        {!lugar.avisos.length ? <p className="text-sm text-muted-foreground">No hay avisos vigentes.</p>
          : <ul className="space-y-3">{lugar.avisos.map((a) => <li key={a.id} className="rounded-2xl border-l-4 border-sky-500 bg-sky-50 p-3 dark:bg-sky-950/30">
            <p className="font-semibold">{a.titulo}</p><p className="mt-1 whitespace-pre-line text-sm">{a.cuerpo}</p>
            {a.publicado_en && <p className="mt-1 text-xs text-muted-foreground">{fecha(a.publicado_en)}</p>}</li>)}</ul>}
      </Seccion>

      <Seccion id="reclamos" titulo="Mis reclamos" Icono={Wrench} color="bg-orange-500">
        {!lugar.reclamos.length ? <p className="text-sm text-muted-foreground">No hiciste reclamos. Si algo no anda, escribilo al WhatsApp de la administración con una foto.</p>
          : <ul className="space-y-2">{lugar.reclamos.map((r) => <li key={r.numero} className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 p-3">
            <span className="min-w-0"><span className="block truncate font-semibold">{r.asunto}</span><span className="text-xs text-muted-foreground">N.º {r.numero}{r.fecha ? ` · ${fecha(r.fecha)}` : ''}</span></span>
            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${r.abierto ? 'bg-orange-500 text-white' : 'bg-emerald-500 text-white'}`}>
              {r.abierto ? (r.estado || 'En curso') : <><CheckCircle2 className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Resuelto</>}</span></li>)}</ul>}
      </Seccion>

      <Seccion id="reservas" titulo="Mis reservas" Icono={CalendarDays} color="bg-violet-500">
        {!lugar.reservas.length ? <p className="text-sm text-muted-foreground">No tenés reservas. Pedí «reservar» por WhatsApp y elegís día y turno.</p>
          : <ul className="space-y-2">{lugar.reservas.map((r, i) => <li key={i} className="rounded-2xl bg-violet-50 p-3 text-sm dark:bg-violet-950/30"><b>{r.espacio}</b> · {fecha(r.fecha)} · {r.turno}</li>)}</ul>}
      </Seccion>

      <Seccion id="votaciones" titulo="Votaciones abiertas" Icono={Vote} color="bg-pink-500">
        {!lugar.votaciones.length ? <p className="text-sm text-muted-foreground">No hay votaciones abiertas ahora.</p>
          : <ul className="space-y-2">{lugar.votaciones.map((v, i) => <li key={i} className="rounded-2xl bg-pink-50 p-3 text-sm dark:bg-pink-950/30">
            <p className="font-semibold">{v.pregunta}</p>
            {v.participacion_pct && <p className="text-xs text-muted-foreground">Ya votó el {Number(v.participacion_pct).toLocaleString('es-AR')} %. Votá por WhatsApp escribiendo «votar».</p>}</li>)}</ul>}
      </Seccion>

      <Seccion id="telefonos" titulo="Teléfonos útiles" Icono={Phone} color="bg-teal-500">
        <ul className="grid gap-2 sm:grid-cols-2">{lugar.telefonos.map((t) => <li key={`${t.nombre}-${t.telefono}`}><a href={`tel:${t.telefono.replace(/[^\d+]/g, '')}`} className="flex items-center justify-between rounded-2xl bg-teal-50 p-3 text-sm hover:bg-teal-100 dark:bg-teal-950/30">
            <span className="font-semibold">{t.nombre}</span><span className="tabular-nums text-teal-700 dark:text-teal-300">{t.telefono}</span></a></li>)}</ul>
      </Seccion>

      <p className="px-2 text-center text-xs text-muted-foreground">Este enlace es personal. Dura dos semanas: pedí uno nuevo escribiendo «mi portal» por WhatsApp.</p>
    </div>
  </main>;
}
