import React, { useId, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Check, Loader2, MessageCircle, Plus, SlidersHorizontal, Undo2 } from 'lucide-react';

import { guardarAsistente, leerAsistente, probarAsistente, type AsistenteConfigurado, type OpcionDeVoz, type VozDelAsistente } from '@/api/asistente';
import { ViewState } from '@/components/app-shell/ViewState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SolapasPanel } from '@/components/ui/solapas-panel';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useTenant } from '@/context/TenantContext';
import { useAncho } from '@/hooks/useAncho';
import { useUser } from '@/hooks/useUser';
import { cn } from '@/lib/utils';
import { normalizeProfileTenantSlug, readExplicitTenantRequest } from '@/utils/profileTenantAuthority';
import { hasRequiredRole } from '@/utils/roles';

const PREGUNTAS = ['Tengo un problema, ¿qué hago?', '¿Qué necesito para empezar?', '¿Me puede atender una persona?'];
const MOTIVOS: Record<string, string> = {
  too_many_tries: 'Llegaste al máximo de pruebas por hora. Podés guardar igual y seguir probando más tarde.',
  model_unavailable: 'El asistente no pudo responder la prueba en este momento. Tus cambios siguen acá.',
};
const limpio = (voz: VozDelAsistente): VozDelAsistente => ({ name: voz.name?.trim() || null, tone: voz.tone || null, length: voz.length || null, notes: voz.notes?.trim() || null });
const iguales = (a: VozDelAsistente, b: VozDelAsistente) => JSON.stringify(limpio(a)) === JSON.stringify(limpio(b));

