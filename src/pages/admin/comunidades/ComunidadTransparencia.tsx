import React, { useCallback, useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensaje, panel } from './comunidadesApi';
import { dinero } from './ComunidadExpensas';
import { ExternalLink, ReceiptText, Share2 } from 'lucide-react';
import RendicionCuentas from './RendicionCuentas';

interface Sancion { id: number; unidad: string | null; tipo: string; motivo: string; fecha: string; importe: string | null; estado: string; liquidada?: boolean }
const selectClass = 'mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

/** The council's link and the record of warnings and fines. */
export default function ComunidadTransparencia({ comunidadId, unidades, moneda, organizacion = null }: { comunidadId: number; unidades: string[]; moneda: string; organizacion?: string | null }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}`;
  const [sanciones, setSanciones] = useState<Sancion[] | null>(null);
  const [activo, setActivo] = useState(false);
  const [enlace, setEnlace] = useState<string | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [nueva, setNueva] = useState({ unidad: '', tipo: 'apercibimiento', motivo: '', importe: '' });

  const cargar = useCallback(async () => {
    try { const data = await panel<{ sanciones: Sancion[]; enlace_consejo_activo: boolean }>(`${base}/transparencia`); setSanciones(data.sanciones); setActivo(data.enlace_consejo_activo); }
    catch (error) { setEstado(mensaje(error)); setSanciones([]); }
  }, [base]);
  useEffect(() => { setSanciones(null); setEnlace(null); setEstado(null); void cargar(); }, [cargar]);

  const operar = async <T,>(path: string, body: unknown, listo: string, despues?: (data: T) => void) => {
    setOcupado(true); setEstado(null);
    try { const data = await panel<T>(path, { method: 'POST', body }); despues?.(data); await cargar(); setEstado(listo); }
    catch (error) { setEstado(MENSAJES[(error as { body?: { reason_code?: string } })?.body?.reason_code ?? ''] ?? mensaje(error)); } finally { setOcupado(false); }
  };

  return <div className="grid gap-4 lg:grid-cols-2">
    {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm lg:col-span-2">{estado}</p>}

    <CuentasClaras base={base} />
    <RendicionCuentas comunidadId={comunidadId} organizacion={organizacion} />

    <section aria-labelledby={`${id}-consejo`} className="rounded-xl border border-border bg-card p-5">
      <h3 id={`${id}-consejo`} className="font-semibold">Vista del consejo de propietarios</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Un enlace de solo lectura para que el consejo revise cobranza, gastos con sus comprobantes, reclamos y votaciones sin pedirte nada.
        No muestra nombres, teléfonos ni la deuda de cada unidad.</p>
      {enlace ? <div className="mt-3">
        <Label htmlFor={`${id}-enlace`}>Copialo ahora: no se vuelve a mostrar</Label>
        <div className="mt-1 flex gap-2"><Input id={`${id}-enlace`} readOnly value={enlace} onFocus={(event) => event.target.select()} />
          <Button type="button" variant="secondary" onClick={() => { void navigator.clipboard?.writeText(enlace).then(() => setEstado('Enlace copiado.')).catch(() => undefined); }}>Copiar</Button></div>
      </div> : <p className="mt-3 text-sm">{activo ? 'Hay un enlace activo.' : 'Todavía no hay un enlace.'}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={ocupado} onClick={() => void operar<{ token: string }>(`${base}/consejo/enlace`, {}, activo ? 'Enlace nuevo creado. El anterior dejó de funcionar.' : 'Enlace creado.',
          (data) => setEnlace(`${window.location.origin}/consejo/${data.token}`))}>{activo ? 'Crear un enlace nuevo' : 'Crear enlace'}</Button>
        {activo && <Button variant="secondary" disabled={ocupado} onClick={() => void operar(`${base}/consejo/enlace/revocar`, {}, 'El enlace dejó de funcionar.', () => setEnlace(null))}>Desactivar</Button>}
      </div>
    </section>

    <section aria-labelledby={`${id}-sanciones`} className="rounded-xl border border-border bg-card p-5">
      <h3 id={`${id}-sanciones`} className="font-semibold">Apercibimientos y multas</h3>
      <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault();
        void operar(`${base}/sanciones`, { unidad: nueva.unidad, tipo: nueva.tipo, motivo: nueva.motivo, ...(nueva.tipo === 'multa' ? { importe: nueva.importe } : {}) },
          'Quedó registrado con fecha de hoy.', () => setNueva({ unidad: '', tipo: nueva.tipo, motivo: '', importe: '' }));
      }}>
        <div><Label htmlFor={`${id}-unidad`}>Unidad</Label>
          <select id={`${id}-unidad`} required className={selectClass} value={nueva.unidad} onChange={(event) => setNueva({ ...nueva, unidad: event.target.value })}>
            <option value="">Elegí</option>{unidades.map((codigo) => <option key={codigo}>{codigo}</option>)}</select></div>
        <div><Label htmlFor={`${id}-tipo`}>Tipo</Label>
          <select id={`${id}-tipo`} className={selectClass} value={nueva.tipo} onChange={(event) => setNueva({ ...nueva, tipo: event.target.value })}>
            <option value="apercibimiento">Apercibimiento</option><option value="multa">Multa</option></select></div>
        <div className="sm:col-span-2"><Label htmlFor={`${id}-motivo`}>Motivo</Label>
          <Input id={`${id}-motivo`} required maxLength={300} value={nueva.motivo} placeholder="Ruidos molestos después de las 23" onChange={(event) => setNueva({ ...nueva, motivo: event.target.value })} /></div>
        {nueva.tipo === 'multa' && <div><Label htmlFor={`${id}-importe`}>Importe</Label>
          <Input id={`${id}-importe`} required inputMode="decimal" value={nueva.importe} onChange={(event) => setNueva({ ...nueva, importe: event.target.value })} /></div>}
        <Button type="submit" disabled={ocupado} className="sm:col-span-2">Registrar</Button>
      </form>
      {sanciones === null ? <p className="mt-4 text-sm text-muted-foreground">Cargando…</p>
        : !sanciones.length ? <p className="mt-4 text-sm text-muted-foreground">No hay apercibimientos ni multas registrados.</p>
        : <ul className="mt-4 divide-y divide-border text-sm">{sanciones.map((item) => <li key={item.id} className="flex items-start justify-between gap-2 py-2">
          <span className={item.estado === 'anulada' ? 'text-muted-foreground line-through' : ''}>
            <span className="font-medium">Unidad {item.unidad}: {item.tipo === 'multa' ? `multa de ${dinero(item.importe ?? '0', moneda)}` : 'apercibimiento'}</span>
            <span className="block text-muted-foreground">{item.motivo} · {new Date(`${item.fecha}T12:00:00`).toLocaleDateString('es-AR')}</span></span>
          {item.estado === 'anulada' ? <span className="text-xs text-muted-foreground">Anulada</span>
            : item.liquidada ? <span className="text-xs text-muted-foreground">Cobrada en la expensa</span>
            : <button type="button" className="min-h-9 sm:min-h-7 text-xs underline" disabled={ocupado} aria-label={`Anular la sanción de la unidad ${item.unidad}`}
              onClick={() => void operar(`${base}/sanciones/${item.id}/anular`, {}, 'Sanción anulada.')}>Anular</button>}</li>)}</ul>}
      <p className="mt-3 text-xs text-muted-foreground">Cada multa se suma a la expensa de su unidad en el próximo período que emitas. Una vez cobrada no se anula.</p>
    </section>
  </div>;
}

const MENSAJES: Record<string, string> = { sancion_campo_invalido: 'Revisá la sanción: falta el motivo o el importe de la multa.', sancion_no_encontrada: 'No encontramos esa sanción.', sancion_ya_liquidada: 'Esa multa ya se cobró en una expensa emitida y no se puede anular.' };

/** The owners' link to every expense with its receipt. It is also what the chat answers to «¿en qué se gastó?». */
function CuentasClaras({ base }: { base: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    panel<{ url: string }>(`${base}/cuentas/enlace`).then((data) => setUrl(data.url)).catch(() => setAviso('No pudimos preparar el enlace.'));
  }, [base]);
  const novedades = url ? url.replace('/cuentas/', '/novedades/') : null;
  const compartirNovedades = async () => {
    if (!novedades) return;
    const texto = `📰 Novedades de la comunidad: gastos, obras, lo que viene y lo que se votó, en una sola página: ${novedades}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Novedades de la comunidad', text: texto }); return; }
      await navigator.clipboard.writeText(texto); setAviso('Novedades copiadas. Pegalas en el grupo del edificio.');
    } catch { /* the person closed the share sheet */ }
  };
  const compartir = async () => {
    if (!url) return;
    const texto = `Acá están las cuentas del mes, cada gasto con su comprobante: ${url}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Cuentas claras', text: texto }); return; }
      await navigator.clipboard.writeText(texto); setAviso('Mensaje copiado. Pegalo en el grupo o en un aviso.');
    } catch { /* the person closed the share sheet */ }
  };
  return <section aria-label="Cuentas claras" className="rounded-xl bg-gradient-to-br from-sky-700 to-indigo-700 p-5 text-white shadow-sm lg:col-span-2">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-xl">
        <h3 className="flex items-center gap-2 text-lg font-bold"><ReceiptText className="h-5 w-5" aria-hidden="true" />Cuentas claras para los vecinos</h3>
        <p className="mt-1 text-sm text-white">Cada gasto de los meses emitidos, con su factura, la fecha en que se aprobó y el comprobante.
          Cualquier vecino lo puede abrir sin usuario. El asistente de WhatsApp lo manda cuando alguien pregunta en qué se gastó.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="lg" disabled={!url} onClick={() => void compartir()}>
          <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />Compartir con los vecinos</Button>
        {url && <Button asChild size="lg" className="bg-black/25 text-white hover:bg-black/35">
          <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />Ver como vecino</a></Button>}
        {novedades && <Button type="button" size="lg" onClick={() => void compartirNovedades()} className="bg-emerald-700 text-white hover:bg-emerald-800">
          📰 Novedades del mes</Button>}
        {novedades && <Button asChild size="lg" variant="ghost" className="text-white hover:bg-white/15">
          <a href={novedades} target="_blank" rel="noopener noreferrer">Ver novedades</a></Button>}
      </div>
    </div>
    {aviso && <p role="status" className="mt-3 text-sm font-medium">{aviso}</p>}
  </section>;
}
