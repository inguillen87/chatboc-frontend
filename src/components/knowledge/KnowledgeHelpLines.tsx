import { useId, useState } from 'react';
import { ChevronDown, PhoneCall, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint, type KnowledgeWorkspace } from './institutionalAssistantContract';

export type HelpLine = { name: string; phone: string; note?: string };
const MAX = 12;
const PHONE = /^[0-9+][0-9 ()+-]{1,22}$/;
const text = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= limit;

/** Accept only a list in the shape the panel knows how to show and save. */
export function parseHelpLines(value: unknown): HelpLine[] {
  const lines = (value as { lines?: unknown } | null)?.lines;
  if (!Array.isArray(lines) || lines.length > MAX || !lines.every((line) => line && text((line as HelpLine).name, 60) && text((line as HelpLine).phone, 24)
    && ((line as HelpLine).note === undefined || text((line as HelpLine).note, 120)))) throw new Error('help_lines_invalid');
  return lines.map((line: HelpLine) => ({ name: line.name, phone: line.phone, note: line.note ?? '' }));
}

/** Why a row cannot be saved yet, in words; null when it can. */
export function lineProblem(line: HelpLine, all: HelpLine[]): string | null {
  if (!line.name.trim()) return 'Falta el nombre.';
  if (!PHONE.test(line.phone.trim()) || (line.phone.match(/\d/g) ?? []).length < 3) return 'El teléfono lleva solo números, espacios, + ( ) y guiones.';
  if (all.filter((other) => other.phone.trim() === line.phone.trim()).length > 1) return 'Ese teléfono está repetido.';
  return null;
}

const endpoint = (workspace: KnowledgeWorkspace, mode: 'admin' | 'public') => knowledgeEndpoint(workspace.tenant.slug, mode).replace(/\/institutional-assistant$/, '/help-lines');
const request = (workspace: KnowledgeWorkspace) => ({ tenantSlug: workspace.tenant.slug, singleAttempt: true, omitEntityToken: true, omitChatSessionId: true });

/**
 * The emergency and assistance phones this organization wants always at hand. The assistant answers them
 * when a person writes «ayuda» or «emergencia», in the web reader and on WhatsApp. Nothing is loaded by default:
 * the numbers change from one province to another.
 */
