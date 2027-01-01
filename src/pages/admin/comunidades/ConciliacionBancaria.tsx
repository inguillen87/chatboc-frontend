import { useId, useRef, useState } from 'react';
import { CheckCircle2, FileUp, Landmark, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { mensaje, panel } from './comunidadesApi';
import { dinero } from './ComunidadExpensas';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';

interface Movimiento { huella: string; fecha: string; descripcion: string; importe: string; unidad: string | null; motivo: string | null; confianza: 'alta' | 'media' | null; ya_registrado: boolean }
interface Resultado { movimientos: Movimiento[]; resumen: { creditos: number; reconocidos: number; sin_reconocer: number; ya_registrados: number; total_reconocido: string } }
const fechaCorta = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });

/** Which payments to register: the ones with a unit, not imported before, and ticked. */
export function pagosAConfirmar(movimientos: Movimiento[], elegidos: Record<string, string>, excluidos: Set<string>) {
  return movimientos.filter((m) => !m.ya_registrado && !excluidos.has(m.huella) && (elegidos[m.huella] ?? m.unidad))
    .map((m) => ({ huella: m.huella, unidad: elegidos[m.huella] ?? m.unidad, importe: m.importe, fecha: m.fecha }));
}

/** Upload the bank statement; every credit comes back with the unit that paid it and why. */
export default function ConciliacionBancaria({ comunidadId, moneda, unidades, onListo }: { comunidadId: number; moneda: string; unidades: string[]; onListo: () => void }) {
  const id = useId();
  const archivo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [elegidos, setElegidos] = useState<Record<string, string>>({});
  const [excluidos, setExcluidos] = useState<Set<string>>(new Set());
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const base = `/api/v1/comunidades/${comunidadId}/conciliacion`;

  const analizar = async (file?: File) => {
    setOcupado(true); setEstado(null); setResultado(null); setElegidos({}); setExcluidos(new Set());
    try {
      let body: unknown = { texto };
      if (file) { const datos = new FormData(); datos.append('archivo', file); body = datos; }
      const r = await panel<Resultado>(`${base}/analizar`, { method: 'POST', body });
      setResultado(r);
      if (!r.movimientos.length) setEstado('No encontramos créditos en ese extracto. Revisá que tenga fecha e importe.');
    } catch (error) {
      const code = (error as { body?: { reason_code?: string } })?.body?.reason_code;
      setEstado(code === 'extracto_vacio' ? 'El extracto está vacío.' : code === 'extracto_muy_largo' ? 'El extracto es muy grande: subí hasta 2.000 movimientos.' : mensaje(error));
    } finally { setOcupado(false); if (archivo.current) archivo.current.value = ''; }
  };
  const pagos = resultado ? pagosAConfirmar(resultado.movimientos, elegidos, excluidos) : [];
  const confirmar = async () => {
    setOcupado(true); setEstado(null);
    try {
      const r = await panel<{ registrados: number; omitidos: number }>(`${base}/confirmar`, { method: 'POST', body: { pagos } });
      setEstado(`Listo: registramos ${r.registrados} ${r.registrados === 1 ? 'pago' : 'pagos'}${r.omitidos ? ` (${r.omitidos} ya estaban)` : ''}. Los saldos ya están al día.`);
      setResultado(null); setTexto(''); onListo();
    } catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };

  return <details className="mt-5 rounded-lg border border-border">
    <summary className="flex cursor-pointer select-none items-center gap-2 p-4 font-semibold">
      <Landmark className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />Conciliar con el extracto del banco</summary>
    <div className="border-t border-border p-4 text-sm">
      <p className="text-muted-foreground">Bajá el extracto de tu home banking (CSV) o pegá los movimientos. Reconocemos cada transferencia por la unidad que figura en el concepto,
        por el apellido de quien paga o por un importe igual al saldo de una unidad. Nada se registra hasta que confirmes.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input ref={archivo} type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" aria-label="Archivo del extracto" onChange={(e) => { const f = e.target.files?.[0]; if (f) void analizar(f); }} />
        <Button type="button" onClick={() => archivo.current?.click()} disabled={ocupado}>
          {ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <FileUp className="mr-2 h-4 w-4" aria-hidden="true" />}Subir el extracto</Button>
      </div>
      <label htmlFor={`${id}-texto`} className="mt-3 block text-xs text-muted-foreground">O pegá los movimientos acá</label>
      <textarea id={`${id}-texto`} rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={'05/12/2026;TRANSF RECIBIDA UF 3B;;305.595,04'}
        className="mt-1 w-full rounded-md border border-input bg-background p-2 font-mono text-xs" />
      {texto.trim() && <Button type="button" size="sm" variant="secondary" className="mt-2" disabled={ocupado} onClick={() => void analizar()}>Analizar lo pegado</Button>}
      {estado && <p role="status" className="mt-3 flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />{estado}</p>}

      {resultado && resultado.movimientos.length > 0 && <>
        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          {[['Créditos', resultado.resumen.creditos], ['Reconocidos', resultado.resumen.reconocidos], ['Sin reconocer', resultado.resumen.sin_reconocer], ['Ya registrados', resultado.resumen.ya_registrados]].map(([t, n]) =>
            <div key={t as string} className="rounded-lg border border-border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">{t}</p><p className="text-lg font-semibold tabular-nums">{n}</p></div>)}
        </div>
        <ZonaDesplazable className="relative mt-3 overflow-x-auto rounded-lg border border-border"><table className="w-full text-left text-sm">
          <caption className="sr-only">Movimientos del extracto con la unidad que los pagó</caption>
          <thead className="bg-muted/50"><tr><th scope="col" className="p-2"><span className="sr-only">Incluir</span></th><th scope="col" className="p-2">Fecha</th>
            <th scope="col" className="p-2">Concepto</th><th scope="col" className="p-2 text-right">Importe</th><th scope="col" className="p-2">Unidad</th></tr></thead>
          <tbody>{resultado.movimientos.map((m) => { const unidad = elegidos[m.huella] ?? m.unidad ?? '';
            return <tr key={m.huella} className={`border-t border-border ${m.ya_registrado ? 'opacity-50' : ''}`}>
              <td className="p-2">{!m.ya_registrado && <input type="checkbox" className="h-6 w-6 shrink-0" aria-label={`Incluir ${m.descripcion}`} checked={!excluidos.has(m.huella) && !!unidad}
                disabled={!unidad} onChange={(e) => { const s = new Set(excluidos); if (e.target.checked) s.delete(m.huella); else s.add(m.huella); setExcluidos(s); }} />}</td>
              <td className="p-2 tabular-nums">{fechaCorta(m.fecha)}</td>
              <td className="p-2">{m.descripcion}{m.motivo && <span className={`mt-0.5 block text-xs ${m.confianza === 'alta' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>{m.motivo}</span>}</td>
              <td className="p-2 text-right font-medium tabular-nums">{dinero(m.importe, moneda)}</td>
              <td className="p-2">{m.ya_registrado ? <span className="text-xs">Ya registrado</span>
                : <select aria-label={`Unidad que pagó ${m.descripcion}`} className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={unidad}
                    onChange={(e) => setElegidos({ ...elegidos, [m.huella]: e.target.value })}><option value="">Sin asignar</option>{unidades.map((u) => <option key={u}>{u}</option>)}</select>}</td>
            </tr>; })}</tbody></table></ZonaDesplazable>
        <Button type="button" className="mt-3" disabled={ocupado || !pagos.length} onClick={() => void confirmar()}>
          Registrar {pagos.length} {pagos.length === 1 ? 'pago' : 'pagos'} por {dinero(String(pagos.reduce((s, p) => s + Number(p.importe), 0)), moneda)}</Button>
      </>}
    </div>
  </details>;
}
