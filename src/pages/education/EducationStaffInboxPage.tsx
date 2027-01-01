import React, { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Inbox, ListChecks, MapPinned, RefreshCw, Search, Smartphone, X } from 'lucide-react';

import { educationApi } from '@/api/education';
import { ViewState } from '@/components/app-shell/ViewState';
import MapLibreMap from '@/components/LazyMapLibreMap';
import { Button } from '@/components/ui/button';
import { idSolapa, SolapasPanel } from '@/components/ui/solapas-panel';
import { useTenant } from '@/context/TenantContext';
import { useAncho } from '@/hooks/useAncho';
import { useEducationAdminMenu } from '@/hooks/useEducationAdminMenu';
import { cn } from '@/lib/utils';
import type { HeatPoint } from '@/services/statsService';
import type { EducationOperationsHeatmap } from '@/types/education';
import { ApiError, getErrorMessage } from '@/utils/api';
import { buildTenantPath } from '@/utils/tenantPaths';
import ListaPedidos from './secretaria/ListaPedidos';
import PanelPedido from './secretaria/PanelPedido';
import PrimerPaso from './secretaria/PrimerPaso';
import RecorridoFamilias, { type AreaEscuela } from './secretaria/RecorridoFamilias';
import { areas as areasDe, contar, esVista, filtrar, iconoDeArea, leerPedido, VISTAS, type Pedido, type Vista } from './secretaria/modeloSecretaria';

const TOPE = 300;
type Solapa = 'pedidos' | 'familias' | 'mapa';

const puntosDelMapa = (mapa: EducationOperationsHeatmap | null): HeatPoint[] => (mapa?.points ?? [])
  .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
  .map((p) => ({ lat: p.lat, lng: p.lng, weight: typeof p.weight === 'number' ? p.weight : 1, categoria: p.case_type ?? undefined, estado: p.ticket?.status ?? undefined, source: 'education_cases' }));

/**
 * The school office at work: who is waiting on top, the conversation beside it and the answer in the same place.
 * The filters live in the address, so a view can be shared and the back button of a phone closes a request.
 */
