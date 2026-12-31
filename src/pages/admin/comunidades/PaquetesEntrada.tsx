import { useCallback, useEffect, useId, useState } from 'react';
import { Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';
import Campo from './Campo';

interface Encomienda { id: number; unidad: string; descripcion: string; recibida_en: string | null }
const hace = (iso: string | null) => iso ? new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

/** Parcels waiting at the entrance: received here, picked up here or confirmed by the neighbour in the chat. */
export default function PaquetesEntrada({ comunidadId, unidades }: { comunidadId: number; unidades: string[] }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}/encomiendas`;
  const [lista, setLista] = useState<Encomienda[] | null>(null);
  const [nuevo, setNuevo] = useState({ unidad: '', descripcion: '' });
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [codigos, setCodigos] = useState<Record<number, string>>({});
  const cargar = useCallback(async () => {
    try { setLista((await panel<{ encomiendas: Encomienda[] }>(base)).encomiendas); } catch (error) { setEstado(mensaje(error)); }
  }, [base]);
  useEffect(() => { void cargar(); }, [cargar]);
  const operar = async (path: string, body: unknown, listo: string, despues?: () => void) => {
    setOcupado(true); setEstado(null);
    try { await panel(path, { method: 'POST', body }); despues?.(); await cargar(); setEstado(listo); }
    catch (error) {
      const codigo = (error as { body?: { reason_code?: string } })?.body?.reason_code;
      setEstado(codigo === 'encomienda_codigo_incorrecto' ? 'El código no coincide: pedile al vecino el que ve en su portal.' : mensaje(error));
    } finally { setOcupado(false); }
  };

  return <section aria-labelledby={`${id}-t`} className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
    <div className="flex items-center gap-2"><Package className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <h3 id={`${id}-t`} className="font-semibold">Paquetes en la entrada</h3>
      {!!lista?.length && <span className="rounded-full bg-amber-500/15 px-2 text-xs font-semibold text-amber-800 dark:text-amber-300">{lista.length}</span>}</div>
    <p className="text-xs text-muted-foreground">El vecino lo consulta por chat y ve en su portal un código de 4 cifras: pedíselo al entregar.</p>
    {estado && <p role="status" className="mt-3 text-sm text-muted-foreground">{estado}</p>}
    <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto]" onSubmit={(e) => { e.preventDefault();
      void operar(base, nuevo, 'Paquete registrado.', () => setNuevo({ unidad: nuevo.unidad, descripcion: '' })); }}>
      <Campo etiqueta="Unidad del paquete"><select required className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground" value={nuevo.unidad}
        onChange={(e) => setNuevo({ ...nuevo, unidad: e.target.value })}><option value="">Elegí</option>{unidades.map((u) => <option key={u}>{u}</option>)}</select></Campo>
      <Campo etiqueta="Qué llegó"><Input required maxLength={200} placeholder="Ej.: caja de Mercado Libre, sobre del banco" value={nuevo.descripcion}
        onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })} /></Campo>
      <Button type="submit" variant="secondary" disabled={ocupado} className="self-end">Registrar</Button>
    </form>
    {lista === null ? <p className="mt-4 text-sm text-muted-foreground">Cargando…</p>
      : !lista.length ? <p className="mt-4 text-sm text-muted-foreground">No hay paquetes esperando.</p>
      : <ul className="mt-4 divide-y divide-border text-sm">{lista.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span><span className="font-medium">{p.descripcion}</span> · Unidad {p.unidad}<span className="block text-xs text-muted-foreground">Llegó el {hace(p.recibida_en)}</span></span>
        <span className="flex items-end gap-2">
          <Campo etiqueta="Código de retiro" detalle={`de ${p.descripcion}`} className="w-28"><Input inputMode="numeric" maxLength={4} className="h-9 text-center tabular-nums"
            value={codigos[p.id] ?? ''} onChange={(e) => setCodigos({ ...codigos, [p.id]: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></Campo>
          <button type="button" className="min-h-9 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300" disabled={ocupado}
            aria-label={`Entregar ${p.descripcion} de la unidad ${p.unidad}`}
            onClick={() => void operar(`${base}/${p.id}/entregar`, codigos[p.id] ? { codigo: codigos[p.id] } : {}, codigos[p.id] ? 'Código correcto: paquete entregado.' : 'Paquete entregado.')}>Entregado</button>
        </span></li>)}</ul>}
  </section>;
}
