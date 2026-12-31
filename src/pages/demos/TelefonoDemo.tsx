import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';

export interface Globo { de: 'vecino' | 'chat'; texto: string }
export interface BotonDemo { texto: string; detalle?: string; usada?: boolean; ir: () => void }

/** The phone every demo shares: a conversation on top, what the person can say below. */
export default function TelefonoDemo({ titulo, detalle, saludo, charla, botones, quien = 'Vecino', alto = 'h-64' }: {
  titulo: string; detalle: string; saludo: string; charla: Globo[]; botones: BotonDemo[]; quien?: string; alto?: string;
}) {
  const quieto = useMovimientoReducido(), log = useRef<HTMLDivElement>(null);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [charla]);
  return <div data-demo-telefono className="mx-auto max-w-md overflow-hidden rounded-[2rem] border-8 border-[#0B1B3A] bg-[#ECE5DD] text-[#0B1B3A] shadow-2xl dark:border-slate-600">
    <p className="bg-[#0B4F46] px-4 py-3 font-bold text-white">{titulo}<span className="block text-sm font-normal">{detalle}</span></p>
    <div ref={log} role="log" aria-label="Conversación de ejemplo" tabIndex={0} className={`flex ${alto} flex-col gap-2 overflow-y-auto p-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-700`}>
      <p className="max-w-[85%] self-start rounded-2xl rounded-tl-sm bg-white px-3 py-2 shadow-sm">{saludo}</p>
      {charla.map((g, i) => <motion.p key={i} initial={quieto ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: g.de === 'chat' && !quieto ? 0.45 : 0 }}
        className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 shadow-sm ${g.de === 'vecino' ? 'self-end rounded-tr-sm bg-[#D9FDD3]' : 'self-start rounded-tl-sm bg-white'}`}><span className="sr-only">{g.de === 'vecino' ? `${quien}: ` : 'Asistente: '}</span>{g.texto}</motion.p>)}</div>
    <div className="grid grid-cols-2 gap-2 bg-white p-3">{botones.map((b) => <button key={b.texto} type="button"
      // Not `disabled`: a button that turns itself off on the press would drop the keyboard focus to the top of the page.
      aria-disabled={b.usada || undefined} onClick={b.usada ? undefined : b.ir}
      className="min-h-12 rounded-xl border-2 border-[#0B4F46] px-2 py-1 text-sm font-bold text-[#0B4F46] hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 aria-disabled:cursor-not-allowed aria-disabled:border-slate-300 aria-disabled:text-slate-500 aria-disabled:hover:bg-transparent last:odd:col-span-2">
      {b.texto}{b.detalle && <span className="block font-normal">{b.detalle}</span>}</button>)}</div></div>;
}
