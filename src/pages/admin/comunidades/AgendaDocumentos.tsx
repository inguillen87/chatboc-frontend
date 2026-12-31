import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { CalendarPlus, Copy, Eye, EyeOff, FileText, FolderOpen, Loader2, Upload, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';
import { abrirFoto } from './ObrasComunidad';
import Campo from './Campo';

interface Evento { id: number; titulo: string; tipo: string; tipo_texto: string; emoji: string; inicio: string; fecha: string; hora: string; lugar: string | null; estado: string }
interface Documento { id: number; titulo: string; categoria: string; categoria_texto: string; emoji: string; tipo: string; tamano_kb: number; visible_vecinos: boolean; fecha: string | null }
type Opciones = Record<string, { texto: string; emoji: string }>;

/** A big day badge: «16 · DIC». */
export const diaCorto = (fecha: string) => {
  const d = new Date(`${fecha}T12:00:00`);
  return { dia: d.getDate(), mes: d.toLocaleDateString('es-AR', { month: 'short' }).replace('.', '') };
};

/** Agenda and documents of one community, for the administration. */
export default function AgendaDocumentos({ comunidadId }: { comunidadId: number }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}`;
  const [agenda, setAgenda] = useState<{ eventos: Evento[]; calendario: string; tipos: Opciones } | null>(null);
  const [docs, setDocs] = useState<{ documentos: Documento[]; categorias: Opciones } | null>(null);
  const [evento, setEvento] = useState({ titulo: '', tipo: 'asamblea', inicio: '', lugar: '' });
  const [doc, setDoc] = useState({ titulo: '', categoria: 'reglamento', visible: true });
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    try {
      const [a, d] = await Promise.all([panel<typeof agenda>(`${base}/agenda`), panel<typeof docs>(`${base}/documentos`)]);
      setAgenda(a); setDocs(d);
    } catch (e) { setEstado(mensaje(e)); }
  }, [base]);
  useEffect(() => { void cargar(); }, [cargar]);

  const accion = async (fn: () => Promise<unknown>, listo: string) => {
    setOcupado(true); setEstado(null);
    try { await fn(); setEstado(listo); await cargar(); } catch (e) { setEstado(mensaje(e)); } finally { setOcupado(false); }
  };
  const subir = (file: File | undefined) => {
    if (!file) return;
    const datos = new FormData();
    datos.append('titulo', doc.titulo || file.name.replace(/\.[^.]+$/, ''));
    datos.append('categoria', doc.categoria); datos.append('visible', doc.visible ? 'si' : 'no'); datos.append('archivo', file);
    void accion(() => panel(`${base}/documentos`, { method: 'POST', body: datos }), doc.visible ? 'Documento subido: los vecinos ya lo ven en su portal.' : 'Documento subido solo para la administración.')
      .then(() => { setDoc({ ...doc, titulo: '' }); if (archivo.current) archivo.current.value = ''; });
  };
  const copiar = async () => {
    if (!agenda) return;
    try { await navigator.clipboard.writeText(agenda.calendario); setEstado('Enlace del calendario copiado: se suma en Google Calendar → «Desde URL».'); } catch { setEstado(agenda.calendario); }
  };

  if (!agenda || !docs) return <p className="text-sm text-muted-foreground lg:col-span-2">Cargando agenda y documentos…</p>;
  const proximos = agenda.eventos.filter((e) => e.estado === 'vigente');
  return <>
    {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm lg:col-span-2">{estado}</p>}

    <section aria-labelledby={`${id}-agenda`} className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 id={`${id}-agenda`} className="flex items-center gap-2 font-semibold">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-700 text-white"><CalendarPlus className="h-5 w-5" aria-hidden="true" /></span>Agenda</h3>
        <Button type="button" size="sm" variant="outline" onClick={() => void copiar()} className="gap-1"><Copy className="h-4 w-4" aria-hidden="true" />Calendario</Button>
      </div>
      <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault();
        void accion(() => panel(`${base}/agenda`, { method: 'POST', body: { titulo: evento.titulo, tipo: evento.tipo, inicio: evento.inicio, lugar: evento.lugar || undefined } }),
          'Agendado: lo ven en el portal, lo responde el asistente y aparece en los calendarios suscriptos.').then(() => setEvento({ ...evento, titulo: '', lugar: '' }));
      }}>
        <div className="flex flex-wrap gap-1.5 sm:col-span-2" role="radiogroup" aria-label="Tipo">{Object.entries<{ texto: string; emoji: string }>(agenda.tipos).map(([clave, t]) =>
          <button key={clave} type="button" role="radio" aria-checked={evento.tipo === clave} onClick={() => setEvento({ ...evento, tipo: clave })}
            className={`min-h-9 rounded-full px-3 py-1 text-xs font-semibold ${evento.tipo === clave ? 'bg-sky-700 text-white' : 'bg-muted'}`}>{t.emoji} {t.texto}</button>)}</div>
        <Campo etiqueta="Qué" className="sm:col-span-2"><Input required maxLength={200} value={evento.titulo} placeholder="Ej.: Asamblea ordinaria" onChange={(e) => setEvento({ ...evento, titulo: e.target.value })} /></Campo>
        <Campo etiqueta="Cuándo"><Input required type="datetime-local" value={evento.inicio} onChange={(e) => setEvento({ ...evento, inicio: e.target.value })} /></Campo>
        <Campo etiqueta="Dónde (opcional)"><Input maxLength={120} value={evento.lugar} placeholder="Ej.: SUM, hall" onChange={(e) => setEvento({ ...evento, lugar: e.target.value })} /></Campo>
        <Button type="submit" disabled={ocupado} className="sm:col-span-2">Agendar</Button>
      </form>
      {!proximos.length ? <p className="mt-4 text-sm text-muted-foreground">Nada agendado. Una asamblea, un corte de agua o una fumigación: los vecinos se enteran solos.</p>
        : <ul className="mt-4 space-y-2">{proximos.map((e) => { const d = diaCorto(e.fecha); return <li key={e.id} className="flex items-center gap-3 rounded-xl bg-muted/50 p-2">
          <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-sky-700 text-white"><span className="text-lg font-black leading-none">{d.dia}</span><span className="text-[10px] uppercase">{d.mes}</span></span>
          <span className="min-w-0 flex-1 text-sm"><span className="block truncate font-medium">{e.emoji} {e.titulo}</span><span className="text-xs text-muted-foreground">{e.hora} h{e.lugar ? ` · ${e.lugar}` : ''}</span></span>
          <button type="button" disabled={ocupado} aria-label={`Cancelar ${e.titulo}`} title="Cancelar" onClick={() => void accion(() => panel(`${base}/agenda/${e.id}/cancelar`, { method: 'POST' }), 'Evento cancelado.')}
            className="rounded-full p-1.5 text-muted-foreground hover:text-destructive"><XCircle className="h-4 w-4" aria-hidden="true" /></button></li>; })}</ul>}
    </section>

    <section aria-labelledby={`${id}-docs`} className="rounded-xl border border-border bg-card p-5">
      <h3 id={`${id}-docs`} className="flex items-center gap-2 font-semibold">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-700 text-white"><FolderOpen className="h-5 w-5" aria-hidden="true" /></span>Documentos</h3>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Campo etiqueta="Título del documento" className="sm:col-span-2"><Input maxLength={200} value={doc.titulo} placeholder="Ej.: Reglamento de copropiedad" onChange={(e) => setDoc({ ...doc, titulo: e.target.value })} /></Campo>
        <Campo etiqueta="Categoría"><select value={doc.categoria} onChange={(e) => setDoc({ ...doc, categoria: e.target.value })} className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground">
          {Object.entries<{ texto: string; emoji: string }>(docs.categorias).map(([clave, c]) => <option key={clave} value={clave}>{c.emoji} {c.texto}</option>)}</select></Campo>
        <label className="flex min-h-10 items-center gap-2 self-end text-sm"><input type="checkbox" className="h-5 w-5 shrink-0" checked={doc.visible} onChange={(e) => setDoc({ ...doc, visible: e.target.checked })} />Lo ven los vecinos</label>
        <input ref={archivo} type="file" aria-label="Archivo" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => subir(e.target.files?.[0])} />
        <Button type="button" variant="secondary" disabled={ocupado} onClick={() => archivo.current?.click()} className="gap-2 sm:col-span-2">
          {ocupado ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}Subir PDF o foto (hasta 8 MB)</Button>
      </div>
      {!docs.documentos.length ? <p className="mt-4 text-sm text-muted-foreground">Subí el reglamento, las últimas actas y la póliza del seguro: es lo que más preguntan.</p>
        : <ul className="mt-4 divide-y divide-border">{docs.documentos.map((d) => <li key={d.id} className="flex items-center justify-between gap-2 py-2 text-sm">
          <button type="button" onClick={() => void abrirFoto(() => panel(`${base}/documentos/${d.id}/archivo`))} className="flex min-w-0 items-center gap-2 text-left hover:underline">
            <span aria-hidden="true">{d.emoji}</span><span className="min-w-0"><span className="block truncate font-medium">{d.titulo}</span>
              <span className="text-xs text-muted-foreground">{d.categoria_texto} · {d.tipo === 'pdf' ? 'PDF' : 'Imagen'} · {d.tamano_kb} KB{d.visible_vecinos ? '' : ' · solo administración'}</span></span></button>
          <span className="flex shrink-0 gap-1">
            <button type="button" disabled={ocupado} title={d.visible_vecinos ? 'Ocultar a los vecinos' : 'Mostrar a los vecinos'} aria-label={d.visible_vecinos ? `Ocultar ${d.titulo}` : `Mostrar ${d.titulo}`}
              onClick={() => void accion(() => panel(`${base}/documentos/${d.id}/${d.visible_vecinos ? 'ocultar' : 'mostrar'}`, { method: 'POST' }), d.visible_vecinos ? 'Ya no lo ven los vecinos.' : 'Ahora lo ven los vecinos.')}
              className="rounded-full p-1.5 text-muted-foreground hover:bg-muted">{d.visible_vecinos ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}</button>
            <button type="button" disabled={ocupado} title="Archivar" aria-label={`Archivar ${d.titulo}`}
              onClick={() => void accion(() => panel(`${base}/documentos/${d.id}/archivar`, { method: 'POST' }), 'Documento archivado.')}
              className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"><FileText className="h-4 w-4" aria-hidden="true" /></button>
          </span></li>)}</ul>}
    </section>
  </>;
}
