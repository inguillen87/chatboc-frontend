import React, { useEffect, useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, MessageCircle, X } from 'lucide-react';

const WHATSAPP = 'https://wa.me/5492613168608?text=' + encodeURIComponent('¡Hola! Administro consorcios/barrios y quiero ver Chatboc Comunidades.');
const PISOS = 9;
const VENTANAS = 6;

/** Which windows light up, and when: a calm, repeatable pattern from bottom to top. */
export const ventanas = (pisos = PISOS, porPiso = VENTANAS) => Array.from({ length: pisos * porPiso }, (_, i) => {
  const piso = Math.floor(i / porPiso), col = i % porPiso;
  const x = Math.sin(i * 12.9898) * 43758.5453;
  const azar = x - Math.floor(x);
  return { piso, col, encendida: azar > 0.28, demora: (pisos - piso) * 0.12 + azar * 0.6 };
});

const ETIQUETAS = ['¿Cuánto debo?', 'Pagado ✅', 'Reclamo #42', 'Voto: Sí', 'SUM sábado', 'Paquete 🔑 4821', 'Obra 60 %', 'Plomero ★4,8', 'Vendo bici'];

function Edificio() {
  const quieto = useReducedMotion();
  useEffect(() => {
    const antes = document.title;
    document.title = 'Chatboc Comunidades · Consorcios, barrios y clubes por WhatsApp';
    const meta = document.querySelector('meta[name="description"]');
    const antesDesc = meta?.getAttribute('content') ?? null;
    meta?.setAttribute('content', 'Expensas claras, reclamos con foto, votaciones, paquetes y la comunidad del edificio, todo por WhatsApp y sin instalar apps.');
    return () => { document.title = antes; if (meta && antesDesc !== null) meta.setAttribute('content', antesDesc); };
  }, []);
  const lista = useMemo(() => ventanas(), []);
  return <div className="relative mx-auto w-full max-w-[340px]" aria-hidden="true">
    <svg viewBox="0 0 240 330" className="w-full drop-shadow-2xl">
      <rect x="20" y="20" width="200" height="300" rx="6" fill="#13254a" />
      <rect x="20" y="20" width="200" height="14" rx="4" fill="#1d3566" />
      {lista.map((v) => <motion.rect key={`${v.piso}-${v.col}`} x={34 + v.col * 30} y={44 + v.piso * 30} width="20" height="18" rx="2.5"
        fill={v.encendida ? '#FFB547' : '#24406f'}
        initial={quieto || !v.encendida ? false : { fill: '#24406f' }} animate={v.encendida ? { fill: '#FFB547' } : undefined}
        transition={{ delay: v.demora, duration: 0.5 }} />)}
      <rect x="100" y="290" width="40" height="30" rx="3" fill="#0b1b3a" />
    </svg>
    {ETIQUETAS.map((texto, i) => <motion.span key={texto}
      className="absolute whitespace-nowrap rounded-2xl rounded-bl-sm bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-lg"
      style={{ left: `${i % 2 ? 58 : -6}%`, top: `${8 + i * 9.5}%` }}
      initial={quieto ? false : { opacity: 0, scale: 0.6, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ delay: 1.4 + i * 0.35, type: 'spring', stiffness: 240, damping: 18 }}>{texto}</motion.span>)}
  </div>;
}

const PANTALLAS = [
  { quien: 'El vecino, por WhatsApp', color: 'from-[#25D366] to-emerald-700', puntos: ['Saldo y cómo pagar, sin app ni contraseña', 'Reclamos con foto y seguimiento', 'Reservas, votaciones y visitas', 'Responde en español, portugués e inglés'] },
  { quien: 'El vecino, en su portal', color: 'from-[#3BA9FF] to-indigo-700', puntos: ['Todos sus edificios, barrios y clubes juntos', '«¿En qué se gastó?» con cada comprobante', 'Obras con fotos de antes y después', 'Mercado vecinal y oficios de confianza'] },
  { quien: 'La administración', color: 'from-[#FFB547] to-orange-600', puntos: ['Prioridades de hoy, armadas con los datos', 'Expensas, cobranza y planes de pago', 'Vencimientos obligatorios con semáforo', 'Rendición de cuentas lista para el consejo'] },
];

// What property-management apps usually offer, as their own store pages describe it; «a veces» where some do.
const COMPARACION: [string, boolean | 'a veces', boolean][] = [
  ['Funciona por WhatsApp, sin descargar ni crear usuario', false, true],
  ['Cada gasto con el comprobante del proveedor, a la vista', 'a veces', true],
  ['Un solo enlace para todos los lugares del vecino', 'a veces', true],
  ['Mercado vecinal y red de oficios de confianza', 'a veces', true],
  ['Agenda que se suma al calendario del teléfono', false, true],
  ['Con tu marca: logo y colores de tu administración', 'a veces', true],
  ['Lista de prioridades que se arma sola', false, true],
];

