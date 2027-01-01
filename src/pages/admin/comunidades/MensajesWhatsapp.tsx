import { useEffect, useState } from 'react';
import { CheckCheck, Copy, Download, FileJson, MessageCircle, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import AgendaFlowPreview from '@/components/comunidades/AgendaFlowPreview';
import { mensaje, panel } from './comunidadesApi';
import NumerosWhatsapp from './NumerosWhatsapp';
import AvisosAutomaticos from './AvisosAutomaticos';
import Campo from './Campo';

interface Plantilla { nombre: string; titulo: string; momento: string; categoria: string; cuerpo: string; vista_previa: string; botones: string[]; problemas: string[]; meta: unknown }
interface Flow { nombre: string; titulo: string; boton: string; version: string; campos: string[]; pantallas?: string[]; problemas: string[]; flow_json: unknown }
interface Agenda { enabled: boolean; flow_id: string; draft: boolean; problema?: string | null }
interface Publicacion { puede_publicar: boolean; motivo: string | null }
interface Formulario { clave: string; enabled: boolean; flow_id: string; problema: string | null }
interface Catalogo { idioma: string; plantillas: Plantilla[]; flows: Flow[]; agenda?: Agenda; publicacion?: Publicacion; formularios?: Record<string, Formulario> }

/** Copy text to the clipboard; the caller shows the result. */
const copiar = async (texto: string) => { try { await navigator.clipboard.writeText(texto); return true; } catch { return false; } };
const descargar = (nombre: string, contenido: unknown) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(contenido, null, 2)], { type: 'application/json' }));
  const enlace = Object.assign(document.createElement('a'), { href: url, download: `${nombre}.json` });
  enlace.click(); URL.revokeObjectURL(url);
};

/** A WhatsApp-like bubble: what the neighbour reads, with the buttons they can tap. */
function Burbuja({ texto, botones }: { texto: string; botones: string[] }) {
  return <div className="rounded-2xl bg-[#0b141a] p-3">
    <div className="max-w-[92%] rounded-lg rounded-tl-none bg-[#202c33] px-3 py-2 text-[13px] leading-snug text-[#e9edef] shadow">
      <p className="whitespace-pre-line">{texto}</p>
      <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#8696a0]">09:41 <CheckCheck className="h-3 w-3 text-[#53bdeb]" aria-hidden="true" /></p>
    </div>
    {botones.length > 0 && <div className="mt-1 grid max-w-[92%] gap-1">
      {botones.map((boton) => <span key={boton} className="rounded-lg bg-[#202c33] py-1.5 text-center text-[13px] font-medium text-[#53bdeb]">{boton}</span>)}
    </div>}
  </div>;
}

