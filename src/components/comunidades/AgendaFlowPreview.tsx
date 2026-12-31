import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { CalendarDays, Check, CheckCheck, ChevronRight, DoorOpen, Trophy, X } from 'lucide-react';

type Viaje = 'espacio' | 'actividad' | 'visita';

const VIAJES: Record<Viaje, { boton: string; pregunta: string; titulo: string; cierre: string; confirmacion: string }> = {
  espacio: { boton: 'Reservar', pregunta: 'Quiero reservar el SUM', titulo: 'Reservar un espacio', cierre: 'Reservar',
    confirmacion: 'Reserva confirmada: SUM, el 20 de diciembre, turno noche. ✅' },
  actividad: { boton: 'Actividad', pregunta: 'Quiero anotar a Juli en fútbol', titulo: 'Actividades', cierre: 'Anotar',
    confirmacion: 'Listo: Juli (mi hija) queda anotada en «Escuelita de fútbol» (martes y jueves 18 h). 🙌' },
  visita: { boton: 'Visita', pregunta: 'Mañana viene Carla', titulo: 'Autorizar una visita', cierre: 'Autorizar',
    confirmacion: 'Listo: Carla puede entrar mañana.\nCódigo de ingreso: 482 913. Pasáselo para que lo diga en la entrada.' },
};
const TARJETAS: { viaje: Viaje; titulo: string; detalle: string; Icono: typeof CalendarDays }[] = [
  { viaje: 'espacio', titulo: 'Reservar un espacio', detalle: 'SUM, parrilla, cancha: elegís día y turno', Icono: CalendarDays },
  { viaje: 'actividad', titulo: 'Anotarme a una actividad', detalle: 'Clases y talleres, para vos o alguien de tu casa', Icono: Trophy },
  { viaje: 'visita', titulo: 'Autorizar una visita', detalle: 'Recibís un código para que pase por la entrada', Icono: DoorOpen },
];
// 0 chat · 1 menu sheet · 2 form opens · 3-5 the form fills in · 6 sent · 7 confirmation in the chat
const TIEMPOS = [1400, 1500, 900, 900, 900, 1000, 900, 3600];
// WhatsApp's own darker green: white words on it read at 4.9 to 1 (on the lighter #00a884 they stay at 3).
const VERDE = '#008069';

const Radio = ({ activo, titulo, detalle }: { activo: boolean; titulo: string; detalle?: string }) => (
  <div className="flex items-center gap-2.5 border-b border-slate-100 py-2 last:border-0">
    <span className="min-w-0 flex-1"><span className="block truncate text-[12px] font-medium text-slate-900">{titulo}</span>
      {detalle && <span className="block truncate text-[10px] text-slate-500">{detalle}</span>}</span>
    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors" style={{ borderColor: activo ? VERDE : '#cbd5e1' }}>
      {activo && <motion.span layoutId="punto" className="h-2 w-2 rounded-full" style={{ backgroundColor: VERDE }} />}</span>
  </div>
);
const Campo = ({ etiqueta, valor, escribiendo }: { etiqueta: string; valor: string; escribiendo: boolean }) => (
  <div className="rounded-lg border px-2.5 py-1.5 transition-colors" style={{ borderColor: valor ? VERDE : '#cbd5e1' }}>
    <span className="block text-[9px] text-slate-500">{etiqueta}</span>
    <span className="block h-4 text-[12px] text-slate-900">{valor}{escribiendo && <span className="ml-px inline-block h-3 w-px animate-pulse bg-slate-900 align-middle" />}</span>
  </div>
);

function Calendario({ elegido, tachados }: { elegido: number | null; tachados: number[] }) {
  return <div className="rounded-lg border border-slate-200 p-2">
    <p className="mb-1 text-center text-[10px] font-semibold text-slate-700">Diciembre</p>
    <div className="grid grid-cols-7 gap-y-0.5 text-center text-[9px]">
      {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i} className="text-slate-600">{d}</span>)}
      {Array.from({ length: 14 }, (_, i) => i + 14).map((dia) => {
        const no = tachados.includes(dia);
        return <span key={dia} className={`relative mx-auto flex h-5 w-5 items-center justify-center rounded-full ${no ? 'text-slate-500 line-through' : 'text-slate-800'}`}>
          {elegido === dia && <motion.span layoutId="dia" className="absolute inset-0 rounded-full" style={{ backgroundColor: VERDE }} />}
          <span className={`relative ${elegido === dia ? 'font-bold text-white' : ''}`}>{dia}</span></span>;
      })}
    </div>
  </div>;
}

