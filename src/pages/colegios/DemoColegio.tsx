import React, { Suspense, useEffect, useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { Baby, BookOpen, CheckCircle2, CircleDot, GraduationCap, Megaphone, MessageCircle, School, type LucideIcon } from 'lucide-react';
import { enlaceDemo, textoDemo } from '@/demoLinks';
import CompartirDemo from '../demos/CompartirDemo';
import TelefonoDemo, { type BotonDemo, type Globo } from '../demos/TelefonoDemo';
import { AVISOS, ENTREVISTAS_DE_EJEMPLO, NIVELES, armarColegio, avisar, confirmarReunion, cuentas, resolver, type Aviso, type Colegio, type Nivel, type TipoAviso } from './demoColegio';

const TurnosDeEjemplo = React.lazy(() => import('../gobiernos/TurnosDeEjemplo'));
const NUMERO = '5492613168608';
const ICONO: Record<Nivel, LucideIcon> = { jardin: Baby, primaria: BookOpen, secundaria: School, instituto: GraduationCap };
const CLAVES = Object.keys(NIVELES) as Nivel[];
const leerEnlace = () => {
  const query = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), nivel = query.get('nivel') as Nivel;
  return { nombre: textoDemo(query.get('nombre')), nivel: CLAVES.includes(nivel) ? nivel : 'primaria' as Nivel };
};
const botonPanel = 'min-h-11 rounded-xl bg-[#0B1B3A] px-4 font-bold text-white hover:bg-[#16305f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:bg-slate-200 disabled:text-slate-700 dark:bg-sky-300 dark:text-[#0B1B3A] dark:hover:bg-sky-200 dark:disabled:bg-slate-700 dark:disabled:text-slate-200';

