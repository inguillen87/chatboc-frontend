import React, { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { AlertTriangle, CheckCircle2, ChefHat, CircleDot, MessageCircle, Pizza, Shirt, ShoppingBasket, Wrench, type LucideIcon } from 'lucide-react';
import { enlaceDemo, textoDemo } from '@/demoLinks';
import CompartirDemo from '../demos/CompartirDemo';
import TelefonoDemo, { type BotonDemo, type Globo } from '../demos/TelefonoDemo';
import { ESTADOS, POCO, RUBROS, armarComercio, avanzar, confirmar, pesos, quedan, sumar, totalCarrito, type Comercio, type EstadoPedido, type Pedido, type Rubro } from './demoComercio';

const NUMERO = '5492613168608';
const ICONO_RUBRO: Record<Rubro, LucideIcon> = { comida: Pizza, almacen: ShoppingBasket, ropa: Shirt, ferreteria: Wrench };
const ICONO: Record<EstadoPedido, LucideIcon> = { nuevo: CircleDot, preparando: ChefHat, entregado: CheckCircle2 };
const CLAVES = Object.keys(RUBROS) as Rubro[];
const leerEnlace = () => {
  const query = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), rubro = query.get('rubro') as Rubro;
  return { nombre: textoDemo(query.get('nombre')), rubro: CLAVES.includes(rubro) ? rubro : 'comida' as Rubro };
};