function Formulario({ viaje, paso }: { viaje: Viaje; paso: number }) {
  if (viaje === 'espacio') return <div className="space-y-2.5">
    <div><p className="text-[10px] font-semibold text-slate-500">Espacio</p>
      <Radio activo={paso >= 3} titulo="SUM" detalle="Turnos: mañana, tarde o noche" /><Radio activo={false} titulo="Parrilla" detalle="Turnos: mañana, tarde o noche" /></div>
    <div><p className="mb-1 text-[10px] font-semibold text-slate-500">Día</p><Calendario elegido={paso >= 4 ? 20 : null} tachados={[19, 24, 25]} />
      <p className="mt-0.5 text-[9px] text-slate-600">Los días tachados ya están completos</p></div>
    <div><p className="mb-1 text-[10px] font-semibold text-slate-500">Turno</p>
      <div className="grid grid-cols-3 gap-1.5">{['Mañana', 'Tarde', 'Noche'].map((t) => <span key={t}
        className="rounded-full border py-1 text-center text-[10px] font-semibold transition-colors"
        style={paso >= 5 && t === 'Noche' ? { backgroundColor: VERDE, borderColor: VERDE, color: '#fff' } : { borderColor: '#cbd5e1', color: '#334155' }}>{t}</span>)}</div></div>
  </div>;
  if (viaje === 'actividad') return <div className="space-y-2.5">
    <div><p className="text-[10px] font-semibold text-slate-500">Actividad</p>
      <Radio activo={paso >= 3} titulo="Escuelita de fútbol" detalle="Martes y jueves 18 h · quedan 3 lugares" />
      <Radio activo={false} titulo="Yoga en el SUM" detalle="Sábados 10 h · sin cupo: lista de espera" /></div>
    <Campo etiqueta="¿Quién va?" valor={paso >= 5 ? 'Juli (mi hija)' : paso === 4 ? 'Juli' : ''} escribiendo={paso === 4} />
    <p className="text-[9px] text-slate-600">Dejalo vacío si vas vos. Si no quedan lugares, quedás en lista de espera.</p>
  </div>;
  return <div className="space-y-2.5">
    <Campo etiqueta="¿Quién viene?" valor={paso >= 3 ? 'Carla' : ''} escribiendo={paso === 3} />
    <div><p className="mb-1 text-[10px] font-semibold text-slate-500">¿Qué día?</p><Calendario elegido={paso >= 4 ? 18 : null} tachados={[]} /></div>
    <Campo etiqueta="Detalle (opcional)" valor={paso >= 5 ? 'Viene en auto' : ''} escribiendo={paso === 5} />
  </div>;
}

/**
 * The agenda WhatsApp Flow, played inside a phone: the neighbour writes, a button opens the form over the
 * chat, the form fills in and the confirmation comes back as a message. The three journeys can be chosen.
 */