export default function EducationStaffInboxPage() {
  const { currentSlug, tenant } = useTenant();
  const [params, setParams] = useSearchParams();
  const escuela = useEducationAdminMenu();
  const [borradores, setBorradores] = useState<Record<number, string>>({});
  const [buscado, setBuscado] = useState(''), [marcada, setMarcada] = useState<string | null>(null);
  const opciones = currentSlug ? { tenantSlug: currentSlug } : undefined;

  const consulta = useQuery({
    queryKey: ['education-cases', currentSlug], queryFn: () => educationApi.listCasesEnvelope({ limit: TOPE }, opciones),
    enabled: Boolean(currentSlug), retry: 1, refetchInterval: 30_000, placeholderData: keepPreviousData,
  });
  const pedidos = useMemo(() => (consulta.data?.items ?? []).map(leerPedido).filter((p): p is Pedido => p !== null), [consulta.data]);
  const puntos = useMemo(() => puntosDelMapa(escuela.data.operationsHeatmap), [escuela.data.operationsHeatmap]);

  const solapa: Solapa = params.get('ver') === 'familias' ? 'familias' : params.get('ver') === 'mapa' && puntos.length ? 'mapa' : 'pedidos';
  // `sensitivity` is how this screen was linked before the views existed.
  const vista: Vista = esVista(params.get('vista')) ? params.get('vista') as Vista : ['sensitive', 'critical'].includes(params.get('sensitivity') ?? '') ? 'delicados' : 'abiertos';
  const area = params.get('case_type'), elegidoId = Number(params.get('pedido')) || null;
  const cambiar = (cambios: Record<string, string | null>, conHistorial = false) => setParams((antes) => {
    const p = new URLSearchParams(antes);
    for (const [k, v] of Object.entries(cambios)) { if (v === null) p.delete(k); else p.set(k, v); }
    return p;
  }, { replace: !conHistorial });

  const cuentas = useMemo(() => contar(pedidos), [pedidos]);
  const deArea = useMemo(() => areasDe(pedidos, vista), [pedidos, vista]);
  const visibles = useMemo(() => filtrar(pedidos, { vista, area, buscado }), [pedidos, vista, area, buscado]);
  const ancho = useAncho();
  // On a wide screen the first request is open from the start; on a phone, only after choosing it.
  const elegido = pedidos.find((p) => p.id === elegidoId) ?? (ancho ? visibles[0] ?? null : null);
  const abiertoEnTelefono = elegidoId !== null && elegido !== null;
  const abiertosPorArea = useMemo(() => Object.fromEntries(areasDe(pedidos, 'abiertos').map((a) => [a.id, a.cuantos])), [pedidos]);

  const elegir = (id: number) => {
    cambiar({ pedido: String(id) }, !abiertoEnTelefono);
    requestAnimationFrame(() => document.getElementById(`titulo-${id}`)?.focus({ preventScroll: ancho }));
  };
  const volver = () => { const id = elegido?.id; cambiar({ pedido: null }); requestAnimationFrame(() => document.getElementById(`pedido-${id}`)?.focus()); };
  const refrescar = () => { void consulta.refetch(); void escuela.operationsSummaryQuery.refetch(); };

  const resumen = escuela.data.operationsSummary?.summary, sinEscuela = resumen?.schools === 0 && pedidos.length === 0;
  const playbook = escuela.data.whatsappPlaybook, bienvenida: unknown = playbook?.welcome;
  const saludo = typeof bienvenida === 'string' ? bienvenida : bienvenida && typeof bienvenida === 'object' && typeof (bienvenida as { message?: unknown }).message === 'string' ? (bienvenida as { message: string }).message : null;
  const listaAreas = (Array.isArray(escuela.data.adminMenu?.taxonomy) ? escuela.data.adminMenu!.taxonomy as unknown as AreaEscuela[] : []);
  const nombre = tenant?.nombre || 'Tu escuela';
  const maximo = Math.max(1, ...deArea.map((a) => a.cuantos));

  return (
    <div className="mx-auto w-full max-w-[90rem] px-3 pb-4 pt-3 sm:px-5">
      <div className={cn('flex items-center justify-between gap-3', abiertoEnTelefono && 'hidden lg:flex')}>
        <div className="min-w-0"><h1 className="text-balance text-2xl font-bold text-foreground">Pedidos de las familias</h1><p className="text-sm text-muted-foreground">{nombre}</p></div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" className="min-h-11 sm:min-h-9"><Link to={buildTenantPath('/inbox', currentSlug)}><Inbox aria-hidden="true" className="h-4 w-4 sm:mr-1.5" /><span className="sr-only sm:not-sr-only">Otros mensajes</span></Link></Button>
          <Button type="button" variant="outline" onClick={refrescar} aria-label="Actualizar" className="group min-h-11 sm:min-h-9"><RefreshCw aria-hidden="true" className={cn('h-4 w-4 transition-transform group-hover:rotate-45 motion-reduce:transform-none', consulta.isFetching && 'animate-spin motion-reduce:animate-none')} /></Button>
        </div>
      </div>

      <SolapasPanel nombre="Secretaría" panelId="secretaria" activa={solapa} onCambiar={(id) => cambiar({ ver: id === 'pedidos' ? null : id })} className={cn('mt-3', abiertoEnTelefono && 'hidden lg:flex')}
        solapas={[{ id: 'pedidos', label: 'Pedidos', icon: ListChecks, aviso: cuentas.abiertos ? String(cuentas.abiertos) : null }, { id: 'familias', label: 'Qué ven las familias', icon: Smartphone }, ...(puntos.length ? [{ id: 'mapa', label: 'En el mapa', icon: MapPinned }] : [])]} />

      <div id="secretaria" role="tabpanel" aria-labelledby={idSolapa('secretaria', solapa)} className="mt-3">
        {solapa === 'familias' ? <div className="rounded-2xl border border-border bg-card shadow-sm">
          {escuela.isLoading ? <ViewState status="loading" description="Trayendo las opciones del asistente." />
            : <RecorridoFamilias saludo={saludo} opciones={playbook?.quick_menu?.length ? playbook.quick_menu : escuela.data.quickMenu} areas={listaAreas} abiertos={abiertosPorArea} onVerArea={(a) => cambiar({ ver: null, vista: null, sensitivity: null, pedido: null, case_type: a })} />}
        </div> : solapa === 'mapa' ? <MapLibreMap className="h-[calc(100dvh-16rem)] min-h-96 rounded-2xl border border-border" center={[puntos[0].lng, puntos[0].lat]} fitToBounds={puntos.map((p) => [p.lng, p.lat] as [number, number])} heatmapData={puntos} initialZoom={12} provider="maplibre" showHeatmap disableClientClustering />
          : sinEscuela ? <div className="rounded-2xl border border-border bg-card shadow-sm"><PrimerPaso sugerido={tenant?.nombre ?? ''} publica={escuela.data.profile?.institution_type === 'public'} slug={currentSlug} onListo={refrescar} /></div>
          : consulta.isPending ? <ViewState status="loading" description="Trayendo los pedidos de las familias." announce />
          : consulta.isError && !consulta.data ? <ViewState status={consulta.error instanceof ApiError && consulta.error.status === 403 ? 'denied' : 'error'} description={consulta.error instanceof ApiError && consulta.error.status === 403 ? 'Tu usuario no tiene permiso para ver los pedidos de la escuela. Lo habilita quien la administra.' : getErrorMessage(consulta.error, 'No pudimos traer los pedidos.')} action={<Button type="button" variant="outline" onClick={refrescar}>Probar de nuevo</Button>} />
          : !pedidos.length ? <ViewState status="empty" title="Todavía no escribió ninguna familia" description="Cuando una familia pida algo por WhatsApp o por la web, aparece acá con su conversación." action={<Button type="button" onClick={() => cambiar({ ver: 'familias' })}>Ver qué ven las familias</Button>} />
          : <>
            <div role="group" aria-label="Qué pedidos ver" className={cn('-mx-3 flex gap-2 overflow-x-auto px-3 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:grid lg:grid-cols-5', abiertoEnTelefono && 'hidden lg:grid')}>
              {VISTAS.map((v) => <button key={v.id} type="button" aria-pressed={v.id === vista} title={v.ayuda} onClick={() => cambiar({ vista: v.id === 'abiertos' ? null : v.id, sensitivity: null, case_type: null, pedido: null })}
                className={cn('group flex min-h-11 shrink-0 items-center justify-between gap-2.5 rounded-xl border px-3.5 py-1.5 text-left sm:flex-1 transition-[background-color,border-color,transform] hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transform-none',
                  v.id === vista ? 'border-primary bg-primary/10' : 'border-border bg-card hover:border-primary/50')}>
                <span className="whitespace-nowrap text-sm font-medium text-foreground">{v.nombre}</span><strong className="text-xl lg:text-2xl font-bold tabular-nums text-foreground">{cuentas[v.id]}</strong></button>)}
            </div>
            <div className={cn('mt-2 grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:h-[calc(100dvh-19rem)] lg:min-h-[28rem] lg:grid-cols-[minmax(19rem,24rem)_minmax(0,1fr)]')}>
              <div className={cn('flex min-h-0 min-w-0 flex-col lg:border-r lg:border-border', abiertoEnTelefono && 'hidden lg:flex')}>
                <div className="border-b border-border p-2">
                  <label className="relative block"><span className="sr-only">Buscar un pedido</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input type="search" value={buscado} onChange={(e) => setBuscado(e.target.value)} placeholder="Buscar por tema, curso o número" className="h-11 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:text-sm" /></label>
                  <div role="group" aria-label="Áreas" className="-mx-0.5 mt-2 flex gap-1.5 overflow-x-auto px-0.5 pb-1 [scrollbar-width:thin]">
                    {deArea.map((a) => { const Icono = iconoDeArea(a.id), activa = a.id === area; return <button key={a.id} type="button" aria-pressed={activa} onClick={() => cambiar({ case_type: activa ? null : a.id, pedido: null })}
                      onMouseEnter={() => setMarcada(a.id)} onMouseLeave={() => setMarcada(null)} onFocus={() => setMarcada(a.id)} onBlur={() => setMarcada(null)}
                      className={cn('relative inline-flex min-h-11 shrink-0 items-center gap-1.5 overflow-hidden rounded-lg border px-2.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:min-h-9', activa ? 'border-primary bg-primary/10 font-semibold' : 'border-border hover:border-primary/50')}>
                      <Icono aria-hidden="true" className="h-4 w-4 text-primary" /><span className="text-foreground">{a.nombre}</span><span className="tabular-nums text-muted-foreground">{a.cuantos}</span>
                      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary" style={{ transform: `scaleX(${a.cuantos / maximo})` }} /></button>; })}
                    {area ? <button type="button" onClick={() => cambiar({ case_type: null })} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:min-h-9"><X aria-hidden="true" className="h-4 w-4" />Todas</button> : null}
                  </div>
                </div>
                <p role="status" className="sr-only">{visibles.length === 1 ? '1 pedido' : `${visibles.length} pedidos`}</p>
                <div className="max-h-[65dvh] min-h-0 flex-1 overflow-y-auto lg:max-h-none">
                  {visibles.length ? <ListaPedidos pedidos={visibles} elegido={elegido?.id ?? null} onElegir={elegir} marcada={marcada} />
                    : <p className="p-6 text-center text-sm text-muted-foreground">{buscado || area ? 'Nada coincide con lo que buscás.' : vista === 'responder' ? '¡Al día! No hay familias esperando respuesta.' : 'No hay pedidos acá.'}</p>}
                  {pedidos.length >= TOPE ? <p className="px-4 pb-4 text-center text-sm text-muted-foreground">Se muestran los {TOPE} pedidos más nuevos.</p> : null}
                </div>
              </div>
              <div className={cn('min-h-0 min-w-0', abiertoEnTelefono ? 'h-[calc(100dvh-6.5rem)] lg:h-auto' : 'hidden lg:block')}>
                {elegido ? <PanelPedido key={elegido.id} pedido={elegido} slug={currentSlug} borrador={borradores[elegido.id] ?? ''} onBorrador={(t) => setBorradores((b) => ({ ...b, [elegido.id]: t }))} onVolver={volver} onCambio={() => void consulta.refetch()} />
                  : <p className="flex h-full items-center justify-center p-8 text-center text-muted-foreground">Elegí un pedido de la lista.</p>}
              </div>
            </div>
          </>}
      </div>
    </div>
  );
}
