import { useCallback, useEffect, useId, useState } from 'react';
import { Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';

interface Actividad { id: number; nombre: string; horario: string | null; lugar: string | null; a_cargo: string | null; cupo: number | null; cuota: string | null;
  estado: string; inscriptos: number; en_espera: number; quedan: number | null; lista: { id: number; nombre: string; unidad: string | null; estado: string }[] }
const VACIO = { nombre: '', horario: '', lugar: '', a_cargo: '', cupo: '', cuota: '', detalle: '' };

/** Activities people sign up for from their portal: places, waiting list and the roster. */
export default function ActividadesPanel({ comunidadId }: { comunidadId: number }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}/actividades`;
  const [lista, setLista] = useState<Actividad[] | null>(null);
  const [nueva, setNueva] = useState(VACIO);
  const [abierta, setAbierta] = useState<number | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    try { setLista((await panel<{ actividades: Actividad[] }>(base)).actividades); } catch (error) { setEstado(mensaje(error)); }
  }, [base]);
  useEffect(() => { void cargar(); }, [cargar]);
  const operar = async (path: string, body: unknown, listo: (r: { entro?: string | null }) => string, despues?: () => void) => {
    setOcupado(true); setEstado(null);
    try { const r = await panel<{ entro?: string | null }>(`${base}${path}`, { method: 'POST', body }); despues?.(); await cargar(); setEstado(listo(r)); }
    catch (error) { setEstado((error as { body?: { reason_code?: string } })?.body?.reason_code === 'actividad_campo_invalido' ? 'Revisá el nombre, el cupo y la cuota.' : mensaje(error)); }
    finally { setOcupado(false); }
  };

  return <section aria-labelledby={`${id}-t`} className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
    <div className="flex items-center gap-2"><Trophy className="h-5 w-5 text-indigo-500" aria-hidden="true" />
      <h3 id={`${id}-t`} className="font-semibold">Actividades e inscripciones</h3></div>
    <p className="text-xs text-muted-foreground">Clases, escuelitas o talleres. Los vecinos se anotan desde su portal; con el cupo lleno quedan en lista de espera y entran solos cuando se libera un lugar.</p>
    {estado && <p role="status" className="mt-3 text-sm text-muted-foreground">{estado}</p>}
    <form className="mt-4 grid gap-2 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault();
      void operar('', { nombre: nueva.nombre, horario: nueva.horario || undefined, lugar: nueva.lugar || undefined, a_cargo: nueva.a_cargo || undefined,
        detalle: nueva.detalle || undefined, cupo: nueva.cupo ? Number(nueva.cupo) : undefined, cuota: nueva.cuota || undefined },
        () => 'Actividad publicada: ya se pueden anotar desde el portal.', () => setNueva(VACIO)); }}>
      <Input aria-label="Actividad" required maxLength={120} placeholder="Actividad (ej.: Escuelita de fútbol)" className="sm:col-span-2" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} />
      <Input aria-label="Días y horario" maxLength={120} placeholder="Días y horario" value={nueva.horario} onChange={(e) => setNueva({ ...nueva, horario: e.target.value })} />
      <Input aria-label="Lugar" maxLength={120} placeholder="Lugar" value={nueva.lugar} onChange={(e) => setNueva({ ...nueva, lugar: e.target.value })} />
      <Input aria-label="A cargo de" maxLength={120} placeholder="A cargo de" value={nueva.a_cargo} onChange={(e) => setNueva({ ...nueva, a_cargo: e.target.value })} />
      <Input aria-label="Cupo" type="number" min={1} placeholder="Cupo (opcional)" value={nueva.cupo} onChange={(e) => setNueva({ ...nueva, cupo: e.target.value })} />
      <Input aria-label="Cuota mensual" inputMode="decimal" placeholder="Cuota mensual (opcional)" value={nueva.cuota} onChange={(e) => setNueva({ ...nueva, cuota: e.target.value })} />
      <Input aria-label="Detalle" maxLength={300} placeholder="Detalle (opcional)" value={nueva.detalle} onChange={(e) => setNueva({ ...nueva, detalle: e.target.value })} />
      <Button type="submit" variant="secondary" disabled={ocupado}>Publicar actividad</Button>
    </form>
    {lista === null ? <p className="mt-4 text-sm text-muted-foreground">Cargando…</p>
      : !lista.length ? <p className="mt-4 text-sm text-muted-foreground">Todavía no hay actividades.</p>
      : <ul className="mt-4 space-y-2">{lista.map((a) => <li key={a.id} className="rounded-xl border border-border p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="text-left" aria-expanded={abierta === a.id} onClick={() => setAbierta(abierta === a.id ? null : a.id)}>
            <span className="font-semibold">{a.nombre}</span>{a.estado === 'pausada' && <span className="ml-2 rounded-full bg-muted px-2 text-xs">Pausada</span>}
            <span className="block text-xs text-muted-foreground">{[a.horario, a.lugar, a.a_cargo].filter(Boolean).join(' · ')}</span></button>
          <span className="flex items-center gap-3 text-xs">
            <span className="font-semibold">{a.inscriptos}{a.cupo ? ` de ${a.cupo}` : ''} anotados{a.en_espera ? ` · ${a.en_espera} en espera` : ''}</span>
            <button type="button" className="underline" disabled={ocupado} onClick={() => void operar(`/${a.id}/${a.estado === 'pausada' ? 'activar' : 'pausar'}`, {}, () => (a.estado === 'pausada' ? 'Actividad activada.' : 'Actividad pausada: no acepta nuevas inscripciones.'))}>
              {a.estado === 'pausada' ? 'Activar' : 'Pausar'}</button></span>
        </div>
        {abierta === a.id && (a.lista.length ? <ol className="mt-2 divide-y divide-border">{a.lista.map((i) => <li key={i.id} className="flex items-center justify-between gap-2 py-1.5">
          <span>{i.nombre} <span className="text-xs text-muted-foreground">· Unidad {i.unidad}{i.estado === 'espera' ? ' · en espera' : ''}</span></span>
          <button type="button" className="min-h-9 sm:min-h-7 text-xs text-destructive underline" disabled={ocupado}
            onClick={() => void operar(`/${a.id}/inscripciones/${i.id}/baja`, {}, (r) => (r.entro ? `Baja hecha. Entró ${r.entro} desde la lista de espera.` : 'Baja hecha.'))}>Dar de baja</button>
        </li>)}</ol> : <p className="mt-2 text-xs text-muted-foreground">Nadie anotado todavía.</p>)}
      </li>)}</ul>}
  </section>;
}
