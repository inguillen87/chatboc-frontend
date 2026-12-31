import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Camera, HardHat, ImageIcon, Loader2, Megaphone, Plus, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { dinero } from './ComunidadExpensas';
import { mensaje, panel } from './comunidadesApi';
import ComparadorPresupuestos from '@/pages/vecino/ComparadorPresupuestos';
import type { Presupuesto } from '@/pages/vecino/ComparadorPresupuestos';

export interface Obra {
  id: number; titulo: string; descripcion: string | null; estado: string; estado_texto: string; avance: number;
  presupuesto: string | null; proveedor: string | null; votacion_id: number | null; decidida_en: string | null;
  inicio: string | null; fin_estimado: string | null; terminada_en: string | null;
  fotos: { n: number; momento: string; momento_texto: string; fecha: string }[];
  novedades: { fecha: string; texto: string; avance: number }[];
  presupuestos?: Presupuesto[];
}

export const COLOR_ESTADO: Record<string, string> = {
  // Dark enough for the white letters of the label on top (4.5:1 and above).
  planificada: 'bg-sky-700', en_curso: 'bg-amber-700', terminada: 'bg-emerald-700', suspendida: 'bg-slate-500',
};
const ERRORES: Record<string, string> = {
  obra_titulo_invalido: 'Poné un título corto para la obra.',
  obra_presupuesto_invalido: 'El presupuesto tiene que ser un número mayor a cero.',
  obra_fin_invalida: 'La fecha de fin no puede ser anterior al inicio.',
  obra_novedad_invalida: 'Contá en una frase qué pasó (hasta 500 letras).',
  obra_foto_invalida: 'Subí una foto JPG, PNG o WEBP de hasta 8 MB.',
  obra_fotos_completas: 'Esta obra ya tiene 12 fotos.',
  obra_novedades_completas: 'Esta obra ya tiene 40 novedades.',
  presupuesto_campo_invalido: 'Revisá el proveedor y el importe (mayor a cero).',
  presupuesto_demasiados: 'Se comparan hasta 3 presupuestos por obra.',
  presupuesto_repetido: 'Ese proveedor ya está cargado en esta obra.',
  presupuesto_faltan: 'Cargá al menos 2 presupuestos para abrir la votación.',
  presupuesto_ya_elegido: 'Esta obra ya tiene un presupuesto elegido o una votación abierta.',
  presupuesto_en_votacion: 'Hay una votación abierta entre estos presupuestos: ya no se pueden quitar.',
  presupuesto_obra_en_marcha: 'Los presupuestos se cargan mientras la obra está planificada.',
  comprobante_no_disponible: 'No pudimos guardar la foto. Probá de nuevo en un momento.',
};
const error = (e: unknown) => ERRORES[(e as { body?: { reason_code?: string } })?.body?.reason_code ?? ''] ?? mensaje(e);
const dia = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '');

/** Opens a private photo: the tab opens first, because a browser blocks one opened after waiting. */
export async function abrirFoto(pedir: () => Promise<{ url: string }>) {
  const ventana = window.open('', '_blank');
  if (ventana) ventana.opener = null;
  try {
    const { url } = await pedir();
    if (ventana) ventana.location.href = url; else window.location.assign(url);
  } catch { ventana?.close(); }
}