/** «Mirá tu colegio funcionando»: a family's message reaches the right desk, and the school's answers go back. No student is ever named. */
export default function DemoColegio() {
  const id = useId(), quieto = useMovimientoReducido() ?? false;
  const [datos, setDatos] = useState(leerEnlace);
  const [colegio, setColegio] = useState<Colegio | null>(() => { const e = leerEnlace(); return e.nombre ? armarColegio(e.nombre, e.nivel) : null; });
  const [charla, setCharla] = useState<Globo[]>([]);
  const titulo = useRef<HTMLHeadingElement>(null), abierto = colegio !== null;
  useEffect(() => { const antes = document.title; document.title = 'Mirá tu colegio funcionando · Chatboc'; return () => { document.title = antes; }; }, []);
  useEffect(() => { if (abierto) titulo.current?.focus(); }, [abierto]);

  const nombre = textoDemo(datos.nombre), enlace = { nombre, nivel: datos.nivel };
  const ver = (event: React.FormEvent) => {
    event.preventDefault(); setColegio(armarColegio(nombre, datos.nivel)); setCharla([]); window.scrollTo({ top: 0 });
    if (nombre) window.history.replaceState(window.history.state, '', enlaceDemo('/colegios/probar', enlace, window.location.origin));
  };

  if (!colegio) return <div className="min-h-screen bg-[#0B1B3A] px-5 py-14 text-white"><div className="mx-auto max-w-3xl">
    <h1 className="text-4xl font-black leading-tight sm:text-6xl">Mirá tu colegio funcionando.</h1>
    <p className="mt-4 text-lg text-slate-300">Escribí como una familia y mirá cómo le llega a cada área. Sin registrarte, con datos de ejemplo.</p>
    <form onSubmit={ver} className="mt-8 grid gap-6 rounded-3xl bg-white p-6 text-[#0B1B3A] shadow-2xl sm:p-8">
      <fieldset><legend className="font-bold">¿Qué nivel es?</legend><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{CLAVES.map((clave) => { const Icono = ICONO[clave]; return <label key={clave}
        className={`flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 p-3 text-center font-bold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sky-700 ${datos.nivel === clave ? 'border-sky-700 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
        <input type="radio" name={`${id}-nivel`} className="sr-only" checked={datos.nivel === clave} onChange={() => setDatos({ ...datos, nivel: clave })} /><Icono className="h-7 w-7" aria-hidden="true" />{NIVELES[clave].titulo}</label>; })}</div></fieldset>
      <div><label htmlFor={`${id}-nombre`} className="font-bold">¿Cómo se llama?</label><input id={`${id}-nombre`} maxLength={60} autoComplete="organization" value={datos.nombre} placeholder={NIVELES[datos.nivel].ejemplo} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })}
        className="mt-2 h-14 w-full rounded-2xl border-2 border-slate-400 bg-white px-4 text-lg placeholder:text-slate-500 focus-visible:border-sky-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700" /></div>
      <button type="submit" className="min-h-14 rounded-2xl bg-[#FFB547] px-6 text-xl font-black shadow-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-sky-700">Verlo funcionando</button></form></div></div>;

  const nivel = NIVELES[colegio.nivel], numeros = cuentas(colegio);
  const hizo = (tipo: TipoAviso) => colegio.avisos.some((a) => a.propio && a.tipo === tipo);
  const decir = (...globos: Globo[]) => setCharla((antes) => [...antes, ...globos]);
  const botones: BotonDemo[] = [...(Object.keys(AVISOS) as TipoAviso[]).map((tipo) => ({ texto: AVISOS[tipo].boton, usada: hizo(tipo),
    ir: () => { setColegio(avisar(colegio, tipo)); decir({ de: 'vecino', texto: `${AVISOS[tipo].dice} (${colegio.curso})` }, { de: 'chat', texto: AVISOS[tipo].recibe }); } })),
    { texto: 'Voy a la reunión', usada: colegio.confirmo, ir: () => { setColegio(confirmarReunion(colegio)); decir({ de: 'vecino', texto: 'Voy a la reunión del jueves' }, { de: 'chat', texto: '¡Anotado! Jueves a las 18, en el salón de actos.' }); } }];
  const atender = (aviso: Aviso) => { setColegio(resolver(colegio, aviso.id)); if (aviso.propio) decir({ de: 'chat', texto: AVISOS[aviso.tipo].responde }); };
  const comunicar = () => { setColegio({ ...colegio, comunicado: true }); decir({ de: 'chat', texto: `📣 ${colegio.nombre}: mañana hay clases con horario normal. Recordá la reunión del jueves a las 18.` }); };
  const avisos = [...colegio.avisos].sort((a, b) => Number(a.listo) - Number(b.listo) || b.id - a.id);

  return <div className="min-h-screen bg-[#F1F5F9] px-4 py-8 text-[#0B1B3A] dark:bg-[#0B1220] dark:text-slate-100 sm:px-6"><div className="mx-auto max-w-6xl">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 ref={titulo} tabIndex={-1} className="text-3xl font-black outline-none sm:text-5xl">{colegio.nombre}</h1><p className="mt-1 text-slate-600 dark:text-slate-300">Avisos de ejemplo. No es un sitio del colegio.</p></div>
      <div className="flex flex-wrap items-start gap-2">{nombre && <CompartirDemo url={enlaceDemo('/colegios/probar', enlace)} nombre={colegio.nombre} />}
        <button type="button" className="min-h-11 rounded-xl border-2 border-slate-400 px-4 font-semibold hover:bg-white dark:hover:bg-slate-800" onClick={() => { setColegio(null); window.history.replaceState(window.history.state, '', window.location.pathname); }}>Cambiar los datos</button></div></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <section aria-labelledby={`${id}-chat`} className="lg:sticky lg:top-24 lg:self-start"><h2 id={`${id}-chat`} className="mb-4 text-xl font-bold">1. {nivel.quien === 'Familia' ? 'La familia escribe' : 'El estudiante escribe'}</h2>
        <TelefonoDemo titulo={colegio.nombre} detalle="Conversación de ejemplo" saludo="¡Hola! ¿En qué te ayudamos?" charla={charla} botones={botones} quien={nivel.quien} /></section>
      <section aria-labelledby={`${id}-panel`} className="grid min-w-0 content-start gap-4"><h2 id={`${id}-panel`} className="text-xl font-bold">2. El colegio lo resuelve</h2>
        <dl className="grid grid-cols-2 gap-3">{([['Faltas avisadas hoy', numeros.faltas], ['Por resolver', numeros.pendientes]] as const).map(([texto, valor]) => <div key={texto} className="rounded-2xl bg-white p-4 shadow-sm dark:bg-slate-900"><dt className="text-sm font-semibold">{texto}</dt>
          <dd className="text-3xl font-black tabular-nums sm:text-4xl"><motion.span key={valor} className="inline-block" initial={quieto ? false : { scale: 1.2 }} animate={{ scale: 1 }}>{valor}</motion.span></dd></div>)}</dl>
        <div className="rounded-3xl bg-white p-4 shadow-sm dark:bg-slate-900 sm:p-6"><h3 className="font-bold">Lo que llegó</h3>
          <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">{avisos.map((a) => { const Icono = a.listo ? CheckCircle2 : CircleDot; return <motion.li key={a.id} initial={quieto || !a.propio ? false : { opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div><p className="font-bold">{AVISOS[a.tipo].titulo}</p><p className="flex items-center gap-1 text-sm"><Icono className="h-4 w-4" aria-hidden="true" />{a.listo ? AVISOS[a.tipo].listo : 'Nuevo'}. {a.curso}</p></div>
            {!a.listo && <button type="button" onClick={() => atender(a)} aria-label={`${AVISOS[a.tipo].accion}, ${a.curso}, aviso ${a.id}`} className={botonPanel}>{AVISOS[a.tipo].accion}</button>}</motion.li>; })}</ul></div>
        <div className="rounded-3xl bg-white p-4 shadow-sm dark:bg-slate-900 sm:p-6"><h3 className="font-bold">Reunión del jueves</h3>
          <p className="mt-1">Van <b className="tabular-nums">{colegio.van}</b> de {colegio.familias} {nivel.quien === 'Familia' ? 'familias' : 'estudiantes'}</p>
          <div role="meter" aria-label="Confirmaron la reunión" aria-valuemin={0} aria-valuemax={colegio.familias} aria-valuenow={colegio.van} aria-valuetext={`${numeros.porcentaje} %`} className="mt-2 h-3 overflow-hidden rounded-r bg-slate-200 dark:bg-slate-700"><span className="block h-full rounded-r bg-sky-700 transition-all duration-500 motion-reduce:transition-none dark:bg-sky-400" style={{ width: `${colegio.van / colegio.familias * 100}%` }} /></div>
          <button type="button" disabled={colegio.comunicado} onClick={comunicar} className={`${botonPanel} mt-4 inline-flex items-center gap-2`}><Megaphone className="h-5 w-5" aria-hidden="true" />{colegio.comunicado ? 'Comunicado enviado' : 'Mandar un comunicado a todos'}</button></div></section></div>
    <section aria-labelledby={`${id}-turnos`} className="mt-10"><h2 id={`${id}-turnos`} className="text-xl font-bold">3. {nivel.quien === 'Familia' ? 'La familia pide una entrevista sola' : 'El estudiante pide un turno solo'}</h2>
      <p className="mt-1 text-slate-600 dark:text-slate-300">Elige con quién, el día y el horario desde el celular, y recibe un código. El colegio ve quién viene cada día. Probalo: es una demostración y no se guarda nada.</p>
      <div className="mt-4 rounded-3xl bg-white p-4 text-foreground shadow-sm dark:bg-slate-900 sm:p-6">
        <Suspense fallback={<p role="status">Cargando el formulario de turnos…</p>}><TurnosDeEjemplo ciudad={colegio.nombre} agendas={ENTREVISTAS_DE_EJEMPLO} donde="En tu colegio" /></Suspense></div></section>
    <section className="mt-10 rounded-3xl bg-[#0B1B3A] p-6 text-center text-white sm:p-10"><h2 className="text-balance text-2xl font-black sm:text-4xl">¿Lo querés para {nombre ? colegio.nombre : 'tu colegio'}?</h2>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><a href={`https://wa.me/${NUMERO}?text=${encodeURIComponent(`¡Hola! Vi la demo de Chatboc para colegios y la quiero para ${nombre || 'mi colegio'}.`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 items-center gap-2 rounded-2xl bg-[#25D366] px-6 text-lg font-bold text-[#0B1B3A]"><MessageCircle className="h-5 w-5" aria-hidden="true" />Escribinos por WhatsApp</a>
        <a href="/?probar=educacion" className="inline-flex min-h-14 items-center rounded-2xl border-2 border-white/40 px-6 text-lg font-bold hover:bg-white/10">Probar el asistente completo</a></div></section>
  </div></div>;
}
