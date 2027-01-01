import React, { useCallback, useEffect, useId, useState } from 'react';
import { useVocabulario } from './vocabulario';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { mensaje, panel } from './comunidadesApi';
import ActaVotacion from './ActaVotacion';
import VisitasDelDia from './VisitasDelDia';
import PaquetesEntrada from './PaquetesEntrada';
import ObrasComunidad from './ObrasComunidad';
import AgendaDocumentos from './AgendaDocumentos';
import MercadoModeracion from './MercadoModeracion';
import OficiosModeracion from './OficiosModeracion';
import PropuestasPanel from './PropuestasPanel';
import BeneficiosPanel from './BeneficiosPanel';
import ActividadesPanel from './ActividadesPanel';
import Campo from './Campo';
import { CalendarDays, DoorOpen, HardHat, Lightbulb, Store, Vote } from 'lucide-react';
import { SolapasPanel, idSolapa } from '@/components/ui/solapas-panel';

interface Espacio { id: number; nombre: string }
interface Reserva { id: number; espacio: string | null; unidad: string | null; fecha: string; turno_texto: string }
interface Votacion {
  id: number; pregunta: string; estado: string; unidades_que_votaron: number; unidades_total: number; participacion_pct: string;
  cierra_el?: string | null; plazo_vencido?: boolean;
  quorum_pct?: string | null; quorum_alcanzado?: boolean; mayoria_texto?: string; ganadora?: string | null; resultado_valido?: boolean | null;
  opciones: { indice: number; texto: string; unidades: number; coeficiente: string }[];
}
interface Vida { espacios: Espacio[]; reservas: Reserva[]; votaciones: Votacion[]; turnos: Record<string, string> }
const selectClass = 'mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
const dia = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
const hoy = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };

