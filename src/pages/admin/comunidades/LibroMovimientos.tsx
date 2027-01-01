import { useId, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Download, FileCheck2, PiggyBank, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { mensaje, panel } from './comunidadesApi';
import { dinero } from './ComunidadExpensas';
import FondoReserva, { type FondoVista } from './FondoReserva';
import { csv, descargar, nombreArchivo, numeroPlanilla } from './planilla';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';

export interface Movimiento { clave: string; fecha: string; periodo: string; tipo: 'ingreso' | 'egreso'; concepto: string; detalle: string | null;
  rubro: string | null; comprobante: string | null; comprobante_url: string | null; archivo?: boolean; estado: string; cuenta: boolean; importe: string }
interface Fondo { periodo: string; aporte: string; acumulado: string }
interface Vista { moneda: string; movimientos: Movimiento[]; fondo_de_reserva: Fondo[]; fondo?: FondoVista;
  totales: { ingresos: string; egresos: string; resultado: string; egresos_con_comprobante: number; egresos_cantidad: number } }

const dia = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const mes = (periodo: string) => new Date(`${periodo}-15T12:00:00`).toLocaleDateString('es-AR', { month: 'short', year: '2-digit' });
const rubro = (value: string | null) => value ? value.replace(/_/g, ' ') : '';
const campo = 'h-11 rounded-lg border border-input bg-background px-3 text-base';

/** The ledger as the spreadsheet the administration downloads (same format as the other planillas). */
export const planilla = (movimientos: Movimiento[]): string => csv(
  ['Fecha', 'Período', 'Tipo', 'Concepto', 'Proveedor o medio', 'Rubro', 'Comprobante', 'Enlace al comprobante', 'Estado', 'Importe'],
  movimientos.map((m) => [dia(m.fecha), m.periodo, m.tipo === 'ingreso' ? 'Ingreso' : 'Egreso', m.concepto, m.detalle, rubro(m.rubro), m.comprobante,
    m.comprobante_url && /^https:\/\//.test(m.comprobante_url) ? m.comprobante_url : null, m.estado, numeroPlanilla(m.importe)]));

/**
 * Libro de movimientos: every income and expense with its document, date and state, to check
 * on screen or take to a spreadsheet. Draft expenses and voided payments are listed and never
 * added. The reserve fund shows what each issued period put in. Loaded when opened.
 */
export default function LibroMovimientos({ comunidadId, comunidad }: { comunidadId: number; comunidad: string }) {
  const id = useId();
  const [vista, setVista] = useState<Vista | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [ver, setVer] = useState<'todo' | 'ingreso' | 'egreso'>('todo');

  const cargar = async (d = desde, h = hasta) => {
    setEstado(null);
    const filtro = new URLSearchParams();
    if (d) filtro.set('desde', d);
    if (h) filtro.set('hasta', h);
    const consulta = filtro.toString();
    try { setVista(await panel<Vista>(`/api/v1/comunidades/${comunidadId}/libro${consulta ? `?${consulta}` : ''}`)); }
    catch (error) { setEstado(mensaje(error)); }
  };
  const bajar = () => {
    if (!vista) return;
    descargar(nombreArchivo('Movimientos', comunidad, desde, hasta ? `a ${hasta}` : ''), planilla(vista.movimientos));
    setEstado(`Planilla descargada: ${vista.movimientos.length} movimientos.`);
  };

  const filas = vista ? vista.movimientos.filter((m) => ver === 'todo' || m.tipo === ver) : [];
  const tope = vista ? Math.max(...vista.fondo_de_reserva.map((f) => Number(f.acumulado)), 1) : 1;
  const t = vista?.totales;

  return <details className="mt-5 rounded-lg border border-border" onToggle={(event) => { if ((event.target as HTMLDetailsElement).open && !vista) void cargar(); }}>
    <summary className="cursor-pointer select-none p-4 font-semibold">Libro de movimientos: cada ingreso y gasto con su comprobante</summary>
    <div className="space-y-4 border-t border-border p-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); void cargar(); }}>
        <div><label htmlFor={`${id}-d`} className="mb-1 block text-sm font-medium">Desde</label>
          <input id={`${id}-d`} type="month" className={campo} value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
        <div><label htmlFor={`${id}-h`} className="mb-1 block text-sm font-medium">Hasta</label>
          <input id={`${id}-h`} type="month" className={campo} value={hasta} onChange={(e) => setHasta(e.target.value)} /></div>
        <Button type="submit" variant="outline" className="h-11">Ver</Button>
        {(desde || hasta) && <Button type="button" variant="ghost" className="h-11" onClick={() => { setDesde(''); setHasta(''); void cargar('', ''); }}>Ver todo</Button>}
        <Button type="button" className="ml-auto h-11 gap-2" disabled={!vista || vista.movimientos.length === 0} onClick={bajar}>
          <Download className="h-4 w-4" aria-hidden="true" />Descargar para Excel</Button>
      </form>
      {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">{estado}</p>}
      {!vista || !t ? (!estado && <p className="text-sm text-muted-foreground">Cargando…</p>) : <>
        <ul className="grid gap-3 sm:grid-cols-2">
          {[{ n: dinero(t.ingresos, vista.moneda), e: 'cobrado', c: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300', I: ArrowDownCircle },
            { n: dinero(t.egresos, vista.moneda), e: 'gastado en períodos liquidados', c: 'bg-rose-500/15 text-rose-800 dark:text-rose-300', I: ArrowUpCircle },
            { n: dinero(t.resultado, vista.moneda), e: 'cobrado menos gastado en estos meses', c: 'bg-sky-500/15 text-sky-800 dark:text-sky-300', I: Scale },
            { n: `${t.egresos_con_comprobante} de ${t.egresos_cantidad}`, e: 'gastos con comprobante', c: 'bg-amber-500/15 text-amber-800 dark:text-amber-300', I: FileCheck2 }]
            .map(({ n, e, c, I }) => <li key={e} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
              <span className={`rounded-lg p-2 ${c}`}><I className="h-5 w-5" aria-hidden="true" /></span>
              <p className="min-w-0"><span className="block break-words text-xl font-bold leading-tight">{n}</span><span className="text-xs text-muted-foreground">{e}</span></p></li>)}
        </ul>

        <section aria-labelledby={`${id}-f`} className="rounded-xl border border-border bg-card p-4">
          <h4 id={`${id}-f`} className="flex items-center gap-2 font-semibold"><PiggyBank className="h-5 w-5 text-violet-600 dark:text-violet-300" aria-hidden="true" />
            Fondo de reserva</h4>
          {vista.fondo && <FondoReserva comunidadId={comunidadId} fondo={vista.fondo} moneda={vista.moneda} onCambio={(fondo) => setVista({ ...vista, fondo })} />}
          {vista.fondo_de_reserva.length > 0 && <>
            <p className="mt-4 text-sm font-medium">Lo aportado en cada período, sumado</p>
            <ol className="relative mt-2 flex items-end gap-2 overflow-x-auto pb-1">
              {vista.fondo_de_reserva.map((f) => <li key={f.periodo} className="flex min-w-[4.5rem] flex-1 flex-col items-center gap-1 text-center">
                <span className="text-xs font-semibold">{dinero(f.acumulado, vista.moneda).replace(/,00$/, '')}</span>
                <span aria-hidden="true" className="w-full rounded-t-md bg-gradient-to-t from-violet-600 to-fuchsia-500" style={{ height: `${Math.max(6, Math.round(Number(f.acumulado) * 96 / tope))}px` }} />
                <span className="text-xs text-muted-foreground">{mes(f.periodo)}<span className="sr-only">: aporte de {dinero(f.aporte, vista.moneda)}</span></span></li>)}
            </ol></>}
        </section>

        <div role="group" aria-label="Qué movimientos ver" className="flex flex-wrap gap-2">
          {([['todo', 'Todos'], ['ingreso', 'Ingresos'], ['egreso', 'Gastos']] as const).map(([clave, texto]) =>
            <Button key={clave} type="button" variant={ver === clave ? 'default' : 'outline'} className="h-11" aria-pressed={ver === clave} onClick={() => setVer(clave)}>{texto}</Button>)}
        </div>
        {filas.length === 0 ? <p className="text-sm text-muted-foreground">No hay movimientos para mostrar.</p>
          : <ZonaDesplazable className="relative overflow-x-auto rounded-lg border border-border"><table className="w-full min-w-[720px] text-left text-sm">
              <caption className="sr-only">Movimientos de {comunidad}</caption>
              <thead className="bg-muted/50 text-xs"><tr><th scope="col" className="p-3">Fecha</th><th scope="col" className="p-3">Concepto</th>
                <th scope="col" className="p-3">Comprobante</th><th scope="col" className="p-3">Estado</th><th scope="col" className="p-3 text-right">Importe</th></tr></thead>
              <tbody>{filas.map((m) => <tr key={m.clave} className={`border-t border-border ${m.cuenta ? '' : 'text-muted-foreground'}`}>
                <td className="whitespace-nowrap p-3">{dia(m.fecha)}</td>
                <td className="p-3"><span className="font-medium">{m.concepto}</span>
                  {(m.detalle || m.rubro) && <span className="block text-xs text-muted-foreground">{[m.detalle, rubro(m.rubro)].filter(Boolean).join(' · ')}</span>}</td>
                <td className="p-3">{m.comprobante_url && /^https:\/\//.test(m.comprobante_url)
                  ? <a className="font-medium text-primary underline underline-offset-2" href={m.comprobante_url} target="_blank" rel="noreferrer">{m.comprobante || 'Ver comprobante'}<span className="sr-only"> (se abre en otra pestaña)</span></a>
                  : m.comprobante || (m.archivo ? 'Archivo cargado' : null) || <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:text-amber-200">Sin comprobante</span>}</td>
                <td className="p-3">{m.estado}</td>
                <td className={`whitespace-nowrap p-3 text-right font-semibold ${!m.cuenta ? 'line-through' : m.tipo === 'ingreso' ? 'text-emerald-700 dark:text-emerald-300' : ''}`}>
                  <span className="sr-only">{m.tipo === 'ingreso' ? 'Ingreso de ' : 'Gasto de '}</span>{m.tipo === 'egreso' ? '−' : '+'}{dinero(m.importe, vista.moneda)}</td></tr>)}</tbody>
            </table></ZonaDesplazable>}
      </>}
    </div>
  </details>;
}