/** Chatboc Comunidades: the product page for property managers. */
export default function ComunidadesLanding() {
  const quieto = useReducedMotion();
  const aparecer = (i = 0) => (quieto ? {} : { initial: { opacity: 0, y: 18 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' },
    transition: { duration: 0.45, delay: 0.06 * i } });
  return <main className="bg-[#F7F9FC] text-[#0B1B3A] dark:bg-[#0B1B3A] dark:text-slate-100">
    <section className="relative overflow-hidden bg-[#0B1B3A] px-6 pb-20 pt-16 text-white">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="font-semibold text-[#FFB547]">Chatboc Comunidades</p>
          <h1 className="mt-3 text-4xl font-black leading-[1.05] sm:text-6xl">Cada edificio, en el WhatsApp de cada vecino.</h1>
          <p className="mt-5 max-w-xl text-lg text-slate-300">Consorcios, barrios cerrados y clubes: expensas claras, reclamos con foto, votaciones y una comunidad que se ayuda.
            Sin apps para descargar ni contraseñas para recordar.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-2xl bg-[#25D366] px-6 py-4 text-lg font-bold text-[#0B1B3A] shadow-lg transition hover:-translate-y-0.5 motion-reduce:transition-none">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />Quiero verlo</a>
            <a href="#como-funciona" className="inline-flex items-center rounded-2xl border border-white/25 px-6 py-4 text-lg font-semibold hover:bg-white/10">Cómo funciona</a>
          </div>
        </div>
        <Edificio />
      </div>
    </section>

    <section id="como-funciona" className="mx-auto max-w-6xl px-6 py-20">
      <motion.h2 {...aparecer()} className="text-3xl font-black sm:text-4xl">Tres pantallas, una sola verdad.</motion.h2>
      <motion.p {...aparecer(1)} className="mt-3 max-w-2xl text-lg text-slate-600 dark:text-slate-300">Lo que carga la administración es lo que ve el vecino: el mismo número, el mismo comprobante, el mismo avance de obra.</motion.p>
      <div className="mt-10 grid gap-5 md:grid-cols-3">{PANTALLAS.map((p, i) => <motion.article key={p.quien} {...aparecer(i)}
        className="overflow-hidden rounded-3xl bg-white shadow-sm dark:bg-slate-900">
        <h3 className={`bg-gradient-to-br ${p.color} px-6 py-5 text-xl font-black text-white`}>{p.quien}</h3>
        <ul className="space-y-3 p-6">{p.puntos.map((punto) => <li key={punto} className="flex gap-2"><Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />{punto}</li>)}</ul>
      </motion.article>)}</div>
    </section>

    <section className="bg-white px-6 py-20 dark:bg-slate-950">
      <div className="mx-auto max-w-4xl">
        <motion.h2 {...aparecer()} className="text-3xl font-black sm:text-4xl">Lo que cambia frente a una app de consorcio.</motion.h2>
        <div className="mt-8 overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-sm dark:bg-slate-900"><tr><th scope="col" className="p-4"> </th>
              <th scope="col" className="p-4 text-center">Apps de consorcio habituales</th><th scope="col" className="p-4 text-center text-[#0B1B3A] dark:text-[#FFB547]">Chatboc Comunidades</th></tr></thead>
            <tbody>{COMPARACION.map(([texto, otra, nuestra], i) => <motion.tr key={texto} {...aparecer(i)} className="border-t border-slate-200 dark:border-slate-800">
              <th scope="row" className="p-4 font-medium">{texto}</th>
              <td className="p-4 text-center">{otra === 'a veces' ? <span className="text-sm text-slate-500">A veces</span>
                : otra ? <Check className="mx-auto h-5 w-5 text-emerald-600" aria-label="Sí" /> : <X className="mx-auto h-5 w-5 text-slate-400" aria-label="No" />}</td>
              <td className="p-4 text-center">{nuestra ? <Check className="mx-auto h-6 w-6 text-emerald-600" aria-label="Sí" /> : <X className="mx-auto h-5 w-5" aria-label="No" />}</td>
            </motion.tr>)}</tbody>
          </table>
        </div>
      </div>
    </section>

    <section className="mx-auto max-w-6xl px-6 py-20">
      <motion.h2 {...aparecer()} className="text-3xl font-black sm:text-4xl">Una comunidad que participa.</motion.h2>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[
        ['🗳️', 'Votan con un toque', 'Desde WhatsApp o el portal, con coeficiente y quórum.'],
        ['⭐', 'Suman puntos y medallas', 'Por votar, leer avisos y recomendar oficios.'],
        ['🛍️', 'Compran y regalan entre vecinos', 'Con consentimiento y moderación.'],
        ['🛠️', 'Se recomiendan oficios', 'El plomero que ya probó el de al lado.'],
      ].map(([emoji, titulo, texto], i) => <motion.div key={titulo} {...aparecer(i)} className="rounded-3xl bg-white p-6 shadow-sm dark:bg-slate-900">
        <span className="text-4xl" aria-hidden="true">{emoji}</span><h3 className="mt-3 text-lg font-bold">{titulo}</h3>
        <p className="mt-1 text-slate-600 dark:text-slate-300">{texto}</p></motion.div>)}</div>
    </section>

    <section className="bg-[#0B1B3A] px-6 py-20 text-center text-white">
      <motion.h2 {...aparecer()} className="mx-auto max-w-3xl text-3xl font-black sm:text-5xl">Mostrale a tus vecinos en qué se gasta cada peso.</motion.h2>
      <motion.p {...aparecer(1)} className="mx-auto mt-4 max-w-xl text-lg text-slate-300">Te armamos una demo con un edificio, un barrio y un club de ejemplo.</motion.p>
      <motion.a {...aparecer(2)} href={WHATSAPP} target="_blank" rel="noopener noreferrer"
        className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-[#25D366] px-8 py-4 text-lg font-bold text-[#0B1B3A] shadow-lg">
        <MessageCircle className="h-5 w-5" aria-hidden="true" />Escribinos por WhatsApp</motion.a>
    </section>
  </main>;
}
