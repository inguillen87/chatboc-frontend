import { useState } from 'react';
import { PencilLine, Plus, Trash2 } from 'lucide-react';
import { reviseWorkspace, type KnowledgeNode, type KnowledgeNodeChange, type KnowledgeNoteSource, type KnowledgeWorkspace } from './institutionalAssistantContract';

import {H3} from './niveles';
type Option = { code: string; label: string; target: string };
const nextVersion = (version: string) => {
  const match = /^(.*?)(\d+)$/.exec(version);
  return match ? `${match[1]}${Number(match[2]) + 1}` : `${version}-1`;
};
const field = 'w-full rounded-md border border-border bg-background px-3 py-2 text-sm';
const check = 'flex min-h-11 items-start gap-3 rounded-md border border-border px-3 py-2 text-sm';
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const today = () => new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const toggle = (all: string[], id: string) => (all.includes(id) ? all.filter((value) => value !== id) : [...all, id]);

/** The organization's note as a source: named by its date and its own fingerprint, so two notes never collide. */
export async function noteSource(title: string, text: string, now = new Date()): Promise<{ id: string; source: KnowledgeNoteSource }> {
  const bytes = new TextEncoder().encode(text);
  const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const day = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  return { id: `indicacion-equipo-${day}-${sha256.slice(0, 6)}`, source: { title, sha256, page_count: 1, byte_size: bytes.length, format: 'text',
    document_visibility: 'private', source_authority: 'user_supplied_note', review_status: 'reviewed', current_validity: 'not_verified',
    provenance: 'Indicación del equipo cargada desde el panel al corregir una respuesta.' } };
}

/**
 * Corrects the answer on screen: its title, its text and its options. A correction can also say where
 * it comes from (a note of the team, kept as a source) and take back a link or a citation that no longer
 * applies. Every other topic stays exactly as stored, and the assistant stays as visible as it was.
 */
