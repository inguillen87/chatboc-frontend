import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';

const COLORES = ['#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#8b5cf6', '#f97316'];
const FORMAS = ['🎉', '⭐', '✨', '💚', '🗳️'];

/** Pieces of a small burst: deterministic per seed, so it looks the same on every render. */
export const piezas = (semilla: number, cantidad = 26) => Array.from({ length: cantidad }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(semilla * 97 + i * 13.7 + n * 7.3) * 10000; return x - Math.floor(x); };
  return { x: (r(1) - 0.5) * 340, y: -140 - r(2) * 220, giro: (r(3) - 0.5) * 540, demora: r(4) * 0.15,
    color: COLORES[i % COLORES.length], emoji: i % 5 === 0 ? FORMAS[i % FORMAS.length] : null, tam: 6 + r(5) * 8 };
});

/** A short celebration (a vote counted, a badge earned) with a one-line message; silent when motion is reduced. */
export default function Festejo({ clave, texto, onFin }: { clave: number | null; texto: string; onFin: () => void }) {
  const reducir = useMovimientoReducido();
  const lista = useMemo(() => piezas(clave ?? 1), [clave]);
  return <AnimatePresence>{clave !== null && <motion.div key={clave} className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
    initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} onAnimationComplete={() => undefined} aria-hidden="true">
    {!reducir && lista.map((p, i) => <motion.span key={i} className="absolute left-1/2 top-1/2 block rounded-sm"
      style={p.emoji ? { fontSize: p.tam * 2.2 } : { width: p.tam, height: p.tam * 0.6, background: p.color }}
      initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
      animate={{ x: p.x, y: [0, p.y, p.y + 420], rotate: p.giro, opacity: [1, 1, 0] }}
      transition={{ duration: 1.6, delay: p.demora, ease: 'easeOut', times: [0, 0.35, 1] }}
      onAnimationComplete={i === 0 ? () => window.setTimeout(onFin, 300) : undefined}>{p.emoji}</motion.span>)}
    <motion.p className="rounded-3xl bg-white/95 px-6 py-4 text-center text-lg font-black text-slate-900 shadow-2xl dark:bg-slate-900/95 dark:text-white"
      initial={{ scale: 0.6, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}
      onAnimationComplete={reducir ? () => window.setTimeout(onFin, 1600) : undefined}>{texto}</motion.p>
  </motion.div>}</AnimatePresence>;
}
