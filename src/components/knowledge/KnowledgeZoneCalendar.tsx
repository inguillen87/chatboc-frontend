import { useId, useState } from 'react';
import { ChevronDown, CalendarDays, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint, type KnowledgeWorkspace } from './institutionalAssistantContract';
import { parseZoneCalendar, plain, type Zone } from './InstitutionalZoneCalendar';

const MAX_ZONES = 40;
const MAX_LINES = 8;

/** Why a zone cannot be saved yet, in words; null when it can. */
export function zoneProblem(zone: Zone, all: Zone[]): string | null {
  if (!plain(zone.name)) return 'Falta el nombre de la zona.';
  if (all.filter((other) => plain(other.name) === plain(zone.name)).length > 1) return 'Hay dos zonas con ese nombre.';
  if (!zone.lines.length) return 'Agregá al menos una línea.';
  if (zone.lines.some((line) => !line.service.trim() || !line.when.trim())) return 'Cada línea necesita qué se hace y cuándo.';
  return null;
}

const endpoint = (workspace: KnowledgeWorkspace, mode: 'admin' | 'public') => knowledgeEndpoint(workspace.tenant.slug, mode).replace(/\/institutional-assistant$/, '/zone-calendar');
const request = (workspace: KnowledgeWorkspace) => ({ tenantSlug: workspace.tenant.slug, singleAttempt: true, omitEntityToken: true, omitChatSessionId: true });

/**
 * What the organization does in each zone and when (waste collection, pruning, scheduled cuts). The assistant
 * answers it when a person writes «recolección Centro», in the web reader and on WhatsApp. Nothing is loaded
 * by default: zones and days are each organization's.
 */
