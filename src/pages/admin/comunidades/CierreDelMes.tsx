import React, { useCallback, useEffect, useId, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, Copy, Download, MessageCircle, PiggyBank } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { panel } from './comunidadesApi';
import { dinero, periodoTexto, RUBROS } from './ComunidadExpensas';
import { csv, descargar, nombreArchivo, numeroPlanilla } from './planilla';
import type { Area } from './areas';

export interface FilaCierre {
  id: number; nombre: string; tipo: string; moneda: string; cobrado: string; pagos: number; cobrado_antes: string; gastado: string | null; gastado_antes: string | null;
  rubros: { rubro: string; importe: string }[]; a_cobrar: string; unidades_con_deuda: number; reclamos: number; reclamos_sin_resolver: number; fondo: string | null; con_datos: boolean;
}
export interface Cierre {
  mes: string; anterior: string; cerrado: boolean; comunidades: FilaCierre[]; reclamos: number; sin_emitir: number;
  totales: { moneda: string; cobrado: string; cobrado_antes: string; gastado: string; a_cobrar: string }[];
}

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const mover = (mes: string, pasos: number) => {
  const [y, m] = mes.split('-').map(Number), fecha = new Date(y, m - 1 + pasos, 1);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
};

/** The month in a few lines, ready to send to the council or the owners. Only what is loaded. */
export function textoCierre(fila: FilaCierre, mes: string): string {
  const plata = (valor: string) => dinero(valor, fila.moneda);
  return [`*${fila.nombre}*`, `${periodoTexto(mes)}`, '', `Cobrado: ${plata(fila.cobrado)} (${cuantos(fila.pagos, 'pago', 'pagos')})`,
    fila.gastado !== null ? `Gastos del mes: ${plata(fila.gastado)}` : null,
    ...(fila.gastado !== null ? fila.rubros.map((r) => `  ${RUBROS[r.rubro] ?? r.rubro}: ${plata(r.importe)}`) : []),
    `Por cobrar al cierre: ${plata(fila.a_cobrar)}${fila.unidades_con_deuda ? ` (${cuantos(fila.unidades_con_deuda, 'unidad', 'unidades')})` : ''}`,
    fila.fondo !== null ? `Fondo de reserva: ${plata(fila.fondo)}` : null,
    `Reclamos del mes: ${fila.reclamos ? `${fila.reclamos}, ${fila.reclamos_sin_resolver ? cuantos(fila.reclamos_sin_resolver, 'sigue abierto', 'siguen abiertos') : 'todos resueltos'}` : 'ninguno'}`,
  ].filter((linea): linea is string => linea !== null).join('\n');
}

function Variacion({ ahora, antes, mes }: { ahora: string; antes: string; mes: string }) {
  const previo = Number(antes);
  if (!previo) return null;
  const pct = Math.round((Number(ahora) - previo) / previo * 100);
  if (!pct) return <span className="text-sm">Igual que en {periodoTexto(mes).split(' ')[0].toLowerCase()}</span>;
  const Icono = pct > 0 ? ArrowUpRight : ArrowDownRight;
  return <span className="flex items-center gap-1 text-sm"><Icono className="h-4 w-4 shrink-0" aria-hidden="true" />{Math.abs(pct)} % {pct > 0 ? 'más' : 'menos'} que en {periodoTexto(mes).split(' ')[0].toLowerCase()}</span>;
}

/** Collected against spent, on one scale. Each bar carries its name and amount, so colour is never alone. */
function Barras({ fila }: { fila: Pick<FilaCierre, 'cobrado' | 'gastado' | 'moneda'> }) {
  const tope = Math.max(1, Number(fila.cobrado), Number(fila.gastado ?? 0));
  return <dl className="grid gap-2">{([['Cobrado', fila.cobrado, 'bg-emerald-600 dark:bg-emerald-400'], ['Gastado', fila.gastado, 'bg-sky-700 dark:bg-sky-400']] as [string, string | null, string][]).map(([texto, valor, color]) =>
    <div key={texto} className="grid grid-cols-[5rem_1fr] items-center gap-x-3 sm:grid-cols-[5rem_1fr_9rem]">
      <dt className="text-sm">{texto}</dt>
      <dd className="contents"><span aria-hidden="true" className="h-3 overflow-hidden rounded-r bg-muted"><span className={`block h-full rounded-r ${color}`} style={{ width: `${Number(valor ?? 0) / tope * 100}%` }} /></span>
        <span className="col-start-2 text-sm font-semibold tabular-nums sm:col-start-3 sm:text-right">{valor === null ? 'Mes sin emitir' : dinero(valor, fila.moneda)}</span></dd></div>)}</dl>;
}

