import { useCallback, useEffect, useId, useState } from 'react';
import { Lightbulb, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { mensaje, panel } from './comunidadesApi';
import Campo from './Campo';

interface Propuesta { id: number; titulo: string; detalle: string | null; estado: string; estado_texto: string; respuesta: string | null;
  fecha: string | null; apoyos: number; meta: number; para_asamblea: boolean; unidad?: string | null }

const ACCIONES: { estado: string; texto: string; clase: string }[] = [
  { estado: 'en_estudio', texto: 'La estudiamos', clase: 'bg-sky-700 hover:bg-sky-800 text-white' },
  { estado: 'aceptada', texto: 'Aceptar', clase: 'bg-emerald-700 hover:bg-emerald-800 text-white' },
  { estado: 'descartada', texto: 'No se hará', clase: 'bg-slate-600 hover:bg-slate-700 text-white' },
  { estado: 'oculta', texto: 'Ocultar', clase: 'bg-transparent text-destructive underline' },
];

/** Neighbours' ideas: how many units back each one, and the administration's answer. */
export default function PropuestasPanel({ comunidadId }: { comunidadId: number }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}/propuestas`;
  const [lista, setLista] = useState<Propuesta[] | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [respuestas, setRespuestas] = useState<Record<number, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    try { setLista((await panel<{ propuestas: Propuesta[] }>(base)).propuestas); } catch (error) { setEstado(mensaje(error)); }
  }, [base]);
  useEffect(() => { void cargar(); }, [cargar]);
  const responder = async (p: Propuesta, nuevo: string) => {
    setOcupado(true); setEstado(null);
    try {
      const texto = respuestas[p.id]?.trim();
      await panel(`${base}/${p.id}/respuesta`, { method: 'POST', body: texto ? { estado: nuevo, respuesta: texto } : { estado: nuevo } });
      await cargar(); setEstado('Respuesta guardada: el vecino la ve en su portal.');
    } catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };
  const abiertas = lista?.filter((p) => p.estado === 'abierta' || p.estado === 'en_estudio').length ?? 0;

  return <section aria-labelledby={`${id}-t`} className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
    <div className="flex items-center gap-2"><Lightbulb className="h-5 w-5 text-amber-500" aria-hidden="true" />
      <h3 id={`${id}-t`} className="font-semibold">Ideas de los vecinos</h3>
      {!!abiertas && <span className="rounded-full bg-amber-500/15 px-2 text-xs font-semibold text-amber-800 dark:text-amber-300">{abiertas} por responder</span>}</div>
    <p className="text-xs text-muted-foreground">Los vecinos proponen y apoyan desde su portal. Con el 25 % de las unidades, la idea queda lista para la asamblea. Ellos no ven quién propuso.</p>
    {estado && <p role="status" className="mt-3 text-sm text-muted-foreground">{estado}</p>}
    {lista === null ? <p className="mt-4 text-sm text-muted-foreground">Cargando…</p>
      : !lista.length ? <p className="mt-4 text-sm text-muted-foreground">Todavía no hay ideas. Contales a los vecinos que pueden proponer desde su portal.</p>
      : <ul className="mt-4 space-y-3">{lista.map((p) => <li key={p.id} className={`rounded-xl border border-border p-4 ${p.estado === 'oculta' ? 'opacity-60' : ''}`}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-muted px-2 py-0.5 font-semibold">{p.estado_texto}</span>
          {p.unidad && <span className="text-muted-foreground">Propuso la unidad {p.unidad}</span>}
          {p.para_asamblea && <span className="flex items-center gap-1 rounded-full bg-emerald-700 px-2 py-0.5 font-semibold text-white"><Trophy className="h-3 w-3" aria-hidden="true" />Lista para asamblea</span>}
        </div>
        <p className="mt-2 font-semibold">{p.titulo}</p>
        {p.detalle && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{p.detalle}</p>}
        <div className="mt-2 flex items-center gap-2 text-xs"><div className="h-2 w-40 overflow-hidden rounded-full bg-muted">
          <div className={`h-full ${p.para_asamblea ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(100, (p.apoyos * 100) / Math.max(1, p.meta))}%` }} /></div>
          {p.apoyos} de {p.meta} apoyos</div>
        {p.respuesta && <p className="mt-2 rounded-lg bg-sky-500/10 p-2 text-sm"><span className="font-semibold">Respuesta: </span>{p.respuesta}</p>}
        <Campo etiqueta="Respuesta para los vecinos (opcional)" detalle={`sobre «${p.titulo}»`} className="mt-3"><textarea rows={2} maxLength={1000}
          value={respuestas[p.id] ?? ''} onChange={(e) => setRespuestas({ ...respuestas, [p.id]: e.target.value })}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground" /></Campo>
        <div className="mt-2 flex flex-wrap gap-2">{ACCIONES.filter((a) => a.estado !== p.estado).map((a) => <Button key={a.estado} type="button" size="sm"
          disabled={ocupado} className={a.clase} onClick={() => void responder(p, a.estado)}>{a.texto}</Button>)}</div>
      </li>)}</ul>}
  </section>;
}
