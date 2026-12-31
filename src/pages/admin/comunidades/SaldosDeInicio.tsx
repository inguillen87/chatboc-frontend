import { hoyLocal } from './planilla';
import { useEffect, useId, useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { dinero } from './ComunidadExpensas';
import { mensaje, panel } from './comunidadesApi';
import { parseSaldos } from './saldosTexto';

interface Apertura { cargada: boolean; fecha: string | null; editable: boolean; saldos: { unidad: string; saldo: string }[]; deuda: string; a_favor: string }

/** What each unit owed or had in favour when the administration moved to Chatboc. */
export default function SaldosDeInicio({ comunidadId, moneda, unidades, onListo }: {
  comunidadId: number; moneda: string; unidades: string[]; onListo: () => void;
}) {
  const id = useId();
  const ruta = `/api/v1/comunidades/${comunidadId}/expensas/apertura`;
  const [apertura, setApertura] = useState<Apertura | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [fecha, setFecha] = useState('');
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    panel<{ apertura: Apertura }>(ruta).then((r) => {
      setApertura(r.apertura);
      setFecha(r.apertura.fecha ?? '');
      setTexto(r.apertura.saldos.map((s) => `${s.unidad}; ${s.saldo.replace('.', ',')}`).join('\n'));
    }).catch(() => setApertura(null));
  }, [ruta]);
  const lectura = useMemo(() => parseSaldos(texto, unidades), [texto, unidades]);
  const deuda = lectura.saldos.reduce((t, s) => t + Math.max(0, Number(s.saldo)), 0);
  const favor = lectura.saldos.reduce((t, s) => t + Math.max(0, -Number(s.saldo)), 0);
  // Nothing to show once the books started without an opening load.
  if (!apertura || (!apertura.editable && !apertura.cargada)) return null;

  const guardar = async () => {
    setOcupado(true); setEstado(null);
    try {
      const r = await panel<{ apertura: Apertura }>(ruta, { method: 'POST', body: { fecha, saldos: lectura.saldos } });
      setApertura(r.apertura); setEstado('Saldos de inicio guardados.'); onListo();
    } catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };

  return <details open={abierto} onToggle={(e) => setAbierto((e.target as HTMLDetailsElement).open)}
    className="mt-4 rounded-lg border border-border bg-card p-4">
    <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
      <History className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />Saldos de inicio
      <span className="font-normal text-muted-foreground">
        {apertura.cargada ? `· deuda ${dinero(apertura.deuda, moneda)}, a favor ${dinero(apertura.a_favor, moneda)}` : '· si venís de otro sistema'}</span>
    </summary>
    {!apertura.editable ? <p className="mt-3 text-sm text-muted-foreground">
      Se cargaron al {new Date(`${apertura.fecha}T12:00:00`).toLocaleDateString('es-AR')}. Quedaron fijos al emitir el primer período.</p>
    : <div className="mt-3 space-y-3">
      <p className="text-sm text-muted-foreground">Pegá lo que cada unidad debía al cambiar de sistema, una por línea: «3º B; 150.000,50». Un saldo a favor va en negativo. Podés corregirlo hasta emitir el primer período.</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <div><Label htmlFor={`${id}-texto`}>Unidad y saldo</Label>
          <textarea id={`${id}-texto`} rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} spellCheck={false}
            placeholder={'1º A; 0\n3º B; 150.000,50\nLocal PB; -2.000'}
            className="mt-1 w-full rounded-md border border-input bg-background p-3 font-mono text-sm" /></div>
        <div><Label htmlFor={`${id}-fecha`}>Saldos al día</Label>
          <Input id={`${id}-fecha`} type="date" value={fecha} max={hoyLocal()} onChange={(e) => setFecha(e.target.value)} />
          <p className="mt-1 text-xs text-muted-foreground">Fecha de corte del sistema anterior. Lo adeudado cuenta como vencido desde ese día.</p></div>
      </div>
      {texto.trim() && <div className="rounded-md bg-muted/50 p-3 text-sm" aria-live="polite">
        <p><span className="font-medium">{lectura.saldos.length} unidades</span> · deuda {dinero(deuda.toFixed(2), moneda)} · a favor {dinero(favor.toFixed(2), moneda)}</p>
        {lectura.errores.length > 0 && <ul className="mt-2 list-disc pl-5 text-amber-700 dark:text-amber-300">
          {lectura.errores.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul>}
      </div>}
      {estado && <p role="status" className="text-sm">{estado}</p>}
      <Button onClick={() => void guardar()} disabled={ocupado || !fecha || !lectura.saldos.length || lectura.errores.length > 0}>
        {apertura.cargada ? 'Reemplazar saldos de inicio' : 'Guardar saldos de inicio'}</Button>
    </div>}
  </details>;
}
