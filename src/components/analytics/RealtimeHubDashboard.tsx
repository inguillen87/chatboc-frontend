import React, { useId, useMemo, useState } from 'react';
import { ArrowRight, MapPin, MessageCircle, RefreshCw, Search } from 'lucide-react';

import { ViewState } from '@/components/app-shell/ViewState';
import MapLibreMap from '@/components/LazyMapLibreMap';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SolapasPanel, idSolapa } from '@/components/ui/solapas-panel';
import { Switch } from '@/components/ui/switch';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';
import { cn } from '@/lib/utils';
import type { RealtimeHubResponse } from '@/services/analyticsService';
import { contiene } from '@/utils/buscar';
import { hace } from '@/utils/tiempoRelativo';

interface Props { data: RealtimeHubResponse | null; loading?: boolean; onRefresh?: () => void; autoRefresh?: boolean; onAutoRefresh?: (activo: boolean) => void }

const numero = (valor: unknown): number | null => {
  const n = typeof valor === 'number' ? valor : typeof valor === 'string' && valor.trim() ? Number(valor) : NaN;
  return Number.isFinite(n) ? n : null;
};
const mostrar = (valor: unknown) => (numero(valor) ?? 0).toLocaleString('es-AR');
const ORIGEN: Record<string, string> = { survey: 'Encuesta', live_chat: 'Chat' };
const ANIMO: Record<string, string> = { positive: 'Conformes', neutral: 'Neutros', negative: 'Con malestar' };
const NO_ES_LUGAR = new Set(['', 'sin_dato', 'sin dato', 'unknown', 'none']);
const tarjeta = 'rounded-2xl border border-border/70 bg-card shadow-[var(--sombra-plana)]';

/** Adds up what has no name of its own, so nobody reads an inner code and nothing is lost from the count. */
function conNombre(filas: Array<{ label?: string | null; count?: number }>, resto: string) {
  const suma = new Map<string, number>();
  filas.forEach(({ label, count }) => { const nombre = label?.trim() || resto; suma.set(nombre, (suma.get(nombre) ?? 0) + (numero(count) ?? 0)); });
  return [...suma].map(([nombre, valor]) => ({ nombre, valor })).filter((fila) => fila.valor > 0).sort((a, b) => Number(a.nombre === resto) - Number(b.nombre === resto) || b.valor - a.valor);
}

