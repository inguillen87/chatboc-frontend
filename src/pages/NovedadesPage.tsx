import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { CalendarDays, HardHat, HeartHandshake, Megaphone, ReceiptText, Store, Vote, Wallet } from 'lucide-react';
import PieVecino, { useTituloDeComunidad } from '@/pages/vecino/PieVecino';
import { apiFetch } from '@/utils/api';
import { CHATBOC_AGENT_AVATAR } from '@/utils/brandAssets';
import { dinero, explicar, periodoTexto, RUBROS, type Comparacion } from '@/pages/admin/comunidades/ComunidadExpensas';
import { COLOR_ESTADO } from '@/pages/admin/comunidades/ObrasComunidad';

import ContenidoPrincipal from '@/components/layout/ContenidoPrincipal';
interface Novedades {
  comunidad: string; tipo: string; moneda: string; hoy: string;
  gastos: { periodo: string; total: string; comparacion: Comparacion | null; rubros: { rubro: string; importe: string }[]; gastos: number;
    con_comprobante: number; mayor: { concepto: string; importe: string; proveedor: string | null } | null } | null;
  cobranza: { emitido: string; cobrado: string; a_cobrar: string; cobranza_pct: string | null };
  obras: { titulo: string; estado: string; estado_texto: string; avance: number; fin_estimado: string | null; terminada_en: string | null }[];
  agenda: { titulo: string; emoji: string; fecha: string; hora: string; lugar: string | null; tipo_texto: string }[];
  votaciones: { pregunta: string; ganadora: string | null; valida: boolean | null; participacion_pct: string }[];
  avisos: { titulo: string; fecha: string | null }[];
  participacion_pct: number; mercado: number; oficios: number;
}

const OPCIONES = { skipAuth: true, omitCredentials: true, omitTenant: true, isWidgetRequest: false, omitEntityToken: true,
  omitChatSessionId: true, cache: 'no-store' as const };
const COLORES = ['bg-sky-500', 'bg-emerald-500', 'bg-amber-500', 'bg-pink-500'];
const dia = (iso: string) => new Date(`${iso}T12:00:00`);

/** Share of the month's spending of one item, for the bars (never below a visible sliver). */
export const proporcion = (importe: string, total: string) => {
  const t = Number(total);
  return t > 0 ? Math.max(3, Math.round((Number(importe) * 100) / t)) : 0;
};

function Tarjeta({ titulo, Icono, color, children, i }: { titulo: string; Icono: typeof Wallet; color: string; children: React.ReactNode; i: number }) {
  const quieto = useMovimientoReducido();
  return <motion.section initial={quieto ? false : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }}
    transition={{ duration: 0.4, delay: 0.05 * i }} className="rounded-3xl bg-card p-5 shadow-sm">
    <h2 className="flex items-center gap-2 text-lg font-bold"><span className={`flex h-9 w-9 items-center justify-center rounded-xl text-white ${color}`}>
      <Icono className="h-5 w-5" aria-hidden="true" /></span>{titulo}</h2>
    <div className="mt-3">{children}</div>
  </motion.section>;
}