function Opciones({ titulo, opciones, valor, onChange, disabled, porDefecto }: { titulo: string; opciones: OpcionDeVoz[]; valor: string | null; onChange: (id: string | null) => void; disabled: boolean; porDefecto: string }) {
  const nombre = useId();
  const todas = [{ id: '', label: 'Automático', help: porDefecto }, ...opciones];
  return (
    <fieldset disabled={disabled} className="min-w-0" aria-describedby={`${nombre}-ayuda`}>
      <legend className="mb-2 text-sm font-semibold text-foreground">{titulo}</legend>
      <div className="flex flex-wrap gap-1.5">
        {todas.map(({ id, label }) => {
          const elegida = (valor ?? '') === id;
          return (
            <label key={id || 'auto'} className={cn('inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-[border-color,background-color,transform] duration-200 active:scale-[0.97] motion-reduce:transform-none has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary has-[:disabled]:cursor-default sm:min-h-10',
              elegida ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-card text-foreground hover:border-primary/50 hover:bg-primary/5')}>
              <input type="radio" name={nombre} value={id} checked={elegida} onChange={() => onChange(id || null)} className="sr-only" />
              {elegida ? <Check aria-hidden="true" className="h-4 w-4 text-primary" /> : null}{label}
            </label>
          );
        })}
      </div>
      <p id={`${nombre}-ayuda`} className="mt-1.5 text-xs text-muted-foreground">{todas.find((o) => o.id === (valor ?? ''))?.help}</p>
    </fieldset>
  );
}

type Burbuja = { id: number; pregunta: string; conCambios: boolean; voz: VozDelAsistente; respuesta?: string | null; motivo?: string; comparada?: string | null; comparando?: boolean };

/** Ask the assistant with what is on screen, before anybody outside sees it. */
function Prueba({ slug, datos, voz, hayCambios, className }: { slug: string; datos: AsistenteConfigurado; voz: VozDelAsistente; hayCambios: boolean; className?: string }) {
  const [pregunta, setPregunta] = useState('');
  const [ultima, setUltima] = useState<Burbuja | null>(null);
  const turno = useRef(0);
  const campo = useId();
  const nombre = voz.name?.trim() || 'Asistente';
  const ejemplo = datos.tones.find((t) => t.id === voz.tone)?.example;
  const esperando = Boolean(ultima && ultima.respuesta === undefined);

  const pedir = async (con: VozDelAsistente, texto: string) => {
    try { const r = await probarAsistente(slug, limpio(con), texto); return { respuesta: r.answer, motivo: r.reason_code ? MOTIVOS[r.reason_code] : undefined }; }
    catch { return { respuesta: null, motivo: MOTIVOS.model_unavailable }; }
  };
  const preguntar = async (texto: string) => {
    const limpia = texto.trim();
    if (!limpia || esperando || !datos.can_edit) return;
    const id = ++turno.current;
    setPregunta('');
    setUltima({ id, pregunta: limpia, conCambios: hayCambios, voz });
    const r = await pedir(voz, limpia);
    setUltima((u) => (u?.id === id ? { ...u, ...r } : u));
  };
  const comparar = async () => {
    if (!ultima || ultima.comparando) return;
    const { id } = ultima;
    setUltima({ ...ultima, comparando: true });
    const r = await pedir(datos.settings, ultima.pregunta);
    setUltima((u) => (u?.id === id ? { ...u, comparando: false, comparada: r.respuesta, motivo: r.motivo } : u));
  };

  const burbuja = 'max-w-[92%] whitespace-pre-line rounded-2xl rounded-bl-md border border-border/60 bg-card px-3.5 py-2.5 text-sm leading-relaxed text-foreground shadow-[var(--sombra-plana)]';
  return (
    <section aria-label="Probar el asistente" className={cn('flex min-h-[32rem] flex-col overflow-hidden rounded-2xl border border-border/70 bg-muted/40 lg:min-h-0', className)}>
      <header className="flex items-center gap-3 border-b border-border/70 bg-card/80 px-4 py-3 backdrop-blur">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-base font-semibold text-primary-foreground">{nombre.charAt(0).toUpperCase()}</span>
        <div className="min-w-0"><p className="truncate text-sm font-semibold text-foreground">{nombre}</p><p className="truncate text-xs text-muted-foreground">{datos.organization}</p></div>
        <span className="ml-auto shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">Prueba privada</span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4" role="log" aria-live="polite" aria-label="Conversación de prueba">
        {ultima ? <>
          <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-sm text-primary-foreground">{ultima.pregunta}</p>
          {ultima.respuesta === undefined ? <p className={cn(burbuja, 'inline-flex w-fit items-center gap-2 text-muted-foreground')}><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />{nombre} está respondiendo…</p> : null}
          {ultima.respuesta ? <div>{ultima.conCambios ? <p className="mb-1 text-xs font-semibold text-primary">Con tus cambios</p> : null}<p className={burbuja}>{ultima.respuesta}</p></div> : null}
          {ultima.comparada ? <div><p className="mb-1 text-xs font-semibold text-muted-foreground">Como está guardado</p><p className={burbuja}>{ultima.comparada}</p></div> : null}
          {ultima.motivo ? <p className="text-sm text-muted-foreground">{ultima.motivo}</p> : null}
          {ultima.respuesta && ultima.conCambios && ultima.comparada === undefined ? (
            <Button type="button" variant="outline" size="sm" className="min-h-11 w-fit sm:min-h-9" onClick={comparar} disabled={ultima.comparando}>{ultima.comparando ? 'Comparando…' : 'Comparar con lo guardado'}</Button>
          ) : null}
        </> : <>
          <p className={burbuja}>{voz.name?.trim() ? <>¡Hola! Soy <strong>{voz.name.trim()}</strong>, el asistente virtual de {datos.organization}.</> : `¡Hola! Soy el asistente virtual de ${datos.organization}.`}</p>
          {ejemplo ? <div><p className="mb-1 text-xs font-semibold text-muted-foreground">Ejemplo de este tono</p><p key={voz.tone} className={cn(burbuja, 'animate-in fade-in-0 slide-in-from-bottom-1 duration-200 motion-reduce:animate-none')}>{ejemplo}</p></div> : null}
          <p className="text-sm text-muted-foreground">{datos.can_edit ? 'Preguntale algo y mirá cómo contesta con lo que elegiste, antes de guardar.' : 'Así se presenta el asistente. Solo un administrador puede cambiarlo.'}</p>
        </>}
      </div>
      {datos.can_edit ? (
        <form className="border-t border-border/70 bg-card/80 p-3 backdrop-blur" onSubmit={(e) => { e.preventDefault(); void preguntar(pregunta); }}>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {PREGUNTAS.map((p) => <button key={p} type="button" disabled={esperando} onClick={() => void preguntar(p)} className="min-h-11 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-primary/5 disabled:opacity-60 sm:min-h-9">{p}</button>)}
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor={campo} className="sr-only">Pregunta de prueba</Label>
            <Input id={campo} value={pregunta} maxLength={datos.limits.question} onChange={(e) => setPregunta(e.target.value)} placeholder="Escribí una pregunta" autoComplete="off" data-atajo="/" data-atajo-nombre="Probar el asistente" aria-keyshortcuts="/" className="h-11" />
            <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={esperando || !pregunta.trim()} aria-label="Enviar la pregunta"><ArrowUp aria-hidden="true" className="h-5 w-5" /></Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">No le llega a nadie ni se guarda. Muestra el estilo: los datos de tu organización se usan en el chat real.</p>
        </form>
      ) : null}
    </section>
  );
}

function Editor({ slug, datos }: { slug: string; datos: AsistenteConfigurado }) {
  const cliente = useQueryClient();
  const [voz, setVoz] = useState<VozDelAsistente>(datos.settings);
  const [anterior, setAnterior] = useState<VozDelAsistente | null>(null);
  const [aviso, setAviso] = useState('');
  const ids = useId();
  const hayCambios = !iguales(voz, datos.settings);
  const notas = voz.notes ?? '';
  const cambiar = (parte: Partial<VozDelAsistente>) => { setAviso(''); setVoz((v) => ({ ...v, ...parte })); };

  const ancho = useAncho();
  const [parte, setParte] = useState('elegir');
  const visible = (id: string) => (ancho || parte === id ? '' : 'hidden');

  const clave = ['asistente-voz', slug];
  const guardar = useMutation({
    mutationFn: ({ nueva }: { nueva: VozDelAsistente; deshace?: boolean }) => guardarAsistente(slug, nueva),
    onMutate: ({ nueva }) => { // shown at once; if it cannot be saved, everything returns to how it was
      const previo = cliente.getQueryData<AsistenteConfigurado>(clave);
      if (previo) cliente.setQueryData(clave, { ...previo, settings: nueva });
      return { previo };
    },
    onSuccess: (guardado, { deshace }, contexto) => {
      cliente.setQueryData(clave, guardado);
      setVoz(guardado.settings);
      setAnterior(deshace ? null : contexto?.previo?.settings ?? null);
      setAviso(deshace ? 'Volvió a como estaba.' : 'Guardado. Ya responde así.');
    },
    onError: (_error, _datos, contexto) => {
      if (contexto?.previo) cliente.setQueryData(clave, contexto.previo);
      setAviso('No se pudo guardar. Lo que escribiste sigue acá: probá de nuevo.');
    },
  });

  return (<>
    {ancho ? null : <SolapasPanel nombre="Tu asistente" panelId={`${ids}-partes`} activa={parte} onCambiar={setParte} solapas={[{ id: 'elegir', label: 'Elegir', icon: SlidersHorizontal }, { id: 'probar', label: 'Probar', icon: MessageCircle }]} className="[&>button]:flex-1 [&>button]:justify-center" />}
    <div id={`${ids}-partes`} role={ancho ? undefined : 'tabpanel'} aria-label={ancho ? undefined : parte === 'elegir' ? 'Elegir' : 'Probar'} className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,1fr)]">
      <form className={cn('flex min-h-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-[var(--sombra-plana)]', visible('elegir'))} onSubmit={(e) => { e.preventDefault(); if (hayCambios) guardar.mutate({ nueva: limpio(voz) }); }}>
        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4 sm:px-5">
          {datos.fixed_answers ? <p className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-foreground">Tu asistente responde con los textos que revisó tu equipo, tal como están escritos. El tono, el largo y las indicaciones no los cambian.</p> : null}
          <div>
            <Label htmlFor={`${ids}-nombre`} className="text-sm font-semibold">Nombre</Label>
            <Input id={`${ids}-nombre`} className="mt-1.5 h-11 max-w-sm" value={voz.name ?? ''} maxLength={datos.limits.name} disabled={!datos.can_edit || datos.name_fixed} placeholder="Por ejemplo: Lumi" autoComplete="off" aria-describedby={`${ids}-nombre-ayuda`} onChange={(e) => cambiar({ name: e.target.value })} />
            <p id={`${ids}-nombre-ayuda`} className="mt-1 text-xs text-muted-foreground">{datos.name_fixed ? 'El nombre está definido en la instalación de tu organización.' : 'Con este nombre se presenta. Vacío, habla en nombre de tu organización.'}</p>
          </div>
          <Opciones titulo="Tono" opciones={datos.tones} valor={voz.tone} onChange={(tone) => cambiar({ tone })} disabled={!datos.can_edit} porDefecto="Como viene respondiendo." />
          <Opciones titulo="Largo de las respuestas" opciones={datos.lengths} valor={voz.length} onChange={(length) => cambiar({ length })} disabled={!datos.can_edit} porDefecto="Según la pregunta." />
          <div>
            <div className="flex items-baseline justify-between gap-2"><Label htmlFor={`${ids}-notas`} className="text-sm font-semibold">Indicaciones propias</Label><span className="text-xs tabular-nums text-muted-foreground">{notas.length} de {datos.limits.notes}</span></div>
            <Textarea id={`${ids}-notas`} className="mt-2 min-h-24" value={notas} maxLength={datos.limits.notes} disabled={!datos.can_edit} placeholder="Una por renglón: cómo saludar, qué ofrecer primero, qué palabras usar." aria-describedby={`${ids}-notas-ayuda`} onChange={(e) => cambiar({ notes: e.target.value })} />
            <p id={`${ids}-notas-ayuda`} className="mt-1 text-xs text-muted-foreground">No escribas claves ni datos de personas. Los precios, horarios y requisitos se cargan en su propia sección.</p>
            {datos.can_edit ? <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Ideas para sumar">
              {datos.note_ideas.filter((idea) => !notas.includes(idea)).map((idea) => <li key={idea}><button type="button" onClick={() => cambiar({ notes: notas.trim() ? `${notas.trimEnd()}\n${idea}` : idea })} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-dashed border-border px-3 text-left text-xs text-foreground transition-colors hover:border-primary/60 hover:bg-primary/5 sm:min-h-9"><Plus aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-primary" />{idea}</button></li>)}
            </ul> : null}
          </div>
        </div>
        {datos.can_edit ? (
          <div className="flex min-h-16 flex-wrap items-center gap-2 border-t border-border/70 bg-card/90 px-4 py-2 backdrop-blur sm:px-5">
            <p role="status" className="min-w-0 flex-1 text-sm text-muted-foreground">{aviso || (hayCambios ? 'Tenés cambios sin guardar.' : 'Todo guardado.')}</p>
            {anterior && !hayCambios ? <Button type="button" variant="ghost" className="min-h-11 gap-2" disabled={guardar.isPending} onClick={() => guardar.mutate({ nueva: anterior, deshace: true })}><Undo2 aria-hidden="true" className="h-4 w-4" />Deshacer</Button> : null}
            {hayCambios ? <Button type="button" variant="ghost" className="min-h-11" disabled={guardar.isPending} onClick={() => { setVoz(datos.settings); setAviso(''); }}>Descartar</Button> : null}
            <Button type="submit" className="min-h-11" disabled={!hayCambios || guardar.isPending}>{guardar.isPending ? 'Guardando…' : 'Guardar'}</Button>
          </div>
        ) : null}
      </form>
      <Prueba slug={slug} datos={datos} voz={voz} hayCambios={hayCambios} className={visible('probar')} />
    </div>
  </>);
}

function Asistente({ slug }: { slug: string }) {
  const { data, isError, refetch } = useQuery({ queryKey: ['asistente-voz', slug], queryFn: () => leerAsistente(slug), retry: false, staleTime: 60_000, refetchOnWindowFocus: false });
  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-4 py-4 lg:h-[calc(100dvh-7rem)] lg:min-h-[38rem]">
      <header><h1 className="text-2xl font-semibold tracking-tight">Tu asistente</h1><p className="mt-1 text-sm text-muted-foreground">Elegí cómo responde en la web y en WhatsApp. Los menús y las plantillas no cambian.</p></header>
      {data ? <Editor slug={slug} datos={data} /> : isError
        ? <ViewState announce status="error" title="No pudimos traer la configuración" description="No se cambió nada." action={<Button onClick={() => void refetch()}>Volver a intentar</Button>} />
        : <div role="status" aria-label="Cargando la configuración" className="grid gap-4 lg:flex-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,1fr)]"><Skeleton className="min-h-96 rounded-2xl" /><Skeleton className="min-h-96 rounded-2xl" /></div>}
    </section>
  );
}

/** The organization comes from the verified session; only the platform may name another one. */
export function AsistentePage() {
  const [params] = useSearchParams();
  const { currentSlug } = useTenant();
  const { user, loading, hasVerifiedSession, organizationProfileVerified } = useUser();
  const pedido = readExplicitTenantRequest(params);
  const propio = normalizeProfileTenantSlug(user?.tenant_slug || user?.tenantSlug || user?.tenant?.slug || user?.tenant?.tenant_slug);
  const esPlataforma = hasRequiredRole(user?.rol || user?.role, ['superadmin']);
  const slug = pedido.present ? (pedido.valid ? pedido.slug : null) : esPlataforma ? normalizeProfileTenantSlug(currentSlug) || propio : propio;
  if (loading || !hasVerifiedSession || !organizationProfileVerified || !user?.id) return null;
  if (!pedido.valid || (!esPlataforma && slug !== propio)) return <Navigate to="/403" replace state={{ reason: 'tenant', from: '/admin/asistente' }} />;
  if (!slug) return <ViewState status="empty" title="Elegí una organización desde el directorio" />;
  return <Asistente key={slug} slug={slug} />;
}