export default function AgendaFlowPreview({ className = '' }: { className?: string }) {
  const quieto = useMovimientoReducido();
  const [viaje, setViaje] = useState<Viaje>('espacio');
  const [paso, setPaso] = useState(quieto ? 5 : 0);
  const [solo, setSolo] = useState(!quieto);
  const v = VIAJES[viaje];

  useEffect(() => {
    if (!solo) return undefined;
    const timer = window.setTimeout(() => {
      if (paso < 7) { setPaso(paso + 1); return; }
      const orden: Viaje[] = ['espacio', 'actividad', 'visita'];
      setViaje(orden[(orden.indexOf(viaje) + 1) % 3]); setPaso(0);
    }, TIEMPOS[paso]);
    return () => window.clearTimeout(timer);
  }, [paso, solo, viaje]);

  const elegir = (nuevo: Viaje) => { setViaje(nuevo); setPaso(quieto ? 5 : 2); setSolo(!quieto); };
  const hoja = paso >= 1 && paso <= 6;

  return <div className={className}>
    <div role="tablist" aria-label="Qué se agenda" className="mx-auto mb-4 flex w-fit rounded-full bg-white/10 p-1 backdrop-blur">
      {(Object.keys(VIAJES) as Viaje[]).map((k) => <button key={k} type="button" role="tab" aria-selected={viaje === k} onClick={() => elegir(k)}
        className={`min-h-11 rounded-full px-4 py-1.5 text-sm font-bold transition-colors motion-reduce:transition-none ${viaje === k ? 'bg-[#25D366] text-[#0B1B3A]' : 'text-current opacity-70 hover:opacity-100'}`}>{VIAJES[k].boton}</button>)}
    </div>
    <div className="relative mx-auto h-[540px] w-[270px] overflow-hidden rounded-[2.2rem] border-[7px] border-slate-900 bg-[#efeae2] shadow-2xl"
      // Read aloud only what the person asked for: while it plays by itself, a screen reader stays quiet.
      aria-live={solo ? 'off' : 'polite'}>
      <div className="flex items-center gap-2 bg-[#008069] px-3 pb-2 pt-5 text-white">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/25 text-[11px] font-bold" aria-hidden="true">EM</span>
        <span><span className="block text-[12px] font-semibold leading-tight">Edificio Mirador</span><span className="block text-[11px] text-white">Cuenta de empresa</span></span>
      </div>
      {/* While the sheet covers the chat, the chat is out of reach: no keyboard stop hidden behind it. */}
      <div className="space-y-2 p-2.5" aria-hidden={hoja || undefined}>
        <motion.p key={`q-${viaje}`} initial={quieto ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          className="ml-auto w-fit max-w-[82%] rounded-lg rounded-tr-none bg-[#d9fdd3] px-2.5 py-1.5 text-[12px] text-slate-900 shadow-sm">{v.pregunta}
          <CheckCheck className="ml-1 inline h-3 w-3 text-[#53bdeb]" aria-hidden="true" /></motion.p>
        <motion.div key={`a-${viaje}`} initial={quieto ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: quieto ? 0 : 0.5 }}
          className="w-fit max-w-[86%] overflow-hidden rounded-lg rounded-tl-none bg-white text-[12px] text-slate-900 shadow-sm">
          <p className="px-2.5 py-1.5">Elegí todo sin salir de WhatsApp. 👇</p>
          <button type="button" tabIndex={hoja ? -1 : undefined} onClick={() => { setPaso(1); setSolo(false); }}
            className={`flex min-h-11 w-full items-center justify-center gap-1 border-t border-slate-100 py-1.5 text-[12px] font-semibold text-[#006B57] ${paso === 0 && !quieto ? 'animate-pulse' : ''}`}>
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />Abrir la agenda</button>
        </motion.div>
        <AnimatePresence>{paso >= 7 && <motion.p key="ok" initial={quieto ? false : { opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
          className="w-fit max-w-[88%] whitespace-pre-line rounded-lg rounded-tl-none bg-white px-2.5 py-1.5 text-[12px] text-slate-900 shadow-sm">{v.confirmacion}</motion.p>}</AnimatePresence>
      </div>

      <AnimatePresence>{hoja && <>
        <motion.div key="velo" className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
        <motion.div key="hoja" className="absolute inset-x-0 bottom-0 flex h-[86%] flex-col rounded-t-2xl bg-white"
          initial={quieto ? false : { y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
            <button type="button" aria-label="Cerrar" className="-m-3.5 rounded-full p-3.5" onClick={() => { setPaso(0); setSolo(false); }}><X className="h-4 w-4 text-slate-500" aria-hidden="true" /></button>
            <p className="flex-1 text-center text-[12px] font-semibold text-slate-900">{paso === 1 ? '¿Qué querés agendar?' : v.titulo}</p><span className="w-4" /></div>
          <div className="relative flex-1 overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              {paso === 1 ? <motion.ul key="menu" className="absolute inset-0 space-y-2 overflow-y-auto p-3" exit={quieto ? undefined : { x: '-100%', opacity: 0 }} transition={{ duration: 0.25 }}>
                {TARJETAS.map((t, i) => <motion.li key={t.viaje} initial={quieto ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 * i }}>
                  <button type="button" onClick={() => { setViaje(t.viaje); setPaso(2); setSolo(!quieto); }}
                    className={`flex w-full items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${solo && t.viaje === viaje ? 'border-[#00a884] bg-emerald-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-[#008069]"><t.Icono className="h-4 w-4" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1"><span className="block text-[12px] font-semibold text-slate-900">{t.titulo}</span>
                      <span className="block text-[10px] leading-tight text-slate-500">{t.detalle}</span></span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /></button></motion.li>)}
              </motion.ul>
                : <motion.div key={`form-${viaje}`} className="absolute inset-0 flex flex-col overflow-y-auto p-3" initial={quieto ? false : { x: '100%', opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.25 }}>
                  <div className="flex-1"><Formulario viaje={viaje} paso={paso} /></div>
                  <motion.span animate={paso === 6 && !quieto ? { scale: [1, 0.94, 1] } : undefined}
                    className="mt-2 flex items-center justify-center gap-1.5 rounded-full py-2 text-[12px] font-bold transition-colors"
                    style={paso >= 5 ? { backgroundColor: VERDE, color: '#fff' } : { backgroundColor: '#e2e8f0', color: '#475569' }}>{paso === 6 && <Check className="h-3.5 w-3.5" aria-hidden="true" />}{v.cierre}</motion.span>
                  <p className="mt-1 text-center text-[9px] text-slate-600">Administrado por la empresa</p>
                </motion.div>}
            </AnimatePresence>
          </div>
        </motion.div></>}</AnimatePresence>
    </div>
    {/* Whoever needs the movement to stop finds the control at once: a full-size, full-contrast button (WCAG 2.2.2). */}
    {!quieto && <button type="button" onClick={() => setSolo(!solo)} aria-pressed={!solo}
      className="mx-auto mt-2 flex min-h-11 items-center rounded-full px-4 text-sm font-semibold underline underline-offset-4">
      {solo ? 'Pausar la animación' : 'Reproducir la animación'}</button>}
  </div>;
}
