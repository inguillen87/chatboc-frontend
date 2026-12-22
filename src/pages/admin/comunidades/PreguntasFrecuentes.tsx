import { useId, useState } from 'react';
import { MessageCircleQuestion, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';

interface Pregunta { id: number; pregunta: string; respuesta: string; consultas: number }
interface Vista { preguntas: Pregunta[]; mas_consultadas: Pregunta[] }

/**
 * Preguntas frecuentes: the administration writes each answer once and the assistant gives
 * exactly those words. It never makes an answer up: a question that is not here goes to the
 * menu or to a person. The counter shows what neighbours ask most.
 */
export default function PreguntasFrecuentes({ comunidadId }: { comunidadId: number }) {
  const id = useId();
  const [vista, setVista] = useState<Vista | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [pregunta, setPregunta] = useState('');
  const [respuesta, setRespuesta] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const ruta = `/api/v1/comunidades/${comunidadId}/preguntas`;

  const cargar = async () => { try { setVista(await panel<Vista>(ruta)); } catch (error) { setEstado(mensaje(error)); } };
  const agregar = async () => {
    setOcupado(true); setEstado(null);
    try { await panel(ruta, { method: 'POST', body: { pregunta: pregunta.trim(), respuesta: respuesta.trim() } }); setPregunta(''); setRespuesta(''); setEstado('Pregunta guardada. El asistente ya la responde.'); await cargar(); }
    catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };
  const quitar = async (item: Pregunta) => {
    setEstado(null);
    try { await panel(`${ruta}/${item.id}`, { method: 'DELETE' }); setEstado('Pregunta quitada.'); await cargar(); } catch (error) { setEstado(mensaje(error)); }
  };

  return <details className="mt-5 rounded-lg border border-border" onToggle={(event) => { if ((event.target as HTMLDetailsElement).open && !vista) void cargar(); }}>
    <summary className="cursor-pointer select-none p-4 font-semibold">Preguntas frecuentes que responde el asistente</summary>
    <div className="space-y-4 border-t border-border p-4">
      <p className="text-sm text-muted-foreground">Escribí la respuesta una sola vez. El asistente la da tal cual cuando un vecino pregunta eso, por WhatsApp o en el portal. Si la pregunta no está acá, no inventa: ofrece el menú o deriva a la administración.</p>
      {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">{estado}</p>}
      <form className="grid gap-3 rounded-xl bg-muted/40 p-3" onSubmit={(e) => { e.preventDefault(); void agregar(); }}>
        <div><label htmlFor={`${id}-p`} className="mb-1 block text-sm font-medium">Pregunta</label>
          <Input id={`${id}-p`} className="h-11" maxLength={200} placeholder="¿Cuál es el horario de la pileta?" value={pregunta} onChange={(e) => setPregunta(e.target.value)} /></div>
        <div><label htmlFor={`${id}-r`} className="mb-1 block text-sm font-medium">Respuesta</label>
          <textarea id={`${id}-r`} maxLength={800} rows={3} className="w-full rounded-lg border border-input bg-background p-3 text-base" placeholder="De 9 a 21 h, todos los días." value={respuesta} onChange={(e) => setRespuesta(e.target.value)} /></div>
        <div><Button type="submit" className="h-11" disabled={ocupado || !pregunta.trim() || !respuesta.trim()}>{ocupado ? 'Guardando…' : 'Agregar pregunta'}</Button></div>
      </form>
      {!vista ? <p className="text-sm text-muted-foreground">Cargando…</p> : vista.preguntas.length === 0
        ? <p className="text-sm text-muted-foreground">Todavía no hay preguntas cargadas.</p>
        : <ul className="space-y-2">{vista.preguntas.map((item) => <li key={item.id} className="flex items-start gap-3 rounded-xl border border-border bg-card p-3">
            <span className="mt-0.5 rounded-lg bg-violet-500/15 p-2 text-violet-700 dark:text-violet-300"><MessageCircleQuestion className="h-4 w-4" aria-hidden="true" /></span>
            <p className="min-w-0 flex-1 text-sm"><span className="block font-semibold">{item.pregunta}</span><span className="text-muted-foreground">{item.respuesta}</span></p>
            <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold" title="Veces que la preguntaron">{item.consultas} {item.consultas === 1 ? 'consulta' : 'consultas'}</span>
            <Button variant="outline" className="h-11 w-11 shrink-0 p-0" aria-label={`Quitar la pregunta: ${item.pregunta}`} onClick={() => void quitar(item)}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
          </li>)}</ul>}
    </div>
  </details>;
}
