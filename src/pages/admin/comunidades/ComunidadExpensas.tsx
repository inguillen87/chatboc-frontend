import { hoyLocal } from './planilla';
import React, { useCallback, useEffect, useId, useState } from 'react';
import { useVocabulario } from './vocabulario';
import ConciliacionBancaria from './ConciliacionBancaria';
import DatosParaElChat from './DatosParaElChat';
import RecordatoriosCobranza from './RecordatoriosCobranza';
import GestionesCobro from './GestionesCobro';
import LibroMovimientos from './LibroMovimientos';
import PreguntasFrecuentes from './PreguntasFrecuentes';
import PlanesDePago from './PlanesDePago';
import SaldosDeInicio from './SaldosDeInicio';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensaje, panel } from './comunidadesApi';
import ExpensaUnidad from './ExpensaUnidad';
import { BellRing, ChevronDown, Download, Landmark, Settings2, Wallet } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { SolapasPanel, idSolapa } from '@/components/ui/solapas-panel';
import { csv, descargar, nombreArchivo, numeroPlanilla } from './planilla';
import ReciboPago from './ReciboPago';
import Comprobante from './Comprobante';
import { contiene } from '@/utils/buscar';
import ResultadosBusqueda from '@/components/ui/resultados-busqueda';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';

interface Cabecera { id: number; periodo: string; estado: string; total: string; vencimiento: string | null }
interface Gasto { id: number; concepto: string; rubro: string; proveedor: string | null; importe: string; comprobante_url?: string | null; con_comprobante?: boolean }
export interface Comparacion { periodo: string; total: string; diferencia: string; variacion_pct: string; cambios: { rubro: string; diferencia: string }[] }
export interface Liquidacion extends Cabecera {
  comparacion?: Comparacion | null;
  aviso: string | null; gastos: Gasto[]; por_rubro: { rubro: string; importe: string }[];
  cargos: { unidad_id: number; unidad: string; coeficiente: string | null; importe: string; interes?: string; multas?: string }[];
  intereses_total?: string;
  multas_total?: string;
}
interface Fila { unidad_id: number; unidad: string; titular: string | null; emitido: string; pagado: string; saldo: string; vencido: string }
interface Pago { id: number; unidad: string | null; importe: string; fecha: string; medio: string; referencia: string | null; estado: string }
interface Cuenta {
  moneda: string; unidades: Fila[]; pagos: Pago[]; rubros: string[]; medios: string[]; interes_mensual?: string | null;
  totales: { emitido: string; cobrado: string; a_cobrar: string; vencido: string; unidades_con_deuda_vencida: number; cobranza_pct: string | null };
}

export const RUBROS: Record<string, string> = {
  sueldos_y_cargas: 'Sueldos y cargas sociales', servicios: 'Servicios (luz, agua, gas)', mantenimiento: 'Mantenimiento',
  limpieza: 'Limpieza', seguros: 'Seguros', administracion: 'Administración', ascensores: 'Ascensores',
  seguridad: 'Seguridad', fondo_de_reserva: 'Fondo de reserva', otros: 'Otros',
};
const MEDIOS: Record<string, string> = {
  transferencia: 'Transferencia', efectivo: 'Efectivo', debito: 'Débito', tarjeta: 'Tarjeta', cheque: 'Cheque', otro: 'Otro',
};
const selectClass = 'mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

