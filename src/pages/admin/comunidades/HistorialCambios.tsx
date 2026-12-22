import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Banknote, History, PencilLine } from 'lucide-react';
import { mensaje, panel } from './comunidadesApi';

interface Cambio { id: number; accion: string; dinero: boolean; quien: string; comunidad: string | null; cuando: string | null }
interface Respuesta { cambios: Cambio[]; comunidades: { id: number; nombre: string }[] }

const dia = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Sin fecha';
const hora = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '';

/**
 * Historial de cambios: who loaded or changed something, and when. It shows the action and the
 * community, never the content, so it can be shown to the council without exposing anyone's data.
 */
export default function HistorialCambios() {
  const id = useId();
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [comunidad, setComunidad] = useState('');
  const [soloDinero, setSoloDinero] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback((cual: string) => {
    setError(null);
    return panel<Respuesta>(`/api/v1/comunidades/historial${cual ? `?comunidad_id=${cual}` : ''}`).then(setDatos).catch((e) => setError(mensaje(e)));
  }, []);
  useEffect(() => { void cargar(comunidad); }, [cargar, comunidad]);

  const visibles = useMemo(() => (datos?.cambios ?? []).filter((c) => !soloDinero || c.dinero), [datos, soloDinero]);
  const porDia = useMemo(() => {
    const grupos: { titulo: string; cambios: Cambio[] }[] = [];
    for (const cambio of visibles) {
      const titulo = dia(cambio.cuando);
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.titulo === titulo) ultimo.cambios.push(cambio); else grupos.push({ titulo, cambios: [cambio] });
    }
    return grupos;
  }, [visibles]);

  if (!datos) return <p className="text-sm text-muted-foreground">{error ?? 'Cargando historial…'}</p>;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="min-w-[14rem] flex-1">
        <label htmlFor={`${id}-c`} className="mb-1 block text-sm font-semibold">Comunidad</label>
        <select id={`${id}-c`} value={comunidad} onChange={(e) => setComunidad(e.target.value)}
          className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base">
          <option value="">Todas las comunidades</option>
          {datos.comunidades.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={soloDinero} onChange={(e) => setSoloDinero(e.target.checked)} />
        Solo movimientos de dinero
      </label>
      <p role="status" className="ml-auto text-sm text-muted-foreground">{visibles.length} {visibles.length === 1 ? 'cambio' : 'cambios'}</p>
    </div>
    {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">{error}</p>}
    {porDia.length === 0
      ? <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          <History className="mx-auto mb-2 h-7 w-7" aria-hidden="true" />
          Todavía no hay cambios para mostrar. Cada alta, pago, gasto o aviso que se cargue va a quedar acá, con quién lo hizo y cuándo.
        </p>
      : porDia.map((grupo) => <section key={grupo.titulo} aria-label={grupo.titulo} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h3 className="text-sm font-semibold capitalize text-muted-foreground">{grupo.titulo}</h3>
          <ul className="mt-2 divide-y divide-border">
            {grupo.cambios.map((c) => <li key={c.id} className="flex items-start gap-3 py-2.5">
              <span className={`mt-0.5 rounded-lg p-2 ${c.dinero ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'}`}>
                {c.dinero ? <Banknote className="h-4 w-4" aria-hidden="true" /> : <PencilLine className="h-4 w-4" aria-hidden="true" />}
              </span>
              <p className="min-w-0 flex-1 text-sm"><span className="block font-semibold">{c.accion}</span>
                <span className="text-muted-foreground">{c.quien}{c.comunidad ? ` · ${c.comunidad}` : ''}</span></p>
              <time dateTime={c.cuando ?? undefined} className="shrink-0 text-sm tabular-nums text-muted-foreground">{hora(c.cuando)}</time>
            </li>)}
          </ul>
        </section>)}
    <p className="text-xs text-muted-foreground">El historial muestra la acción y la comunidad, no el contenido cargado. Se guardan los cambios hechos desde este panel.</p>
  </div>;
}
