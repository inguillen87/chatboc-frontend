import { useState } from 'react';
import { PencilLine, Plus, Trash2 } from 'lucide-react';
import { reviseWorkspace, type KnowledgeNode, type KnowledgeWorkspace } from './institutionalAssistantContract';

type Option = { code: string; label: string; target: string };
const nextVersion = (version: string) => {
  const match = /^(.*?)(\d+)$/.exec(version);
  return match ? `${match[1]}${Number(match[2]) + 1}` : `${version}-1`;
};
const field = 'w-full rounded-md border border-border bg-background px-3 py-2 text-sm';

/**
 * Corrects the wording of the answer on screen: its title, its text and its options. The sources of
 * the answer and every other topic stay exactly as stored, and the assistant stays as visible as it was.
 */
export default function KnowledgeAnswerEditor({ workspace, node, onSaved }: { workspace: KnowledgeWorkspace; node: KnowledgeNode; onSaved: (fresh: KnowledgeWorkspace) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(node.title);
  const [text, setText] = useState(node.text);
  const [options, setOptions] = useState<Option[]>(() => node.actions.map((action) => ({ ...action })));
  const [version, setVersion] = useState(() => nextVersion(workspace.knowledge?.version ?? ''));
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const edit = (index: number, key: keyof Option, value: string) => setOptions((all) => all.map((option, at) => (at === index ? { ...option, [key]: value } : option)));
  const same = title === node.title && text === node.text && JSON.stringify(options) === JSON.stringify(node.actions);

  const save = async () => {
    setState('saving'); setMessage('');
    try {
      const fresh = await reviseWorkspace(workspace, { version: version.trim() || undefined, nodes: { [node.id]: {
        ...(title !== node.title ? { title } : {}), ...(text !== node.text ? { text } : {}),
        ...(JSON.stringify(options) !== JSON.stringify(node.actions) ? { actions: options } : {}) } } });
      setState('idle'); setOpen(false); onSaved(fresh);
    } catch {
      setState('error');
      setMessage('No se pudo guardar. Revisá que cada opción tenga un número distinto y lleve a un tema que existe, y que ningún tema quede sin camino desde el inicio.');
    }
  };

  return <section className="mt-4 rounded-xl border border-border bg-card p-4" aria-labelledby="knowledge-answer-editor">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 id="knowledge-answer-editor" className="text-base font-semibold">Corregir esta respuesta</h3>
        <p className="text-sm text-muted-foreground">«{node.title}» · tema <code>{node.id}</code>. Cambia el texto y las opciones; las fuentes quedan como están.</p>
      </div>
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <PencilLine className="h-4 w-4" aria-hidden="true" />{open ? 'Cerrar' : 'Corregir'}</button>
    </div>
    {open && <div className="mt-4 grid gap-4">
      <label className="grid gap-1 text-sm font-medium">Título<input className={field} value={title} maxLength={250} onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="grid gap-1 text-sm font-medium">Texto de la respuesta<textarea className={`${field} min-h-48`} value={text} maxLength={12000} onChange={(event) => setText(event.target.value)} /></label>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Opciones</legend>
        {options.map((option, index) => <div key={index} className="grid grid-cols-[4.5rem_1fr_12rem_2.75rem] items-center gap-2">
          <input className={field} aria-label={`Número de la opción ${index + 1}`} value={option.code} maxLength={3} onChange={(event) => edit(index, 'code', event.target.value)} />
          <input className={field} aria-label={`Texto de la opción ${index + 1}`} value={option.label} maxLength={160} onChange={(event) => edit(index, 'label', event.target.value)} />
          <input className={field} aria-label={`Tema al que lleva la opción ${index + 1}`} value={option.target} onChange={(event) => edit(index, 'target', event.target.value)} />
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-border hover:bg-muted" aria-label={`Quitar la opción ${index + 1}`} onClick={() => setOptions((all) => all.filter((_, at) => at !== index))}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
        </div>)}
        <button type="button" className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md border border-dashed border-border px-3 text-sm hover:bg-muted" onClick={() => setOptions((all) => [...all, { code: '', label: '', target: '' }])}><Plus className="h-4 w-4" aria-hidden="true" />Agregar una opción</button>
      </fieldset>
      <label className="grid gap-1 text-sm font-medium sm:max-w-xs">Nombre de la versión<input className={field} value={version} maxLength={60} onChange={(event) => setVersion(event.target.value)} /></label>
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60" disabled={same || state === 'saving' || !text.trim() || !title.trim()} onClick={() => void save()}>
          {state === 'saving' ? 'Guardando…' : 'Guardar la corrección'}</button>
        <p className="text-sm text-muted-foreground">{workspace.visibility === 'public' ? 'Se publica al guardar: el asistente no queda fuera de línea.' : 'Queda guardada en la versión privada.'}</p>
      </div>
    </div>}
  </section>;
}