export const dinero = (value: string, moneda: string) => {
  const number = Number(value);
  try { return number.toLocaleString('es-AR', { style: 'currency', currency: moneda, minimumFractionDigits: 2 }); }
  catch { return `${moneda} ${number.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`; }
};
export const periodoTexto = (periodo: string) => {
  const [year, month] = periodo.split('-').map(Number);
  const text = new Date(year, month - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  return text.charAt(0).toUpperCase() + text.slice(1);
};
/** «Why is it more this month?» in one sentence. */
export const explicar = (comparacion: Comparacion, moneda: string) => {
  const diferencia = Number(comparacion.diferencia);
  if (!diferencia) return `Igual que en ${periodoTexto(comparacion.periodo).toLowerCase()}.`;
  const sube = diferencia > 0;
  const principal = comparacion.cambios.find((cambio) => (Number(cambio.diferencia) > 0) === sube);
  const porcentaje = Math.abs(Number(comparacion.variacion_pct)).toLocaleString('es-AR');
  return `${porcentaje} % ${sube ? 'más' : 'menos'} que en ${periodoTexto(comparacion.periodo).toLowerCase()} (${dinero(String(Math.abs(diferencia)), moneda)})`
    + (principal ? `, sobre todo por ${(RUBROS[principal.rubro] ?? principal.rubro).toLowerCase()}.` : '.');
};
const periodoActual = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`; };

/** Common costs of one community: the period being prepared, what each unit owes and what came in. */
export const situacionDe = (fila: { saldo: string; vencido: string }) => {
  const saldo = Number(fila.saldo);
  return Number(fila.vencido) > 0 ? 'Con deuda vencida' : saldo > 0 ? 'Debe, sin vencer' : saldo < 0 ? 'Saldo a favor' : 'Al día';
};

export type Filtro = 'todas' | 'vencida' | 'debe' | 'al_dia';
export const filtroDe = (fila: { saldo: string; vencido: string }): Exclude<Filtro, 'todas'> =>
  Number(fila.vencido) > 0 ? 'vencida' : Number(fila.saldo) > 0 ? 'debe' : 'al_dia';
export const SITUACION_COLOR: Record<string, string> = {
  'Con deuda vencida': 'bg-rose-500/15 text-rose-800 dark:text-rose-300', 'Debe, sin vencer': 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  'Saldo a favor': 'bg-sky-500/15 text-sky-800 dark:text-sky-300', 'Al día': 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' };
const FILTROS: [Filtro, string, string][] = [
  ['todas', 'Todas', 'border-transparent bg-foreground text-background hover:bg-foreground'],
  ['vencida', 'Con deuda vencida', 'border-transparent bg-rose-600 text-white hover:bg-rose-600'],
  ['debe', 'Deben, sin vencer', 'border-transparent bg-amber-700 text-white hover:bg-amber-700'],
  ['al_dia', 'Al día', 'border-transparent bg-emerald-700 text-white hover:bg-emerald-800']];

const BotonPlanilla = ({ onClick, children }: { onClick: () => void; children: string }) =>
  <button type="button" onClick={onClick}
    className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted sm:min-h-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
    <Download className="h-3.5 w-3.5" aria-hidden="true" />{children}</button>;

/** How many accounts are drawn first: a building of 300 units stays quick to read. */
const TRAMO = 10;

export default function ComunidadExpensas({ comunidadId, onCambio, vista, onVerVecino, nombre = 'Comunidad' }: {
  comunidadId: number; onCambio: () => void; vista: 'liquidacion' | 'cobranza'; onVerVecino?: (unidadId: number, codigo: string) => void; nombre?: string;
}) {
  const voc = useVocabulario();
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}/expensas`;
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  const [periodos, setPeriodos] = useState<Cabecera[]>([]);
  const [liquidacion, setLiquidacion] = useState<Liquidacion | null>(null);
  const [disponible, setDisponible] = useState(true);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [nuevo, setNuevo] = useState({ periodo: periodoActual(), vencimiento: '' });
  const [gasto, setGasto] = useState({ concepto: '', rubro: 'servicios', proveedor: '', importe: '', enlace: '' });
  const [pago, setPago] = useState({ unidad: '', importe: '', medio: 'transferencia', referencia: '' });
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busqueda, setBusqueda] = useState('');
  const [cobrando, setCobrando] = useState(false);
  const [todosLosPagos, setTodosLosPagos] = useState(false);
  const [parte, setParte] = useState('cuentas');
  const [cuantas, setCuantas] = useState(TRAMO);
  useEffect(() => { setCuantas(TRAMO); }, [filtro, busqueda, comunidadId]);
  const [confirmar, setConfirmar] = useState(false);
  const [imprimir, setImprimir] = useState<{ liquidacionId: number; unidadId: number } | null>(null);
  const [recibo, setRecibo] = useState<number | null>(null);
  const [tasa, setTasa] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const data = await panel<{ liquidaciones: Cabecera[]; cuenta: Cuenta }>(base);
      setCuenta(data.cuenta); setPeriodos(data.liquidaciones); setDisponible(true);
      return data.liquidaciones;
    } catch { setDisponible(false); return []; }
  }, [base]);
  const abrir = useCallback(async (liquidacionId: number) => {
    try { setLiquidacion((await panel<{ liquidacion: Liquidacion }>(`${base}/liquidaciones/${liquidacionId}`)).liquidacion); setConfirmar(false); }
    catch (error) { setEstado(mensaje(error)); }
  }, [base]);
  useEffect(() => {
    setLiquidacion(null); setEstado(null);
    void cargar().then((list) => { const borrador = list.find((item) => item.estado === 'borrador') ?? list[0]; if (borrador) void abrir(borrador.id); });
  }, [cargar, abrir]);

  const operar = async (path: string, body: unknown, listo: string, despues?: (data: { liquidacion?: Liquidacion }) => void) => {
    setOcupado(true); setEstado(null);
    try {
      const data = await panel<{ liquidacion?: Liquidacion }>(path, { method: 'POST', body });
      if (data.liquidacion) setLiquidacion(data.liquidacion);
      despues?.(data); setConfirmar(false); await cargar(); onCambio(); setEstado(listo);
    } catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };

  if (!disponible) return <p className="mt-5 rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
    Las expensas de esta comunidad no se pudieron leer.{' '}
    <button type="button" className="underline" onClick={() => void cargar()}>Reintentar</button></p>;
  if (!cuenta) return <p className="mt-5 text-sm text-muted-foreground">Cargando expensas…</p>;

  const moneda = cuenta.moneda;
  const borrador = liquidacion?.estado === 'borrador';
  const filasVisibles = cuenta.unidades.filter((fila) => (filtro === 'todas' || filtroDe(fila) === filtro)
    && contiene(`${fila.unidad} ${fila.titular ?? ''}`, busqueda));
  const cifras: [string, string][] = [
    ['A cobrar', dinero(cuenta.totales.a_cobrar, moneda)], ['Vencido', dinero(cuenta.totales.vencido, moneda)],
    ['Cobrado', dinero(cuenta.totales.cobrado, moneda)], ['Cobranza', cuenta.totales.cobranza_pct ? `${Number(cuenta.totales.cobranza_pct).toLocaleString('es-AR')} %` : 'Sin emitir'],
  ];

  return <section aria-labelledby={`${id}-titulo`}>
    <h3 id={`${id}-titulo`} className="sr-only">{vista === 'liquidacion' ? 'Liquidación del mes' : 'Cobranza'}</h3>
    {estado && <p role="status" className="mt-3 rounded-md border border-border bg-card p-3 text-sm">{estado}</p>}

    {vista === 'cobranza' && <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{cifras.map(([label, value], i) =>
      <div key={label} className={`min-w-0 rounded-2xl bg-gradient-to-br p-3 sm:p-4 ${['from-sky-500/20 to-sky-500/5', 'from-rose-500/20 to-rose-500/5', 'from-emerald-500/20 to-emerald-500/5', 'from-indigo-500/20 to-indigo-500/5'][i]}`}>
        <dt className="text-sm font-medium text-foreground/80">{label}</dt><dd className="mt-1 whitespace-nowrap text-[clamp(0.95rem,4.2vw,1.5rem)] font-bold tabular-nums sm:text-2xl">{value}</dd>
      </div>)}</dl>}

    {vista === 'liquidacion' && <div className="mt-4 rounded-lg border border-border bg-card p-3 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><Label htmlFor={`${id}-periodos`}>Período</Label>
          <select id={`${id}-periodos`} className={`${selectClass} min-w-56`} value={liquidacion?.id ?? ''}
            onChange={(event) => event.target.value && void abrir(Number(event.target.value))}>
            {!periodos.length && <option value="">Todavía no hay períodos</option>}
            {periodos.map((item) => <option key={item.id} value={item.id}>
              {periodoTexto(item.periodo)} · {item.estado === 'emitida' ? 'Emitida' : 'En preparación'}</option>)}
          </select></div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          void operar(`${base}/liquidaciones`, { periodo: nuevo.periodo, ...(nuevo.vencimiento ? { vencimiento: nuevo.vencimiento } : {}) }, 'Período listo para cargar gastos.');
        }}>
          <div><Label htmlFor={`${id}-periodo`}>Mes a liquidar</Label>
            <Input id={`${id}-periodo`} type="month" required value={nuevo.periodo} onChange={(event) => setNuevo({ ...nuevo, periodo: event.target.value })} /></div>
          <div><Label htmlFor={`${id}-vence`}>Vence el</Label>
            <Input id={`${id}-vence`} type="date" value={nuevo.vencimiento} onChange={(event) => setNuevo({ ...nuevo, vencimiento: event.target.value })} /></div>
          <Button type="submit" variant="secondary" disabled={ocupado}>Preparar período</Button>
        </form>
      </div>

      {liquidacion && <>
        <p className="mt-4 text-sm text-muted-foreground">
          {periodoTexto(liquidacion.periodo)}: {borrador ? 'en preparación' : 'emitida'}. Total {dinero(liquidacion.total, moneda)}
          {liquidacion.vencimiento ? `. Vence el ${new Date(`${liquidacion.vencimiento}T12:00:00`).toLocaleDateString('es-AR')}` : ''}.
        </p>

        {liquidacion.comparacion && Number(liquidacion.total) > 0 && <p className="mt-2 text-sm">{explicar(liquidacion.comparacion, moneda)}</p>}

        {borrador && <form className="mt-4 grid gap-3 sm:grid-cols-[2fr_1.4fr_1.4fr_1fr_auto] sm:items-end" onSubmit={(event) => {
          event.preventDefault();
          void operar(`${base}/liquidaciones/${liquidacion.id}/gastos`,
            { concepto: gasto.concepto, rubro: gasto.rubro, importe: gasto.importe, ...(gasto.proveedor.trim() ? { proveedor: gasto.proveedor } : {}),
              ...(gasto.enlace.trim() ? { comprobante_url: gasto.enlace.trim() } : {}) },
            'Gasto agregado.', () => setGasto({ concepto: '', rubro: gasto.rubro, proveedor: '', importe: '', enlace: '' }));
        }}>
          <div><Label htmlFor={`${id}-concepto`}>Gasto</Label>
            <Input id={`${id}-concepto`} required maxLength={200} value={gasto.concepto} placeholder="Abono de ascensores"
              onChange={(event) => setGasto({ ...gasto, concepto: event.target.value })} /></div>
          <div><Label htmlFor={`${id}-rubro`}>Rubro</Label>
            <select id={`${id}-rubro`} className={selectClass} value={gasto.rubro} onChange={(event) => setGasto({ ...gasto, rubro: event.target.value })}>
              {cuenta.rubros.map((rubro) => <option key={rubro} value={rubro}>{RUBROS[rubro] ?? rubro}</option>)}</select></div>
          <div><Label htmlFor={`${id}-proveedor`}>Proveedor (opcional)</Label>
            <Input id={`${id}-proveedor`} maxLength={200} value={gasto.proveedor} onChange={(event) => setGasto({ ...gasto, proveedor: event.target.value })} /></div>
          <div><Label htmlFor={`${id}-importe`}>Importe</Label>
            <Input id={`${id}-importe`} required inputMode="decimal" value={gasto.importe} placeholder="150000,00"
              onChange={(event) => setGasto({ ...gasto, importe: event.target.value })} /></div>
          <Button type="submit" disabled={ocupado}>Agregar</Button>
          <div className="sm:col-span-5"><Label htmlFor={`${id}-enlace`}>Enlace al comprobante (opcional)</Label>
            <Input id={`${id}-enlace`} type="url" maxLength={500} value={gasto.enlace} placeholder="https://… (factura en Drive, por ejemplo)"
              onChange={(event) => setGasto({ ...gasto, enlace: event.target.value })} /></div>
        </form>}

        {!liquidacion.gastos.length ? <p className="mt-4 text-sm text-muted-foreground">Este período todavía no tiene gastos.</p>
          : <><div className="mt-4 flex justify-end"><BotonPlanilla onClick={() => descargar(
              nombreArchivo('Gastos', nombre, liquidacion.periodo),
              csv(['Período', 'Gasto', 'Rubro', 'Proveedor', 'Importe', 'Comprobante'], liquidacion.gastos.map((g) => [
                periodoTexto(liquidacion.periodo), g.concepto, RUBROS[g.rubro] ?? g.rubro, g.proveedor, numeroPlanilla(g.importe), g.comprobante_url?.startsWith('https://') ? g.comprobante_url : (g.con_comprobante ? 'Archivo adjunto' : '')]))
            )}>Descargar gastos</BotonPlanilla></div>
          <ZonaDesplazable className="relative mt-2 overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm">
            <caption className="sr-only">Gastos de {periodoTexto(liquidacion.periodo)}</caption>
            {/* On a phone the category goes under the expense, so the amount stays on screen. */}
            <thead className="bg-muted/50 text-left"><tr><th scope="col" className="p-2 font-semibold sm:p-3">Gasto</th>
              <th scope="col" className="hidden p-3 font-semibold sm:table-cell">Rubro</th><th scope="col" className="p-2 text-right font-semibold sm:p-3">Importe</th>
              {borrador && <th scope="col" className="p-3"><span className="sr-only">Acciones</span></th>}</tr></thead>
            <tbody>{liquidacion.gastos.map((item) => <tr key={item.id} className="border-t border-border">
              <td className="p-2 sm:p-3">{item.concepto}{item.proveedor ? <span className="block text-muted-foreground">{item.proveedor}</span> : null}
                <span className="block text-xs text-muted-foreground sm:hidden">{RUBROS[item.rubro] ?? item.rubro}</span>
                <Comprobante url={item.comprobante_url} guardado={item.con_comprobante} ruta={`/api/v1/comunidades/${comunidadId}/gastos/${item.id}/comprobante`}
                  puedeAdjuntar etiqueta={item.concepto} alCambiar={() => void abrir(liquidacion.id)} /></td>
              <td className="hidden p-3 sm:table-cell">{RUBROS[item.rubro] ?? item.rubro}</td>
              <td className="whitespace-nowrap p-2 text-right align-top text-[0.8125rem] font-medium tabular-nums sm:p-3 sm:align-middle sm:text-sm sm:font-normal">{dinero(item.importe, moneda)}</td>
              {borrador && <td className="p-2 text-right align-top sm:p-3 sm:align-middle"><button type="button" className="min-h-9 text-xs underline sm:min-h-7" disabled={ocupado}
                aria-label={`Quitar el gasto ${item.concepto}`}
                onClick={() => void operar(`${base}/liquidaciones/${liquidacion.id}/gastos/${item.id}/quitar`, {}, 'Gasto quitado.')}>Quitar</button></td>}
            </tr>)}</tbody>
            <tfoot><tr className="border-t border-border bg-muted/30"><td className="p-2 font-semibold sm:hidden">Total del período</td><td className="hidden p-3 font-semibold sm:table-cell" colSpan={2}>Total del período</td>
              <td className="whitespace-nowrap p-2 text-right text-[0.8125rem] font-semibold tabular-nums sm:p-3 sm:text-sm">{dinero(liquidacion.total, moneda)}</td>{borrador && <td />}</tr></tfoot>
          </table></ZonaDesplazable></>}

        {liquidacion.aviso === 'coeficientes_incompletos' && <p role="alert" className="mt-3 text-sm">
          Para repartir este total, los coeficientes de las unidades tienen que sumar 100 %. Completalos en «Cargar unidades».</p>}

        {liquidacion.cargos.length > 0 && <details className="mt-4" open={!borrador && liquidacion.cargos.length <= 12}>
          <summary className="cursor-pointer py-2.5 text-sm font-medium">{borrador ? 'Cuánto le tocaría a cada unidad' : 'Lo que le corresponde a cada unidad'}</summary>
          <ZonaDesplazable className="relative mt-2 overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm">
            <thead className="bg-muted/50 text-left"><tr><th scope="col" className="p-2 font-semibold sm:p-3">{voc.Unidad}</th>
              <th scope="col" className="hidden p-3 text-right font-semibold sm:table-cell">Coeficiente</th><th scope="col" className="p-2 text-right font-semibold sm:p-3">{voc.Expensa}</th>
              {Number(liquidacion.intereses_total ?? 0) > 0 && <th scope="col" className="p-3 text-right font-semibold">Interés</th>}
              {Number(liquidacion.multas_total ?? 0) > 0 && <th scope="col" className="p-3 text-right font-semibold">Multas</th>}
              {!borrador && <th scope="col" className="p-3"><span className="sr-only">Documento</span></th>}</tr></thead>
            <tbody>{liquidacion.cargos.map((cargo) => <tr key={cargo.unidad_id} className="border-t border-border">
              <td className="p-2 sm:p-3">{cargo.unidad}<span className="block text-xs text-muted-foreground sm:hidden">{Number(cargo.coeficiente ?? 0).toLocaleString('es-AR', { maximumFractionDigits: 6 })} %</span></td>
              <td className="hidden p-3 text-right tabular-nums sm:table-cell">{Number(cargo.coeficiente ?? 0).toLocaleString('es-AR', { maximumFractionDigits: 6 })} %</td>
              <td className="whitespace-nowrap p-2 text-right text-[0.8125rem] tabular-nums sm:p-3 sm:text-sm">{dinero(cargo.importe, moneda)}</td>
              {Number(liquidacion.intereses_total ?? 0) > 0 && <td className="p-3 text-right tabular-nums">{dinero(cargo.interes ?? '0', moneda)}</td>}
              {Number(liquidacion.multas_total ?? 0) > 0 && <td className="p-3 text-right tabular-nums">{Number(cargo.multas ?? 0) > 0 ? dinero(cargo.multas ?? '0', moneda) : '—'}</td>}
              {!borrador && <td className="p-2 text-right sm:p-3"><button type="button" className="min-h-9 whitespace-nowrap text-xs underline sm:min-h-7"
                aria-label={`Ver la expensa de la unidad ${cargo.unidad}`} onClick={() => setImprimir({ liquidacionId: liquidacion.id, unidadId: cargo.unidad_id })}>Ver expensa</button></td>}</tr>)}</tbody>
          </table></ZonaDesplazable>
        </details>}

        {borrador && liquidacion.cargos.length > 0 && (!confirmar
          ? <Button className="mt-4" onClick={() => setConfirmar(true)}>Emitir expensas de {periodoTexto(liquidacion.periodo)}</Button>
          : <div role="alertdialog" aria-labelledby={`${id}-confirma`} className="mt-4 rounded-lg border border-border p-4">
            <p id={`${id}-confirma`} className="text-sm">
              Vas a emitir {dinero(liquidacion.total, moneda)} repartidos entre {liquidacion.cargos.length} {voc.unidades}. Después de emitir, este período ya no se puede modificar.</p>
            <div className="mt-3 flex gap-2">
              <Button disabled={ocupado} onClick={() => void operar(`${base}/liquidaciones/${liquidacion.id}/emitir`, {}, `${voc.Expensas} emitidas. Ya figuran en la cuenta de cada ${voc.unidad}.`)}>
                {ocupado ? 'Emitiendo…' : 'Sí, emitir'}</Button>
              <Button variant="secondary" onClick={() => setConfirmar(false)}>Volver</Button></div>
          </div>)}
      </>}

      <form className="mt-5 flex flex-wrap items-end gap-2 border-t border-border pt-4" onSubmit={(event) => {
        event.preventDefault();
        void operar(`${base}/interes`, { interes_mensual: (tasa ?? cuenta.interes_mensual ?? '').trim() }, 'Interés por mora actualizado. Se aplica al emitir el próximo período.', () => setTasa(null));
      }}>
        <div><Label htmlFor={`${id}-tasa`}>Interés mensual por mora (%)</Label>
          <Input id={`${id}-tasa`} inputMode="decimal" className="w-40" placeholder="Sin interés" value={tasa ?? cuenta.interes_mensual ?? ''}
            onChange={(event) => setTasa(event.target.value)} aria-describedby={`${id}-tasa-ayuda`} /></div>
        <Button type="submit" variant="secondary" disabled={ocupado || tasa === null}>Guardar</Button>
        <p id={`${id}-tasa-ayuda`} className="basis-full text-xs text-muted-foreground">
          Usá la tasa que fija el reglamento. Se cobra sobre el capital vencido, nunca sobre intereses anteriores. Vacío: no se cobra interés.</p>
      </form>
      <ExpensaUnidad comunidadId={comunidadId} objetivo={imprimir} onCerrar={() => setImprimir(null)} />
    </div>}
    <ReciboPago comunidadId={comunidadId} pagoId={recibo} onCerrar={() => setRecibo(null)} />

    {vista === 'cobranza' && <SolapasPanel nombre="Partes de la cobranza" panelId={`${id}-partes`} variante="secundaria" className="mt-4" activa={parte} onCambiar={setParte}
      solapas={[
        { id: 'cuentas', label: 'Cuentas', icon: Wallet, aviso: String(cuenta.unidades.length) },
        { id: 'reclamar', label: 'Reclamar deuda', icon: BellRing, aviso: cuenta.totales.unidades_con_deuda_vencida ? String(cuenta.totales.unidades_con_deuda_vencida) : null },
        { id: 'movimientos', label: 'Movimientos y banco', icon: Landmark },
        { id: 'ajustes', label: 'Ajustes', icon: Settings2 },
      ]} />}
    {vista === 'cobranza' && <div id={`${id}-partes`} role="tabpanel" aria-labelledby={idSolapa(`${id}-partes`, parte, 'secundaria')}
      className="mt-3 rounded-2xl border border-border border-t-4 border-t-emerald-500 bg-card p-3 sm:p-5">
      <div hidden={parte !== 'cuentas'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="font-semibold">Cuenta de cada {voc.unidad}</h4>
        <Button type="button" className="group h-11 gap-2 bg-emerald-700 px-5 font-semibold text-white hover:bg-emerald-800"
          onClick={() => { setPago({ unidad: '', importe: '', medio: pago.medio, referencia: '' }); setEstado(null); setCobrando(true); }}>
          <Wallet className="h-5 w-5 transition-transform group-hover:scale-110 motion-reduce:transform-none" aria-hidden="true" />Registrar un pago</Button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por situación">
        {FILTROS.map(([valor, texto, activo]) => { const n = valor === 'todas' ? cuenta.unidades.length : cuenta.unidades.filter((f) => filtroDe(f) === valor).length;
          return <button key={valor} type="button" aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}
            className={`min-h-10 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors sm:min-h-9 ${filtro === valor ? activo : 'border-border hover:bg-muted'}`}>
            {texto} <span className="tabular-nums opacity-80">{n}</span></button>; })}
        <Input aria-label={`Buscar ${voc.unidad} o titular`} placeholder={`Buscar ${voc.unidad} o titular`} value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)} className="ml-auto h-9 w-full sm:w-56" />
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <BotonPlanilla onClick={() => descargar(nombreArchivo('Cuenta corriente', nombre, hoyLocal()),
          csv([voc.Unidad, 'Titular', 'Emitido', 'Pagado', 'Saldo', 'Vencido', 'Situación'], cuenta.unidades.map((f) => [
            f.unidad, f.titular, numeroPlanilla(f.emitido), numeroPlanilla(f.pagado), numeroPlanilla(f.saldo), numeroPlanilla(f.vencido), situacionDe(f)])))}>
          Descargar cuenta corriente</BotonPlanilla>
        {cuenta.pagos.length > 0 && <BotonPlanilla onClick={() => descargar(nombreArchivo('Pagos', nombre, hoyLocal()),
          csv(['Fecha', voc.Unidad, 'Importe', 'Medio', 'Referencia', 'Estado'], cuenta.pagos.map((p) => [
            p.fecha, p.unidad, numeroPlanilla(p.importe), MEDIOS[p.medio] ?? p.medio, p.referencia, p.estado === 'anulado' ? 'Anulado' : 'Registrado'])))}>
          Descargar pagos</BotonPlanilla>}
      </div>
      <ZonaDesplazable className="relative mt-2 overflow-x-auto rounded-lg border border-border"><table role="table" className="w-full text-sm max-sm:block [&>tbody]:max-sm:block [&>thead]:max-sm:sr-only">
        <caption className="sr-only">Saldo de cada unidad</caption>
        {/* On a phone the six columns did not fit and the balance was off screen: there the holder goes under the unit,
            what was paid under the balance, and the chat link under the status. */}
        <thead className="bg-muted/50 text-left"><tr role="row"><th role="columnheader" scope="col" className="p-2 font-semibold sm:p-3">{voc.Unidad}</th>
          <th scope="col" className="hidden p-3 font-semibold sm:table-cell">Titular</th><th scope="col" className="hidden p-3 text-right font-semibold sm:table-cell">Emitido</th>
          <th scope="col" className="hidden p-3 text-right font-semibold sm:table-cell">Pagado</th><th role="columnheader" scope="col" className="p-2 text-right font-semibold sm:p-3">Saldo</th>
          <th role="columnheader" scope="col" className="p-2 font-semibold sm:p-3">Situación</th>
          {onVerVecino && <th scope="col" className="hidden p-3 sm:table-cell"><span className="sr-only">Vista del vecino</span></th>}</tr></thead>
        <tbody>{filasVisibles.slice(0, cuantas).map((fila) => {
          const saldo = Number(fila.saldo);
          const situacion = situacionDe(fila);
          return <tr role="row" key={fila.unidad_id} className="border-t border-border max-sm:flex max-sm:flex-wrap max-sm:items-start max-sm:justify-between max-sm:first:border-t-0">
            <td role="cell" className="p-2 max-sm:min-w-0 max-sm:flex-1 max-sm:p-3 max-sm:pb-1 sm:p-3"><span className="font-semibold sm:font-normal">{fila.unidad}</span>{fila.titular && <span className="block text-xs text-muted-foreground sm:hidden">{fila.titular}</span>}</td>
            <td className="hidden p-3 sm:table-cell">{fila.titular ?? '—'}</td>
            <td className="hidden p-3 text-right tabular-nums sm:table-cell">{dinero(fila.emitido, moneda)}</td><td className="hidden p-3 text-right tabular-nums sm:table-cell">{dinero(fila.pagado, moneda)}</td>
            <td role="cell" className="whitespace-nowrap p-2 text-right font-medium tabular-nums max-sm:p-3 max-sm:pb-1 max-sm:text-base max-sm:font-bold sm:p-3">{dinero(fila.saldo, moneda)}
              {Number(fila.pagado) > 0 && <span className="block text-xs font-normal text-muted-foreground sm:hidden">Pagó {dinero(fila.pagado, moneda)}</span>}</td>
            <td role="cell" className="p-2 max-sm:w-full max-sm:px-3 max-sm:pb-3 max-sm:pt-1 sm:p-3"><span className="flex flex-wrap items-center gap-2">
              <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${SITUACION_COLOR[situacion]}`}>{situacion}</span>
              {saldo > 0 && <button type="button" className="min-h-9 rounded-full bg-emerald-700 px-3 py-0.5 text-xs font-semibold text-white hover:bg-emerald-800 sm:min-h-7 sm:px-2.5"
                aria-label={`Cobrar ${dinero(fila.saldo, moneda)} a ${fila.unidad}`}
                onClick={() => { setPago({ unidad: fila.unidad, importe: Number(fila.saldo).toFixed(2).replace('.', ','), medio: pago.medio, referencia: '' }); setEstado(null); setCobrando(true); }}>Cobrar</button>}
              {onVerVecino && <button type="button" className="min-h-9 whitespace-nowrap text-xs underline sm:hidden"
                aria-label={`Probar la conversación de la unidad ${fila.unidad}`} onClick={() => onVerVecino(fila.unidad_id, fila.unidad)}>Probar el chat</button>}
            </span></td>
            {onVerVecino && <td className="hidden p-3 text-right sm:table-cell"><button type="button" className="min-h-9 sm:min-h-7 whitespace-nowrap text-xs underline"
              aria-label={`Probar la conversación de la unidad ${fila.unidad}`} onClick={() => onVerVecino(fila.unidad_id, fila.unidad)}>Probar el chat</button></td>}</tr>;
        })}</tbody>
      </table></ZonaDesplazable>
      {filasVisibles.length > cuantas && <Button type="button" variant="outline" className="group mt-3 min-h-11 w-full" onClick={() => setCuantas((n) => n + 30)}>
        Ver {Math.min(30, filasVisibles.length - cuantas)} más <span className="ml-1 font-normal text-muted-foreground">({cuantas} de {filasVisibles.length})</span>
        <ChevronDown className="ml-2 h-4 w-4 transition-transform group-hover:translate-y-0.5 motion-reduce:transform-none" aria-hidden="true" /></Button>}
      <ResultadosBusqueda className="mt-2" activa={filtro !== 'todas' || busqueda.trim() !== ''} cantidad={filasVisibles.length} total={cuenta.unidades.length}
        uno={voc.unidad} varios={voc.unidades} buscado={busqueda} onBorrar={() => { setFiltro('todas'); setBusqueda(''); }} />

      </div>
      <div hidden={parte !== 'reclamar'}>
      <PlanesDePago comunidadId={comunidadId} moneda={moneda} deudores={cuenta.unidades.map((fila) => ({ unidad: fila.unidad, saldo: fila.saldo }))} onCambio={() => void cargar()} />
      <RecordatoriosCobranza key={cuenta.totales.a_cobrar} comunidadId={comunidadId} moneda={moneda} />
      <GestionesCobro comunidadId={comunidadId} moneda={moneda} />
      </div>
      <div hidden={parte !== 'movimientos'}>
      {cuenta.pagos.length > 0 && <>
        <h4 className="font-semibold">Últimos pagos</h4>
        <ul className="mt-2 divide-y divide-border text-sm">{cuenta.pagos.slice(0, todosLosPagos ? undefined : 8).map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className={item.estado === 'anulado' ? 'text-muted-foreground line-through' : ''}>
            {item.unidad}: {dinero(item.importe, moneda)}, {MEDIOS[item.medio] ?? item.medio}, {new Date(`${item.fecha}T12:00:00`).toLocaleDateString('es-AR')}{item.referencia ? `, ${item.referencia}` : ''}</span>
          <span className="flex items-center gap-3">
            <button type="button" className="min-h-9 sm:min-h-7 text-xs font-semibold text-primary underline-offset-2 hover:underline"
              aria-label={`Ver el recibo del pago de ${item.unidad} por ${dinero(item.importe, moneda)}`} onClick={() => setRecibo(item.id)}>Recibo</button>
            {item.estado === 'anulado' ? <span className="text-xs text-muted-foreground">Anulado</span>
              : <button type="button" className="min-h-9 sm:min-h-7 text-xs underline" disabled={ocupado} aria-label={`Anular el pago de ${item.unidad} por ${dinero(item.importe, moneda)}`}
                onClick={() => void operar(`${base}/pagos/${item.id}/anular`, {}, 'Pago anulado.')}>Anular</button>}
          </span>
        </li>)}</ul>
        {cuenta.pagos.length > 8 && <Button type="button" variant="outline" aria-expanded={todosLosPagos} className="mt-2 min-h-11 w-full" onClick={() => setTodosLosPagos((v) => !v)}>
          {todosLosPagos ? 'Ver menos' : `Ver ${cuenta.pagos.length - 8} pagos más`}</Button>}
      </>}
      <LibroMovimientos comunidadId={comunidadId} comunidad={nombre} />
      <ConciliacionBancaria comunidadId={comunidadId} moneda={moneda} unidades={cuenta.unidades.map((fila) => fila.unidad)} onListo={() => void cargar()} />
      </div>
      <div hidden={parte !== 'ajustes'}>
      <DatosParaElChat comunidadId={comunidadId} />
      <PreguntasFrecuentes comunidadId={comunidadId} />
      <SaldosDeInicio comunidadId={comunidadId} moneda={moneda} unidades={cuenta.unidades.map((fila) => fila.unidad)} onListo={() => void cargar()} />
      </div>
      <Dialog open={cobrando} onOpenChange={setCobrando}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
          <DialogTitle>{pago.unidad ? `Cobrar a ${pago.unidad}` : 'Registrar un pago'}</DialogTitle>
          <DialogDescription>Queda en la cuenta al instante y podés entregar el recibo.</DialogDescription>
          {estado && <p role="alert" className="rounded-md border border-border bg-muted p-3 text-sm">{estado}</p>}
      <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault();
        void operar(`${base}/pagos`, { unidad: pago.unidad, importe: pago.importe, medio: pago.medio, ...(pago.referencia.trim() ? { referencia: pago.referencia } : {}) },
          `Pago de ${pago.unidad} registrado.`, () => { setPago({ unidad: '', importe: '', medio: pago.medio, referencia: '' }); setCobrando(false); });
      }}>
        <div><Label htmlFor={`${id}-pago-unidad`}>{voc.Unidad} que paga</Label>
          <select id={`${id}-pago-unidad`} required className={selectClass} value={pago.unidad} onChange={(event) => setPago({ ...pago, unidad: event.target.value })}>
            <option value="">Elegí una unidad</option>{cuenta.unidades.map((fila) => <option key={fila.unidad_id}>{fila.unidad}</option>)}</select></div>
        <div><Label htmlFor={`${id}-pago-importe`}>Importe</Label>
          <Input id={`${id}-pago-importe`} required inputMode="decimal" value={pago.importe} onChange={(event) => setPago({ ...pago, importe: event.target.value })} /></div>
        <div><Label htmlFor={`${id}-pago-medio`}>Medio</Label>
          <select id={`${id}-pago-medio`} className={selectClass} value={pago.medio} onChange={(event) => setPago({ ...pago, medio: event.target.value })}>
            {cuenta.medios.map((medio) => <option key={medio} value={medio}>{MEDIOS[medio] ?? medio}</option>)}</select></div>
        <div><Label htmlFor={`${id}-pago-ref`}>Comprobante (opcional)</Label>
          <Input id={`${id}-pago-ref`} maxLength={80} value={pago.referencia} onChange={(event) => setPago({ ...pago, referencia: event.target.value })} /></div>
        <Button type="submit" disabled={ocupado} className="h-12 bg-emerald-700 text-base font-semibold text-white hover:bg-emerald-800 sm:col-span-2">{ocupado ? 'Registrando…' : pago.importe ? `Registrar ${/^\d+([.,]\d{1,2})?$/.test(pago.importe.trim()) ? dinero(pago.importe.trim().replace(',', '.'), moneda) : 'pago'}` : 'Registrar pago'}</Button>
      </form>
        </DialogContent>
      </Dialog>
    </div>}
  </section>;
}