export default function KnowledgeAnswerEditor({ workspace, node, onSaved }: { workspace: KnowledgeWorkspace; node: KnowledgeNode; onSaved: (fresh: KnowledgeWorkspace) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(node.title);
  const [text, setText] = useState(node.text);
  const [options, setOptions] = useState<Option[]>(() => node.actions.map((action) => ({ ...action })));
  const [version, setVersion] = useState(() => nextVersion(workspace.knowledge?.version ?? ''));
  const [unlink, setUnlink] = useState<string[]>([]);
  const [uncite, setUncite] = useState<string[]>([]);
  const [noteTitle, setNoteTitle] = useState(() => `Indicación del equipo (${today()})`);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const edit = (index: number, key: keyof Option, value: string) => setOptions((all) => all.map((option, at) => (at === index ? { ...option, [key]: value } : option)));
  const links = node.links ?? [];
  const sources = node.sources ?? [];
  const hasNote = Boolean(note.trim());
  const same = title === node.title && text === node.text && JSON.stringify(options) === JSON.stringify(node.actions)
    && !unlink.length && !uncite.length && !hasNote;
  // An answer always shows where it comes from: the last source leaves only when the team's note takes its place.
  const withoutSource = sources.length > 0 && uncite.length >= sources.length && !hasNote;

  const save = async () => {
    setState('saving'); setMessage('');
    try {
      const change: KnowledgeNodeChange = {
        ...(title !== node.title ? { title } : {}), ...(text !== node.text ? { text } : {}),
        ...(JSON.stringify(options) !== JSON.stringify(node.actions) ? { actions: options } : {}),
        ...(unlink.length ? { unlink } : {}), ...(uncite.length ? { uncite } : {}) };
      let added: Record<string, KnowledgeNoteSource> | undefined;
      if (hasNote) {
        const filed = await noteSource(noteTitle.trim() || `Indicación del equipo (${today()})`, note.trim());
        added = { [filed.id]: filed.source };
        change.cite = [{ source_id: filed.id, page: 1, quote: note.trim() }];
      }
      const fresh = await reviseWorkspace(workspace, { version: version.trim() || undefined, ...(added ? { sources: added } : {}), nodes: { [node.id]: change } });
      setState('idle'); setOpen(false); setUnlink([]); setUncite([]); setNote(''); onSaved(fresh);
    } catch {
      setState('error');
      setMessage('No se pudo guardar. Revisá que cada opción tenga un número distinto y lleve a un tema que existe, que ningún tema quede sin camino desde el inicio y que la respuesta conserve al menos una fuente.');
    }
  };

  return <section className="mt-4 rounded-xl border border-border bg-card p-4" aria-labelledby="knowledge-answer-editor">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <H3 id="knowledge-answer-editor" className="text-base font-semibold">Corregir esta respuesta</H3>
        <p className="text-sm text-muted-foreground">«{node.title}» · tema <code>{node.id}</code>. Cambiá el texto y las opciones, quitá un enlace o una fuente que ya no corresponde y dejá anotado de dónde sale el cambio.</p>
      </div>
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <PencilLine className="h-4 w-4" aria-hidden="true" />{open ? 'Cerrar' : 'Corregir'}</button>
    </div>
    {open && <div className="mt-4 grid gap-4">
      <label className="grid gap-1 text-sm font-medium">Título<input className={field} value={title} maxLength={250} onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="grid gap-1 text-sm font-medium">Texto de la respuesta<textarea className={`${field} min-h-48`} value={text} maxLength={12000} onChange={(event) => setText(event.target.value)} /></label>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Opciones</legend>
        {options.map((option, index) => <div key={index} className="grid grid-cols-[3.5rem_1fr_2.75rem] items-center gap-2 sm:grid-cols-[4.5rem_1fr_12rem_2.75rem]">
          <input className={field} aria-label={`Número de la opción ${index + 1}`} value={option.code} maxLength={3} onChange={(event) => edit(index, 'code', event.target.value)} />
          <input className={field} aria-label={`Texto de la opción ${index + 1}`} value={option.label} maxLength={160} onChange={(event) => edit(index, 'label', event.target.value)} />
          <input className={`${field} max-sm:order-last max-sm:col-span-3`} aria-label={`Tema al que lleva la opción ${index + 1}`} value={option.target} onChange={(event) => edit(index, 'target', event.target.value)} />
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-border hover:bg-muted" aria-label={`Quitar la opción ${index + 1}`} onClick={() => setOptions((all) => all.filter((_, at) => at !== index))}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
        </div>)}
        <button type="button" className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md border border-dashed border-border px-3 text-sm hover:bg-muted" onClick={() => setOptions((all) => [...all, { code: '', label: '', target: '' }])}><Plus className="h-4 w-4" aria-hidden="true" />Agregar una opción</button>
      </fieldset>
      {links.length > 0 && <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Enlaces que muestra esta respuesta</legend>
        <p className="text-sm text-muted-foreground">Marcá el que ya no corresponde: deja de mostrarse en esta respuesta.</p>
        {links.map((link) => <label key={link.id} className={check}>
          <input type="checkbox" className="mt-1 h-4 w-4" checked={unlink.includes(link.id)} onChange={() => setUnlink((all) => toggle(all, link.id))} />
          <span><span className="font-medium">Quitar «{link.label}»</span>{host(link.url) ? <span className="block text-muted-foreground">{host(link.url)}</span> : null}</span>
        </label>)}
      </fieldset>}
      {sources.length > 0 && <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Fuentes que cita esta respuesta</legend>
        <p className="text-sm text-muted-foreground">Marcá la que ya no respalda el texto. La respuesta tiene que conservar al menos una fuente.</p>
        {sources.map((source) => <label key={source.id} className={check}>
          <input type="checkbox" className="mt-1 h-4 w-4" checked={uncite.includes(source.id)} onChange={() => setUncite((all) => toggle(all, source.id))} />
          <span className="font-medium">Dejar de citar «{source.title}»</span>
        </label>)}
      </fieldset>}
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">¿De dónde sale la corrección? <span className="font-normal text-muted-foreground">(opcional)</span></legend>
        <p id="knowledge-note-help" className="text-sm text-muted-foreground">Pegá la indicación del equipo. Queda como fuente de esta respuesta y las personas la ven como pasaje citado: no pongas nombres ni datos personales.</p>
        <label className="grid gap-1 text-sm font-medium">Indicación del equipo<textarea className={`${field} min-h-24`} value={note} maxLength={2000} aria-describedby="knowledge-note-help" onChange={(event) => setNote(event.target.value)} /></label>
        {hasNote && <label className="grid gap-1 text-sm font-medium sm:max-w-md">Nombre de la fuente<input className={field} value={noteTitle} maxLength={200} onChange={(event) => setNoteTitle(event.target.value)} /></label>}
      </fieldset>
      <label className="grid gap-1 text-sm font-medium sm:max-w-xs">Nombre de la versión<input className={field} value={version} maxLength={60} onChange={(event) => setVersion(event.target.value)} /></label>
      {withoutSource && <p role="status" className="text-sm text-destructive">La respuesta se quedaría sin fuentes. Dejá una marcada o cargá la indicación del equipo.</p>}
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60" disabled={same || withoutSource || state === 'saving' || !text.trim() || !title.trim()} onClick={() => void save()}>
          {state === 'saving' ? 'Guardando…' : 'Guardar la corrección'}</button>
        <p className="text-sm text-muted-foreground">{workspace.visibility === 'public' ? 'Se publica al guardar: el asistente no queda fuera de línea.' : 'Queda guardada en la versión privada.'}</p>
      </div>
    </div>}
  </section>;
}
