import React from 'react';
import { ArrowRight, BusFront, MapPin } from 'lucide-react';

/** What the neighbour reads, in the wording the real answer uses. Invented stop, lines and minutes. */
const CHARLA: { de: 'vecino' | 'asistente'; texto: string }[] = [
  { de: 'vecino', texto: '¿Cuándo pasa el colectivo? Parada 1234' },
  { de: 'asistente', texto: 'Parada 1234, Plaza principal.\nLínea 110 a Centro: llega en 3 minutos.\nLínea 45 a Terminal: llega en 9 minutos.' },
  { de: 'vecino', texto: '📍 Ubicación compartida' },
  { de: 'asistente', texto: 'La parada más cercana es la 1234, Plaza principal, a 120 metros (1 cuadra).' },
];

/** New for governments and municipalities: the next buses and the closest stop, asked in the same chat as a claim. */
export default function TransitNewsSection() {
  return <section aria-labelledby="novedad-colectivos" className="mx-auto w-full max-w-6xl px-5 py-16 sm:py-20">
    <div className="grid items-center gap-10 rounded-3xl border border-border bg-card p-6 sm:p-10 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100">
          <BusFront className="h-4 w-4" aria-hidden="true" />Novedad para gobiernos y municipios</p>
        <h2 id="novedad-colectivos" className="chatboc-display mt-4 text-balance text-3xl font-bold text-foreground sm:text-4xl">¿Cuándo pasa el colectivo? Ahora también por WhatsApp</h2>
        <p className="mt-4 text-pretty text-lg leading-8 text-slate-700 dark:text-slate-300">El vecino escribe el número de su parada y recibe los próximos colectivos. O comparte su ubicación y le decimos qué parada tiene más cerca. En el mismo chat donde hace un reclamo, sin descargar otra aplicación.</p>
        <ul className="mt-5 grid gap-2 text-base leading-7 text-slate-700 dark:text-slate-300">
          <li className="flex gap-2.5"><BusFront className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" /><span>Respuestas cortas, una línea por colectivo, que también se entienden leídas en voz alta.</span></li>
          <li className="flex gap-2.5"><MapPin className="mt-1.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" /><span>Se conecta a los datos de transporte que publica o habilita cada ciudad.</span></li>
        </ul>
        <div className="mt-7 flex flex-wrap gap-3">
          <a href="/municipios/probar" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-5 text-base font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            Probarlo en la demo<ArrowRight className="h-4 w-4" aria-hidden="true" /></a>
          <a href="https://wa.me/5492613168608" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center rounded-xl border border-slate-500 px-5 text-base font-semibold text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:border-slate-400">
            Quiero esto en mi ciudad</a>
        </div>
      </div>
      <div className="mx-auto w-full max-w-sm rounded-3xl bg-[#efeae2] p-4 text-[#0B1B3A] shadow-lg" role="group" aria-label="Conversación de ejemplo">
        <div className="grid gap-2">{CHARLA.map((globo, i) => <p key={i} className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3 py-2 text-[15px] leading-6 shadow-sm ${globo.de === 'vecino' ? 'justify-self-end rounded-tr-sm bg-[#D9FDD3]' : 'justify-self-start rounded-tl-sm bg-white'}`}>
          <span className="sr-only">{globo.de === 'vecino' ? 'Vecino: ' : 'Asistente: '}</span>{globo.texto}</p>)}</div>
        <p className="mt-3 text-center text-xs text-slate-700">Ejemplo con paradas y horarios inventados.</p>
      </div>
    </div>
  </section>;
}
