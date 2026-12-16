import { useCallback, useEffect, useId, useState } from 'react';
import { DoorOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensaje, panel } from './comunidadesApi';

interface Visita { id: number; unidad: string; nombre: string; fecha: string; nota: string | null; estado: string; estado_texto: string; origen: string; ingreso_en: string | null }
const hoyIso = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

/** The entrance list: who each unit lets in on a day, and when they actually came in. */
export default function VisitasDelDia({ comunidadId, unidades }: { comunidadId: number; unidades: string[] }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}/visitas`;
  const [fecha, setFecha] = useState(hoyIso());
  const [lista, setLista] = useState<Visita[] | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [nueva, setNueva] = useState({ unidad: '', nombre: '' });
  const [codigo, setCodigo] = useState('');
  const [entro, setEntro] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try { setLista((await panel<{ visitas: Visita[] }>(`${base}?fecha=${fecha}`)).visitas); } catch (error) { setEstado(mensaje(error)); }
  }, [base, fecha]);
  useEffect(() => { setLista(null); void cargar(); }, [cargar]);

  const operar = async (path: string, body: unknown, listo: string, despues?: () => void) => {
    setOcupado(true); setEstado(null);
    try { await panel(path, { method: 'POST', body }); despues?.(); await cargar(); setEstado(listo); }
    catch (error) { setEstado(MENSAJES[(error as { body?: { reason_code?: string } })?.body?.reason_code ?? ''] ?? mensaje(error)); }
    finally { setOcupado(false); }
  };
  const porCodigo = async () => {
    setOcupado(true); setEstado(null); setEntro(null);
    try {
      const { visita } = await panel<{ visita: Visita }>(`${base}/codigo`, { method: 'POST', body: { codigo } });
      setEntro(`${visita.nombre} · Unidad ${visita.unidad}`); setCodigo(''); await cargar();
    } catch (error) { setEstado(MENSAJES[(error as { body?: { reason_code?: string } })?.body?.reason_code ?? ''] ?? mensaje(error)); }
    finally { setOcupado(false); }
  };
  const pendientes = lista?.filter((v) => v.estado === 'autorizada').length ?? 0;

  return <section aria-labelledby={`${id}-titulo`} className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h3 id={`${id}-titulo`} className="font-semibold">Visitas autorizadas</h3>
        <p className="text-xs text-muted-foreground">Las que piden los vecinos por chat o en su portal aparecen solas, con un código de 6 cifras que la visita dice al llegar. {lista ? `${pendientes} por llegar.` : ''}</p></div>
      <div><Label htmlFor={`${id}-fecha`} className="sr-only">Día</Label>
        <Input id={`${id}-fecha`} type="date" className="w-44" value={fecha} onChange={(event) => setFecha(event.target.value || hoyIso())} /></div>
    </div>
    <form className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-violet-500/10 p-3" onSubmit={(event) => { event.preventDefault(); void porCodigo(); }}>
      <DoorOpen className="h-6 w-6 text-violet-600 dark:text-violet-300" aria-hidden="true" />
      <Input aria-label="Código de ingreso de la visita" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="Código de 6 cifras"
        value={codigo} onChange={(event) => setCodigo(event.target.value.replace(/[^\d ]/g, ''))}
        className="h-12 w-48 text-center font-mono text-xl font-bold tracking-[0.3em]" />
      <Button type="submit" disabled={ocupado || codigo.replace(/\D/g, '').length !== 6} className="h-12 bg-violet-600 px-6 text-base font-bold text-white hover:bg-violet-700">Dejar pasar</Button>
      {entro && <p role="status" className="w-full text-sm font-semibold text-emerald-700 dark:text-emerald-300">✅ Ingresó {entro}</p>}
    </form>
    {estado && <p role="status" className="mt-3 text-sm text-muted-foreground">{estado}</p>}
    <form className="mt-3 grid gap-2 sm:grid-cols-[1fr_2fr_auto]" onSubmit={(event) => {
      event.preventDefault();
      void operar(base, { unidad: nueva.unidad, nombre: nueva.nombre, fecha }, 'Visita autorizada.', () => setNueva({ unidad: nueva.unidad, nombre: '' }));
    }}>
      <select aria-label="Unidad que autoriza" required className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={nueva.unidad}
        onChange={(event) => setNueva({ ...nueva, unidad: event.target.value })}>
        <option value="">Unidad</option>{unidades.map((codigo) => <option key={codigo}>{codigo}</option>)}</select>
      <Input aria-label="Nombre de quien viene" required maxLength={120} placeholder="Nombre de quien viene" value={nueva.nombre}
        onChange={(event) => setNueva({ ...nueva, nombre: event.target.value })} />
      <Button type="submit" variant="secondary" disabled={ocupado}>Autorizar</Button>
    </form>
    {lista === null ? <p className="mt-4 text-sm text-muted-foreground">Cargando…</p>
      : !lista.length ? <p className="mt-4 text-sm text-muted-foreground">No hay visitas para este día.</p>
      : <ul className="mt-4 divide-y divide-border text-sm">{lista.map((v) => <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span className={v.estado === 'cancelada' ? 'text-muted-foreground line-through' : ''}>
          <span className="font-medium">{v.nombre}</span> · Unidad {v.unidad}
          <span className="block text-xs text-muted-foreground">{v.origen === 'canal' ? 'Pedida por chat' : v.origen === 'portal' ? 'Pedida en el portal' : 'Cargada en el panel'}{v.ingreso_en ? ` · ingresó a las ${hora(v.ingreso_en)}` : ''}</span></span>
        {v.estado === 'autorizada' ? <span className="flex gap-3 text-xs">
          <button type="button" className="font-semibold underline" disabled={ocupado} aria-label={`Marcar que ingresó ${v.nombre}`}
            onClick={() => void operar(`${base}/${v.id}/ingreso`, {}, `${v.nombre} ingresó.`)}>Ingresó</button>
          <button type="button" className="underline" disabled={ocupado} aria-label={`Cancelar la visita de ${v.nombre}`}
            onClick={() => void operar(`${base}/${v.id}/cancelar`, {}, 'Visita cancelada.')}>Cancelar</button></span>
          : <span className="text-xs text-muted-foreground">{v.estado_texto}</span>}
      </li>)}</ul>}
  </section>;
}

const MENSAJES: Record<string, string> = {
  visita_fecha_invalida: 'Elegí un día entre hoy y los próximos 30 días.', visita_campo_invalido: 'Escribí el nombre de quien viene.',
  visita_ya_cerrada: 'Esa visita ya se cerró.',
  visita_codigo_no_encontrado: 'Ese código no corresponde a ninguna visita autorizada para hoy (o ya entró).',
  visita_codigo_invalido: 'El código tiene 6 cifras.',
};