/** Life in common: bookings of shared spaces and votes weighted by coefficient. */
export default function ComunidadVida({ comunidadId, unidades, moneda }: { comunidadId: number; unidades: string[]; moneda?: string }) {
  const id = useId();
  const voc = useVocabulario();
  const base = `/api/v1/comunidades/${comunidadId}`;
  const [vida, setVida] = useState<Vida | null>(null);
  const [parte, setParte] = useState('entrada');
  const [fallo, setFallo] = useState(false);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [espacio, setEspacio] = useState('');
  const [reserva, setReserva] = useState({ espacio_id: '', unidad: '', fecha: hoy(), turno: 'noche' });
  const [pregunta, setPregunta] = useState('');
  const [reglas, setReglas] = useState({ quorum_pct: '', mayoria: 'simple', cierra_el: '' });
  const [opciones, setOpciones] = useState(['', '', '']);
  const [acta, setActa] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    try { setVida(await panel<Vida>(`${base}/vida`)); setFallo(false); } catch { setFallo(true); }
  }, [base]);
  useEffect(() => { setVida(null); setEstado(null); void cargar(); }, [cargar]);

  const operar = async (path: string, body: unknown, listo: string, limpiar?: () => void) => {
    setOcupado(true); setEstado(null);
    try { await panel(path, { method: 'POST', body }); limpiar?.(); await cargar(); setEstado(listo); }
    catch (error) { setEstado(MENSAJES[(error as { body?: { reason_code?: string } })?.body?.reason_code ?? ''] ?? mensaje(error)); }
    finally { setOcupado(false); }
  };

  if (fallo) return <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
    No se pudieron leer las reservas y votaciones. <button type="button" className="underline" onClick={() => void cargar()}>Reintentar</button></p>;
  if (!vida) return <p className="text-sm text-muted-foreground">Cargando…</p>;

  const abiertas = vida.votaciones.filter((v) => v.estado === 'abierta').length;
  return <div className="grid gap-4 lg:grid-cols-2">
    {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm lg:col-span-2">{estado}</p>}

    <div className="min-w-0 lg:col-span-2">
      <SolapasPanel nombre="Partes de la vida en común" variante="secundaria" panelId={`${id}-partes`} activa={parte} onCambiar={setParte} solapas={[
        { id: 'entrada', label: 'Entrada', icon: DoorOpen },
        { id: 'reservas', label: 'Reservas', icon: CalendarDays, aviso: vida.reservas.length ? String(vida.reservas.length) : null },
        { id: 'votaciones', label: 'Votaciones', icon: Vote, aviso: abiertas ? `${abiertas} ${abiertas === 1 ? 'abierta' : 'abiertas'}` : null },
        { id: 'ideas', label: 'Ideas y actividades', icon: Lightbulb },
        { id: 'agenda', label: 'Agenda y obras', icon: HardHat },
        { id: 'mercado', label: 'Mercado y oficios', icon: Store },
      ]} />
      <div id={`${id}-partes`} role="tabpanel" aria-labelledby={idSolapa(`${id}-partes`, parte, 'secundaria')} className="mt-4">
      <div hidden={parte !== 'entrada'} className={parte === 'entrada' ? 'grid gap-4 lg:grid-cols-2' : undefined}>
    <VisitasDelDia comunidadId={comunidadId} unidades={unidades} />
    <PaquetesEntrada comunidadId={comunidadId} unidades={unidades} />
      </div>
      <div hidden={parte !== 'reservas'} className={parte === 'reservas' ? 'grid gap-4 lg:grid-cols-2' : undefined}>
    <section aria-labelledby={`${id}-reservas`} className="rounded-xl border border-border bg-card p-5">
      <h3 id={`${id}-reservas`} className="font-semibold">Reservas de espacios</h3>
      <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); void operar(`${base}/espacios`, { nombre: espacio }, 'Espacio agregado.', () => setEspacio('')); }}>
        <Campo etiqueta="Nombre del espacio nuevo" className="min-w-0 flex-1"><Input required maxLength={120} value={espacio} placeholder="Ej.: SUM, parrilla, cancha" onChange={(event) => setEspacio(event.target.value)} /></Campo>
        <Button type="submit" variant="secondary" disabled={ocupado}>Agregar espacio</Button>
      </form>
      {vida.espacios.length > 0 && <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault();
        void operar(`${base}/reservas`, { espacio_id: Number(reserva.espacio_id), unidad: reserva.unidad, fecha: reserva.fecha, turno: reserva.turno }, 'Reserva confirmada.');
      }}>
        <div><Label htmlFor={`${id}-espacio`}>Espacio</Label>
          <select id={`${id}-espacio`} required className={selectClass} value={reserva.espacio_id} onChange={(event) => setReserva({ ...reserva, espacio_id: event.target.value })}>
            <option value="">Elegí</option>{vida.espacios.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></div>
        <div><Label htmlFor={`${id}-quien`}>{voc.Unidad}</Label>
          <select id={`${id}-quien`} required className={selectClass} value={reserva.unidad} onChange={(event) => setReserva({ ...reserva, unidad: event.target.value })}>
            <option value="">Elegí</option>{unidades.map((codigo) => <option key={codigo}>{codigo}</option>)}</select></div>
        <div><Label htmlFor={`${id}-fecha`}>Día</Label>
          <Input id={`${id}-fecha`} type="date" required min={hoy()} value={reserva.fecha} onChange={(event) => setReserva({ ...reserva, fecha: event.target.value })} /></div>
        <div><Label htmlFor={`${id}-turno`}>Turno</Label>
          <select id={`${id}-turno`} className={selectClass} value={reserva.turno} onChange={(event) => setReserva({ ...reserva, turno: event.target.value })}>
            {Object.entries<string>(vida.turnos).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
        <Button type="submit" disabled={ocupado} className="sm:col-span-2">Reservar</Button>
      </form>}
      {!vida.reservas.length ? <p className="mt-4 text-sm text-muted-foreground">{vida.espacios.length ? 'No hay reservas próximas.' : 'Agregá el primer espacio para empezar a tomar reservas.'}</p>
        : <ul className="mt-4 divide-y divide-border text-sm">{vida.reservas.map((item) => <li key={item.id} className="flex items-center justify-between gap-2 py-2">
          <span><span className="font-medium">{item.espacio}</span> · {dia(item.fecha)}, {item.turno_texto.toLowerCase()}<span className="block text-muted-foreground">Unidad {item.unidad}</span></span>
          <button type="button" className="min-h-9 sm:min-h-7 text-xs underline" disabled={ocupado} aria-label={`Cancelar la reserva de ${item.espacio} del ${dia(item.fecha)}`}
            onClick={() => void operar(`${base}/reservas/${item.id}/cancelar`, {}, 'Reserva cancelada.')}>Cancelar</button></li>)}</ul>}
    </section>
      </div>
      <div hidden={parte !== 'votaciones'} className={parte === 'votaciones' ? 'grid gap-4 lg:grid-cols-2' : undefined}>
    <section aria-labelledby={`${id}-votaciones`} className="rounded-xl border border-border bg-card p-5">
      <h3 id={`${id}-votaciones`} className="font-semibold">Votaciones</h3>
      <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]" onSubmit={(event) => {
        event.preventDefault();
        const propias = opciones.map((o) => o.trim()).filter(Boolean);
        void operar(`${base}/votaciones`, { pregunta, mayoria: reglas.mayoria, ...(reglas.quorum_pct.trim() ? { quorum_pct: reglas.quorum_pct.trim() } : {}),
          ...(reglas.cierra_el ? { cierra_el: reglas.cierra_el } : {}),
          ...(propias.length ? { opciones: propias } : {}) },
          reglas.cierra_el ? 'Votación abierta: ya se puede votar, y a los propietarios con teléfono les queda el aviso por WhatsApp.'
            : 'Votación abierta: los vecinos ya pueden votar desde el chat y desde su portal.',
          () => { setPregunta(''); setOpciones(['', '', '']); setReglas({ ...reglas, cierra_el: '' }); });
      }}>
        <Campo etiqueta="Pregunta de la votación"><Input required maxLength={300} value={pregunta} placeholder="Ej.: ¿Aprobamos pintar el frente?" onChange={(event) => setPregunta(event.target.value)} /></Campo>
        <Button type="submit" variant="secondary" disabled={ocupado} className="self-end">Abrir</Button>
        <div className="flex flex-wrap items-end gap-3 sm:col-span-2">
          <Campo etiqueta="Quórum mínimo en % (opcional)" className="w-44"><Input inputMode="decimal"
            value={reglas.quorum_pct} onChange={(event) => setReglas({ ...reglas, quorum_pct: event.target.value })} /></Campo>
          <Campo etiqueta="Mayoría necesaria"><select className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground" value={reglas.mayoria}
            onChange={(event) => setReglas({ ...reglas, mayoria: event.target.value })}>
            <option value="simple">Mayoría simple</option><option value="dos_tercios">Dos tercios</option></select></Campo>
          <Campo etiqueta="Último día para votar (opcional)" className="w-44">
            <Input type="date" value={reglas.cierra_el} onChange={(event) => setReglas({ ...reglas, cierra_el: event.target.value })} /></Campo>
        </div>
      </form>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer py-2.5 font-medium">Opciones propias (por ejemplo, para elegir un día o un color)</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">{opciones.map((valor, i) =>
          <Campo key={i} etiqueta={i < 2 ? `Opción ${i + 1}` : `Opción ${i + 1} (opcional)`}><Input maxLength={20} value={valor} placeholder={`Ej.: ${['Lunes 19 h', 'Martes 19 h', 'Jueves 19 h'][i]}`}
            onChange={(event) => setOpciones(opciones.map((o, j) => (j === i ? event.target.value : o)))} /></Campo>)}</div>
        <p className="mt-1 text-xs text-muted-foreground">De 2 a 3 opciones de hasta 20 letras, para que entren como botones en WhatsApp. Vacías: a favor, en contra o abstención.</p>
      </details>
      <p className="mt-1 text-xs text-muted-foreground">Vota una vez cada unidad y pesa su coeficiente.</p>
      {!vida.votaciones.length ? <p className="mt-4 text-sm text-muted-foreground">Todavía no hubo votaciones.</p>
        : <ul className="mt-4 space-y-4">{vida.votaciones.map((item) => <li key={item.id} className="rounded-lg border border-border p-3">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium">{item.pregunta}
              {item.cierra_el && item.estado === 'abierta' && <span className={`ml-2 rounded-full px-2.5 py-0.5 text-xs font-semibold ${item.plazo_vencido ? 'bg-amber-500/20 text-amber-900 dark:text-amber-200' : 'bg-sky-500/15 text-sky-800 dark:text-sky-200'}`}>
                {item.plazo_vencido ? 'Terminó el plazo: cerrala para dejar el resultado' : `Se vota hasta el ${new Date(`${item.cierra_el}T12:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })}`}</span>}</p>
            {item.estado === 'abierta' ? <button type="button" className="min-h-9 sm:min-h-7 shrink-0 text-xs underline" disabled={ocupado}
              onClick={() => void operar(`${base}/votaciones/${item.id}/cerrar`, {}, 'Votación cerrada.')}>Cerrar</button>
              : <span className="shrink-0 text-xs text-muted-foreground">Cerrada</span>}
          </div>
          <ul className="mt-2 space-y-2">{item.opciones.map((opcion) => <li key={opcion.indice} className="text-sm">
            <div className="flex justify-between gap-2"><span>{opcion.texto}</span>
              <span className="tabular-nums text-muted-foreground">{Number(opcion.coeficiente).toLocaleString('es-AR')} % · {opcion.unidades} {opcion.unidades === 1 ? 'unidad' : 'unidades'}</span></div>
            <Progress value={Math.min(100, Number(opcion.coeficiente))} className="mt-1 h-1.5" aria-label={`${opcion.texto}: ${opcion.coeficiente} por ciento`} /></li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">Participó el {Number(item.participacion_pct).toLocaleString('es-AR')} % de{voc.lugar.slice(1)} ({item.unidades_que_votaron} de {item.unidades_total} {voc.unidades})
            {item.quorum_pct ? `; quórum de ${Number(item.quorum_pct).toLocaleString('es-AR')} % ${item.quorum_alcanzado ? 'alcanzado' : 'todavía no alcanzado'}` : ''}.</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={item.resultado_valido ? 'font-semibold' : 'text-muted-foreground'}>
              {item.ganadora ? `${item.estado === 'abierta' ? 'Va ganando' : 'Ganó'}: ${item.ganadora}${item.resultado_valido ? '' : ' (sin quórum)'}` : item.unidades_que_votaron ? 'Sin mayoría por ahora' : 'Sin votos todavía'}
              {item.mayoria_texto ? ` · ${item.mayoria_texto}` : ''}</span>
            <button type="button" className="min-h-9 sm:min-h-7 underline" onClick={() => setActa(item.id)}>Ver acta</button>
          </div>
        </li>)}</ul>}
    </section>
      </div>
      <div hidden={parte !== 'ideas'} className={parte === 'ideas' ? 'grid gap-4 lg:grid-cols-2' : undefined}>
    <PropuestasPanel comunidadId={comunidadId} />
    <ActividadesPanel comunidadId={comunidadId} />
    <BeneficiosPanel comunidadId={comunidadId} />
      </div>
      <div hidden={parte !== 'agenda'} className={parte === 'agenda' ? 'grid gap-4 lg:grid-cols-2' : undefined}>
    <AgendaDocumentos comunidadId={comunidadId} />
    <ObrasComunidad comunidadId={comunidadId} moneda={moneda} votaciones={vida.votaciones.map((v) => ({ id: v.id, pregunta: v.pregunta }))} />
      </div>
      <div hidden={parte !== 'mercado'} className={parte === 'mercado' ? 'grid gap-4 lg:grid-cols-2' : undefined}>
    <MercadoModeracion comunidadId={comunidadId} moneda={moneda} />
    <OficiosModeracion />
      </div>
      </div>
    </div>
    <ActaVotacion comunidadId={comunidadId} votacionId={acta} onCerrar={() => setActa(null)} />
  </div>;
}

const MENSAJES: Record<string, string> = {
  espacio_repetido: 'Ya hay un espacio con ese nombre.', espacio_campo_invalido: 'Escribí el nombre del espacio.',
  reserva_turno_ocupado: 'Ese turno ya está reservado. Elegí otro día u otro turno.',
  reserva_fecha_invalida: 'Elegí un día entre hoy y los próximos 90 días.', reserva_campo_invalido: 'Revisá los datos de la reserva.',
  votacion_campo_invalido: 'Revisá la votación: escribí la pregunta; si pusiste quórum, un número entre 1 y 100; si pusiste opciones, 2 o 3 distintas de hasta 20 letras.', votacion_cierre_invalido: 'El último día para votar tiene que ser de hoy en adelante y dentro de los próximos 90 días.', votacion_cerrada: 'Esa votación ya está cerrada.',
};
