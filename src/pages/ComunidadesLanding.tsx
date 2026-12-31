import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import AgendaFlowPreview from '@/components/comunidades/AgendaFlowPreview';
import { Check, DoorOpen, MessageCircle, Package, Play, ShieldCheck, X } from 'lucide-react';
import TableroEjemplo from './comunidades/TableroEjemplo';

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
  const quieto = useMovimientoReducido();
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
  { quien: 'El vecino, por WhatsApp', color: 'from-[#008069] to-emerald-800', puntos: ['Saldo y cómo pagar, sin app ni contraseña', 'Reclamos con foto y seguimiento', 'Reservas, votaciones y visitas', 'Responde en español, portugués e inglés'] },
  { quien: 'El vecino, en su portal', color: 'from-blue-600 to-indigo-700', puntos: ['Todos sus edificios, barrios y clubes juntos', '«¿En qué se gastó?» con cada comprobante', 'Obras con fotos de antes y después', 'Mercado vecinal y oficios de confianza'] },
  { quien: 'La administración', color: 'from-amber-700 to-orange-700', puntos: ['Prioridades de hoy, armadas con los datos', 'Expensas, cobranza y planes de pago', 'Vencimientos obligatorios con semáforo', 'Rendición de cuentas lista para el consejo'] },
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
  ['Pase de visita con código, sin que la visita instale nada', 'a veces', true],
  ['Paquetes que se entregan solo con el código del dueño', false, true],
];

const PASOS_PORTERIA = [
  { quien: 'Vecino', texto: 'Autoriza a Carla para hoy desde su portal o por WhatsApp.' },
  { quien: 'Carla', texto: 'Recibe el mensaje con su código de 6 cifras.' },
  { quien: 'Portería', texto: 'Escribe el código, toca «Dejar pasar» y queda registrado.' },
];

