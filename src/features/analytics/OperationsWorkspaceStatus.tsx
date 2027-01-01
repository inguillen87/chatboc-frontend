import React from 'react';
import { Activity, AlertCircle, CheckCircle2, ChevronDown, ClipboardList, Clock3, Gauge, ListChecks, MapPin, Sparkles, Users, Vote, type LucideIcon } from 'lucide-react';
import { SolapasPanel } from '@/components/ui/solapas-panel';
import { operationsSourceState, type OperationsReadSource, type OperationsSourceState } from './operationsReadState';
import './operationsWorkspace.css';
const stateLabels: Record<OperationsSourceState, string> = { paused: 'Esperando conexión', error: 'Consulta fallida', loading: 'Consultando', refreshing: 'Actualizando lectura', ready: 'Respuesta disponible', empty: 'Sin publicación' };
/** Each part of the board, in the order someone running the day needs them. */
const sections: Array<[string, string, LucideIcon]> = [
  ['operations-overview', 'Resumen', Gauge], ['operations-actions', 'Acciones', ListChecks], ['operations-tickets', 'Reclamos', ClipboardList],
  ['operations-heatmap', 'Mapa de calor', MapPin], ['operations-engagement', 'Encuestas y canales', Vote],
  ['operations-team', 'Equipo', Users], ['operations-ai-provider-status', 'Integraciones IA', Sparkles],
];
export const OPERATIONS_PARTS = sections.map(([id]) => id);
export const OPERATIONS_PANEL_ID = 'operaciones-parte';
export function OperationsWorkspaceStatus({ tenantSlug, sources, paused, labels = {}, activa, onCambiar, avisos = {} }: {
  tenantSlug: string; sources: OperationsReadSource[]; paused: boolean; labels?: Record<string, string>;
  activa: string; onCambiar: (id: string) => void; avisos?: Record<string, string | null>;
}) {
  const failures = sources.filter((source) => source.isError).length;
  const available = sources.filter((source) => source.data !== null && source.data !== undefined && !source.isError).length;
  const loading = sources.some((source) => source.isFetching);
  return <div className="operations-workspace-status !contents" data-testid="operations-workspace-status">
    <SolapasPanel nombre="Secciones del centro de decisiones" panelId={OPERATIONS_PANEL_ID} activa={activa} onCambiar={onCambiar} className="mt-5"
      solapas={sections.map(([id, label, icon]) => ({ id, icon, label: labels[`navigation_${id}`] || label, aviso: avisos[id] }))} />
    <div hidden={activa !== 'operations-ai-provider-status'} className="mt-4">
    <details className="operations-source-details">
      <summary><span className="operations-source-title"><Activity size={18} aria-hidden="true" />{labels.source_status_title || 'Fuentes y alcance de esta vista'}<ChevronDown size={16} aria-hidden="true" className="operations-source-disclosure" /></span>
        <span className="operations-source-summary">{available}/{sources.length} disponibles{failures ? ` · ${failures} con error` : ''}{loading ? ' · consultando' : ''}{paused ? ' · actualización en pausa' : ''}</span>
      </summary>
      <p className="operations-source-context">Organización: <strong>{tenantSlug}</strong>. Cada fuente se consulta por separado. La hora de lectura no acredita la actualidad de los registros originales.</p>
      <ul className="operations-source-grid">{sources.map((source) => {
        const state = operationsSourceState(source);
        const Icon = state === 'error' ? AlertCircle : state === 'ready' ? CheckCircle2 : Clock3;
        const timestamp = source.dataUpdatedAt;
        const time = typeof timestamp === 'number' && timestamp > 0 && timestamp <= Date.now() ? new Date(timestamp) : null;
        return <li key={source.id} data-state={state}>
          <span className="operations-source-name"><Icon size={16} aria-hidden="true" /><strong>{source.label}</strong></span>
          <span>{stateLabels[state]}</span>
          <small>{state === 'error' ? 'Se retiró la información anterior.' : time ? `Última lectura: ${time.toLocaleTimeString('es-AR', { timeZoneName: 'short' })}` : 'Sin lectura confirmada.'}</small>
        </li>;
      })}</ul>
    </details>
    </div>
    {failures && activa !== 'operations-ai-provider-status' ? <button type="button" onClick={() => onCambiar('operations-ai-provider-status')} className="mt-4 flex min-h-11 items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 text-left text-sm text-amber-950 dark:text-amber-100"><AlertCircle size={16} aria-hidden="true" />{failures === 1 ? 'Una fuente no respondió.' : `${failures} fuentes no respondieron.`} Ver cuáles</button> : null}
  </div>;
}

/** What the filters of the map do and do not change. */
export function OperationsMapScope({ mapFilterCount }: { mapFilterCount: number }) {
  return <p className="operations-map-scope"><MapPin size={16} aria-hidden="true" />
      {mapFilterCount ? `${mapFilterCount} filtros territoriales aplicados sólo al mapa. ` : 'Los filtros territoriales se aplican sólo al mapa. '}
      El período se comparte con el resumen; un segmento del mapa no filtra toda la cola ni demuestra representatividad de una encuesta.
    </p>;
}
