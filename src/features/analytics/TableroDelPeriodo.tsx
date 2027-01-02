import React, { useId, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Filter, Lightbulb, Minus } from 'lucide-react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { SolapasPanel, idSolapa } from '@/components/ui/solapas-panel';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { cn } from '@/lib/utils';
import type { BoardMeasure, BoardRanking, PeriodBoard } from '@/services/analyticsService';
import { cifra, cifraCorta, momento } from './cifras';

const tarjeta = 'rounded-2xl border border-border/70 bg-card shadow-[var(--sombra-plana)]';

/** Up is not always good: the colour says whether the change helps, and only when that can be judged. */
function Cambio({ medida, contra, corto = false }: { medida: BoardMeasure; contra: string; corto?: boolean }) {
  const cambio = medida.change_pct;
  if (cambio === null) return <span className="text-xs text-muted-foreground">{medida.value === null ? 'Sin datos todavía' : 'Sin período anterior'}</span>;
  const sube = cambio > 0, igual = cambio === 0;
  const tono = igual || !medida.better ? 'text-muted-foreground' : sube === (medida.better === 'up') ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300';
  const Icono = igual ? Minus : sube ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums', tono)}>
      <Icono aria-hidden="true" className="h-3.5 w-3.5" />
      <span className="sr-only">{igual ? 'Igual' : sube ? 'Subió' : 'Bajó'} </span>{igual ? '' : `${Math.abs(cambio).toLocaleString('es-AR', { maximumFractionDigits: 0 })} %`}
      <span className={corto ? 'sr-only' : 'ml-1 font-normal text-muted-foreground'}>{igual ? ' que' : ' contra'} {contra}</span>
    </span>
  );
}

function Trazo({ serie }: { serie: Array<number | null> }) {
  const valores = serie.map((v) => v ?? 0), tope = Math.max(...valores, 1);
  const puntos = valores.map((v, i) => `${(i / Math.max(valores.length - 1, 1)) * 100},${27 - (v / tope) * 24}`).join(' ');
  return <svg aria-hidden="true" viewBox="0 0 100 28" preserveAspectRatio="none" className="h-7 w-16 shrink-0 text-primary opacity-60 transition-opacity group-hover:opacity-100 group-aria-pressed:opacity-100"><polyline points={puntos} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /></svg>;
}

type Punto = { i: number; ahora: number | null; antes: number | null };