/** «Novedades de la comunidad»: the month at a glance, for the building's WhatsApp group. */
export default function NovedadesPage() {
  const { token = '' } = useParams();
  const quieto = useMovimientoReducido();
  const [datos, setDatos] = useState<Novedades | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    apiFetch<{ novedades: Novedades }>(`/api/v1/comunidades/novedades/${encodeURIComponent(token)}`, OPCIONES)
      .then((d) => setDatos(d.novedades)).catch(() => setFallo(true));
  }, [token]);

  useTituloDeComunidad(datos?.comunidad, 'Novedades');
  if (fallo) return <ContenidoPrincipal className="mx-auto max-w-md px-6 py-16 text-center"><img src={CHATBOC_AGENT_AVATAR} alt="" className="mx-auto h-28 w-28" />
    <h1 className="mt-4 text-xl font-bold">No encontramos estas novedades</h1><p className="mt-2 text-muted-foreground">Pedile el enlace a tu administración.</p></ContenidoPrincipal>;
  if (!datos) return <ContenidoPrincipal className="mx-auto max-w-md px-6 py-16 text-center text-muted-foreground">Cargando las novedades…</ContenidoPrincipal>;

  const g = datos.gastos;
  const pct = Number(datos.cobranza.cobranza_pct ?? 0);
  let i = 0;
  return <ContenidoPrincipal className="min-h-screen bg-gradient-to-b from-slate-100 to-background pb-16 dark:from-slate-900">
    <header className="bg-gradient-to-br from-indigo-700 via-sky-700 to-emerald-700 px-5 pb-20 pt-10 text-white">
      <div className="mx-auto flex max-w-2xl items-center gap-3 sm:gap-4">
        <motion.img src={CHATBOC_AGENT_AVATAR} alt="" className="h-14 w-14 shrink-0 drop-shadow-xl sm:h-20 sm:w-20"
          {...(quieto ? {} : { initial: { scale: 0.5, rotate: -15, opacity: 0 }, animate: { scale: 1, rotate: 0, opacity: 1 }, transition: { type: 'spring', stiffness: 170, damping: 12 } })} />
        <div><p className="text-sm">Novedades de la comunidad</p>
          <h1 className="text-2xl font-black leading-tight sm:text-3xl">{datos.comunidad}</h1>
          {g && <p className="text-white/90">{periodoTexto(g.periodo)}</p>}</div>
      </div>
    </header>
    <div className="mx-auto -mt-12 max-w-2xl space-y-4 px-4">
      <div className="grid grid-cols-3 gap-3">{[
        [`${datos.participacion_pct} %`, 'participa', HeartHandshake, 'text-pink-500'],
        [String(datos.mercado), 'en el mercado', Store, 'text-teal-600 dark:text-teal-300'],
        [String(datos.oficios), 'oficios de confianza', HardHat, 'text-indigo-500'],
      ].map(([valor, texto, Icono, color], n) => { const I = Icono as typeof Wallet; return <motion.div key={String(texto)}
        initial={quieto ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + 0.07 * n }}
        className="rounded-2xl bg-card p-3 text-center shadow-sm"><I className={`mx-auto h-6 w-6 ${color as string}`} aria-hidden="true" />
        <p className="mt-1 text-2xl font-black tabular-nums">{valor as string}</p><p className="text-xs text-muted-foreground">{texto as string}</p></motion.div>; })}</div>

      {g && <Tarjeta titulo="En qué se gastó" Icono={ReceiptText} color="bg-indigo-600" i={i++}>
        <p className="text-4xl font-black tabular-nums">{dinero(g.total, datos.moneda)}</p>
        {g.comparacion && <p className="mt-1 text-sm text-muted-foreground">{explicar(g.comparacion, datos.moneda)}</p>}
        <ul className="mt-4 space-y-2">{g.rubros.map((r, n) => <li key={r.rubro} className="text-sm">
          <span className="flex justify-between gap-2"><span>{RUBROS[r.rubro] ?? r.rubro}</span><span className="tabular-nums">{dinero(r.importe, datos.moneda)}</span></span>
          <span className="mt-1 block h-2.5 overflow-hidden rounded-full bg-muted"><motion.span className={`block h-full rounded-full ${COLORES[n % COLORES.length]}`}
            initial={quieto ? false : { width: 0 }} whileInView={{ width: `${proporcion(r.importe, g.total)}%` }} viewport={{ once: true }} transition={{ duration: 0.8 }} /></span></li>)}</ul>
        <p className="mt-3 text-sm">🧾 <b>{g.con_comprobante}</b> de {g.gastos} gastos tienen su comprobante a la vista.
          {g.mayor ? <> El mayor: <b>{g.mayor.concepto}</b> ({dinero(g.mayor.importe, datos.moneda)}).</> : null}</p>
        <a href={`/cuentas/${token}`} className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 font-bold text-white hover:bg-indigo-700">
          <ReceiptText className="h-5 w-5" aria-hidden="true" />Ver cada gasto con su comprobante</a>
      </Tarjeta>}

      <Tarjeta titulo="Cobranza" Icono={Wallet} color="bg-emerald-600" i={i++}>
        <div className="flex items-center gap-4">
          <svg viewBox="0 0 36 36" className="h-24 w-24 shrink-0 -rotate-90" aria-hidden="true">
            <circle cx="18" cy="18" r="15.9" fill="none" className="stroke-muted" strokeWidth="3.5" />
            <motion.circle cx="18" cy="18" r="15.9" fill="none" className="stroke-emerald-500" strokeWidth="3.5" strokeLinecap="round"
              strokeDasharray="100 100" initial={quieto ? false : { strokeDashoffset: 100 }} whileInView={{ strokeDashoffset: 100 - Math.min(pct, 100) }}
              viewport={{ once: true }} transition={{ duration: 1 }} /></svg>
          <div><p className="text-3xl font-black tabular-nums">{pct.toLocaleString('es-AR')} %</p>
            <p className="text-sm text-muted-foreground">de lo emitido ya se cobró. Falta cobrar {dinero(datos.cobranza.a_cobrar, datos.moneda)}.</p></div>
        </div>
      </Tarjeta>

      {!!datos.obras.length && <Tarjeta titulo="Obras" Icono={HardHat} color="bg-yellow-500" i={i++}>
        <ul className="space-y-3">{datos.obras.map((o) => <li key={o.titulo}>
          <span className="flex items-center justify-between gap-2 text-sm"><b>{o.titulo}</b>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold text-white ${COLOR_ESTADO[o.estado] ?? 'bg-slate-500'}`}>{o.estado_texto}</span></span>
          <span className="mt-1 flex items-center gap-2"><span className="block h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <motion.span className={`block h-full rounded-full ${COLOR_ESTADO[o.estado] ?? 'bg-slate-500'}`} initial={quieto ? false : { width: 0 }}
              whileInView={{ width: `${o.avance}%` }} viewport={{ once: true }} transition={{ duration: 0.8 }} /></span>
            <span className="text-xs font-bold tabular-nums">{o.avance} %</span></span></li>)}</ul>
      </Tarjeta>}

      {!!datos.agenda.length && <Tarjeta titulo="Lo que viene" Icono={CalendarDays} color="bg-sky-600" i={i++}>
        <ul className="space-y-2">{datos.agenda.map((e) => { const d = dia(e.fecha); return <li key={`${e.fecha}-${e.titulo}`} className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-sky-700 text-white">
            <span className="text-lg font-black leading-none">{d.getDate()}</span><span className="text-[10px] uppercase">{d.toLocaleDateString('es-AR', { month: 'short' }).replace('.', '')}</span></span>
          <span className="text-sm"><b>{e.emoji} {e.titulo}</b><span className="block text-xs text-muted-foreground">{e.hora} h{e.lugar ? ` · ${e.lugar}` : ''}</span></span></li>; })}</ul>
      </Tarjeta>}

      {!!datos.votaciones.length && <Tarjeta titulo="Se decidió" Icono={Vote} color="bg-pink-500" i={i++}>
        <ul className="space-y-2">{datos.votaciones.map((v) => <li key={v.pregunta} className="rounded-2xl bg-pink-50 p-3 text-sm dark:bg-pink-950/30">
          <b>{v.pregunta}</b><span className="block">{v.ganadora ? `Ganó «${v.ganadora}»` : 'Sin una opción ganadora'}{v.valida === false ? ' (sin quórum)' : ''} · participó el {Number(v.participacion_pct).toLocaleString('es-AR')} %</span></li>)}</ul>
      </Tarjeta>}

      {!!datos.avisos.length && <Tarjeta titulo="Avisos del mes" Icono={Megaphone} color="bg-sky-500" i={i++}>
        <ul className="space-y-1 text-sm">{datos.avisos.map((a) => <li key={`${a.fecha}-${a.titulo}`}>📣 {a.titulo}</li>)}</ul>
      </Tarjeta>}

      <p className="rounded-3xl bg-gradient-to-r from-emerald-700 to-teal-700 p-5 text-center font-semibold text-white">
        ¿Querés votar, ver tu cuenta o usar el mercado vecinal? Escribí «mi portal» al WhatsApp de tu administración.</p>
      <PieVecino />
    </div>
  </ContenidoPrincipal>;
}