function TarjetaObra({ obra, base, moneda, alCambiar }: { obra: Obra; base: string; moneda: string; alCambiar: (texto: string) => void }) {
  const id = useId();
  const foto = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [avance, setAvance] = useState(obra.avance);
  const [avisar, setAvisar] = useState(true);
  const [momento, setMomento] = useState(obra.avance === 0 ? 'antes' : obra.avance === 100 ? 'despues' : 'durante');
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState<null | { proveedor: string; importe: string; plazo: string; garantia: string; detalle: string }>(null);
  useEffect(() => setAvance(obra.avance), [obra.avance]);
  const presupuestos = obra.presupuestos ?? [];
  const elegido = presupuestos.some((p) => p.elegido);
  const editable = obra.estado === 'planificada' && !elegido;
  const presupuestar = async (path: string, body: unknown, listo: string) => {
    setOcupado(true); setFallo(null);
    try { await panel(`${base}/obras/${obra.id}/presupuestos${path}`, { method: 'POST', body }); setNuevo(null); alCambiar(listo); }
    catch (e) { setFallo(error(e)); } finally { setOcupado(false); }
  };

  const contar = async (event: React.FormEvent) => {
    event.preventDefault(); setOcupado(true); setFallo(null);
    try {
      await panel(`${base}/obras/${obra.id}/novedades`, { method: 'POST', body: { texto, avance, avisar } });
      setTexto(''); alCambiar(avance === 100 ? '¡Obra terminada! Los vecinos ya la ven en su portal.' : 'Novedad publicada en el portal de los vecinos.');
    } catch (e) { setFallo(error(e)); } finally { setOcupado(false); }
  };
  const subir = async (file: File | undefined) => {
    if (!file) return;
    setOcupado(true); setFallo(null);
    try {
      const datos = new FormData(); datos.append('archivo', file); datos.append('momento', momento);
      await panel(`${base}/obras/${obra.id}/fotos`, { method: 'POST', body: datos });
      alCambiar('Foto agregada a la obra.');
    } catch (e) { setFallo(error(e)); } finally { setOcupado(false); if (foto.current) foto.current.value = ''; }
  };

  return <li className="rounded-2xl border border-border bg-card p-4 shadow-sm">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-semibold">{obra.titulo}</p>
        <p className="text-xs text-muted-foreground">
          {[obra.proveedor, obra.presupuesto ? `Presupuesto ${dinero(obra.presupuesto, moneda)}` : null,
            obra.fin_estimado && obra.estado !== 'terminada' ? `Fin estimado ${dia(obra.fin_estimado)}` : null,
            obra.terminada_en ? `Terminada el ${dia(obra.terminada_en)}` : null].filter(Boolean).join(' · ')}</p>
        {obra.decidida_en && <p className="mt-1 text-xs text-muted-foreground">Decidida en la votación «{obra.decidida_en}»</p>}
      </div>
      <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold text-white ${COLOR_ESTADO[obra.estado] ?? 'bg-slate-500'}`}>{obra.estado_texto}</span>
    </div>
    <div className="mt-3 flex items-center gap-3">
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={obra.avance} aria-valuemin={0} aria-valuemax={100} aria-label={`Avance de ${obra.titulo}`}>
        <div className={`h-full rounded-full ${COLOR_ESTADO[obra.estado] ?? 'bg-slate-500'} transition-all`} style={{ width: `${obra.avance}%` }} /></div>
      <span className="w-12 text-right text-sm font-bold tabular-nums">{obra.avance} %</span>
    </div>
    <ComparadorPresupuestos presupuestos={presupuestos} moneda={moneda} acciones={editable ? (p) => <div className="mt-2 flex gap-3 text-xs">
      <button type="button" disabled={ocupado} className="font-bold text-emerald-700 underline dark:text-emerald-300"
        onClick={() => void presupuestar(`/${p.id}/elegir`, {}, `Elegiste a ${p.proveedor}: ya figura como proveedor de la obra.`)}>Elegir este</button>
      {!obra.votacion_id && <button type="button" disabled={ocupado} className="text-muted-foreground underline"
        onClick={() => void presupuestar(`/${p.id}/quitar`, {}, 'Presupuesto quitado.')}>Quitar</button>}
    </div> : undefined} />
    {editable && <div className="mt-3 flex flex-wrap gap-2">
      {presupuestos.length < 3 && !obra.votacion_id && !nuevo && <Button type="button" variant="secondary" size="sm" className="gap-1.5"
        onClick={() => setNuevo({ proveedor: '', importe: '', plazo: '', garantia: '', detalle: '' })}><Plus className="h-4 w-4" aria-hidden="true" />Cargar presupuesto</Button>}
      {presupuestos.length >= 2 && !obra.votacion_id && <Button type="button" size="sm" disabled={ocupado} className="gap-1.5 bg-pink-600 text-white hover:bg-pink-700"
        onClick={() => void presupuestar('/votar', {}, 'Votación abierta entre los proveedores: los vecinos ya pueden votar.')}><Scale className="h-4 w-4" aria-hidden="true" />Que voten los vecinos</Button>}
    </div>}
    {nuevo && <form className="mt-3 grid gap-2 rounded-xl bg-muted/50 p-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault();
      void presupuestar('', { proveedor: nuevo.proveedor, importe: nuevo.importe, plazo_dias: nuevo.plazo ? Number(nuevo.plazo) : undefined,
        garantia_meses: nuevo.garantia ? Number(nuevo.garantia) : undefined, detalle: nuevo.detalle || undefined }, 'Presupuesto cargado: los vecinos ven la comparación en su portal.'); }}>
      <Input aria-label="Proveedor" required maxLength={120} placeholder="Proveedor" value={nuevo.proveedor} onChange={(e) => setNuevo({ ...nuevo, proveedor: e.target.value })} />
      <Input aria-label="Importe" required inputMode="decimal" placeholder="Importe" value={nuevo.importe} onChange={(e) => setNuevo({ ...nuevo, importe: e.target.value })} />
      <Input aria-label="Plazo en días" type="number" min={1} placeholder="Plazo en días (opcional)" value={nuevo.plazo} onChange={(e) => setNuevo({ ...nuevo, plazo: e.target.value })} />
      <Input aria-label="Garantía en meses" type="number" min={1} placeholder="Garantía en meses (opcional)" value={nuevo.garantia} onChange={(e) => setNuevo({ ...nuevo, garantia: e.target.value })} />
      <Input aria-label="Qué incluye" maxLength={300} placeholder="Qué incluye (opcional)" className="sm:col-span-2" value={nuevo.detalle} onChange={(e) => setNuevo({ ...nuevo, detalle: e.target.value })} />
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" size="sm" disabled={ocupado}>Guardar presupuesto</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setNuevo(null)}>Cancelar</Button></div>
    </form>}
    {obra.fotos.length > 0 && <ul className="mt-3 flex flex-wrap gap-2" aria-label="Fotos">{obra.fotos.map((f) =>
      <li key={f.n}><button type="button" onClick={() => void abrirFoto(() => panel(`${base}/obras/${obra.id}/fotos/${f.n}`))}
        className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-800 dark:text-violet-300">
        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />{f.momento_texto} · {dia(f.fecha)}</button></li>)}</ul>}
    {obra.novedades.length > 0 && <ol className="mt-3 space-y-1 border-l-2 border-amber-400 pl-3 text-sm">{obra.novedades.slice(0, 3).map((n, i) =>
      <li key={i}><span className="text-xs text-muted-foreground">{dia(n.fecha)} · {n.avance} %</span><span className="block">{n.texto}</span></li>)}</ol>}
    {obra.estado !== 'terminada' && <form className="mt-4 grid gap-2" onSubmit={contar}>
      <Label htmlFor={`${id}-texto`}>Contá una novedad</Label>
      <Input id={`${id}-texto`} required maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej.: Terminaron de lijar; mañana empieza la pintura." />
      <div className="flex items-center gap-3">
        <Label htmlFor={`${id}-avance`} className="shrink-0">Avance</Label>
        <input id={`${id}-avance`} type="range" min={0} max={100} step={5} value={avance} onChange={(e) => setAvance(Number(e.target.value))} className="flex-1 accent-amber-500" />
        <span className="w-12 text-right text-sm font-bold tabular-nums">{avance} %</span>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 shrink-0 accent-amber-500" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} />
        Publicarla también como aviso (la ven en el chat y en el portal)</label>
      <Button type="submit" disabled={ocupado} className="gap-2 bg-amber-700 text-white hover:bg-amber-800">
        <Megaphone className="h-4 w-4" aria-hidden="true" />{avance === 100 ? 'Publicar y dar por terminada' : 'Publicar novedad'}</Button>
    </form>}
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <select aria-label="Momento de la foto" value={momento} onChange={(e) => setMomento(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
        <option value="antes">Antes</option><option value="durante">Durante</option><option value="despues">Después</option></select>
      <input ref={foto} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden"
        aria-label={`Foto de ${obra.titulo}`} onChange={(e) => void subir(e.target.files?.[0])} />
      <Button type="button" variant="secondary" disabled={ocupado || obra.fotos.length >= 12} onClick={() => foto.current?.click()} className="gap-2">
        {ocupado ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}Sacar o subir foto</Button>
    </div>
    {fallo && <p role="alert" className="mt-2 text-sm text-destructive">{fallo}</p>}
  </li>;
}

/** Works of the community: what was decided, how far along it is, and photos from start to finish. */
export default function ObrasComunidad({ comunidadId, moneda = 'ARS', votaciones = [] }: {
  comunidadId: number; moneda?: string; votaciones?: { id: number; pregunta: string }[];
}) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}`;
  const [obras, setObras] = useState<Obra[] | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [nueva, setNueva] = useState<null | { titulo: string; descripcion: string; presupuesto: string; proveedor: string; votacion_id: string; fin_estimado: string }>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try { setObras((await panel<{ obras: Obra[] }>(`${base}/obras`)).obras); } catch (e) { setObras([]); setEstado(mensaje(e)); }
  }, [base]);
  useEffect(() => { setObras(null); void cargar(); }, [cargar]);
  const cambio = (texto: string) => { setEstado(texto); void cargar(); };

  const crear = async (event: React.FormEvent) => {
    event.preventDefault(); if (!nueva) return; setOcupado(true); setEstado(null);
    try {
      await panel(`${base}/obras`, { method: 'POST', body: { titulo: nueva.titulo, descripcion: nueva.descripcion || undefined,
        presupuesto: nueva.presupuesto || undefined, proveedor: nueva.proveedor || undefined, fin_estimado: nueva.fin_estimado || undefined,
        votacion_id: nueva.votacion_id ? Number(nueva.votacion_id) : undefined } });
      setNueva(null); cambio('Obra cargada. Contá cada avance y sumá fotos: los vecinos lo ven en su portal.');
    } catch (e) { setEstado(error(e)); } finally { setOcupado(false); }
  };

  const enCurso = (obras ?? []).filter((o) => o.estado === 'en_curso').length;
  return <section aria-labelledby={`${id}-t`} className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 id={`${id}-t`} className="flex items-center gap-2 font-semibold">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-700 text-white"><HardHat className="h-5 w-5" aria-hidden="true" /></span>
        Obras{enCurso ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-800 dark:text-amber-300">{enCurso} en curso</span> : null}</h3>
      {!nueva && <Button type="button" onClick={() => setNueva({ titulo: '', descripcion: '', presupuesto: '', proveedor: '', votacion_id: '', fin_estimado: '' })} className="gap-2">
        <Plus className="h-4 w-4" aria-hidden="true" />Nueva obra</Button>}
    </div>
    {estado && <p role="status" className="mt-3 rounded-md bg-muted p-3 text-sm">{estado}</p>}
    {nueva && <form onSubmit={crear} className="mt-4 grid gap-3 rounded-2xl bg-muted/50 p-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><Label htmlFor={`${id}-titulo`}>¿Qué obra es?</Label>
        <Input id={`${id}-titulo`} required maxLength={200} value={nueva.titulo} placeholder="Pintura del hall" onChange={(e) => setNueva({ ...nueva, titulo: e.target.value })} /></div>
      <div className="sm:col-span-2"><Label htmlFor={`${id}-desc`}>Detalle (opcional)</Label>
        <Textarea id={`${id}-desc`} rows={2} maxLength={2000} value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} /></div>
      <div><Label htmlFor={`${id}-pres`}>Presupuesto</Label>
        <Input id={`${id}-pres`} inputMode="decimal" value={nueva.presupuesto} placeholder="850000" onChange={(e) => setNueva({ ...nueva, presupuesto: e.target.value })} /></div>
      <div><Label htmlFor={`${id}-prov`}>Quién la hace</Label>
        <Input id={`${id}-prov`} maxLength={200} value={nueva.proveedor} onChange={(e) => setNueva({ ...nueva, proveedor: e.target.value })} /></div>
      <div><Label htmlFor={`${id}-vot`}>¿Se votó?</Label>
        <select id={`${id}-vot`} value={nueva.votacion_id} onChange={(e) => setNueva({ ...nueva, votacion_id: e.target.value })} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
          <option value="">No / no corresponde</option>{votaciones.map((v) => <option key={v.id} value={v.id}>{v.pregunta}</option>)}</select></div>
      <div><Label htmlFor={`${id}-fin`}>Fin estimado</Label>
        <Input id={`${id}-fin`} type="date" value={nueva.fin_estimado} onChange={(e) => setNueva({ ...nueva, fin_estimado: e.target.value })} /></div>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={ocupado}>Cargar obra</Button>
        <Button type="button" variant="ghost" onClick={() => setNueva(null)}>Cancelar</Button></div>
    </form>}
    {obras === null ? <p className="mt-4 text-sm text-muted-foreground">Cargando…</p>
      : !obras.length ? <p className="mt-4 text-sm text-muted-foreground">Todavía no hay obras. Cargá la primera y contá cada avance con fotos: es lo que más confianza genera.</p>
        : <ul className="mt-4 grid gap-4 lg:grid-cols-2">{obras.map((o) => <TarjetaObra key={o.id} obra={o} base={base} moneda={moneda} alCambiar={cambio} />)}</ul>}
  </section>;
}
