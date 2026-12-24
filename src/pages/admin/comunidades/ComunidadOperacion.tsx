import React, { useCallback, useEffect, useId, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { mensaje, panel } from './comunidadesApi';
import { fecha } from './TableroComunidades';
import LecturasAviso from './LecturasAviso';

interface Reclamo { ticket_id: number; nro_ticket: string; asunto: string | null; categoria: string | null; estado: string | null; abierto: boolean; unidad: string | null; fecha: string | null }
interface Aviso { id: number; titulo: string; cuerpo: string; publicado_en: string | null; leido_por?: number; unidades?: number;
  destinatarios?: string; destinatarios_texto?: string; programado?: boolean }
const PARA = [['todos', 'Todos'], ['propietarios', 'Solo propietarios'], ['inquilinos', 'Solo inquilinos']] as const;
const AVISO_VACIO = { titulo: '', cuerpo: '', destinatarios: 'todos' };
const dos = (n: number) => String(n).padStart(2, '0');
/** What a datetime-local field holds: the local wall clock, no zone. */
export const paraCampo = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
/** The two moments an administrator schedules for most: tomorrow morning and next Monday morning. */
export const atajosDeMomento = (ahora: Date): [string, string][] => {
  const manana = new Date(ahora); manana.setDate(ahora.getDate() + 1); manana.setHours(9, 0, 0, 0);
  const lunes = new Date(ahora); lunes.setDate(ahora.getDate() + (((8 - ahora.getDay()) % 7) || 7)); lunes.setHours(9, 0, 0, 0);
  return lunes.getTime() === manana.getTime() ? [['Mañana a las 9', paraCampo(manana)]] : [['Mañana a las 9', paraCampo(manana)], ['El lunes a las 9', paraCampo(lunes)]];
};
const cuandoSale = (iso: string) => new Date(iso).toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: false });

const selectClass = 'mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