export default function KnowledgeHelpLines({ workspace }: { workspace: KnowledgeWorkspace }) {
  const id = useId();
  const [lines, setLines] = useState<HelpLine[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed' | 'saving' | 'saved' | 'rejected'>('idle');
  const load = async () => {
    setState('loading');
    try { setLines(parseHelpLines(await apiFetch(endpoint(workspace, 'public'), request(workspace)))); setState('idle'); } catch { setState('failed'); }
  };
  const change = (index: number, patch: Partial<HelpLine>) => { setLines((now) => (now ?? []).map((line, i) => (i === index ? { ...line, ...patch } : line))); setState('idle'); };
  const problems = (lines ?? []).map((line) => lineProblem(line, lines ?? []));
  const save = async () => {
    if (!lines || problems.some(Boolean)) { setState('rejected'); return; }
    setState('saving');
    try {
      const body = { lines: lines.map((line) => ({ name: line.name.trim(), phone: line.phone.trim(), ...(line.note?.trim() ? { note: line.note.trim() } : {}) })) };
      setLines(parseHelpLines(await apiFetch(endpoint(workspace, 'admin'), { ...request(workspace), method: 'PUT', headers: { 'X-Chatboc-Knowledge': '1' }, body })));
      setState('saved');
    } catch { setState('failed'); }
  };
  const field = 'mt-1 h-11 w-full rounded-md border border-slate-500 bg-background px-3 text-base text-foreground dark:border-slate-400';
  return <details className="mt-4 rounded-xl border border-border bg-card p-4" onToggle={(event) => { if ((event.target as HTMLDetailsElement).open && lines === null && state !== 'loading') void load(); }} data-testid="help-lines">
    <summary className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg text-base font-semibold"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true"><PhoneCall className="h-5 w-5" /></span>
      <span className="min-w-0"><span className="block">Teléfonos de ayuda</span>{' '}<span className="knowledge-tool-hint block text-sm font-normal text-muted-foreground">Responden a «ayuda» y «emergencia».</span></span><ChevronDown className="knowledge-tool-arrow ml-auto h-5 w-5 shrink-0" aria-hidden="true" /></summary>
    <p className="mt-2 text-sm text-muted-foreground">Cuando alguien escribe «ayuda» o «emergencia», en la web o por WhatsApp, el asistente responde estos teléfonos. Cargá los de tu localidad: no viene ninguno cargado.</p>
    {state === 'loading' ? <p role="status" className="mt-3 text-sm">Leyendo los teléfonos…</p> : null}
    {state === 'failed' ? <div role="alert" className="mt-3 text-sm"><p>No se pudo leer o guardar la lista. Lo que escribiste sigue acá.</p>
      {lines === null ? <button type="button" className="mt-2 min-h-11 rounded-md border border-border px-4 font-semibold" onClick={() => void load()}>Reintentar</button> : null}</div> : null}
    {lines ? <>
      {lines.length ? <ol className="mt-3 grid gap-4">{lines.map((line, index) => <li key={index} className="rounded-md border border-border p-3">
        <fieldset><legend className="text-sm font-semibold">Teléfono {index + 1}</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-[1fr_12rem]">
            <label className="text-sm" htmlFor={`${id}-n-${index}`}>Nombre<input id={`${id}-n-${index}`} className={field} value={line.name} maxLength={60} onChange={(event) => change(index, { name: event.target.value })} /></label>
            <label className="text-sm" htmlFor={`${id}-t-${index}`}>Teléfono<input id={`${id}-t-${index}`} className={field} value={line.phone} maxLength={24} inputMode="tel" onChange={(event) => change(index, { phone: event.target.value })} /></label>
          </div>
          <label className="mt-3 block text-sm" htmlFor={`${id}-a-${index}`}>Aclaración (opcional)<input id={`${id}-a-${index}`} className={field} value={line.note ?? ''} maxLength={120} placeholder="Por ejemplo: gratis, las 24 horas" onChange={(event) => change(index, { note: event.target.value })} /></label>
          {state === 'rejected' && problems[index] ? <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">{problems[index]}</p> : null}
          <button type="button" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold" onClick={() => { setLines(lines.filter((_, i) => i !== index)); setState('idle'); }}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />Quitar<span className="sr-only"> el teléfono {index + 1}{line.name ? `, ${line.name}` : ''}</span></button>
        </fieldset></li>)}</ol> : <p className="mt-3 text-sm">Todavía no hay teléfonos cargados.</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={lines.length >= MAX} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold disabled:opacity-60" onClick={() => { setLines([...lines, { name: '', phone: '', note: '' }]); setState('idle'); }}>
          <Plus className="h-4 w-4" aria-hidden="true" />Agregar teléfono</button>
        <button type="button" disabled={state === 'saving'} className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60" onClick={() => void save()}>{state === 'saving' ? 'Guardando…' : 'Guardar teléfonos'}</button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm">{state === 'saved' ? (lines.length ? 'Guardado. El asistente ya responde estos teléfonos.' : 'Guardado. El asistente ya no responde teléfonos de ayuda.') : ''}</p>
      {lines.some((line, index) => !problems[index]) ? <div className="mt-2 rounded-md bg-muted p-3 text-sm"><p className="font-semibold">Así lo va a leer la persona</p>
        <p className="mt-1 whitespace-pre-line">{['Teléfonos de ayuda.', ...lines.filter((_, index) => !problems[index]).map((line) => `${line.phone.trim()}: ${line.name.trim()}${line.note?.trim() ? ` (${line.note.trim()})` : ''}.`), 'Si alguien está en peligro ahora, llamá ya.', 'Para ver el menú, escribí MENÚ.'].join('\n')}</p></div> : null}
    </> : null}
  </details>;
}
