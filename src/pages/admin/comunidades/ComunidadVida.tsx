import React, { useCallback, useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { mensaje, panel } from './comunidadesApi';

interface Espacio { id: number; nombre: string }
interface Reserva { id: number; espacio: string | null; unidad: string | null; fecha: string; turno_texto: string }
interface Votacion {
  id: number; pregunta: string; estado: string; unidades_que_votaron: number; unidades_total: number; participacion_pct: string;
  opciones: { indice: number; texto: string; unidades: number; coeficiente: string }[];
}
interface Vida { espacios: Espacio[]; reservas: Reserva[]; votaciones: Votacion[]; turnos: Record<string, string> }
const selectClass = 'mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
const dia = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
const hoy = () => new Date().toISOString().slice(0, 10);

/** Life in common: bookings of shared spaces and votes weighted by coefficient. */
export default function ComunidadVida({ comunidadId, unidades }: { comunidadId: number; unidades: string[] }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}`;
  const [vida, setVida] = useState<Vida | null>(null);
  const [fallo, setFallo] = useState(false);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [espacio, setEspacio] = useState('');
  const [reserva, setReserva] = useState({ espacio_id: '', unidad: '', fecha: hoy(), turno: 'noche' });
  const [pregunta, setPregunta] = useState('');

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

  return <div className="grid gap-4 lg:grid-cols-2">
    {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm lg:col-span-2">{estado}</p>}

    <section aria-labelledby={`${id}-reservas`} className="rounded-xl border border-border bg-card p-5">
      <h3 id={`${id}-reservas`} className="font-semibold">Reservas de espacios</h3>
      <form className="mt-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); void operar(`${base}/espacios`, { nombre: espacio }, 'Espacio agregado.', () => setEspacio('')); }}>
        <Input aria-label="Nombre del espacio nuevo" required maxLength={120} value={espacio} placeholder="SUM, parrilla, cancha…" onChange={(event) => setEspacio(event.target.value)} />
        <Button type="submit" variant="secondary" disabled={ocupado}>Agregar espacio</Button>
      </form>
      {vida.espacios.length > 0 && <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault();
        void operar(`${base}/reservas`, { espacio_id: Number(reserva.espacio_id), unidad: reserva.unidad, fecha: reserva.fecha, turno: reserva.turno }, 'Reserva confirmada.');
      }}>
        <div><Label htmlFor={`${id}-espacio`}>Espacio</Label>
          <select id={`${id}-espacio`} required className={selectClass} value={reserva.espacio_id} onChange={(event) => setReserva({ ...reserva, espacio_id: event.target.value })}>
            <option value="">Elegí</option>{vida.espacios.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></div>
        <div><Label htmlFor={`${id}-quien`}>Unidad</Label>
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
          <button type="button" className="text-xs underline" disabled={ocupado} aria-label={`Cancelar la reserva de ${item.espacio} del ${dia(item.fecha)}`}
            onClick={() => void operar(`${base}/reservas/${item.id}/cancelar`, {}, 'Reserva cancelada.')}>Cancelar</button></li>)}</ul>}
    </section>

    <section aria-labelledby={`${id}-votaciones`} className="rounded-xl border border-border bg-card p-5">
      <h3 id={`${id}-votaciones`} className="font-semibold">Votaciones</h3>
      <form className="mt-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); void operar(`${base}/votaciones`, { pregunta }, 'Votación abierta: los vecinos ya pueden votar desde el chat.', () => setPregunta('')); }}>
        <Input aria-label="Pregunta de la votación" required maxLength={300} value={pregunta} placeholder="¿Aprobamos pintar el frente?" onChange={(event) => setPregunta(event.target.value)} />
        <Button type="submit" variant="secondary" disabled={ocupado}>Abrir</Button>
      </form>
      <p className="mt-1 text-xs text-muted-foreground">Opciones: a favor, en contra o abstención. Vota una vez cada unidad y pesa su coeficiente.</p>
      {!vida.votaciones.length ? <p className="mt-4 text-sm text-muted-foreground">Todavía no hubo votaciones.</p>
        : <ul className="mt-4 space-y-4">{vida.votaciones.map((item) => <li key={item.id} className="rounded-lg border border-border p-3">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium">{item.pregunta}</p>
            {item.estado === 'abierta' ? <button type="button" className="shrink-0 text-xs underline" disabled={ocupado}
              onClick={() => void operar(`${base}/votaciones/${item.id}/cerrar`, {}, 'Votación cerrada.')}>Cerrar</button>
              : <span className="shrink-0 text-xs text-muted-foreground">Cerrada</span>}
          </div>
          <ul className="mt-2 space-y-2">{item.opciones.map((opcion) => <li key={opcion.indice} className="text-sm">
            <div className="flex justify-between gap-2"><span>{opcion.texto}</span>
              <span className="tabular-nums text-muted-foreground">{Number(opcion.coeficiente).toLocaleString('es-AR')} % · {opcion.unidades} {opcion.unidades === 1 ? 'unidad' : 'unidades'}</span></div>
            <Progress value={Math.min(100, Number(opcion.coeficiente))} className="mt-1 h-1.5" aria-label={`${opcion.texto}: ${opcion.coeficiente} por ciento`} /></li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">Participó el {Number(item.participacion_pct).toLocaleString('es-AR')} % del edificio ({item.unidades_que_votaron} de {item.unidades_total} unidades).</p>
        </li>)}</ul>}
    </section>
  </div>;
}

const MENSAJES: Record<string, string> = {
  espacio_repetido: 'Ya hay un espacio con ese nombre.', espacio_campo_invalido: 'Escribí el nombre del espacio.',
  reserva_turno_ocupado: 'Ese turno ya está reservado. Elegí otro día u otro turno.',
  reserva_fecha_invalida: 'Elegí un día entre hoy y los próximos 90 días.', reserva_campo_invalido: 'Revisá los datos de la reserva.',
  votacion_campo_invalido: 'Escribí la pregunta de la votación.', votacion_cerrada: 'Esa votación ya está cerrada.',
};