/** The agenda Flow: what the neighbour sees, how to publish it in Meta, and where its id goes. */
function AgendaDestacada({ flow, agenda, publicacion, alGuardar }: { flow: Flow; agenda: Agenda; publicacion: Publicacion; alGuardar: (a: Agenda, texto: string) => void }) {
  const [id, setId] = useState(agenda.flow_id);
  const [borrador, setBorrador] = useState(agenda.draft);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const publicar = async () => {
    setOcupado(true); setFallo(null);
    try {
      const r = await panel<{ agenda: Agenda }>('/api/v1/comunidades/whatsapp/flows/agenda/publicar', { method: 'POST', body: {} });
      setId(r.agenda.flow_id); alGuardar(r.agenda, 'Agenda publicada en Meta y activada: «reservar», «viene una visita» o «anotarme» ya abren el formulario en WhatsApp.');
    } catch (error) {
      const codigo = (error as { body?: { reason_code?: string } })?.body?.reason_code ?? '';
      setFallo(({ flow_sin_whatsapp: 'Esta organización todavía no tiene un número de WhatsApp conectado con su cuenta de Meta.',
        flow_sin_permiso_meta: 'Falta el permiso del servidor para administrar formularios en esa cuenta de Meta.',
        flow_meta_rechazo: 'Meta encontró algo para corregir en el formulario. Ya quedó registrado el detalle para ajustarlo.',
        flow_meta_error: 'Meta no respondió bien. Probá de nuevo en un momento: se retoma el mismo formulario, no se crea otro.' } as Record<string, string>)[codigo] ?? mensaje(error));
    } finally { setOcupado(false); }
  };
  const guardar = async (flowId: string) => {
    setOcupado(true); setFallo(null);
    try {
      const r = await panel<{ agenda: Agenda }>('/api/v1/comunidades/whatsapp/flows/agenda', { method: 'POST', body: { flow_id: flowId, draft: borrador } });
      setId(r.agenda.flow_id); alGuardar(r.agenda, r.agenda.enabled ? 'Agenda activada: «reservar», «viene una visita» o «anotarme» abren el formulario en WhatsApp.' : 'Agenda apagada: se sigue reservando por los pasos del chat.');
    } catch (error) {
      setFallo((error as { body?: { reason_code?: string } })?.body?.reason_code === 'flow_campo_invalido' ? 'El id de Meta son solo números (lo ves en WhatsApp Manager → Flows).' : mensaje(error));
    } finally { setOcupado(false); }
  };
  return <li className="overflow-hidden rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 via-card to-card shadow-sm md:col-span-2">
    <div className="grid gap-6 p-6 lg:grid-cols-[1fr_auto]">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white">Nuevo</span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${agenda.enabled ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'}`}>
            {agenda.enabled ? (agenda.draft ? 'Activa en modo borrador' : 'Activa') : 'Lista para publicar en Meta'}</span>
        </div>
        <h2 className="mt-3 text-xl font-bold">{flow.titulo}</h2>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">Un formulario nativo de WhatsApp de {flow.pantallas?.length ?? 4} pantallas. El vecino escribe «quiero reservar el SUM», toca «{flow.boton}» y elige todo sin salir del chat. La reserva, la inscripción o la visita quedan cargadas en el panel al instante.</p>
        <ul className="mt-3 flex flex-wrap gap-1.5">{(flow.pantallas ?? []).map((pantalla) => <li key={pantalla} className="rounded-full border border-border bg-background px-2.5 py-1 text-xs">{pantalla}</li>)}</ul>
        {!agenda.enabled && <div className="mt-5">
          <Button size="lg" disabled={ocupado || !publicacion.puede_publicar} onClick={() => void publicar()}
            className="h-12 bg-emerald-700 px-6 text-base font-bold text-white hover:bg-emerald-800">
            <Workflow className="mr-2 h-5 w-5" aria-hidden="true" />{ocupado ? 'Publicando en Meta…' : 'Publicar en Meta y activar'}</Button>
          {!publicacion.puede_publicar && publicacion.motivo && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">{publicacion.motivo}</p>}
          {agenda.problema && <p className="mt-2 text-sm text-destructive">Último intento: {agenda.problema}</p>}
        </div>}
        {agenda.enabled && <div className="mt-5 flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs text-muted-foreground">Flow en Meta: {agenda.flow_id}</span>
          <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => void guardar('')}>Apagar</Button></div>}
        <button type="button" className="min-h-9 sm:min-h-7 mt-3 text-xs text-muted-foreground underline" aria-expanded={manual} onClick={() => setManual(!manual)}>Hacerlo a mano</button>
        {manual && <div className="mt-2 flex flex-wrap items-end gap-2">
          <Button size="sm" variant="outline" onClick={() => descargar(flow.nombre, flow.flow_json)}><Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />Descargar el formulario</Button>
          <Campo etiqueta="Id del Flow en Meta" className="w-56"><Input inputMode="numeric" value={id} onChange={(e) => setId(e.target.value.replace(/\D/g, ''))} className="h-9 font-mono" /></Campo>
          <Button size="sm" variant="secondary" disabled={ocupado || id.length < 6} onClick={() => void guardar(id)}>Guardar id</Button>
          <label className="flex min-h-9 items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" className="h-6 w-6 shrink-0" checked={borrador} onChange={(e) => setBorrador(e.target.checked)} />En borrador</label>
        </div>}
        {fallo && <p role="alert" className="mt-2 text-sm text-destructive">{fallo}</p>}
        <p className="mt-3 text-xs text-muted-foreground">Mientras esté apagada, el vecino reserva igual con los pasos del chat. La disponibilidad se vuelve a controlar al recibir el formulario.</p>
      </div>
      <div className="rounded-2xl bg-[#0B1B3A] p-4 text-white"><AgendaFlowPreview /></div>
    </div>
  </li>;
}