function Barras({ filas }: { filas: Array<{ nombre: string; valor: number }> }) {
  const mayor = Math.max(...filas.map((f) => f.valor), 1);
  return <ol className="space-y-2">{filas.map(({ nombre, valor }) => (
    <li key={nombre}><span className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate font-medium text-foreground">{nombre}</span><span className="tabular-nums text-foreground">{mostrar(valor)}</span></span>
      <span aria-hidden="true" className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${Math.max(3, (valor / mayor) * 100)}%` }} /></span></li>
  ))}</ol>;
}

/** What is going on right now, in one screen: how much, where it comes in and what people are writing. */
const RealtimeHubDashboard: React.FC<Props> = ({ data, loading, onRefresh, autoRefresh, onAutoRefresh }) => {
  const [buscado, setBuscado] = useState('');
  const [lista, setLista] = useState('canales');
  const [vista, setVista] = useState('mensajes');
  const ids = useId();

  const operaciones = data?.survey_operations, totales = data?.totals ?? {};
  const minutos = numero(operaciones?.window_minutes) ?? 30;
  const enVivo = Boolean((numero(totales.events) ?? 0) > 0 || operaciones?.live_signal || operaciones?.status === 'live');
  const comentarios = Array.isArray(data?.comments) ? data.comments : [];
  const vistos = comentarios.filter((c) => !buscado.trim() || contiene(c.text, buscado));
  const acciones = Array.isArray(operaciones?.recommended_actions) ? operaciones.recommended_actions : [];

  const puntos = useMemo(() => (Array.isArray(data?.geo_points) ? data.geo_points : []).flatMap((p) => {
    const lat = numero(p.lat), lng = numero(p.lng);
    return lat === null || lng === null ? [] : [{ lat, lng, weight: numero(p.count) ?? 1, canal: p.channel }];
  }), [data?.geo_points]);
  const fuente = data?.geo_layers?.source as { type?: string; features?: unknown[] } | undefined;
  const hayMapa = puntos.length > 0 || Boolean(fuente?.type === 'FeatureCollection' && fuente.features?.length);

  const listas = [
    { id: 'canales', label: 'Por dónde', filas: conNombre((data?.top_channels ?? []).map(({ channel, label, count }) => ({ count, label: label === undefined ? channel : label })), 'Otros canales') },
    { id: 'movimientos', label: 'Qué hacen', filas: conNombre((data?.top_events ?? []).map(({ label, count }) => ({ label, count })), 'Otros movimientos') },
    { id: 'zonas', label: 'Zonas', filas: conNombre((data?.hotspots ?? []).filter((h) => !NO_ES_LUGAR.has((h.label ?? '').trim().toLowerCase())), 'Otras zonas') },
    { id: 'animo', label: 'Ánimo', filas: conNombre(Object.entries(data?.sentiment ?? {}).map(([clave, count]) => ({ label: ANIMO[clave], count: numero(count) ?? 0 })), 'Sin definir') },
  ].filter((l) => l.filas.length);
  const actual = listas.find((l) => l.id === lista) ?? listas[0];
  const vistas = [{ id: 'mensajes', label: 'Mensajes', icon: MessageCircle }, ...(hayMapa ? [{ id: 'mapa', label: 'Mapa', icon: MapPin }] : [])];
  const ver = vista === 'mapa' && hayMapa ? 'mapa' : 'mensajes';

  return (
    <div className="grid gap-3" aria-busy={loading || undefined}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p role="status" className="mr-auto inline-flex items-center gap-2 text-sm text-foreground">
          <span aria-hidden="true" className={cn('h-2.5 w-2.5 rounded-full', enVivo ? 'animate-pulse bg-emerald-500 motion-reduce:animate-none' : 'bg-muted-foreground/50')} />
          {loading && !data ? 'Consultando…' : enVivo ? `Hay actividad en los últimos ${minutos} minutos` : `Sin actividad en los últimos ${minutos} minutos`}
        </p>
        {onAutoRefresh ? <span className="inline-flex min-h-11 items-center gap-2"><Switch id={`${ids}-auto`} checked={Boolean(autoRefresh)} onCheckedChange={onAutoRefresh} /><Label htmlFor={`${ids}-auto`} className="text-sm font-normal">Actualizar solo</Label></span> : null}
        {onRefresh ? <Button type="button" variant="outline" className="min-h-11 gap-2 sm:min-h-10" onClick={onRefresh} disabled={loading}><RefreshCw aria-hidden="true" className={cn('h-4 w-4', loading && 'animate-spin motion-reduce:animate-none')} />{loading ? 'Actualizando…' : 'Actualizar'}</Button> : null}
      </div>

      {!data && !loading ? <ViewState status="error" title="No pudimos traer la actividad" action={onRefresh ? <Button variant="outline" onClick={onRefresh}>Reintentar</Button> : undefined} /> : <>
        <dl aria-label="Actividad de ahora" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[['Movimientos', totales.events], ['Mensajes del chat', totales.live_chat_comments], ['Respuestas a encuestas', operaciones?.responses ?? totales.survey_responses], ['Comentarios en encuestas', operaciones?.comments ?? totales.survey_comments]].map(([nombre, valor]) => (
            <div key={String(nombre)} className={cn(tarjeta, 'px-3.5 py-2.5')}><dt className="text-xs font-medium text-muted-foreground">{nombre}</dt><dd className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">{mostrar(valor)}</dd></div>
          ))}
        </dl>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.9fr)_minmax(17rem,1fr)]">
          <section aria-label="Lo que escriben" className={cn(tarjeta, 'flex h-[22rem] min-w-0 flex-col p-4')}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {vistas.length > 1 ? <SolapasPanel nombre="Mensajes o mapa" variante="secundaria" panelId={`${ids}-vista`} solapas={vistas} activa={ver} onCambiar={setVista} /> : <h2 className="text-base font-semibold text-foreground">Lo que escriben</h2>}
              {ver === 'mensajes' && comentarios.length > 4 ? <span className="relative ml-auto w-full sm:w-56"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Buscar en los mensajes" value={buscado} onChange={(e) => setBuscado(e.target.value)} placeholder="Buscar" className="h-10 pl-9" /></span> : null}
            </div>
            <div id={`${ids}-vista`} role={vistas.length > 1 ? 'tabpanel' : undefined} aria-labelledby={vistas.length > 1 ? idSolapa(`${ids}-vista`, ver, 'secundaria') : undefined} className="min-h-0 flex-1">
              {ver === 'mapa' ? (
                <div className="h-full overflow-hidden rounded-xl border border-border/60"><MapLibreMap className="h-full w-full" heatmapData={puntos} fitToBounds={puntos.length ? puntos.map((p) => [p.lng, p.lat] as [number, number]) : undefined} initialZoom={puntos.length ? 11 : 4} showHeatmap
                  geoLayerConfig={{ contract_version: data?.geo_layers?.contract_version, style_url: data?.geo_layers?.style_url, source: data?.geo_layers?.source, source_options: data?.geo_layers?.source_options, interactions: data?.geo_layers?.interactions, layers: data?.geo_layers?.layers, telemetry: data?.geo_layers?.telemetry }}
                  mapStyleUrl={data?.geo_layers?.style_url} /></div>
              ) : vistos.length ? (
                <ZonaDesplazable nombre="Mensajes recientes" className="h-full overflow-y-auto"><ul className="space-y-2">{vistos.slice(0, 40).map((c, i) => (
                  <li key={`${c.created_at ?? ''}-${i}`} className="rounded-xl bg-muted/40 px-3 py-2"><p className="break-words text-sm text-foreground">{c.text}</p><p className="mt-0.5 text-xs text-muted-foreground">{ORIGEN[c.channel ?? ''] ?? 'Mensaje'}{c.created_at ? `, ${hace(c.created_at)}` : ''}</p></li>
                ))}</ul></ZonaDesplazable>
              ) : <div className="flex h-full flex-col items-center justify-center gap-1 rounded-xl bg-muted/40 p-4 text-center text-sm text-muted-foreground"><MessageCircle aria-hidden="true" className="h-6 w-6" /><p>{buscado.trim() ? 'Ningún mensaje tiene esas palabras.' : `Nadie escribió en los últimos ${minutos} minutos.`}</p></div>}
            </div>
          </section>

          <section aria-label="De dónde viene la actividad" className={cn(tarjeta, 'flex min-w-0 flex-col p-3 lg:h-[22rem]')}>
            {actual ? <>
              <SolapasPanel nombre="De dónde viene la actividad" variante="secundaria" panelId={`${ids}-lista`} solapas={listas.map(({ id, label }) => ({ id, label }))} activa={actual.id} onCambiar={setLista} className="mb-2" />
              <div id={`${ids}-lista`} role="tabpanel" aria-labelledby={idSolapa(`${ids}-lista`, actual.id, 'secundaria')} className="min-h-0 flex-1 overflow-y-auto px-2"><Barras filas={actual.filas} /></div>
            </> : <p className="m-auto p-4 text-center text-sm text-muted-foreground">Acá se ve por dónde entra la gente apenas haya movimiento.</p>}
            {acciones.length ? <ul className="mt-3 grid gap-1 border-t border-border/70 pt-3">{acciones.slice(0, 3).map((a) => <li key={a.id || a.label}><a href={a.href || a.route || '/admin/encuestas'} className="group flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/70 sm:min-h-9">{a.label || 'Abrir encuestas'}<ArrowRight aria-hidden="true" className="h-4 w-4 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></a></li>)}</ul> : null}
          </section>
        </div>
      </>}
    </div>
  );
};

export default RealtimeHubDashboard;