export default function KnowledgeZoneCalendar({ workspace }: { workspace: KnowledgeWorkspace }) {
  const id = useId();
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed' | 'saving' | 'saved' | 'rejected'>('idle');
  const load = async () => {
    setState('loading');
    try { setZones(parseZoneCalendar(await apiFetch(endpoint(workspace, 'public'), request(workspace)))); setState('idle'); } catch { setState('failed'); }
  };
  const edit = (change: (now: Zone[]) => Zone[]) => { setZones((now) => change(now ?? [])); setState('idle'); };
  const editZone = (index: number, change: (zone: Zone) => Zone) => edit((now) => now.map((zone, i) => (i === index ? change(zone) : zone)));
  const problems = (zones ?? []).map((zone) => zoneProblem(zone, zones ?? []));
  const save = async () => {
    if (!zones || problems.some(Boolean)) { setState('rejected'); return; }
    setState('saving');
    try {
      const body = { zones: zones.map((zone) => ({ name: zone.name.trim(), lines: zone.lines.map((line) => ({ service: line.service.trim(), when: line.when.trim() })) })) };
      setZones(parseZoneCalendar(await apiFetch(endpoint(workspace, 'admin'), { ...request(workspace), method: 'PUT', headers: { 'X-Chatboc-Knowledge': '1' }, body })));
      setState('saved');
    } catch { setState('failed'); }
  };
  const field = 'mt-1 h-11 w-full rounded-md border border-slate-500 bg-background px-3 text-base text-foreground dark:border-slate-400';
  const quiet = 'inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold disabled:opacity-60';
  const shown = (zones ?? []).find((zone, index) => !problems[index]);
  return <details className="mt-4 rounded-xl border border-border bg-card p-4" onToggle={(event) => { if ((event.target as HTMLDetailsElement).open && zones === null && state !== 'loading') void load(); }} data-testid="zone-calendar">
    <summary className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg text-base font-semibold"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true"><CalendarDays className="h-5 w-5" /></span>
      <span className="min-w-0"><span className="block">Qué pasa en cada zona</span>{' '}<span className="knowledge-tool-hint block text-sm font-normal text-muted-foreground">Recolección, poda, cortes programados.</span></span><ChevronDown className="knowledge-tool-arrow ml-auto h-5 w-5 shrink-0" aria-hidden="true" /></summary>
    <p className="mt-2 text-sm text-muted-foreground">Cargá por zona qué se hace y cuándo: recolección, poda, cortes programados. Cuando alguien escribe, por ejemplo, «recolección Centro», en la web o por WhatsApp, el asistente responde las líneas de esa zona. No viene nada cargado.</p>
    {state === 'loading' ? <p role="status" className="mt-3 text-sm">Leyendo las zonas…</p> : null}
    {state === 'failed' ? <div role="alert" className="mt-3 text-sm"><p>No se pudo leer o guardar. Lo que escribiste sigue acá.</p>
      {zones === null ? <button type="button" className={`mt-2 ${quiet}`} onClick={() => void load()}>Reintentar</button> : null}</div> : null}
    {zones ? <>
      {zones.length ? <ol className="mt-3 grid gap-4">{zones.map((zone, index) => <li key={index} className="rounded-md border border-border p-3">
        <fieldset><legend className="text-sm font-semibold">Zona {index + 1}</legend>
          <label className="mt-2 block text-sm" htmlFor={`${id}-z-${index}`}>Nombre de la zona<input id={`${id}-z-${index}`} className={field} value={zone.name} maxLength={40}
            placeholder="Por ejemplo: Centro" onChange={(event) => editZone(index, (now) => ({ ...now, name: event.target.value }))} /></label>
          <ol className="mt-3 grid gap-3">{zone.lines.map((line, row) => <li key={row} className="grid gap-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
            <label className="text-sm" htmlFor={`${id}-s-${index}-${row}`}>Qué se hace<input id={`${id}-s-${index}-${row}`} className={field} value={line.service} maxLength={40}
              placeholder="Recolección de residuos" onChange={(event) => editZone(index, (now) => ({ ...now, lines: now.lines.map((other, i) => (i === row ? { ...other, service: event.target.value } : other)) }))} /></label>
            <label className="text-sm" htmlFor={`${id}-w-${index}-${row}`}>Cuándo<input id={`${id}-w-${index}-${row}`} className={field} value={line.when} maxLength={120}
              placeholder="lunes, miércoles y viernes, de noche" onChange={(event) => editZone(index, (now) => ({ ...now, lines: now.lines.map((other, i) => (i === row ? { ...other, when: event.target.value } : other)) }))} /></label>
            <button type="button" className={quiet} onClick={() => editZone(index, (now) => ({ ...now, lines: now.lines.filter((_, i) => i !== row) }))}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />Quitar<span className="sr-only"> la línea {row + 1} de la zona {zone.name || index + 1}</span></button>
          </li>)}</ol>
          {state === 'rejected' && problems[index] ? <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">{problems[index]}</p> : null}
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" disabled={zone.lines.length >= MAX_LINES} className={quiet} onClick={() => editZone(index, (now) => ({ ...now, lines: [...now.lines, { service: '', when: '' }] }))}>
              <Plus className="h-4 w-4" aria-hidden="true" />Agregar línea<span className="sr-only"> a la zona {zone.name || index + 1}</span></button>
            <button type="button" className={quiet} onClick={() => edit((now) => now.filter((_, i) => i !== index))}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />Quitar zona<span className="sr-only"> {index + 1}{zone.name ? `, ${zone.name}` : ''}</span></button>
          </div>
        </fieldset></li>)}</ol> : <p className="mt-3 text-sm">Todavía no hay zonas cargadas.</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={zones.length >= MAX_ZONES} className={quiet} onClick={() => edit((now) => [...now, { name: '', lines: [{ service: '', when: '' }] }])}>
          <Plus className="h-4 w-4" aria-hidden="true" />Agregar zona</button>
        <button type="button" disabled={state === 'saving'} className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60" onClick={() => void save()}>{state === 'saving' ? 'Guardando…' : 'Guardar zonas'}</button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm">{state === 'saved' ? (zones.length ? 'Guardado. El asistente ya responde estas zonas.' : 'Guardado. El asistente ya no responde por zona.') : ''}</p>
      {shown ? <div className="mt-2 rounded-md bg-muted p-3 text-sm"><p className="font-semibold">Así lo va a leer la persona que escriba «recolección {shown.name.trim()}»</p>
        <p className="mt-1 whitespace-pre-line">{[`Zona ${shown.name.trim()}.`, ...shown.lines.map((line) => `${line.service.trim()}: ${line.when.trim()}.`)].join('\n')}</p></div> : null}
    </> : null}
  </details>;
}