/**
 * Every WhatsApp message the administration can send, as the neighbour will see it, with what to
 * submit to Meta. Ready before the number is connected.
 */
export default function MensajesWhatsapp() {
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [vista, setVista] = useState<'plantillas' | 'flows' | 'numeros' | 'avisos'>('plantillas');
  useEffect(() => { panel<Catalogo>('/api/v1/comunidades/whatsapp/catalogo').then(setCatalogo).catch((error) => setEstado(mensaje(error))); }, []);

  const avisar = async (texto: string, listo: string) => setEstado((await copiar(texto)) ? listo : 'No se pudo copiar. Probá de nuevo.');
  const [publicando, setPublicando] = useState<string | null>(null);
  // Payment, idea and vote are published like the agenda: one button, from the server.
  const publicar = async (flow: Flow, formulario: Formulario) => {
    if (!catalogo) return;
    setPublicando(flow.nombre); setEstado(null);
    try {
      const r = await panel<Record<string, { enabled: boolean; flow_id: string }>>(`/api/v1/comunidades/whatsapp/flows/${formulario.clave}/publicar`, { method: 'POST', body: {} });
      const hecho = r[formulario.clave];
      setCatalogo({ ...catalogo, formularios: { ...catalogo.formularios, [flow.nombre]: { ...formulario, enabled: hecho.enabled, flow_id: hecho.flow_id, problema: null } } });
      setEstado(`«${flow.titulo}» quedó publicado en Meta y activo en el chat.`);
    } catch (error) { setEstado(mensaje(error)); } finally { setPublicando(null); }
  };

  return <section aria-labelledby="mensajes-titulo" className="space-y-5">
    <header className="rounded-2xl border border-border bg-gradient-to-br from-emerald-500/10 via-card to-card p-6">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-emerald-500/15 p-2.5 text-emerald-800 dark:text-emerald-400"><MessageCircle className="h-6 w-6" aria-hidden="true" /></span>
        <div>
          <h1 id="mensajes-titulo" className="text-2xl font-semibold">Mensajes de WhatsApp</h1>
          <p className="mt-1 max-w-2xl text-sm text-foreground/80">Todo lo que la administración le manda al vecino, ya escrito y validado con las reglas de Meta.
            Cada botón lleva al vecino al paso justo de la conversación. Cuando conectes el número, se envían a revisión tal cual.</p>
        </div>
      </div>
      <div role="tablist" aria-label="Tipo de mensaje" className="mt-5 inline-flex max-w-full flex-wrap rounded-xl border border-border bg-background p-1">
        {([['plantillas', `Plantillas${catalogo ? ` (${catalogo.plantillas.length})` : ''}`], ['flows', `Formularios${catalogo ? ` (${catalogo.flows.length})` : ''}`], ['numeros', 'Números por comunidad'], ['avisos', 'Avisos automáticos']] as const).map(([clave, texto]) =>
          <button key={clave} role="tab" type="button" aria-selected={vista === clave} onClick={() => setVista(clave)}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${vista === clave ? 'bg-emerald-700 text-white shadow' : 'text-muted-foreground hover:text-foreground'}`}>{texto}</button>)}
      </div>
    </header>
    {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">{estado}</p>}
    {vista === 'numeros' ? <NumerosWhatsapp />
      : vista === 'avisos' ? <AvisosAutomaticos />
      : !catalogo ? <p className="text-sm text-muted-foreground">{estado ? '' : 'Cargando mensajes…'}</p>
      : vista === 'plantillas'
        ? <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{catalogo.plantillas.map((p) => <li key={p.nombre}
            className="flex flex-col rounded-2xl border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
            <span className={`self-start rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.problemas.length ? 'bg-destructive/15 text-destructive' : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'}`}>
              {p.problemas.length ? 'Revisar' : 'Lista para Meta'}</span>
            <h2 className="mt-2 font-semibold leading-snug">{p.titulo}</h2>
            <p className="text-xs text-muted-foreground">{p.momento}</p>
            <div className="mt-3 flex-1"><Burbuja texto={p.vista_previa} botones={p.botones} /></div>
            <p className="mt-3 font-mono text-[11px] text-muted-foreground">{p.nombre} · {p.categoria === 'UTILITY' ? 'Utilidad' : p.categoria} · {catalogo.idioma}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void avisar(p.cuerpo, `Copiaste el texto de «${p.titulo}».`)}><Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />Copiar texto</Button>
              <Button size="sm" variant="outline" onClick={() => void avisar(JSON.stringify(p.meta, null, 2), `Copiaste «${p.titulo}» para enviar a Meta.`)}>
                <FileJson className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />Copiar para Meta</Button>
            </div>
          </li>)}</ul>
        : <ul className="grid gap-4 md:grid-cols-2">{catalogo.flows.filter((f) => f.nombre === 'com_flow_agenda').map((f) =>
            <AgendaDestacada key={f.nombre} flow={f} agenda={catalogo.agenda ?? { enabled: false, flow_id: '', draft: false }}
              publicacion={catalogo.publicacion ?? { puede_publicar: false, motivo: null }}
              alGuardar={(agenda, texto) => { setCatalogo({ ...catalogo, agenda }); setEstado(texto); }} />)}
          {catalogo.flows.filter((f) => f.nombre !== 'com_flow_agenda').map((f) => <li key={f.nombre} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-sky-500/15 p-2 text-sky-800 dark:text-sky-400"><Workflow className="h-5 w-5" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1"><h2 className="font-semibold">{f.titulo}</h2>
                <p className="text-xs text-muted-foreground">Botón en el chat: «{f.boton}» · Flow JSON {f.version}</p></div>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${f.problemas.length ? 'bg-destructive/15 text-destructive' : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'}`}>
                {f.problemas.length ? 'Revisar' : 'Listo'}</span>
            </div>
            <ul className="mt-4 flex flex-wrap gap-1.5">{f.campos.map((campo) => <li key={campo} className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs">{campo}</li>)}</ul>
            {(() => {
              const formulario = catalogo.formularios?.[f.nombre];
              const puede = catalogo.publicacion?.puede_publicar === true;
              return <div className="mt-4 flex flex-wrap items-center gap-2">
                {formulario && (formulario.enabled
                  ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1.5 text-sm font-semibold text-emerald-800 dark:text-emerald-300"><CheckCheck className="h-4 w-4" aria-hidden="true" />Activo en el chat</span>
                  : <Button size="sm" disabled={!puede || publicando === f.nombre} onClick={() => void publicar(f, formulario)}>
                      {publicando === f.nombre ? 'Publicando…' : 'Publicar en Meta y activar'}</Button>)}
                <Button size="sm" variant="outline" onClick={() => descargar(f.nombre, f.flow_json)}><Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />Descargar el flow</Button>
                {formulario && !formulario.enabled && !puede && catalogo.publicacion?.motivo && <p className="basis-full text-xs text-muted-foreground">{catalogo.publicacion.motivo}</p>}
                {formulario?.problema && <p className="basis-full text-xs text-destructive">Meta lo rechazó: {formulario.problema}</p>}
              </div>;
            })()}
          </li>)}</ul>}
  </section>;
}