/** Claims and notices of one community. Claims are the organization's ordinary claims, placed here. */
export default function ComunidadOperacion({ comunidadId, unidades, onCambio }: { comunidadId: number; unidades: string[]; onCambio: () => void }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}`;
  const [reclamos, setReclamos] = useState<Reclamo[] | null>(null);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [avisos, setAvisos] = useState<Aviso[] | null>(null);
  const [disponible, setDisponible] = useState(true);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [reclamo, setReclamo] = useState({ asunto: '', categoria: 'Otro', unidad: '', descripcion: '' });
  const [aviso, setAviso] = useState(AVISO_VACIO);
  const [abierto, setAbierto] = useState<'reclamo' | 'aviso' | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [r, a] = await Promise.all([
        panel<{ reclamos: Reclamo[]; categorias: string[] }>(`${base}/reclamos`), panel<{ avisos: Aviso[] }>(`${base}/avisos`)]);
      setReclamos(r.reclamos); setCategorias(r.categorias); setAvisos(a.avisos); setDisponible(true);
    } catch { setDisponible(false); }
  }, [base]);
  useEffect(() => { setReclamos(null); setAvisos(null); setEstado(null); setAbierto(null); void cargar(); }, [cargar]);

  const enviar = async (path: string, body: unknown, listo: string, limpiar: () => void) => {
    setOcupado(true); setEstado(null);
    try { await panel(path, { method: 'POST', body }); limpiar(); setAbierto(null); await cargar(); onCambio(); setEstado(listo); }
    catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };
  const registrar = (event: React.FormEvent) => {
    event.preventDefault();
    const body: Record<string, string> = { asunto: reclamo.asunto, categoria: reclamo.categoria };
    if (reclamo.unidad) body.unidad = reclamo.unidad;
    if (reclamo.descripcion.trim()) body.descripcion = reclamo.descripcion;
    void enviar(`${base}/reclamos`, body, 'Reclamo registrado. También lo ves en la bandeja de reclamos.',
      () => setReclamo({ asunto: '', categoria: 'Otro', unidad: '', descripcion: '' }));
  };
  const [cuando, setCuando] = useState<'ahora' | 'despues'>('ahora');
  const [momento, setMomento] = useState('');
  const publicar = (event: React.FormEvent) => {
    event.preventDefault();
    const paraQuien = aviso.destinatarios === 'todos' ? '' : aviso.destinatarios === 'propietarios' ? ' solo para propietarios' : ' solo para inquilinos';
    const despues = cuando === 'despues' && momento ? new Date(momento) : null;
    void enviar(`${base}/avisos`, despues ? { ...aviso, programado_para: despues.toISOString() } : aviso,
      despues ? `Aviso programado${paraQuien}: sale el ${cuandoSale(despues.toISOString())}.` : `Aviso publicado${paraQuien}.`,
      () => { setAviso(AVISO_VACIO); setCuando('ahora'); setMomento(''); });
  };

  if (!disponible) return <p className="mt-5 rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
    Los reclamos y avisos de esta comunidad no se pudieron leer.{' '}
    <button type="button" className="underline" onClick={() => void cargar()}>Reintentar</button>
  </p>;

  return <div className="mt-5 grid gap-4 lg:grid-cols-2">
    {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm lg:col-span-2">{estado}</p>}

    <section aria-labelledby={`${id}-reclamos`} className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${id}-reclamos`} className="font-semibold">Reclamos{reclamos ? ` (${reclamos.filter((item) => item.abierto).length} abiertos)` : ''}</h3>
        {abierto !== 'reclamo' && <Button size="sm" variant="secondary" onClick={() => setAbierto('reclamo')}>Registrar reclamo</Button>}
      </div>
      {abierto === 'reclamo' && <form onSubmit={registrar} className="mt-3 grid gap-3">
        <div><Label htmlFor={`${id}-asunto`}>Qué pasa</Label>
          <Input id={`${id}-asunto`} required maxLength={200} value={reclamo.asunto} placeholder="El ascensor no funciona"
            onChange={(event) => setReclamo({ ...reclamo, asunto: event.target.value })} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor={`${id}-categoria`}>Tema</Label>
            <select id={`${id}-categoria`} className={selectClass} value={reclamo.categoria}
              onChange={(event) => setReclamo({ ...reclamo, categoria: event.target.value })}>
              {(categorias.length ? categorias : ['Otro']).map((item) => <option key={item}>{item}</option>)}</select></div>
          <div><Label htmlFor={`${id}-unidad`}>Unidad (opcional)</Label>
            <select id={`${id}-unidad`} className={selectClass} value={reclamo.unidad}
              onChange={(event) => setReclamo({ ...reclamo, unidad: event.target.value })}>
              <option value="">Espacio común</option>{unidades.map((codigo) => <option key={codigo}>{codigo}</option>)}</select></div>
        </div>
        <div><Label htmlFor={`${id}-descripcion`}>Detalle (opcional)</Label>
          <Textarea id={`${id}-descripcion`} rows={3} maxLength={4000} value={reclamo.descripcion}
            onChange={(event) => setReclamo({ ...reclamo, descripcion: event.target.value })} /></div>
        <div className="flex gap-2"><Button type="submit" disabled={ocupado}>{ocupado ? 'Registrando…' : 'Registrar reclamo'}</Button>
          <Button type="button" variant="secondary" onClick={() => setAbierto(null)}>Cancelar</Button></div>
      </form>}
      {reclamos === null ? <p className="mt-3 text-sm text-muted-foreground">Cargando reclamos…</p>
        : !reclamos.length ? <p className="mt-3 text-sm text-muted-foreground">Esta comunidad no tiene reclamos.</p>
        : <ul className="mt-3 divide-y divide-border">{reclamos.map((item) => <li key={item.ticket_id} className="py-2 text-sm">
          <span className="font-medium">{item.asunto || 'Reclamo sin asunto'}</span>
          <span className="block text-muted-foreground">
            {item.abierto ? 'Abierto' : 'Resuelto'}{item.categoria ? `, ${item.categoria}` : ''}{item.unidad ? `, unidad ${item.unidad}` : ', espacio común'}{fecha(item.fecha) ? `, ${fecha(item.fecha)}` : ''}
          </span></li>)}</ul>}
    </section>

    <section aria-labelledby={`${id}-avisos`} className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${id}-avisos`} className="font-semibold">Avisos</h3>
        {abierto !== 'aviso' && <Button size="sm" variant="secondary" onClick={() => setAbierto('aviso')}>Publicar aviso</Button>}
      </div>
      {abierto === 'aviso' && <form onSubmit={publicar} className="mt-3 grid gap-3">
        <div><Label htmlFor={`${id}-titulo`}>Título</Label>
          <Input id={`${id}-titulo`} required maxLength={200} value={aviso.titulo} placeholder="Corte de agua el martes"
            onChange={(event) => setAviso({ ...aviso, titulo: event.target.value })} /></div>
        <div><Label htmlFor={`${id}-cuerpo`}>Texto</Label>
          <Textarea id={`${id}-cuerpo`} required rows={4} maxLength={4000} value={aviso.cuerpo}
            onChange={(event) => setAviso({ ...aviso, cuerpo: event.target.value })} /></div>
        <fieldset><legend className="text-sm font-medium">¿Para quién es?</legend>
          <div className="mt-1 flex flex-wrap gap-2">{PARA.map(([clave, texto]) => <label key={clave}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium focus-within:ring-2 focus-within:ring-ring ${aviso.destinatarios === clave ? 'border-primary bg-primary/10' : 'border-border'}`}>
            <input type="radio" name={`${id}-para`} className="h-4 w-4" checked={aviso.destinatarios === clave} onChange={() => setAviso({ ...aviso, destinatarios: clave })} />{texto}</label>)}</div>
          {aviso.destinatarios !== 'todos' && <p className="mt-2 text-xs text-muted-foreground">Lo ve solo quien está cargado con ese rol y entra con su teléfono o su portal personal. No aparece en el enlace de cuentas claras.</p>}
        </fieldset>
        <fieldset><legend className="text-sm font-medium">¿Cuándo sale?</legend>
          <div className="mt-1 flex flex-wrap gap-2">{([['ahora', 'Ahora'], ['despues', 'Otro día']] as const).map(([clave, texto]) => <label key={clave}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium focus-within:ring-2 focus-within:ring-ring ${cuando === clave ? 'border-primary bg-primary/10' : 'border-border'}`}>
            <input type="radio" name={`${id}-cuando`} className="h-4 w-4" checked={cuando === clave}
              onChange={() => { setCuando(clave); if (clave === 'despues' && !momento) setMomento(atajosDeMomento(new Date())[0][1]); }} />
            {clave === 'despues' && <CalendarClock className="h-4 w-4" aria-hidden="true" />}{texto}</label>)}</div>
          {cuando === 'despues' && <div className="mt-2 grid gap-2 sm:flex sm:flex-wrap sm:items-end">
            <div><Label htmlFor={`${id}-momento`}>Día y hora</Label>
              <Input id={`${id}-momento`} type="datetime-local" required value={momento} min={paraCampo(new Date(Date.now() + 5 * 60000))}
                max={paraCampo(new Date(Date.now() + 90 * 86400000))} onChange={(event) => setMomento(event.target.value)} className="sm:w-auto" /></div>
            {atajosDeMomento(new Date()).map(([texto, valor]) => <button key={texto} type="button" onClick={() => setMomento(valor)}
              className={`min-h-10 rounded-full border px-3 text-sm font-medium ${momento === valor ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted'}`}>{texto}</button>)}
            <p className="w-full text-xs text-muted-foreground">Hasta ese momento no lo ve ningún vecino ni sale ningún mensaje. Podés cancelarlo cuando quieras.</p>
          </div>}
        </fieldset>
        <div className="flex gap-2"><Button type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : cuando === 'despues' ? 'Programar aviso' : 'Publicar aviso'}</Button>
          <Button type="button" variant="secondary" onClick={() => setAbierto(null)}>Cancelar</Button></div>
      </form>}
      {avisos === null ? <p className="mt-3 text-sm text-muted-foreground">Cargando avisos…</p>
        : !avisos.length ? <p className="mt-3 text-sm text-muted-foreground">No hay avisos vigentes.</p>
        : <ul className="mt-3 divide-y divide-border">{avisos.map((item) => <li key={item.id} className="py-2 text-sm">
          <span className="font-medium">{item.titulo}</span>
          {item.destinatarios && item.destinatarios !== 'todos' && <span className="ml-2 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-xs font-semibold text-violet-800 dark:text-violet-200">{item.destinatarios_texto}</span>}
          {item.programado && item.publicado_en
            ? <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />Sale el {cuandoSale(item.publicado_en)}</span>
            : fecha(item.publicado_en) && <span className="text-muted-foreground"> · {fecha(item.publicado_en)}</span>}
          <p className="mt-1 whitespace-pre-line text-muted-foreground">{item.cuerpo}</p>
          {!item.programado && typeof item.leido_por === 'number' && <LecturasAviso base={base} avisoId={item.id} leido={item.leido_por} total={item.unidades ?? 0} />}
          <button type="button" className="mt-1 min-h-9 text-xs underline sm:min-h-0" disabled={ocupado} aria-label={`${item.programado ? 'Cancelar' : 'Archivar'} el aviso ${item.titulo}`}
            onClick={() => void enviar(`${base}/avisos/${item.id}/archivar`, {}, item.programado ? 'Aviso cancelado: no va a salir.' : 'Aviso archivado.', () => undefined)}>{item.programado ? 'Cancelar' : 'Archivar'}</button>
        </li>)}</ul>}
    </section>
  </div>;
}
