import React, { Suspense, useEffect, useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { CheckCircle2, CircleDot, Loader2, MapPin, MessageCircle, Search, Truck, type LucideIcon } from 'lucide-react';
import { enlaceDemo, textoDemo } from '@/demoLinks';
import CompartirDemo from '../demos/CompartirDemo';
import TelefonoDemo, { type Globo } from '../demos/TelefonoDemo';
import { AYUDA_DE_EJEMPLO, ESTADOS, PARADA_DEMO, TIPOS, TURNO_DE_EJEMPLO, ZONA_DE_EJEMPLO, arribosDeEjemplo, avanzar, buscarCiudades, contar, reclamosDeEjemplo, sumarReclamo, type Ciudad, type EstadoReclamo, type Reclamo, type TipoReclamo } from './demoCiudad';

const MapaCiudad = React.lazy(() => import('./MapaCiudad'));
const TurnosDeEjemplo = React.lazy(() => import('./TurnosDeEjemplo'));
const NUMERO = '5492613168608';
/** One tap instead of typing: towns whose name is one of a kind in the public list. */
const EJEMPLOS = ['Ushuaia', 'Trelew', 'Tandil', 'Rafaela'];
const ICONO: Record<EstadoReclamo, LucideIcon> = { nuevo: CircleDot, en_camino: Truck, resuelto: CheckCircle2 };
const FONDO: Record<EstadoReclamo, string> = { nuevo: 'bg-red-100 text-red-950', en_camino: 'bg-amber-100 text-amber-950', resuelto: 'bg-emerald-100 text-emerald-950' };
const datosDe = (c: Ciudad) => ({ ciudad: c.nombre, provincia: c.provincia, departamento: c.departamento === c.nombre ? '' : c.departamento });

/** «Mirá tu ciudad funcionando»: a claim travels from the neighbour's phone to the map, and its news travel back. */
export default function DemoCiudad() {
  const id = useId(), quieto = useMovimientoReducido() ?? false;
  const [escrito, setTexto] = useState(() => typeof window === 'undefined' ? '' : textoDemo(new URLSearchParams(window.location.search).get('ciudad')));
  const [opciones, setOpciones] = useState<Ciudad[] | null>(null);
  const [aviso, setAviso] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [ciudad, setCiudad] = useState<Ciudad | null>(null);
  const [reclamos, setReclamos] = useState<Reclamo[]>([]);
  const [elegido, setElegido] = useState<number | null>(null);
  const [charla, setCharla] = useState<Globo[]>([]);
  const [consultas, setConsultas] = useState(0);
  const [oscuro, setOscuro] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));
  const titulo = useRef<HTMLHeadingElement>(null), pedido = useRef<AbortController | null>(null);
  useEffect(() => { const antes = document.title; document.title = 'Mirá tu ciudad funcionando · Chatboc'; return () => { document.title = antes; pedido.current?.abort(); }; }, []);
  useEffect(() => {
    const mirar = new MutationObserver(() => setOscuro(document.documentElement.classList.contains('dark')));
    mirar.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => mirar.disconnect();
  }, []);
  useEffect(() => { if (ciudad) titulo.current?.focus(); }, [ciudad]);

  const abrir = (nueva: Ciudad) => { setCiudad(nueva); setReclamos(reclamosDeEjemplo()); setElegido(null); setCharla([]); window.scrollTo({ top: 0 });
    window.history.replaceState(window.history.state, '', enlaceDemo('/municipios/probar', datosDe(nueva), window.location.origin)); };
  const buscar = async (event?: React.FormEvent, elegida?: string) => {
    event?.preventDefault();
    const texto = elegida ?? escrito;
    if (elegida) setTexto(elegida);
    if (texto.trim().length < 3) { setAviso('Escribí al menos tres letras.'); return; }
    pedido.current?.abort(); const control = new AbortController(); pedido.current = control;
    setBuscando(true); setAviso(''); setOpciones(null);
    try {
      const lista = await buscarCiudades(texto, control.signal);
      if (pedido.current !== control) return;
      // A shared link names the province too: it opens that town, not another with the same name.
      const query = event || elegida ? null : new URLSearchParams(window.location.search), provincia = query?.get('provincia'), departamento = query?.get('departamento');
      const pedida = provincia ? lista.find((c) => c.nombre === query!.get('ciudad') && c.provincia === provincia && (!departamento || c.departamento === departamento)) : undefined;
      // «Rafaela» also brings «Rafael Calzada»: when one town carries exactly the name written, that is the one.
      const exactas = lista.filter((c) => c.nombre.localeCompare(texto.trim(), 'es', { sensitivity: 'base' }) === 0);
      const unica = pedida ?? (lista.length === 1 ? lista[0] : exactas.length === 1 ? exactas[0] : undefined);
      if (unica) abrir(unica); else { setOpciones(lista); setAviso(lista.length ? `Encontramos ${lista.length}. ¿Cuál es?` : 'No la encontramos. Probá con el nombre completo de la localidad.'); }
    } catch { if (pedido.current === control) setAviso('El buscador de localidades no responde. Probá de nuevo en un momento.'); }
    finally { if (pedido.current === control) setBuscando(false); }
  };
  useEffect(() => { if (escrito) void buscar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const reclamar = (tipo: TipoReclamo) => {
    const lista = sumarReclamo(reclamos, tipo), nuevo = lista[lista.length - 1];
    setReclamos(lista); setElegido(nuevo.id);
    setCharla((antes) => [...antes, { de: 'vecino', texto: `${TIPOS[tipo].dice} 📷 📍` }, { de: 'chat', texto: `Listo, es el reclamo ${nuevo.id}. Ya lo tiene ${TIPOS[tipo].area}. Te avisamos acá.` }]);
  };
  const mover = (reclamo: Reclamo) => {
    setReclamos(avanzar(reclamos, reclamo.id)); setElegido(reclamo.id);
    if (reclamo.propio) setCharla((antes) => [...antes, { de: 'chat', texto: reclamo.estado === 'nuevo' ? `Reclamo ${reclamo.id}: la cuadrilla de ${TIPOS[reclamo.tipo].area} va en camino. 🚚` : `Reclamo ${reclamo.id}: ¡resuelto! ¿Quedó bien?` }]);
  };

  if (!ciudad) return <div className="min-h-screen bg-[#0B1B3A] px-5 py-14 text-white"><div className="mx-auto max-w-3xl">
    <h1 className="text-4xl font-black leading-tight sm:text-6xl">Mirá tu ciudad funcionando.</h1>
    <p className="mt-4 text-lg text-slate-300">Escribí tu localidad y vas a ver cómo un reclamo llega desde el WhatsApp del vecino hasta la cuadrilla, y cómo responde cuándo pasa el colectivo. Sin registrarte.</p>
    <form onSubmit={(e) => void buscar(e)} role="search" className="mt-8 rounded-3xl bg-white p-6 text-[#0B1B3A] shadow-2xl sm:p-8">
      <label htmlFor={`${id}-ciudad`} className="text-lg font-bold">¿Cuál es tu localidad?</label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row"><input id={`${id}-ciudad`} autoComplete="address-level2" maxLength={80} value={escrito} placeholder="Junín" onChange={(e) => { setTexto(e.target.value); setAviso(''); }}
        className="h-14 w-full min-w-0 shrink-0 rounded-2xl sm:w-auto sm:flex-1 sm:shrink border-2 border-slate-400 bg-white px-4 text-lg placeholder:text-slate-500 focus-visible:border-sky-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700" />
        <button type="submit" disabled={buscando} className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#FFB547] px-6 text-xl font-black shadow-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-sky-700">
          {buscando ? <Loader2 className="h-6 w-6 motion-safe:animate-spin" aria-hidden="true" /> : <Search className="h-6 w-6" aria-hidden="true" />}{buscando ? 'Buscando' : 'Buscar'}</button></div>
      <p role="status" className="mt-4 min-h-6 font-semibold">{aviso}</p>
      {!!opciones?.length && <ul className="mt-2 grid gap-2">{opciones.map((c) => <li key={`${c.lat},${c.lng}`}><button type="button" onClick={() => abrir(c)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-slate-200 px-4 py-2 text-left hover:border-sky-700 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700">
        <MapPin className="h-6 w-6 shrink-0 text-sky-700" aria-hidden="true" /><span><b className="block text-lg">{c.nombre}</b><span className="text-slate-600">{c.departamento && c.departamento !== c.nombre ? `${c.departamento}, ` : ''}{c.provincia}</span></span></button></li>)}</ul>}
      {!opciones?.length && <div className="mt-2"><p id={`${id}-atajos`} className="font-semibold">O mirá una de ejemplo:</p>
        <ul aria-labelledby={`${id}-atajos`} className="mt-2 flex flex-wrap gap-2">{EJEMPLOS.map((nombre) => <li key={nombre}><button type="button" disabled={buscando} onClick={() => void buscar(undefined, nombre)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-slate-300 px-4 font-semibold hover:border-sky-700 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700 disabled:opacity-60"><MapPin className="h-4 w-4 text-sky-700" aria-hidden="true" />{nombre}</button></li>)}</ul></div>}
      <p className="mt-4 text-sm text-slate-600">Buscamos el nombre en el servicio público de localidades del Estado nacional. No guardamos nada.</p>
    </form></div></div>;

  const numeros = contar(reclamos), orden = { nuevo: 0, en_camino: 1, resuelto: 2 };
  const visibles = [...reclamos].sort((a, b) => Number(b.propio) - Number(a.propio) || orden[a.estado] - orden[b.estado] || b.id - a.id);
  return <div className="min-h-screen bg-[#F1F5F9] px-4 py-8 text-[#0B1B3A] dark:bg-[#0B1220] dark:text-slate-100 sm:px-6"><div className="mx-auto max-w-6xl">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 ref={titulo} tabIndex={-1} className="text-3xl font-black outline-none sm:text-5xl">{ciudad.nombre}</h1>
      <p className="mt-1 text-slate-600 dark:text-slate-300">{ciudad.provincia}. Reclamos de ejemplo; no es un sitio oficial.</p></div>
      <div className="flex flex-wrap items-start gap-2"><CompartirDemo url={enlaceDemo('/municipios/probar', datosDe(ciudad))} nombre={ciudad.nombre} /><button type="button" className="min-h-11 rounded-xl border-2 border-slate-400 px-4 font-semibold hover:bg-white dark:hover:bg-slate-800" onClick={() => { setCiudad(null); setTexto(''); setOpciones(null); setAviso(''); window.history.replaceState(window.history.state, '', window.location.pathname); }}>Cambiar de ciudad</button></div></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.5fr]">
      <section aria-labelledby={`${id}-chat`} className="lg:sticky lg:top-24 lg:self-start"><h2 id={`${id}-chat`} className="mb-4 text-xl font-bold">1. El vecino escribe</h2>
        <TelefonoDemo titulo={`Asistente de ${ciudad.nombre}`} detalle="Conversación de ejemplo" saludo="¡Hola! ¿En qué te ayudo?" charla={charla}
          botones={[...(Object.keys(TIPOS) as TipoReclamo[]).map((tipo) => ({ texto: TIPOS[tipo].titulo, usada: reclamos.length >= 24, ir: () => reclamar(tipo) })),
            // Not a claim: a question answered on the spot, with the next buses at the stop.
            { texto: '¿Cuándo pasa el colectivo?', ir: () => { setCharla((antes) => [...antes, { de: 'vecino', texto: `¿Cuándo pasa el colectivo? Parada ${PARADA_DEMO}` }, { de: 'chat', texto: arribosDeEjemplo(consultas) }]); setConsultas(consultas + 1); } },
            // The phones each municipality loads for itself, answered when someone writes «ayuda».
            { texto: 'Ayuda', ir: () => setCharla((antes) => [...antes, { de: 'vecino', texto: 'Ayuda' }, { de: 'chat', texto: AYUDA_DE_EJEMPLO }]) },
            // What the municipality does in a zone and when, as each one loads it.
            { texto: 'Recolección en mi zona', ir: () => setCharla((antes) => [...antes, { de: 'vecino', texto: 'Recolección Centro' }, { de: 'chat', texto: ZONA_DE_EJEMPLO }]) },
            // Appointments: the chat hands the link; the booking itself is the third step of this page.
            { texto: 'Sacar un turno', ir: () => setCharla((antes) => [...antes, { de: 'vecino', texto: 'Quiero sacar un turno' }, { de: 'chat', texto: TURNO_DE_EJEMPLO }]) }]} /></section>
      <section aria-labelledby={`${id}-mapa`} className="grid min-w-0 content-start gap-4"><h2 id={`${id}-mapa`} className="text-xl font-bold">2. El municipio lo ve y responde</h2>
        <dl className="grid grid-cols-3 gap-2 sm:gap-3">{(Object.keys(ESTADOS) as EstadoReclamo[]).map((estado) => { const Icono = ICONO[estado]; return <div key={estado} className={`rounded-2xl p-3 sm:p-4 ${FONDO[estado]}`}><dt className="text-sm font-semibold"><Icono className="mb-1 h-5 w-5" aria-hidden="true" />{{ nuevo: 'Nuevos', en_camino: 'En camino', resuelto: 'Resueltos' }[estado]}</dt>
          <dd className="text-3xl font-black tabular-nums"><motion.span key={numeros[estado]} className="inline-block" initial={quieto ? false : { scale: 1.3 }} animate={{ scale: 1 }}>{numeros[estado]}</motion.span></dd></div>; })}</dl>
        <Suspense fallback={<div className="h-[22rem] rounded-3xl bg-slate-200 dark:bg-slate-800 sm:h-[28rem]" />}><MapaCiudad ciudad={ciudad} reclamos={reclamos} elegido={elegido} onElegir={setElegido} quieto={quieto} oscuro={oscuro} /></Suspense>
        <div className="rounded-3xl bg-white p-4 shadow-sm dark:bg-slate-900 sm:p-6"><h3 className="font-bold">Reclamos</h3>
          <ul className="mt-2 max-h-96 divide-y divide-slate-200 overflow-y-auto dark:divide-slate-700" tabIndex={0} aria-label="Reclamos">{visibles.map((r) => { const Icono = ICONO[r.estado]; return <li key={r.id} className={`flex flex-wrap items-center justify-between gap-2 px-2 py-3 ${elegido === r.id ? 'rounded-xl bg-sky-100 text-[#0B1B3A]' : ''}`}>
            <div><button type="button" className="min-h-11 text-left font-bold underline-offset-4 hover:underline" aria-pressed={elegido === r.id} onClick={() => setElegido(r.id)}>{TIPOS[r.tipo].titulo} <span className="font-normal">n.º {r.id}{r.propio ? ', recién llegado' : ''}</span></button>
              <p className="flex items-center gap-1 text-sm"><Icono className="h-4 w-4" aria-hidden="true" />{ESTADOS[r.estado]}. {TIPOS[r.tipo].area}</p></div>
            {r.estado !== 'resuelto' && <button type="button" onClick={() => mover(r)} aria-label={`${r.estado === 'nuevo' ? 'Mandar cuadrilla' : 'Marcar resuelto'}, reclamo ${r.id}`} className="min-h-11 rounded-xl bg-[#0B1B3A] px-4 font-bold text-white hover:bg-[#16305f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:bg-sky-300 dark:text-[#0B1B3A] dark:hover:bg-sky-200">{r.estado === 'nuevo' ? 'Mandar cuadrilla' : 'Marcar resuelto'}</button>}</li>; })}</ul></div></section></div>
    <section aria-labelledby={`${id}-turnos`} className="mt-10"><h2 id={`${id}-turnos`} className="text-xl font-bold">3. El vecino saca un turno solo</h2>
      <p className="mt-1 text-slate-600 dark:text-slate-300">Elige trámite, día y horario desde el celular y recibe un código. El mostrador ve quién viene cada día. Probalo: es una demostración y no se guarda nada.</p>
      <div className="mt-4 rounded-3xl bg-white p-4 text-foreground shadow-sm dark:bg-slate-900 sm:p-6">
        <Suspense fallback={<p role="status">Cargando el formulario de turnos…</p>}><TurnosDeEjemplo ciudad={ciudad.nombre} /></Suspense></div></section>
    <section className="mt-10 rounded-3xl bg-[#0B1B3A] p-6 text-center text-white sm:p-10"><h2 className="text-balance text-2xl font-black sm:text-4xl">¿Lo querés para {ciudad.nombre}?</h2>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><a href={`https://wa.me/${NUMERO}?text=${encodeURIComponent(`¡Hola! Vi la demo de Chatboc para municipios y la quiero para ${ciudad.nombre}, ${ciudad.provincia}.`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 items-center gap-2 rounded-2xl bg-[#25D366] px-6 text-lg font-bold text-[#0B1B3A]"><MessageCircle className="h-5 w-5" aria-hidden="true" />Escribinos por WhatsApp</a>
        <a href="/?probar=gobierno" className="inline-flex min-h-14 items-center rounded-2xl border-2 border-white/40 px-6 text-lg font-bold hover:bg-white/10">Probar el asistente completo</a></div></section>
  </div></div>;
}
