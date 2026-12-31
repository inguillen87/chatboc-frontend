import React from 'react';
import { ArrowRight, BusFront, CalendarCheck, CalendarDays, PhoneCall, Sparkles } from 'lucide-react';

/** What the neighbour reads, in the wording the real answers use. Invented phones (nobody can dial them), zones, stop and minutes. */
const CHARLA: { de: 'vecino' | 'asistente'; texto: string }[] = [
  { de: 'vecino', texto: 'Ayuda' },
  { de: 'asistente', texto: 'Teléfonos de ayuda.\n000 0001: Emergencias médicas (gratis, las 24 horas).\n000 0002: Guardia urbana.' },
  { de: 'vecino', texto: 'Recolección Centro' },
  { de: 'asistente', texto: 'Zona Centro.\nRecolección de residuos: lunes, miércoles y viernes, de noche.' },
  { de: 'vecino', texto: 'Quiero sacar un turno' },
  { de: 'asistente', texto: 'Turnos.\nPodés sacar turno para: Licencia de conducir.\nElegí día y horario acá: (el enlace de tu municipio)' },
];

const HERRAMIENTAS = [
  { icono: PhoneCall, titulo: 'Teléfonos de ayuda', texto: 'El vecino escribe «ayuda» o «emergencia» y recibe los números de su ciudad, listos para llamar.' },
  { icono: CalendarDays, titulo: 'Qué pasa en mi cuadra', texto: 'Escribe «recolección Centro» y sabe qué días pasa el camión, cuándo hay poda o un corte programado.' },
  { icono: CalendarCheck, titulo: 'Turnos para trámites', texto: 'Escribe «turno», elige día y horario desde el celular y recibe un código. El mostrador ve quién viene cada día.' },
  { icono: BusFront, titulo: '¿Cuándo pasa el colectivo?', texto: 'Con el número de parada o su ubicación. Necesita los datos de transporte que publica o habilita cada ciudad.' },
];

/** New for governments and municipalities: four things a neighbour sorts out alone, in the same chat as a claim. */
export default function MunicipalToolsSection() {
  return <section aria-labelledby="novedades-municipios" className="mx-auto w-full max-w-6xl px-5 py-16 sm:py-20">
    <div className="grid items-center gap-10 rounded-3xl border border-border bg-card p-6 sm:p-10 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100">
          <Sparkles className="h-4 w-4" aria-hidden="true" />Novedades para gobiernos y municipios</p>
        <h2 id="novedades-municipios" className="chatboc-display mt-4 text-balance text-3xl font-bold text-foreground sm:text-4xl">Cuatro cosas que el vecino resuelve solo, por WhatsApp o en la web</h2>
        <p className="mt-4 text-pretty text-lg leading-8 text-slate-700 dark:text-slate-300">En el mismo chat donde hace un reclamo, sin esperar a que alguien atienda y sin descargar otra aplicación. Cada municipio carga sus propios datos desde el panel.</p>
        <ul className="mt-6 grid gap-4">{HERRAMIENTAS.map(({ icono: Icono, titulo, texto }) => <li key={titulo} className="flex gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100"><Icono className="h-5 w-5" aria-hidden="true" /></span>
          <span className="text-base leading-7 text-slate-700 dark:text-slate-300"><strong className="block text-foreground">{titulo}</strong>{texto}</span></li>)}</ul>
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
        <p className="mt-3 text-center text-xs text-slate-700">Ejemplo con teléfonos, zonas y trámites inventados.</p>
      </div>
    </div>
  </section>;
}