/** The gate, in three beats: the neighbour lets someone in, the visitor gets a code, the guard checks it. */
function Porteria({ quieto }: { quieto: boolean | null }) {
  const [paso, setPaso] = useState(quieto ? 2 : 0);
  const [auto, setAuto] = useState(!quieto);
  useEffect(() => {
    if (!auto) return undefined;
    const timer = window.setTimeout(() => setPaso((p) => (p + 1) % 3), paso === 2 ? 3600 : 2400);
    return () => window.clearTimeout(timer);
  }, [paso, auto]);
  const codigo = ['4', '8', '2', '9', '1', '3'];
  return <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
    <ol className="space-y-3">{PASOS_PORTERIA.map((p, i) => <li key={p.quien}>
      <button type="button" onClick={() => { setAuto(false); setPaso(i); }} aria-pressed={paso === i}
        className={`flex w-full items-start gap-4 rounded-3xl p-5 text-left transition-all duration-300 motion-reduce:transition-none ${paso === i
          ? 'scale-[1.02] bg-white text-[#0B1B3A] shadow-xl' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-lg font-black ${paso >= i ? 'bg-[#25D366] text-[#0B1B3A]' : 'bg-white/10'}`}>
          {paso > i ? <Check className="h-5 w-5" aria-hidden="true" /> : i + 1}</span>
        <span><span className="block text-lg font-bold">{p.quien}</span><span className="block">{p.texto}</span></span>
      </button></li>)}</ol>
    <div className="relative mx-auto h-[360px] w-full max-w-md" aria-live="polite">
      {paso === 0 && <motion.div key="p0" initial={quieto ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="absolute inset-0 m-auto h-fit rounded-[2rem] bg-white p-6 text-[#0B1B3A] shadow-2xl">
        <p className="flex items-center gap-2 font-bold"><DoorOpen className="h-6 w-6 text-violet-600" aria-hidden="true" />Autorizar una visita</p>
        <p className="mt-4 rounded-2xl border-2 border-violet-500 px-4 py-3 text-lg">Carla (amiga)</p>
        <div className="mt-3 grid grid-cols-2 gap-2"><span className="rounded-xl bg-violet-600 py-2.5 text-center font-bold text-white">Hoy</span>
          <span className="rounded-xl bg-slate-100 py-2.5 text-center font-bold">Mañana</span></div>
        <motion.span initial={quieto ? false : { scale: 1 }} animate={quieto ? undefined : { scale: [1, 0.94, 1] }} transition={{ delay: 1.2, duration: 0.4 }}
          className="mt-4 block rounded-2xl bg-violet-600 py-3.5 text-center text-lg font-bold text-white">Autorizar</motion.span>
      </motion.div>}
      {paso === 1 && <motion.div key="p1" initial={quieto ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
        className="absolute inset-0 m-auto h-fit rounded-[2rem] bg-[#E7FFDB] p-6 text-[#0B1B3A] shadow-2xl">
        <p className="text-sm font-semibold text-emerald-700">WhatsApp</p>
        <p className="mt-3 rounded-2xl rounded-tl-sm bg-white p-4 shadow">Hola Carla, ya te autoricé para entrar hoy a Barrio Los Álamos. En la entrada decí el código:</p>
        <p className="mt-4 flex justify-center gap-1 font-mono text-3xl font-black sm:gap-1.5 sm:text-4xl" aria-label="4 8 2 9 1 3">
          {codigo.map((n, i) => <motion.span key={i} initial={quieto ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.1 }}
            className={`rounded-xl bg-white px-2 py-1 shadow sm:px-2.5 ${i === 3 ? 'ml-1.5' : ''}`}>{n}</motion.span>)}</p>
      </motion.div>}
      {paso === 2 && <motion.div key="p2" initial={quieto ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="absolute inset-0 m-auto h-fit rounded-[2rem] bg-white p-6 text-[#0B1B3A] shadow-2xl">
        <p className="flex items-center gap-2 font-bold"><ShieldCheck className="h-6 w-6 text-[#0B1B3A]" aria-hidden="true" />Portería · Visitas de hoy</p>
        <div className="mt-4 flex gap-2"><span className="flex-1 rounded-2xl border-2 border-slate-200 py-3 text-center font-mono text-2xl font-black tracking-[0.3em]">482 913</span>
          <span className="flex items-center rounded-2xl bg-violet-600 px-4 font-bold text-white">Dejar pasar</span></div>
        <motion.p initial={quieto ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.9, type: 'spring', stiffness: 260, damping: 16 }}
          className="mt-4 rounded-2xl bg-emerald-100 p-4 text-center text-lg font-bold text-emerald-800">✅ Ingresó Carla · Lote 8</motion.p>
        <p className="mt-3 flex items-center gap-2 text-sm text-slate-600"><Package className="h-4 w-4" aria-hidden="true" />Los paquetes se entregan igual: con el código de 4 cifras del dueño.</p>
      </motion.div>}
    </div>
  </div>;
}

/** Chatboc Comunidades: the product page for property managers. */
export default function ComunidadesLanding() {
  const quieto = useMovimientoReducido();
  const aparecer = (i = 0) => (quieto ? {} : { initial: { opacity: 0, y: 18 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' },
    transition: { duration: 0.45, delay: 0.06 * i } });
  return <div className="bg-[#F7F9FC] text-[#0B1B3A] dark:bg-[#0B1B3A] dark:text-slate-100">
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
            <a href="/comunidades/probar" className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-4 text-lg font-bold text-[#0B1B3A] shadow-lg transition hover:-translate-y-0.5 motion-reduce:transition-none">
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />Mirá tu edificio funcionando</a>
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

    <section id="tablero" className="bg-gradient-to-b from-[#EAF4FF] to-[#F7F9FC] px-6 py-20 dark:from-slate-950 dark:to-[#0B1B3A]">
      <div className="mx-auto max-w-6xl">
        <motion.p {...aparecer()} className="font-semibold text-sky-700 dark:text-[#3BA9FF]">Para la asamblea y el consejo</motion.p>
        <motion.h2 {...aparecer(1)} className="mt-2 text-3xl font-black sm:text-4xl">Mostrá cuánto participa tu comunidad.</motion.h2>
        <motion.p {...aparecer(2)} className="mb-8 mt-3 max-w-2xl text-lg text-slate-600 dark:text-slate-300">Vecinos activos, pago a término, votos y avisos leídos, mes a mes. Elegí una comunidad de ejemplo:</motion.p>
        <motion.div {...aparecer(3)}><TableroEjemplo /></motion.div>
      </div>
    </section>

    <section id="agenda" className="bg-gradient-to-br from-[#075E54] to-[#0B1B3A] px-6 py-20 text-white">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <motion.h2 {...aparecer()} className="text-3xl font-black sm:text-4xl">Agendá sin salir de WhatsApp.</motion.h2>
          <motion.p {...aparecer(1)} className="mt-3 max-w-xl text-lg text-emerald-50/90">El vecino escribe «quiero reservar el SUM» y se abre un formulario dentro del chat: elige el espacio, el día en un calendario y el turno. Sin enlaces, sin apps, sin escribir fechas.</motion.p>
          <ul className="mt-8 space-y-4">{[
            ['Espacios comunes', 'SUM, parrilla o cancha. Los días completos aparecen tachados y, si justo se ocupó, le dice qué turnos quedan.'],
            ['Actividades y clases', 'Se anota o anota a alguien de su casa. Sin cupo, queda en lista de espera con su puesto.'],
            ['Visitas', 'Carga quién viene y qué día, y recibe el código de 6 cifras para la entrada.'],
          ].map(([titulo, texto], i) => <motion.li key={titulo} {...aparecer(i + 2)} className="flex gap-3">
            <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-[#0B1B3A]"><Check className="h-4 w-4" aria-hidden="true" /></span>
            <span><span className="block text-lg font-bold">{titulo}</span><span className="block text-emerald-50/80">{texto}</span></span></motion.li>)}</ul>
          <motion.p {...aparecer(5)} className="mt-6 text-sm text-emerald-50/85">Son formularios nativos de WhatsApp (WhatsApp Flows), con la marca de cada administración.</motion.p>
        </div>
        <AgendaFlowPreview />
      </div>
    </section>

    <section className="bg-[#0B1B3A] px-6 py-20 text-white">
      <div className="mx-auto max-w-6xl">
        <motion.h2 {...aparecer()} className="text-3xl font-black sm:text-4xl">La entrada, sin planillas ni llamadas.</motion.h2>
        <motion.p {...aparecer(1)} className="mb-10 mt-3 max-w-2xl text-lg text-slate-300">El vecino autoriza, la visita recibe un código y portería lo valida. Queda todo registrado, y la visita no instala nada.</motion.p>
        <Porteria quieto={quieto} />
      </div>
    </section>

    <section className="bg-white px-6 py-20 dark:bg-slate-950">
      <div className="mx-auto max-w-4xl">
        <motion.h2 {...aparecer()} className="text-3xl font-black sm:text-4xl">Lo que cambia frente a una app de consorcio.</motion.h2>
        <div className="mt-8 overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800">
          <table className="w-full table-fixed text-left" lang="es">
            <thead className="bg-slate-50 text-sm dark:bg-slate-900"><tr><th scope="col" className="w-[44%] p-2.5 sm:p-4"><span className="sr-only">Qué se compara</span></th>
              <th scope="col" className="hyphens-auto p-2.5 text-center text-xs [overflow-wrap:anywhere] sm:p-4 sm:text-sm">Apps de consorcio habituales</th><th scope="col" className="hyphens-auto p-2.5 text-center text-xs text-[#0B1B3A] [overflow-wrap:anywhere] dark:text-[#FFB547] sm:p-4 sm:text-sm">Chatboc Comunidades</th></tr></thead>
            <tbody>{COMPARACION.map(([texto, otra, nuestra], i) => <motion.tr key={texto} {...aparecer(i)} className="border-t border-slate-200 dark:border-slate-800">
              <th scope="row" className="p-2.5 text-sm font-medium sm:p-4 sm:text-base">{texto}</th>
              <td className="p-2.5 text-center sm:p-4">{otra === 'a veces' ? <span className="text-sm text-slate-600 dark:text-slate-300">A veces</span>
                : otra ? <Check className="mx-auto h-5 w-5 text-emerald-600" aria-label="Sí" /> : <X className="mx-auto h-5 w-5 text-slate-400" aria-label="No" />}</td>
              <td className="p-2.5 text-center sm:p-4">{nuestra ? <Check className="mx-auto h-6 w-6 text-emerald-600" aria-label="Sí" /> : <X className="mx-auto h-5 w-5" aria-label="No" />}</td>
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
  </div>;
}
