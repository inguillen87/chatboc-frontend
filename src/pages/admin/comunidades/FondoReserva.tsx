import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';
import { dinero } from './ComunidadExpensas';

interface Movimiento { id: number; tipo: 'saldo_inicial' | 'uso'; fecha: string; concepto: string; comprobante: string | null; importe: string; estado: string }
export interface FondoVista { saldo: string; inicial: string; aportes: string; usos: string; tiene_inicial: boolean; movimientos: Movimiento[] }

const dia = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const VACIO = { fecha: '', concepto: '', comprobante: '', importe: '' };

/** What the reserve fund holds according to the records, and the form to say what was spent or what it had at the start. */
export default function FondoReserva({ comunidadId, fondo, moneda, onCambio }: {
  comunidadId: number; fondo: FondoVista; moneda: string; onCambio: (fondo: FondoVista) => void }) {
  const id = useId();
  const [abierto, setAbierto] = useState<'uso' | 'saldo_inicial' | null>(null);
  const [datos, setDatos] = useState(VACIO);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const base = `/api/v1/comunidades/${comunidadId}/fondo`;

  const enviar = async (ruta: string, body: Record<string, unknown>, listo: string) => {
    setOcupado(true); setEstado(null);
    try { onCambio((await panel<{ fondo: FondoVista }>(ruta, { method: 'POST', body })).fondo); setAbierto(null); setDatos(VACIO); setEstado(listo); }
    catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };
  const partes = [{ t: 'Había al empezar', v: fondo.inicial, s: '' }, { t: 'Se aportó', v: fondo.aportes, s: '+ ' }, { t: 'Se usó', v: fondo.usos, s: '− ' }];

  return <div className="mt-2 space-y-3">
    <p><span className="block text-3xl font-bold leading-tight">{dinero(fondo.saldo, moneda)}</span>
      <span className="text-sm text-muted-foreground">es lo que queda según lo cargado acá. No es el saldo del banco.</span></p>
    <dl className="grid gap-2 sm:grid-cols-3">{partes.map(({ t, v, s }) => <div key={t} className="rounded-lg bg-muted/50 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{t}</dt><dd className="font-semibold">{s}{dinero(v, moneda)}</dd></div>)}</dl>
    {estado && <p role="status" className="rounded-md border border-border bg-background p-3 text-sm">{estado}</p>}
    {abierto === null ? <div className="flex flex-wrap gap-2">
      <Button type="button" className="h-11" onClick={() => setAbierto('uso')}>Cargar un uso del fondo</Button>
      {!fondo.tiene_inicial && <Button type="button" variant="outline" className="h-11" onClick={() => setAbierto('saldo_inicial')}>Cargar lo que había al empezar</Button>}
    </div> : <form className="grid gap-3 rounded-lg bg-muted/40 p-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault();
      void enviar(base, { tipo: abierto, fecha: datos.fecha || null, importe: datos.importe,
        ...(datos.concepto.trim() ? { concepto: datos.concepto.trim() } : {}), ...(datos.comprobante.trim() ? { comprobante: datos.comprobante.trim() } : {}) },
        abierto === 'uso' ? 'Uso del fondo guardado.' : 'Saldo al empezar guardado.'); }}>
      {abierto === 'uso' && <div className="sm:col-span-2"><label htmlFor={`${id}-c`} className="mb-1 block text-sm font-medium">¿En qué se usó?</label>
        <Input id={`${id}-c`} required maxLength={200} className="h-11" placeholder="Cambio de la bomba de agua" value={datos.concepto} onChange={(e) => setDatos({ ...datos, concepto: e.target.value })} /></div>}
      <div><label htmlFor={`${id}-i`} className="mb-1 block text-sm font-medium">Importe</label>
        <Input id={`${id}-i`} required inputMode="decimal" className="h-11" placeholder="150000,00" value={datos.importe} onChange={(e) => setDatos({ ...datos, importe: e.target.value })} /></div>
      <div><label htmlFor={`${id}-f`} className="mb-1 block text-sm font-medium">Fecha</label>
        <Input id={`${id}-f`} type="date" className="h-11" value={datos.fecha} onChange={(e) => setDatos({ ...datos, fecha: e.target.value })} /></div>
      {abierto === 'uso' && <div className="sm:col-span-2"><label htmlFor={`${id}-n`} className="mb-1 block text-sm font-medium">Número de factura o recibo (opcional)</label>
        <Input id={`${id}-n`} maxLength={80} className="h-11" value={datos.comprobante} onChange={(e) => setDatos({ ...datos, comprobante: e.target.value })} /></div>}
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" className="h-11" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</Button>
        <Button type="button" variant="outline" className="h-11" onClick={() => { setAbierto(null); setDatos(VACIO); }}>Cancelar</Button></div>
    </form>}
    {fondo.movimientos.length > 0 && <ul className="divide-y divide-border">{fondo.movimientos.map((m) => <li key={m.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm ${m.estado === 'anulado' ? 'text-muted-foreground' : ''}`}>
      <span className="text-muted-foreground">{dia(m.fecha)}</span>
      <span className="min-w-0 flex-1 font-medium">{m.concepto}{m.comprobante ? <span className="font-normal text-muted-foreground"> · {m.comprobante}</span> : null}</span>
      <span className={`font-semibold ${m.estado === 'anulado' ? 'line-through' : ''}`}>{m.tipo === 'uso' ? '−' : '+'}{dinero(m.importe, moneda)}</span>
      {m.estado === 'anulado' ? <span>Anulado</span>
        : <Button type="button" variant="ghost" className="h-11" disabled={ocupado} aria-label={`Anular: ${m.concepto}`}
            onClick={() => { if (window.confirm(`¿Anular «${m.concepto}»? Queda en la lista como anulado y deja de contar.`)) void enviar(`${base}/${m.id}/anular`, {}, 'Movimiento anulado.'); }}>Anular</Button>}
    </li>)}</ul>}
  </div>;
}
