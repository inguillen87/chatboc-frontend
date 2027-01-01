import React, { useState } from 'react';
import { Check, Share2 } from 'lucide-react';

/** One tap to send this same demo, already set up. The person chooses to whom; nothing is sent from here. */
export default function CompartirDemo({ url, nombre }: { url: string; nombre: string }) {
  const [estado, setEstado] = useState<'listo' | 'copiado' | 'manual'>('listo');
  const compartir = async () => {
    const datos = { title: `Mirá ${nombre} funcionando`, text: `Mirá cómo funcionaría ${nombre} con Chatboc (demo con datos de ejemplo):`, url };
    if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
      try { await navigator.share(datos); return; } catch (error) { if ((error as { name?: string })?.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); setEstado('copiado'); window.setTimeout(() => setEstado('listo'), 3000); } catch { setEstado('manual'); }
  };
  return <div className="min-w-0"><button type="button" onClick={() => void compartir()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0B1B3A] px-4 font-bold text-white hover:bg-[#16305f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:bg-sky-300 dark:text-[#0B1B3A] dark:hover:bg-sky-200">
    {estado === 'copiado' ? <Check className="h-5 w-5" aria-hidden="true" /> : <Share2 className="h-5 w-5" aria-hidden="true" />}<span aria-live="polite">{estado === 'copiado' ? 'Enlace copiado' : <>Compartir<span className="sr-only sm:not-sr-only"> esta demo</span></>}</span></button>
    {estado === 'manual' && <input readOnly aria-label="Enlace de esta demo" value={url} onFocus={(e) => e.currentTarget.select()} className="mt-2 h-11 w-full rounded-lg border border-slate-400 bg-white px-2 text-sm text-[#0B1B3A]" />}</div>;
}
