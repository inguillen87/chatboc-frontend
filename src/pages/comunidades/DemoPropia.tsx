import React, { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { AlertTriangle, ArrowLeft, Building2, CalendarCheck, Check, Home, MessageCircle, Trees, Trophy, Wallet, type LucideIcon } from 'lucide-react';
import { enlaceDemo, textoDemo } from '@/demoLinks';
import CompartirDemo from '../demos/CompartirDemo';
import TelefonoDemo, { type Globo } from '../demos/TelefonoDemo';
import { vocabularioDe } from '@/pages/admin/comunidades/vocabulario';
import { TOPE, aplicar, armarDemo, cuentas, mensajeInteres, pesos, type Accion, type EstadoDemo, type TipoDemo } from './demoPropia';

const NUMERO = '5492613168608';
const TIPOS: { clave: TipoDemo; titulo: string; ejemplo: string; icono: LucideIcon }[] = [
  { clave: 'consorcio', titulo: 'Edificio', ejemplo: 'Edificio Mirador', icono: Building2 }, { clave: 'barrio_cerrado', titulo: 'Barrio cerrado', ejemplo: 'Barrio Los Álamos', icono: Trees },
  { clave: 'complejo', titulo: 'Complejo', ejemplo: 'Complejo Las Acacias', icono: Home }, { clave: 'club', titulo: 'Club', ejemplo: 'Club del Parque', icono: Trophy }];

/** «?nombre=…&tipo=…» opens the demo already set up for one client. */
function pedidoDelEnlace() {
  const base = { tipo: 'consorcio' as TipoDemo, nombre: '', pisos: '6', porPiso: '4', total: '20' };
  if (typeof window === 'undefined') return { pedido: base, armado: false };
  const query = new URLSearchParams(window.location.search), numero = (clave: string, defecto: string) => /^\d{1,3}$/.test(query.get(clave) ?? '') ? query.get(clave)! : defecto;
  const nombre = textoDemo(query.get('nombre')), tipo = TIPOS.find((t) => t.clave === query.get('tipo'))?.clave ?? base.tipo;
  return { pedido: { tipo, nombre, pisos: numero('pisos', '6'), porPiso: numero('porPiso', '4'), total: numero('total', '20') }, armado: !!nombre };
}
const armar = (p: ReturnType<typeof pedidoDelEnlace>['pedido']) => armarDemo({ ...p, nombre: textoDemo(p.nombre), pisos: Number(p.pisos), porPiso: Number(p.porPiso), total: Number(p.total) });
const inicial = (e: EstadoDemo) => (e.unidades.find((u) => u.debe) ?? e.unidades[0]).codigo;

/** «Mirá tu edificio funcionando»: the visitor's own community, with example data and nothing stored or sent. */
export default function DemoPropia() {
  const id = useId(), quieto = useMovimientoReducido();
  const [pedido, setPedido] = useState(() => pedidoDelEnlace().pedido);
  const [estado, setEstado] = useState<EstadoDemo | null>(() => { const e = pedidoDelEnlace(); return e.armado ? armar(e.pedido) : null; });
  const [elegida, setElegida] = useState(() => estado ? inicial(estado) : '');
  const [charla, setCharla] = useState<Globo[]>([]);
  const titulo = useRef<HTMLHeadingElement>(null), telefono = useRef<HTMLElement>(null);
  useEffect(() => {
    const antes = document.title; document.title = 'Mirá tu edificio funcionando · Chatboc Comunidades';
    return () => { document.title = antes; };
  }, []);
  useEffect(() => { if (estado) titulo.current?.focus(); }, [estado?.nombre, estado?.unidades.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const ver = (event: React.FormEvent) => {
    event.preventDefault();
    const nuevo = armar(pedido);
    setEstado(nuevo); setElegida(inicial(nuevo)); setCharla([]);
    if (textoDemo(pedido.nombre)) window.history.replaceState(window.history.state, '', enlaceDemo('/comunidades/probar', enlace(), window.location.origin));
    window.scrollTo({ top: 0 });
  };
  const enlace = () => ({ nombre: textoDemo(pedido.nombre), tipo: pedido.tipo, ...(pedido.tipo === 'consorcio' ? { pisos: pedido.pisos, porPiso: pedido.porPiso } : { total: pedido.total }) });
  const elegir = (codigo: string) => {
    setElegida(codigo); setCharla([]);
    if (window.innerWidth < 1024) telefono.current?.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
  };
  const decir = (vecino: string, respuesta: string, accion?: Accion) => {
    setCharla((antes) => [...antes, { de: 'vecino', texto: vecino }, { de: 'chat', texto: respuesta }]);
    if (accion) setEstado((antes) => antes && aplicar(antes, accion));
  };
  const campo = 'mt-2 h-14 w-full rounded-2xl border-2 border-slate-300 bg-white px-4 text-lg text-[#0B1B3A] focus-visible:border-sky-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700';

  if (!estado) return <div className="min-h-screen bg-[#0B1B3A] px-5 py-12 text-white">
    <div className="mx-auto max-w-3xl">
      <a href="/comunidades" className="inline-flex min-h-11 items-center gap-2 font-semibold text-slate-200 hover:underline"><ArrowLeft className="h-5 w-5" aria-hidden="true" />Chatboc Comunidades</a>
      <h1 className="mt-4 text-4xl font-black leading-tight sm:text-6xl">Mirá tu edificio funcionando.</h1>
      <p className="mt-4 text-lg text-slate-300">Sin registrarte. Usamos datos de ejemplo y no guardamos nada.</p>
      <form onSubmit={ver} className="mt-8 grid gap-6 rounded-3xl bg-white p-6 text-[#0B1B3A] shadow-2xl sm:p-8">
        <fieldset><legend className="font-bold">¿Qué administrás?</legend><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{TIPOS.map(({ clave, titulo: texto, icono: Icono }) => <label key={clave}
          className={`flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 p-3 text-center font-bold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sky-700 ${pedido.tipo === clave ? 'border-sky-700 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
          <input type="radio" name={`${id}-tipo`} className="sr-only" checked={pedido.tipo === clave} onChange={() => setPedido({ ...pedido, tipo: clave })} /><Icono className="h-7 w-7" aria-hidden="true" />{texto}</label>)}</div></fieldset>
        <div><label htmlFor={`${id}-nombre`} className="font-bold">¿Cómo se llama?</label><input id={`${id}-nombre`} maxLength={60} autoComplete="off" className={campo} value={pedido.nombre} placeholder={TIPOS.find((t) => t.clave === pedido.tipo)?.ejemplo} onChange={(e) => setPedido({ ...pedido, nombre: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-4">{((pedido.tipo === 'consorcio' ? [['pisos', 'Pisos'], ['porPiso', 'Por piso']] : [['total', `¿Cuántos ${vocabularioDe(pedido.tipo).unidades}?`]]) as ['pisos' | 'porPiso' | 'total', string][]).map(([clave, texto]) => <div key={clave}>
          <label htmlFor={`${id}-${clave}`} className="font-bold">{texto}</label><input id={`${id}-${clave}`} type="number" inputMode="numeric" required min={1} max={TOPE[clave]} className={campo} value={pedido[clave]} onChange={(e) => setPedido({ ...pedido, [clave]: e.target.value })} /></div>)}</div>
        <button type="submit" className="min-h-14 rounded-2xl bg-[#FFB547] px-6 text-xl font-black text-[#0B1B3A] shadow-lg transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-sky-700 motion-reduce:transform-none">Verlo funcionando</button>
      </form></div></div>;

  const voz = vocabularioDe(estado.tipo), numeros = cuentas(estado), unidad = estado.unidades.find((u) => u.codigo === elegida) ?? estado.unidades[0];
  const pisos: string[] = Array.from(new Set<string>(estado.unidades.map((u) => u.piso))).reverse();
  const cajas: [string, string, LucideIcon][] = [['Cobrado', `${numeros.porcentaje} %`, Wallet], ['Reclamos abiertos', String(numeros.reclamos), AlertTriangle], ['Por cobrar', pesos(numeros.falta), CalendarCheck]];
  const botones: { texto: string; ir: () => void; usada: boolean }[] = [
    { texto: '¿Cuánto debo?', usada: false, ir: () => decir('¿Cuánto debo?', unidad.debe ? `${unidad.codigo} debe ${pesos(unidad.debe)} de este mes.` : `${unidad.codigo} está al día. ¡Gracias!`) },
    { texto: 'Ya pagué', usada: !unidad.debe, ir: () => decir('Ya pagué, te mando el comprobante 📎', `Recibido. Anotamos ${pesos(unidad.debe)} y le avisamos a la administración.`, { hace: 'pagar', unidad: unidad.codigo }) },
    { texto: 'Hacer un reclamo', usada: !!unidad.reclamo, ir: () => decir('No anda la luz del pasillo', 'Registramos tu reclamo. Te avisamos acá cuando cambie el estado.', { hace: 'reclamar', unidad: unidad.codigo }) },
    { texto: 'Reservar el SUM', usada: !!estado.reservado, ir: () => decir('Quiero el SUM el sábado', 'Listo, el SUM es tuyo el sábado de 20 a 24.', { hace: 'reservar', unidad: unidad.codigo }) }];

  return <div className="min-h-screen bg-[#F1F5F9] px-4 py-8 text-[#0B1B3A] dark:bg-[#0B1220] dark:text-slate-100 sm:px-6"><div className="mx-auto max-w-6xl">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 ref={titulo} tabIndex={-1} className="text-3xl font-black outline-none sm:text-5xl">{estado.nombre}</h1><p className="mt-1 text-slate-600 dark:text-slate-300">Datos de ejemplo. No se guarda ni se manda nada.</p></div>
      <div className="flex flex-wrap items-start gap-2">{textoDemo(pedido.nombre) && <CompartirDemo url={enlaceDemo('/comunidades/probar', enlace())} nombre={estado.nombre} />}<button type="button" className="min-h-11 rounded-xl border-2 border-slate-400 px-4 font-semibold hover:bg-white dark:hover:bg-slate-800" onClick={() => { setEstado(null); window.history.replaceState(window.history.state, '', window.location.pathname); }}>Cambiar los datos</button></div></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
      <section aria-labelledby={`${id}-panel`} className="grid content-start gap-4">
        <h2 id={`${id}-panel`} className="text-xl font-bold">Lo que ve la administración</h2>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">{cajas.map(([texto, valor, Icono]) => <div key={texto} className="rounded-2xl bg-white p-3 last:col-span-2 sm:last:col-span-1 shadow-sm dark:bg-slate-900 sm:p-4"><dt className="text-sm font-semibold"><Icono className="mb-1 h-5 w-5" aria-hidden="true" />{texto}</dt>
          <dd className="text-2xl font-black tabular-nums sm:text-xl xl:text-3xl"><motion.span key={valor} className="inline-block" initial={quieto ? false : { scale: 1.1 }} animate={{ scale: 1 }}>{valor}</motion.span></dd></div>)}</dl>
        <div className="rounded-3xl bg-white p-4 shadow-sm dark:bg-slate-900 sm:p-6">
          <p className="mb-3 font-semibold">Tocá {estado.tipo === 'consorcio' ? 'una ventana' : `un ${voz.unidad}`} y hablá como ese vecino.</p>
          <div className={estado.tipo === 'consorcio' ? 'grid gap-2' : 'flex flex-wrap gap-2'}>{pisos.map((piso) => <div key={piso || 'todas'} className={estado.tipo === 'consorcio' ? 'grid gap-2' : 'contents'}
            style={estado.tipo === 'consorcio' ? { gridTemplateColumns: `repeat(${estado.unidades.filter((u) => u.piso === piso).length}, minmax(0, 1fr))` } : undefined}>
            {estado.unidades.filter((u) => u.piso === piso).map((u) => <button key={u.codigo} type="button" aria-pressed={u.codigo === unidad.codigo} onClick={() => elegir(u.codigo)}
              aria-label={`${u.codigo}: ${u.debe ? 'debe el mes' : 'al día'}${u.reclamo ? ', con un reclamo' : ''}`}
              className={`flex min-h-12 min-w-0 flex-col items-center justify-center rounded-lg border-2 px-1 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 sm:text-sm ${estado.tipo === 'consorcio' ? '' : 'w-[5.2rem]'} ${u.debe
                ? 'border-amber-400 bg-amber-100 text-amber-950' : 'border-emerald-300 bg-emerald-100 text-emerald-950'} ${u.codigo === unidad.codigo ? 'ring-4 ring-sky-600 dark:ring-sky-400' : ''}`}>
              <span className="max-w-full truncate">{u.codigo}</span><span className="flex items-center gap-1" aria-hidden="true">{u.debe ? '$' : <Check className="h-3.5 w-3.5" />}{u.reclamo && <AlertTriangle className="h-3.5 w-3.5" />}</span></button>)}</div>)}</div>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Referencias"><li className="flex items-center gap-1"><Check className="h-4 w-4" aria-hidden="true" />Al día</li><li><b aria-hidden="true">$ </b>Debe el mes</li><li className="flex items-center gap-1"><AlertTriangle className="h-4 w-4" aria-hidden="true" />Con un reclamo</li></ul></div>
        <div className="rounded-3xl bg-white p-4 shadow-sm dark:bg-slate-900 sm:p-6"><h3 className="font-bold">Lo último que pasó</h3>
          <ul aria-live="polite" className="mt-2 grid gap-2">{estado.novedades.length ? estado.novedades.slice(0, 5).map((texto) => <motion.li key={texto} initial={quieto ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="rounded-xl bg-sky-100 px-3 py-2 font-medium text-sky-950">{texto}</motion.li>)
            : <li className="text-slate-600 dark:text-slate-300">Escribí algo desde el teléfono y aparece acá.</li>}</ul></div>
      </section>
      <section ref={telefono} aria-labelledby={`${id}-chat`} className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
        <h2 id={`${id}-chat`} className="mb-4 text-xl font-bold">Lo que hace el vecino</h2>
        <TelefonoDemo titulo={estado.nombre} detalle={`Escribe ${unidad.codigo}`} saludo={`¡Hola! Soy el asistente de ${estado.nombre}. ¿Qué necesitás?`} charla={charla} botones={botones} alto="h-72" />
      </section></div>
    <section className="mt-10 rounded-3xl bg-[#0B1B3A] p-6 text-center text-white sm:p-10"><h2 className="text-balance text-2xl font-black sm:text-4xl">¿Lo querés para {/^Tu /.test(estado.nombre) ? 'tu comunidad' : estado.nombre}?</h2>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><a href={`https://wa.me/${NUMERO}?text=${encodeURIComponent(mensajeInteres(estado))}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 items-center gap-2 rounded-2xl bg-[#25D366] px-6 text-lg font-bold text-[#0B1B3A]"><MessageCircle className="h-5 w-5" aria-hidden="true" />Escribinos por WhatsApp</a>
        <a href="/?probar=comunidades" className="inline-flex min-h-14 items-center rounded-2xl border-2 border-white/40 px-6 text-lg font-bold hover:bg-white/10">Probar el asistente completo</a></div></section>
  </div></div>;
}