function Globo({ active, payload, medida, tablero }: { active?: boolean; payload?: ReadonlyArray<{ payload?: Punto }>; medida: BoardMeasure; tablero: PeriodBoard }) {
  const punto = payload?.[0]?.payload;
  if (!active || !punto) return null;
  const { i, ahora, antes } = punto;
  const diferencia = ahora !== null && antes !== null ? ahora - antes : null;
  return (
    <div className="min-w-44 rounded-xl border border-border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-[var(--sombra-flotante)] backdrop-blur">
      <p className="font-semibold">{momento(tablero.moments[i], tablero.granularity === 'hour', true)}</p>
      <p className="mt-1 flex items-baseline justify-between gap-4"><span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-0.5 w-3 rounded bg-primary" />{medida.label}</span><strong className="text-sm tabular-nums">{cifra(ahora, medida.unit)}</strong></p>
      {medida.previous_series ? <p className="mt-0.5 flex items-baseline justify-between gap-4 text-muted-foreground"><span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-0 w-3 border-t-2 border-dashed border-muted-foreground" />Antes</span><span className="tabular-nums">{cifra(antes, medida.unit)}</span></p> : null}
      {diferencia ? <p className="mt-1 border-t border-border pt-1 text-muted-foreground">{diferencia > 0 ? 'Más' : 'Menos'} que antes: <span className="font-semibold tabular-nums text-popover-foreground">{cifra(Math.abs(diferencia), medida.unit)}</span></p> : null}
    </div>
  );
}

function Curva({ tablero, medida }: { tablero: PeriodBoard; medida: BoardMeasure }) {
  const quieto = useMovimientoReducido();
  const relleno = useId().replace(/:/g, '');
  const puntos: Punto[] = medida.series.map((ahora, i) => ({ i, ahora, antes: medida.previous_series?.[i] ?? null }));
  const medidos = medida.series.filter((v): v is number => v !== null);
  const promedio = medida.unit !== 'minutes' && medidos.length ? medidos.reduce((a, b) => a + b, 0) / medidos.length : null;
  const aislado = (i: number) => medida.series[i] !== null && (medida.series[i - 1] ?? null) === null && (medida.series[i + 1] ?? null) === null;
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={200} minHeight={150}>
      <ComposedChart data={puntos} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <defs><linearGradient id={relleno} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.22} /><stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.02} /></linearGradient></defs>
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.7} />
        <XAxis dataKey="i" tickFormatter={(i: number) => momento(tablero.moments[i], tablero.granularity === 'hour')} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} minTickGap={28} />
        <YAxis width={medida.unit === 'money' ? 68 : 48} allowDecimals={medida.unit !== 'count'} tickFormatter={(v: number) => cifraCorta(v, medida.unit)} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
        <Tooltip isAnimationActive={false} cursor={{ stroke: 'hsl(var(--primary))', strokeOpacity: 0.4 }} content={(props) => <Globo active={props.active} payload={props.payload as ReadonlyArray<{ payload?: Punto }>} medida={medida} tablero={tablero} />} />
        {promedio ? <ReferenceLine y={promedio} stroke="hsl(var(--muted-foreground))" strokeOpacity={0.5} strokeWidth={1} label={{ value: 'Promedio', position: 'insideBottomRight', fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} /> : null}
        {medida.previous_series ? <Line type="monotone" dataKey="antes" stroke="hsl(var(--muted-foreground))" strokeWidth={2} strokeDasharray="4 4" strokeOpacity={0.7} dot={false} activeDot={false} isAnimationActive={false} /> : null}
        <Area type="monotone" dataKey="ahora" stroke="hsl(var(--primary))" strokeWidth={2} fill={`url(#${relleno})`} isAnimationActive={!quieto} animationDuration={220}
          dot={(p: { cx?: number; cy?: number; index?: number }) => (aislado(p.index ?? -1) ? <circle key={p.index} cx={p.cx} cy={p.cy} r={4} fill="hsl(var(--primary))" /> : <g key={p.index} />)}
          activeDot={{ r: 5, fill: 'hsl(var(--primary))', stroke: 'hsl(var(--card))', strokeWidth: 2 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** When people write: the darker the square, the more there was. Useful to know when somebody should be there. */
function DiasYHoras({ ritmo }: { ritmo: NonNullable<PeriodBoard['rhythm']> }) {
  const [visto, setVisto] = useState<{ d: number; h: number } | null>(null);
  const tope = ritmo.peak.value;
  const pico = `${ritmo.peak.day} de ${ritmo.peak.hour} a ${(ritmo.peak.hour + 1) % 24} h`;
  return (
    <div className="flex h-full flex-col">
      <p className="text-sm text-foreground">El momento con más actividad: <strong>{pico}</strong> ({ritmo.peak.value}).</p>
      <div className="mt-2 grid min-h-0 flex-1 grid-cols-[2.25rem_repeat(24,minmax(0,1fr))] gap-[2px] sm:grid-cols-[2.75rem_repeat(24,minmax(0,1fr))]" role="img"
        aria-label={`Actividad por día y hora. ${ritmo.days.map((dia, d) => `${dia}: ${ritmo.values[d].reduce((a, b) => a + b, 0)}`).join(', ')}.`} onPointerLeave={() => setVisto(null)}>
        {ritmo.days.map((dia, d) => (
          <React.Fragment key={dia}>
            <span className="flex items-center text-xs text-muted-foreground">{dia.slice(0, 3)}</span>
            {ritmo.values[d].map((valor, h) => (
              <span key={h} onPointerEnter={() => setVisto({ d, h })} className={cn('min-h-4 rounded-[3px] transition-transform duration-150 hover:scale-125 motion-reduce:transform-none', valor ? 'bg-primary' : 'bg-muted/70')} style={valor ? { opacity: 0.22 + 0.78 * (valor / tope) } : undefined} />
            ))}
          </React.Fragment>
        ))}
        <span />
        {Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center text-[11px] tabular-nums text-muted-foreground">{h % 6 === 0 ? h : ''}</span>)}
      </div>
      <p aria-hidden="true" className="mt-1 h-4 text-xs text-muted-foreground">{visto ? <><strong className="text-foreground">{ritmo.days[visto.d]}, {visto.h} a {(visto.h + 1) % 24} h</strong>: {ritmo.values[visto.d][visto.h]}</> : 'Señalá un cuadrado para ver cuántos hubo.'}</p>
    </div>
  );
}

function Tabla({ tablero }: { tablero: PeriodBoard }) {
  const porHora = tablero.granularity === 'hour';
  return (
    <ZonaDesplazable nombre="Datos del período en tabla" className="h-full overflow-auto rounded-xl border border-border/70">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted text-left text-xs"><tr><th scope="col" className="px-3 py-2 font-semibold">{porHora ? 'Hora' : 'Día'}</th>{tablero.measures.map((m) => <th key={m.id} scope="col" className="px-3 py-2 text-right font-semibold">{m.label}</th>)}</tr></thead>
        <tbody>{tablero.moments.map((iso, i) => <tr key={iso} className="border-t border-border/60"><th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-medium">{momento(iso, porHora, true)}</th>{tablero.measures.map((m) => <td key={m.id} className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{cifra(m.series[i], m.unit)}</td>)}</tr>)}</tbody>
      </table>
    </ZonaDesplazable>
  );
}

function Ranking({ ranking, onFiltrar }: { ranking: BoardRanking; onFiltrar?: (filtro: 'categoria' | 'canal', valor: string) => void }) {
  const mayor = ranking.items[0]?.value || 1;
  return (
    <ol className="space-y-1">
      {ranking.items.map(({ label, value, share, filter }) => {
        const fila = <><span className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate font-medium text-foreground" title={label}>{label}</span><span className="shrink-0 tabular-nums text-foreground">{value.toLocaleString('es-AR')}<span className="ml-1.5 text-xs text-muted-foreground">{share.toLocaleString('es-AR', { maximumFractionDigits: 0 })} %</span></span></span>
          <span aria-hidden="true" className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${Math.max(3, (value / mayor) * 100)}%` }} /></span></>;
        return <li key={label}>{ranking.filter && filter && onFiltrar
          ? <button type="button" onClick={() => onFiltrar(ranking.filter!, filter)} aria-label={`Ver solo ${label}: ${value}, ${Math.round(share)} %`} title={`Ver solo ${label}`} className="group block min-h-11 w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/70">{fila}</button>
          : <div className="px-2 py-1.5">{fila}</div>}</li>;
      })}
      {ranking.others ? <li className="px-2 text-xs text-muted-foreground">Otros: {ranking.others.toLocaleString('es-AR')}</li> : null}
    </ol>
  );
}

/**
 * The period at a glance: each number opens its own curve, compared with the same stretch before.
 * One screen, without piling charts up: what changes is the curve, not the length of the page.
 */
export function TableroDelPeriodo({ tablero, consejos = [], onFiltrar, actualizando = false, accionVacia }: {
  tablero: PeriodBoard; consejos?: string[]; onFiltrar?: (filtro: 'categoria' | 'canal', valor: string) => void; actualizando?: boolean; accionVacia?: React.ReactNode;
}) {
  const [elegida, setElegida] = useState('');
  const [vista, setVista] = useState('curva');
  const [lista, setLista] = useState('');
  const ids = useId();
  const medida = tablero.measures.find((m) => m.id === elegida) ?? tablero.measures[0];
  const ranking = tablero.rankings.find((r) => r.id === lista) ?? tablero.rankings[0];
  const vistas = [{ id: 'curva', label: 'Evolución' }, ...(tablero.rhythm ? [{ id: 'horas', label: 'Días y horas' }] : []), { id: 'tabla', label: 'Tabla' }];
  const ver = vistas.some((v) => v.id === vista) ? vista : 'curva';

  return (
    <div aria-busy={actualizando || undefined} className={cn('grid gap-3 transition-opacity duration-200', actualizando && 'opacity-60')}>
      <p className="text-sm text-foreground">{tablero.headline}</p>
      <div role="group" aria-label="Indicadores del período" className={cn('-mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] lg:mx-0 lg:grid lg:overflow-visible lg:p-0', tablero.measures.length > 4 ? 'lg:grid-cols-5' : 'lg:grid-cols-4')}>
        {tablero.measures.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === medida.id} title={m.help} onClick={() => { setElegida(m.id); if (ver !== 'tabla') setVista('curva'); }}
            className={cn(tarjeta, 'group flex min-h-[5.25rem] min-w-[11rem] shrink-0 snap-start items-end justify-between gap-2 px-3.5 py-2.5 text-left transition-[border-color,background-color,transform] duration-200 hover:border-primary/50 active:scale-[0.985] motion-reduce:transform-none lg:min-w-0 lg:shrink', m.id === medida.id && 'border-primary bg-primary/5')}>
            <span className="min-w-0"><span className="block text-xs font-medium text-muted-foreground">{m.label}</span>
              <span className="mt-0.5 block text-xl font-semibold tabular-nums tracking-tight text-foreground sm:text-2xl">{cifra(m.value, m.unit)}</span>
              <Cambio medida={m} contra={tablero.compared_with} corto /></span>
            {m.value !== null ? <Trazo serie={m.series} /> : null}
          </button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.9fr)_minmax(17rem,1fr)]">
        <section aria-label={`${medida.label} en el período`} className={cn(tarjeta, 'flex h-[21rem] min-w-0 flex-col p-4')}>
          <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><h2 className="text-base font-semibold text-foreground">{ver === 'horas' ? 'Cuándo te escriben' : ver === 'tabla' ? 'Todo el período' : medida.label}</h2>
              {ver === 'curva' ? <p className="text-xs text-muted-foreground">{medida.help}</p> : null}</div>
            <SolapasPanel nombre="Cómo verlo" variante="secundaria" panelId={`${ids}-vista`} solapas={vistas} activa={ver} onCambiar={setVista} />
          </div>
          <div id={`${ids}-vista`} role="tabpanel" aria-labelledby={idSolapa(`${ids}-vista`, ver, 'secundaria')} className="min-h-0 flex-1">
            {ver === 'tabla' ? <Tabla tablero={tablero} />
              : ver === 'horas' && tablero.rhythm ? <DiasYHoras ritmo={tablero.rhythm} />
              : medida.series.some((v) => v) || medida.previous_series?.some((v) => v) ? <Curva tablero={tablero} medida={medida} />
              : <div className="flex h-full flex-col items-center justify-center gap-3 rounded-xl bg-muted/40 p-4 text-center text-sm text-muted-foreground"><p>{medida.value === null ? 'Aparece cuando haya datos para calcularlo.' : 'Sin movimiento en este período.'}</p>{tablero.empty ? accionVacia : null}</div>}
          </div>
          {ver === 'curva' && medida.previous_series ? <p aria-hidden="true" className="mt-2 flex flex-wrap gap-x-4 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-primary" />Este período</span><span className="inline-flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed border-muted-foreground" />{tablero.compared_with.charAt(0).toUpperCase() + tablero.compared_with.slice(1)}</span></p> : null}
        </section>

        <section aria-label="Lo que más se repite" className={cn(tarjeta, 'flex min-w-0 flex-col p-3 lg:h-[21rem]')}>
          {ranking ? <>
            <SolapasPanel nombre="Lo que más se repite" variante="secundaria" panelId={`${ids}-lista`} solapas={tablero.rankings.map(({ id, label }) => ({ id, label }))} activa={ranking.id} onCambiar={setLista} className="mb-1" />
            <div id={`${ids}-lista`} role="tabpanel" aria-labelledby={idSolapa(`${ids}-lista`, ranking.id, 'secundaria')} className="min-h-0 flex-1 overflow-y-auto">
              <Ranking ranking={ranking} onFiltrar={onFiltrar} />
              {ranking.filter && onFiltrar ? <p className="mt-2 flex items-center gap-1.5 px-2 text-xs text-muted-foreground"><Filter aria-hidden="true" className="h-3.5 w-3.5" />Tocá uno para ver solo eso.</p> : null}
            </div>
          </> : <p className="m-auto p-4 text-center text-sm text-muted-foreground">Los temas y canales aparecen con el primer movimiento.</p>}
        </section>
      </div>

      {consejos.length ? (
        <section aria-label="Qué conviene mirar" className={cn(tarjeta, 'grid gap-x-4 gap-y-1 px-4 py-2.5 lg:grid-cols-[auto_minmax(0,1fr)]')}>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground"><Lightbulb aria-hidden="true" className="h-4 w-4 text-primary" />Qué conviene mirar</h2>
          <ul className="grid gap-x-6 gap-y-1 text-sm text-muted-foreground md:grid-cols-2">{consejos.slice(0, 2).map((texto) => <li key={texto}>{texto}</li>)}</ul>
        </section>
      ) : null}
    </div>
  );
}
