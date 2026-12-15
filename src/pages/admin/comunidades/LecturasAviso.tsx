import { useState } from 'react';
import { Eye } from 'lucide-react';
import { mensaje, panel } from './comunidadesApi';
import { useVocabulario } from './vocabulario';

/** «Lo vieron 7 de 13»: a bar, and on demand the units that still have not seen it. */
export const lecturaTexto = (leido: number, total: number, unidades: string) =>
  !total ? 'Sin unidades cargadas' : leido === 0 ? `Todavía nadie lo vio por el chat` : leido >= total
    ? `Lo vieron ${unidades.endsWith('es') && unidades.startsWith('unidad') ? 'todas las' : 'todos los'} ${unidades}` : `Lo vieron ${leido} de ${total} ${unidades}`;

export default function LecturasAviso({ base, avisoId, leido, total }: { base: string; avisoId: number; leido: number; total: number }) {
  const voc = useVocabulario();
  const [faltan, setFaltan] = useState<string[] | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const pct = total ? Math.round((leido / total) * 100) : 0;
  const ver = async () => {
    setFallo(null);
    try { setFaltan((await panel<{ faltan: string[] }>(`${base}/avisos/${avisoId}/lecturas`)).faltan); }
    catch (error) { setFallo(mensaje(error)); }
  };
  return <div className="mt-2">
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{lecturaTexto(leido, total, voc.unidades)}</span>
      {leido > 0 && leido < total && faltan === null && <button type="button" className="underline" onClick={() => void ver()}>
        ¿Quiénes faltan?</button>}
    </div>
    {total > 0 && <div className="mt-1 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted" role="progressbar"
      aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Lectura del aviso: ${pct} %`}>
      <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${pct}%` }} /></div>}
    {faltan && <p className="mt-1 text-xs text-muted-foreground">Faltan: {faltan.join(', ')}</p>}
    {fallo && <p role="alert" className="mt-1 text-xs">{fallo}</p>}
  </div>;
}
