import React from 'react';
import { Check, CircleDashed, Mail, MessageCircle } from 'lucide-react';

const REVISADA = '31 de diciembre de 2026';

/** What works today, grouped by what a person needs. Only things that exist in the product. */
const HECHO: { titulo: string; puntos: string[] }[] = [
  { titulo: 'Si no ves o ves poco', puntos: [
    'Todo se puede recorrer con teclado y con lector de pantalla. Cada página empieza con un enlace para saltar al contenido.',
    'Modo claro y modo oscuro, y un modo de alto contraste con letra grande.',
    'Los asistentes pueden leerte la respuesta en voz alta.',
  ] },
  { titulo: 'Si no oís o escuchás poco', puntos: [
    'Nada depende del sonido: todo lo que se dice en audio también está escrito.',
    'En los asistentes podés activar pictogramas junto a las opciones.',
  ] },
  { titulo: 'Si te cuesta leer o concentrarte', puntos: [
    'Podés pedir la misma respuesta «más simple», en lectura fácil.',
    'Letra clara, más espacio entre líneas y una guía que acompaña la lectura.',
    'Un modo que muestra solo lo importante y quita las animaciones.',
  ] },
  { titulo: 'Si te cuesta usar el mouse o la pantalla táctil', puntos: [
    'Botones y enlaces grandes en el celular, y un modo con botones todavía más grandes.',
    'Podés dictar en vez de escribir, y por WhatsApp mandar una nota de voz.',
    'Si tu dispositivo pide menos movimiento, o lo pedís con el botón de accesibilidad, el sitio se muestra completo y sin animaciones.',
  ] },
];

/** What is not there yet. A statement that hides its gaps is not worth reading. */
const FALTA = [
  'Todavía no ofrecemos interpretación en Lengua de Señas Argentina.',
  'Los documentos que sube cada organización (por ejemplo, archivos PDF) pueden no ser accesibles.',
  'Algunos mapas y gráficos aún no tienen una alternativa completa en texto.',
  'Estamos revisando los paneles de administración con el mismo criterio que las páginas públicas.',
];

/** Accessibility statement: what can be used today, what is missing and how to report a barrier. */
export default function Accessibility() {
  return <div className="min-h-screen bg-background px-5 py-12 text-foreground sm:py-16"><div className="mx-auto max-w-3xl">
    <h1 className="chatboc-display text-balance text-4xl font-bold sm:text-5xl">Accesibilidad</h1>
    <p className="mt-5 text-pretty text-lg leading-8 text-slate-700 dark:text-slate-300">Queremos que cualquier persona pueda usar Chatboc y los asistentes hechos con Chatboc, tenga o no una discapacidad. Trabajamos con las pautas internacionales WCAG 2.2 (nivel AA) y la Ley 26.653 como referencia.</p>
    <p className="mt-3 text-pretty text-lg leading-8 text-slate-700 dark:text-slate-300">Esta página dice qué podés usar hoy, qué nos falta y cómo avisarnos si algo te frena.</p>

    <h2 className="chatboc-display mt-12 text-2xl font-bold">Qué podés usar hoy</h2>
    <div className="mt-5 grid gap-4 sm:grid-cols-2">{HECHO.map((grupo) => <section key={grupo.titulo} aria-label={grupo.titulo} className="rounded-2xl border border-border bg-card p-5">
      <h3 className="text-lg font-semibold">{grupo.titulo}</h3>
      <ul className="mt-3 grid gap-3">{grupo.puntos.map((punto) => <li key={punto} className="flex gap-2.5 text-base leading-7 text-slate-700 dark:text-slate-300">
        <Check className="mt-1.5 h-4 w-4 shrink-0 text-green-700 dark:text-green-400" aria-hidden="true" /><span>{punto}</span></li>)}</ul>
    </section>)}</div>
    <p className="mt-4 text-pretty text-base leading-7 text-slate-700 dark:text-slate-300">Estas ayudas se activan desde el botón de accesibilidad, que está en todas las pantallas. En los asistentes podés elegir un perfil ya armado: baja visión, lector de pantalla, dislexia, concentración, comprensión, persona sorda o hipoacúsica, autismo o movilidad reducida. Algunas funciones dependen de que la organización las tenga activadas.</p>

    <h2 className="chatboc-display mt-12 text-2xl font-bold">Qué nos falta</h2>
    <ul className="mt-5 grid gap-3">{FALTA.map((punto) => <li key={punto} className="flex gap-2.5 text-base leading-7 text-slate-700 dark:text-slate-300">
      <CircleDashed className="mt-1.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" /><span>{punto}</span></li>)}</ul>

    <h2 className="chatboc-display mt-12 text-2xl font-bold">Cómo lo revisamos</h2>
    <p className="mt-4 text-pretty text-base leading-7 text-slate-700 dark:text-slate-300">Medimos el contraste de los textos y el tamaño de los botones en celular y en computadora, recorremos las páginas con teclado —mirando que el foco se vea bien y que nada lo tape— y corregimos con lo que nos cuentan las personas que usan los asistentes. Además, pruebas automáticas nos avisan si aparece letra blanca sobre un fondo claro o una palabra escrita sin su tilde, que un lector de pantalla pronuncia mal.</p>

    <h2 className="chatboc-display mt-12 text-2xl font-bold">¿Algo te frena?</h2>
    <p className="mt-4 text-pretty text-base leading-7 text-slate-700 dark:text-slate-300">Contanos en qué página estabas y qué quisiste hacer. No hace falta que sepas el nombre técnico del problema.</p>
    <div className="mt-5 flex flex-wrap gap-3">
      <a href="https://wa.me/5492613168608" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#0B1B3A] px-5 text-base font-semibold text-white hover:bg-[#12295a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:bg-white dark:text-[#0B1B3A] dark:hover:bg-slate-200">
        <MessageCircle className="h-5 w-5" aria-hidden="true" />Escribinos por WhatsApp</a>
      <a href="mailto:info@chatboc.ar?subject=Accesibilidad" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-500 px-5 text-base font-semibold hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:border-slate-400">
        <Mail className="h-5 w-5" aria-hidden="true" />info@chatboc.ar</a>
    </div>
    <p className="mt-10 text-sm text-slate-700 dark:text-slate-300">Última revisión de esta página: {REVISADA}.</p>
  </div></div>;
}