/** «Mirá tu comercio funcionando»: an order goes from the customer's phone to the counter, stock included, and its news go back. */
export default function DemoComercio() {
  const id = useId(), quieto = useMovimientoReducido() ?? false;
  const [datos, setDatos] = useState(leerEnlace);
  const [comercio, setComercio] = useState<Comercio | null>(() => { const e = leerEnlace(); return e.nombre ? armarComercio(e.nombre, e.rubro) : null; });
  const [charla, setCharla] = useState<Globo[]>([]);
  const titulo = useRef<HTMLHeadingElement>(null), abierto = comercio !== null;
  useEffect(() => { const antes = document.title; document.title = 'Mirá tu comercio funcionando · Chatboc'; return () => { document.title = antes; }; }, []);
  useEffect(() => { if (abierto) titulo.current?.focus(); }, [abierto]);

  const nombre = textoDemo(datos.nombre), enlace = { nombre, rubro: datos.rubro };
  const ver = (event: React.FormEvent) => {
    event.preventDefault(); setComercio(armarComercio(nombre, datos.rubro)); setCharla([]); window.scrollTo({ top: 0 });
    if (nombre) window.history.replaceState(window.history.state, '', enlaceDemo('/comercios/probar', enlace, window.location.origin));
  };
  const decir = (vecino: string, chat: string) => setCharla((antes) => [...antes, { de: 'vecino', texto: vecino }, { de: 'chat', texto: chat }]);

  if (!comercio) return <div className="min-h-screen bg-[#0B1B3A] px-5 py-14 text-white"><div className="mx-auto max-w-3xl">
    <h1 className="text-4xl font-black leading-tight sm:text-6xl">Mirá tu comercio funcionando.</h1>
    <p className="mt-4 text-lg text-slate-300">Hacé un pedido como si fueras tu cliente y mirá cómo llega al mostrador. Sin registrarte, con datos de ejemplo.</p>
    <form onSubmit={ver} className="mt-8 grid gap-6 rounded-3xl bg-white p-6 text-[#0B1B3A] shadow-2xl sm:p-8">
      <fieldset><legend className="font-bold">¿Qué vendés?</legend><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{CLAVES.map((clave) => { const Icono = ICONO_RUBRO[clave]; return <label key={clave}
        className={`flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 p-3 text-center font-bold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sky-700 ${datos.rubro === clave ? 'border-sky-700 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
        <input type="radio" name={`${id}-rubro`} className="sr-only" checked={datos.rubro === clave} onChange={() => setDatos({ ...datos, rubro: clave })} /><Icono className="h-7 w-7" aria-hidden="true" />{RUBROS[clave].titulo}</label>; })}</div></fieldset>
      <div><label htmlFor={`${id}-nombre`} className="font-bold">¿Cómo se llama?</label><input id={`${id}-nombre`} maxLength={60} autoComplete="organization" value={datos.nombre} placeholder={RUBROS[datos.rubro].ejemplo} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })}
        className="mt-2 h-14 w-full rounded-2xl border-2 border-slate-400 bg-white px-4 text-lg placeholder:text-slate-500 focus-visible:border-sky-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700" /></div>
      <button type="submit" className="min-h-14 rounded-2xl bg-[#FFB547] px-6 text-xl font-black shadow-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-sky-700">Verlo funcionando</button></form></div></div>;

  const total = totalCarrito(comercio), siguiente = Math.max(...comercio.pedidos.map((x) => x.id)) + 1;
  const botones: BotonDemo[] = [...comercio.productos.map((x) => ({ texto: `${x.signo} ${x.nombre}`, detalle: quedan(comercio, x.id) ? pesos(x.precio) : 'Agotado', usada: quedan(comercio, x.id) < 1,
    ir: () => { const nuevo = sumar(comercio, x.id); setComercio(nuevo); decir(`Quiero ${x.nombre.toLowerCase()}`, `Sumado. Llevás ${pesos(totalCarrito(nuevo))}. ¿Algo más?`); } })),
    { texto: total ? `Confirmar pedido, ${pesos(total)}` : 'Confirmar pedido', usada: !total, ir: () => { setComercio(confirmar(comercio)); decir('Eso es todo, gracias', `¡Listo! Es el pedido ${siguiente}, ${pesos(total)}. Te avisamos cuando esté.`); } }];
  const mover = (pedido: Pedido) => {
    setComercio(avanzar(comercio, pedido.id));
    if (pedido.propio) setCharla((antes) => [...antes, { de: 'chat', texto: pedido.estado === 'nuevo' ? `Ya estamos preparando tu pedido ${pedido.id}. 🙌` : `Pedido ${pedido.id} entregado. ¡Gracias por comprar en ${comercio.nombre}!` }]);
  };
  const pedidos = [...comercio.pedidos].sort((a, b) => Number(a.estado === 'entregado') - Number(b.estado === 'entregado') || b.id - a.id);
  const cajas: [string, string][] = [['Vendido hoy', pesos(comercio.vendido)], ['Pedidos nuevos', String(comercio.pedidos.filter((x) => x.estado === 'nuevo').length)]];

  return <div className="min-h-screen bg-[#F1F5F9] px-4 py-8 text-[#0B1B3A] dark:bg-[#0B1220] dark:text-slate-100 sm:px-6"><div className="mx-auto max-w-6xl">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 ref={titulo} tabIndex={-1} className="text-3xl font-black outline-none sm:text-5xl">{comercio.nombre}</h1><p className="mt-1 text-slate-600 dark:text-slate-300">Productos y precios de ejemplo. No se guarda ni se cobra nada.</p></div>
      <div className="flex flex-wrap items-start gap-2">{nombre && <CompartirDemo url={enlaceDemo('/comercios/probar', enlace)} nombre={comercio.nombre} />}
        <button type="button" className="min-h-11 rounded-xl border-2 border-slate-400 px-4 font-semibold hover:bg-white dark:hover:bg-slate-800" onClick={() => { setComercio(null); window.history.replaceState(window.history.state, '', window.location.pathname); }}>Cambiar los datos</button></div></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <section aria-labelledby={`${id}-chat`} className="lg:sticky lg:top-24 lg:self-start"><h2 id={`${id}-chat`} className="mb-4 text-xl font-bold">1. Tu cliente pide</h2>
        <TelefonoDemo titulo={comercio.nombre} detalle="Conversación de ejemplo" saludo={`¡Hola! Bienvenido a ${comercio.nombre}. ¿Qué te preparo?`.replace('te preparo', comercio.rubro === 'comida' ? 'te preparo' : 'necesitás')} charla={charla} botones={botones} quien="Cliente" /></section>
      <section aria-labelledby={`${id}-panel`} className="grid min-w-0 content-start gap-4"><h2 id={`${id}-panel`} className="text-xl font-bold">2. Vos lo recibís y avisás</h2>
        <dl className="grid grid-cols-2 gap-3">{cajas.map(([texto, valor]) => <div key={texto} className="rounded-2xl bg-white p-4 shadow-sm dark:bg-slate-900"><dt className="text-sm font-semibold">{texto}</dt>
          <dd className="text-2xl font-black tabular-nums sm:text-4xl"><motion.span key={valor} className="inline-block" initial={quieto ? false : { scale: 1.1 }} animate={{ scale: 1 }}>{valor}</motion.span></dd></div>)}</dl>
        <div className="rounded-3xl bg-white p-4 shadow-sm dark:bg-slate-900 sm:p-6"><h3 className="font-bold">Pedidos</h3>
          <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">{pedidos.map((x) => { const Icono = ICONO[x.estado]; return <motion.li key={x.id} initial={quieto || !x.propio ? false : { opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0"><p className="font-bold">Pedido {x.id}, {pesos(x.total)}</p><p className="break-words">{x.detalle}</p><p className="flex items-center gap-1 text-sm"><Icono className="h-4 w-4" aria-hidden="true" />{ESTADOS[x.estado]}</p></div>
            {x.estado !== 'entregado' && <button type="button" onClick={() => mover(x)} aria-label={`${x.estado === 'nuevo' ? 'Preparar' : 'Entregar'}, pedido ${x.id}`} className="min-h-11 rounded-xl bg-[#0B1B3A] px-4 font-bold text-white hover:bg-[#16305f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:bg-sky-300 dark:text-[#0B1B3A] dark:hover:bg-sky-200">{x.estado === 'nuevo' ? 'Preparar' : 'Entregar'}</button>}</motion.li>; })}</ul></div>
        <div className="rounded-3xl bg-white p-4 shadow-sm dark:bg-slate-900 sm:p-6"><h3 className="font-bold">Lo que te queda</h3>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">{comercio.productos.map((x) => { const inicio = RUBROS[comercio.rubro].productos.find((y) => y.id === x.id)!.stock, poco = x.stock <= POCO; return <li key={x.id}><p className="flex justify-between gap-2"><span>{x.nombre}</span><b className="tabular-nums">{x.stock}</b></p>
            <span aria-hidden="true" className="mt-1 block h-2.5 overflow-hidden rounded-r bg-slate-200 dark:bg-slate-700"><span className="block h-full rounded-r bg-sky-700 transition-all duration-500 motion-reduce:transition-none dark:bg-sky-400" style={{ width: `${x.stock / inicio * 100}%` }} /></span>
            {poco && <p className="mt-1 flex items-center gap-1 text-sm font-bold"><AlertTriangle className="h-4 w-4" aria-hidden="true" />{x.stock ? 'Queda poco: reponé' : 'Agotado: ya no se ofrece'}</p>}</li>; })}</ul></div></section></div>
    <section className="mt-10 rounded-3xl bg-[#0B1B3A] p-6 text-center text-white sm:p-10"><h2 className="text-balance text-2xl font-black sm:text-4xl">¿Lo querés para {nombre ? comercio.nombre : 'tu comercio'}?</h2>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><a href={`https://wa.me/${NUMERO}?text=${encodeURIComponent(`¡Hola! Vi la demo de Chatboc para comercios y la quiero para ${nombre || 'mi comercio'}.`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 items-center gap-2 rounded-2xl bg-[#25D366] px-6 text-lg font-bold text-[#0B1B3A]"><MessageCircle className="h-5 w-5" aria-hidden="true" />Escribinos por WhatsApp</a>
        <a href="/?probar=empresas" className="inline-flex min-h-14 items-center rounded-2xl border-2 border-white/40 px-6 text-lg font-bold hover:bg-white/10">Probar el asistente completo</a></div></section>
  </div></div>;
}