function Compartir({ fila, mes }: { fila: FilaCierre; mes: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => { try { await navigator.clipboard.writeText(textoCierre(fila, mes).replace(/\*/g, '')); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { setCopiado(false); } };
  return <div className="flex flex-wrap gap-2">
    <Button type="button" variant="outline" className="min-h-11" onClick={() => void copiar()} aria-label={`Copiar el resumen de ${fila.nombre}`}>
      {copiado ? <Check className="mr-2 h-4 w-4" aria-hidden="true" /> : <Copy className="mr-2 h-4 w-4" aria-hidden="true" />}<span aria-live="polite">{copiado ? 'Copiado' : 'Copiar'}</span></Button>
    <Button asChild variant="outline" className="min-h-11"><a href={`https://wa.me/?text=${encodeURIComponent(textoCierre(fila, mes))}`} target="_blank" rel="noopener noreferrer" aria-label={`Mandar el resumen de ${fila.nombre} por WhatsApp`}>
      <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />WhatsApp</a></Button></div>;
}

/** «Así cerró noviembre»: written by itself from what is loaded. For every community, or for one. */
export default function CierreDelMes({ comunidadId, onAbrir }: { comunidadId?: number; onAbrir?: (id: number, area?: Area) => void }) {
  const id = useId();
  const [cierre, setCierre] = useState<Cierre | null>(null);
  const [todas, setTodas] = useState(false);
  const [elegido, setElegido] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const leer = useCallback(async (mes?: string) => {
    setOcupado(true);
    try { const r = await panel<{ cierre: Cierre }>(`/api/v1/comunidades/tablero/cierre${mes ? `?mes=${mes}` : ''}`); if (Array.isArray(r?.cierre?.comunidades)) setCierre(r.cierre); }
    catch { /* The board is an extra: the rest of the page works without it. */ } finally { setOcupado(false); }
  }, []);
  useEffect(() => { void leer(); }, [leer]);
  if (!cierre) return null;
  const filas = cierre.comunidades.filter((fila) => comunidadId === undefined || fila.id === comunidadId);
  const conDatos = filas.filter((fila) => fila.con_datos).sort((a, b) => Number(b.a_cobrar) - Number(a.a_cobrar));
  if (!conDatos.length && !elegido) return null;

  const hoy = new Date(), actual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  const nombreMes = periodoTexto(cierre.mes).split(' ')[0].toLowerCase();
  const ir = (pasos: number) => { setElegido(true); void leer(mover(cierre.mes, pasos)); };
  const una = comunidadId !== undefined ? filas[0] : null;
  const visibles = todas ? conDatos : conDatos.slice(0, 4);
  const bajar = () => descargar(nombreArchivo('Cierre', cierre.mes), csv(['Comunidad', 'Cobrado', 'Pagos', 'Gastado', 'Por cobrar', 'Unidades con deuda', 'Fondo de reserva', 'Reclamos', 'Sin resolver'],
    filas.map((f) => [f.nombre, numeroPlanilla(f.cobrado), f.pagos, numeroPlanilla(f.gastado), numeroPlanilla(f.a_cobrar), f.unidades_con_deuda, numeroPlanilla(f.fondo), f.reclamos, f.reclamos_sin_resolver])));

  return <section aria-labelledby={`${id}-titulo`} aria-busy={ocupado} className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id={`${id}-titulo`} className="text-lg font-semibold" aria-live="polite">{cierre.cerrado ? `Así cerró ${nombreMes}` : `Así viene ${nombreMes}`} <span className="font-normal text-muted-foreground">{cierre.mes.slice(0, 4)}</span></h2>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Mes anterior" disabled={ocupado} onClick={() => ir(-1)}><ChevronLeft className="h-5 w-5" aria-hidden="true" /></Button>
        <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Mes siguiente" disabled={ocupado || cierre.mes >= actual} onClick={() => ir(1)}><ChevronRight className="h-5 w-5" aria-hidden="true" /></Button>
        {!una && conDatos.length > 0 && <Button type="button" variant="outline" className="min-h-11" onClick={bajar}><Download className="mr-2 h-4 w-4" aria-hidden="true" />Excel</Button>}</div></div>
    {!conDatos.length ? <p className="mt-4">No hay movimientos cargados en {periodoTexto(cierre.mes).toLowerCase()}.</p> : una ? <div className="mt-4 grid gap-5 lg:grid-cols-2">
      <div className="grid content-start gap-3"><Barras fila={una} /><Variacion ahora={una.cobrado} antes={una.cobrado_antes} mes={cierre.anterior} /></div>
      <div className="grid content-start gap-3"><ul className="grid gap-2 text-base">
        <li>Por cobrar al cierre: <b className="tabular-nums">{dinero(una.a_cobrar, una.moneda)}</b>{una.unidades_con_deuda ? `, ${cuantos(una.unidades_con_deuda, 'unidad', 'unidades')}` : ''}</li>
        {una.fondo !== null && <li className="flex items-center gap-2"><PiggyBank className="h-5 w-5" aria-hidden="true" /><span>Fondo de reserva: <b className="tabular-nums">{dinero(una.fondo, una.moneda)}</b></span></li>}
        <li>Reclamos del mes: <b>{una.reclamos || 'ninguno'}</b>{una.reclamos_sin_resolver ? `, ${cuantos(una.reclamos_sin_resolver, 'sigue abierto', 'siguen abiertos')}` : ''}</li></ul>
        <Compartir fila={una} mes={cierre.mes} /></div></div>
    : <>
      {cierre.totales.filter((t) => Number(t.cobrado) || Number(t.gastado) || Number(t.a_cobrar)).map((t) => <dl key={t.moneda} className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-emerald-500/15 p-4"><dt className="text-sm font-medium">Cobrado</dt><dd className="text-2xl font-bold tabular-nums">{dinero(t.cobrado, t.moneda)}</dd><dd><Variacion ahora={t.cobrado} antes={t.cobrado_antes} mes={cierre.anterior} /></dd></div>
        <div className="rounded-2xl bg-sky-500/15 p-4"><dt className="text-sm font-medium">Gastado</dt><dd className="text-2xl font-bold tabular-nums">{dinero(t.gastado, t.moneda)}</dd>{cierre.sin_emitir > 0 && <dd className="text-sm">{cuantos(cierre.sin_emitir, 'comunidad sin emitir', 'comunidades sin emitir')}</dd>}</div>
        <div className="rounded-2xl bg-amber-500/15 p-4"><dt className="text-sm font-medium">Por cobrar al cierre</dt><dd className="text-2xl font-bold tabular-nums">{dinero(t.a_cobrar, t.moneda)}</dd></div></dl>)}
      <ul className="mt-4 divide-y divide-border">{visibles.map((fila) => <li key={fila.id} className="grid gap-4 py-4 lg:grid-cols-[1fr_1.3fr_auto] lg:items-center">
        <div><button type="button" className="min-h-11 text-left text-base font-semibold underline-offset-4 hover:underline" onClick={() => onAbrir?.(fila.id, 'resumen')}>{fila.nombre}</button>
          <p className="text-sm text-muted-foreground">{Number(fila.a_cobrar) > 0 ? `Por cobrar ${dinero(fila.a_cobrar, fila.moneda)}` : 'Sin deuda'}{fila.reclamos ? `. ${cuantos(fila.reclamos, 'reclamo', 'reclamos')}` : ''}</p></div>
        <Barras fila={fila} /><Compartir fila={fila} mes={cierre.mes} /></li>)}</ul>
      {conDatos.length > 4 && <Button type="button" variant="ghost" className="min-h-11" aria-expanded={todas} onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver las ${conDatos.length}`}</Button>}</>}
  </section>;
}
