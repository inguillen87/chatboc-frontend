import React, { useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { BellRing, Users, Vote, Wallet } from 'lucide-react';
import Contador from '@/pages/admin/comunidades/Contador';

/** Invented numbers for the three demo communities; the page says so next to them. */
export const EJEMPLOS = [
  { id: 'mirador', nombre: 'Edificio Mirador', unidades: 40, emoji: '🏢',
    activos: [12, 15, 19, 22, 25, 29], termino: [61, 64, 66, 70, 73, 76], voto: 68, avisos: [['Corte de agua', 88], ['Asamblea ordinaria', 74], ['Pintura del hall', 52]] },
  { id: 'ceibos', nombre: 'Barrio Los Ceibos', unidades: 120, emoji: '🏡',
    activos: [34, 41, 47, 58, 66, 79], termino: [70, 69, 74, 77, 79, 83], voto: 54, avisos: [['Fumigación de calles', 81], ['Nuevo horario de portería', 77], ['Torneo de pádel', 46]] },
  { id: 'ribera', nombre: 'Club Atlético Ribera', unidades: 260, emoji: '⚽',
    activos: [88, 97, 120, 131, 150, 172], termino: [55, 58, 63, 62, 68, 71], voto: 41, avisos: [['Inscripción a natación', 92], ['Cuota de enero', 69], ['Cierre por feriado', 58]] },
] as const;

const MESES = ['jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** The SVG path of a smooth-ish line through the points, scaled to the box. */
export const trazo = (valores: readonly number[], ancho = 300, alto = 90, margen = 8) => {
  const max = Math.max(...valores), min = Math.min(...valores);
  const rango = max - min || 1;
  const pts = valores.map((v, i) => [margen + (i * (ancho - margen * 2)) / (valores.length - 1), alto - margen - ((v - min) / rango) * (alto - margen * 2)]);
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
};

const tono = (pct: number) => (pct >= 70 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#f43f5e');

/** «Lo que mostrás en la asamblea»: the usage dashboard, in miniature and with invented data, for the product page. */
export default function TableroEjemplo() {
  const id = useId();
  const quieto = useMovimientoReducido();
  const [elegido, setElegido] = useState(0);
  const c = EJEMPLOS[elegido];
  const activosHoy = c.activos[c.activos.length - 1];
  const pctActivos = Math.round((activosHoy * 100) / c.unidades);
  const delta = activosHoy - c.activos[c.activos.length - 2];
  const linea = trazo(c.activos);
  const mover = (dir: number) => setElegido((i) => (i + dir + EJEMPLOS.length) % EJEMPLOS.length);

  return <div className="rounded-[2rem] bg-white p-5 shadow-xl ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800 sm:p-8">
    <div role="tablist" aria-label="Comunidad de ejemplo" className="flex flex-wrap gap-2"
      onKeyDown={(e) => { if (e.key === 'ArrowRight') mover(1); if (e.key === 'ArrowLeft') mover(-1); }}>
      {EJEMPLOS.map((e, i) => <button key={e.id} type="button" role="tab" id={`${id}-tab-${e.id}`} aria-selected={i === elegido}
        aria-controls={`${id}-panel`} tabIndex={i === elegido ? 0 : -1} onClick={() => setElegido(i)}
        className={`relative min-h-11 rounded-full px-4 py-2 text-sm font-semibold transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1] dark:focus-visible:outline-[#3BA9FF] ${i === elegido
          ? 'text-white dark:text-[#0B1B3A]' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'}`}>
        {i === elegido && <motion.span layoutId={quieto ? undefined : `${id}-pastilla`} className="absolute inset-0 rounded-full bg-[#0B1B3A] dark:bg-[#3BA9FF]"
          transition={{ type: 'spring', stiffness: 380, damping: 30 }} aria-hidden="true" />}
        <span className="relative"><span aria-hidden="true">{e.emoji} </span>{e.nombre}</span></button>)}
    </div>

    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={c.id} id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${c.id}`}
        initial={quieto ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={quieto ? undefined : { opacity: 0, y: -10 }}
        transition={{ duration: 0.25 }} className="mt-6">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {([
            ['Vecinos activos', Users, activosHoy, '', `${pctActivos} % de ${c.unidades} unidades`, 'from-teal-500/15 text-teal-700 dark:text-teal-300'],
            ['Pago a término', Wallet, c.termino[5], ' %', 'sin deuda al vencimiento', 'from-emerald-500/15 text-emerald-700 dark:text-emerald-300'],
            ['Votó en la última decisión', Vote, c.voto, ' %', 'de las unidades', 'from-indigo-500/15 text-indigo-700 dark:text-indigo-300'],
            ['Avisos leídos', BellRing, Math.round(c.avisos.reduce((s, a) => s + a[1], 0) / c.avisos.length), ' %', 'promedio', 'from-sky-500/15 text-sky-700 dark:text-sky-300'],
          ] as const).map(([titulo, Icono, valor, sufijo, pie, color]) => <div key={titulo} className={`rounded-2xl bg-gradient-to-br to-transparent p-4 ${color}`}>
            <dt className="flex items-center gap-2 text-sm font-semibold"><Icono className="h-4 w-4" aria-hidden="true" />{titulo}</dt>
            <dd className="mt-1"><Contador valor={valor} sufijo={sufijo} className="text-3xl font-black tabular-nums text-[#0B1B3A] dark:text-white" /></dd>
            <dd className="text-xs text-slate-600 dark:text-slate-400">{pie}</dd></div>)}
        </dl>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <figure className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <figcaption className="flex items-start justify-between gap-2 text-sm font-semibold">Vecinos activos, mes a mes
              <span className="rounded-full bg-emerald-500/15 shrink-0 whitespace-nowrap px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-300">+{delta} este mes</span></figcaption>
            <svg viewBox="0 0 300 90" className="mt-3 h-24 w-full" role="img" aria-label={`De ${c.activos[0]} a ${activosHoy} unidades activas en seis meses`}>
              <defs><linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#14b8a6" stopOpacity="0.45" /><stop offset="1" stopColor="#14b8a6" stopOpacity="0" /></linearGradient></defs>
              <motion.path d={`${linea} L292 90 L8 90 Z`} fill={`url(#${id}-g)`} initial={quieto ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }} />
              <motion.path d={linea} fill="none" stroke="#0d9488" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
                {...({ initial: quieto ? false : { pathLength: 0 }, animate: { pathLength: 1 } } as object)} transition={{ duration: 1.1, ease: 'easeOut' }} />
            </svg>
            <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-400" aria-hidden="true">{MESES.map((m) => <span key={m}>{m}</span>)}</div>
          </figure>

          <figure className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <figcaption className="text-sm font-semibold">Pago a término</figcaption>
            <div className="mt-3 flex h-24 items-end gap-2" role="img" aria-label={`Pago a término de ${c.termino[0]} % a ${c.termino[5]} % en seis meses`}>
              {c.termino.map((v, i) => <div key={MESES[i]} className="flex h-full flex-1 flex-col justify-end">
                <motion.span className="w-full rounded-t-lg" style={{ backgroundColor: tono(v) }} initial={quieto ? false : { height: 0 }}
                  animate={{ height: `${v}%` }} transition={{ delay: 0.06 * i, duration: 0.6, ease: [0.16, 1, 0.3, 1] }} /></div>)}
            </div>
            <div className="mt-1 flex justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400" aria-hidden="true">{MESES.map((m) => <span key={m} className="flex-1 text-center">{m}</span>)}</div>
          </figure>

          <figure className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <figcaption className="text-sm font-semibold">Quién se enteró de cada aviso</figcaption>
            <ul className="mt-3 space-y-3">{c.avisos.map(([titulo, pct], i) => <li key={titulo} className="text-sm">
              <span className="flex justify-between gap-2"><span className="truncate">{titulo}</span><span className="font-bold tabular-nums">{pct} %</span></span>
              <span className="mt-1 block h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
                <motion.span className="block h-full rounded-full" style={{ backgroundColor: tono(pct) }} initial={quieto ? false : { width: 0 }}
                  animate={{ width: `${pct}%` }} transition={{ delay: 0.2 + 0.08 * i, duration: 0.7, ease: [0.16, 1, 0.3, 1] }} /></span></li>)}</ul>
          </figure>
        </div>
      </motion.div>
    </AnimatePresence>
    <p className="mt-4 text-xs text-slate-600 dark:text-slate-400">Datos inventados de las comunidades de demostración. Con tus comunidades, el tablero se arma solo con lo que pasa en el chat y el portal, y nunca muestra quién es cada vecino.</p>
  </div>;
}
