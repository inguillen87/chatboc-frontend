import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensaje, panel } from './comunidadesApi';
import { dinero, RUBROS } from './ComunidadExpensas';
import Comprobante from './Comprobante';
import Campo from './Campo';

interface Proveedor { id: number; nombre: string; cuit: string | null; rubro: string | null }
interface Factura {
  id: number; proveedor: string | null; cuit: string | null; numero: string; fecha: string; vencimiento: string | null;
  concepto: string; rubro: string; importe: string; comprobante_url: string | null; con_comprobante?: boolean; estado: string; estado_texto: string; motivo: string | null;
}
interface Listado { facturas: Factura[]; para_aprobar: number; para_aprobar_total: string }
interface Cabecera { id: number; periodo: string; estado: string }
const hoyIso = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const vacia = { proveedor_id: '', nombre: '', cuit: '', numero: '', fecha: hoyIso(), vencimiento: '', concepto: '', rubro: 'mantenimiento', importe: '', enlace: '' };
const selectClass = 'mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
const fechaCorta = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR');

/** Turn what the photo reading suggested into the form, keeping anything the person already typed. */
export function aplicarLectura(form: typeof vacia, sugerido: Record<string, string>, proveedores: Proveedor[]): typeof vacia {
  const conocido = sugerido.cuit ? proveedores.find((p) => p.cuit === sugerido.cuit) : undefined;
  return {
    ...form,
    proveedor_id: conocido ? String(conocido.id) : form.proveedor_id,
    nombre: conocido ? '' : form.nombre || sugerido.proveedor || '',
    cuit: conocido ? '' : form.cuit || sugerido.cuit || '',
    numero: form.numero || sugerido.numero || '', fecha: sugerido.fecha || form.fecha,
    vencimiento: form.vencimiento || sugerido.vencimiento || '', concepto: form.concepto || sugerido.concepto || '',
    importe: form.importe || (sugerido.importe ? sugerido.importe.replace('.', ',') : ''),
    rubro: conocido?.rubro || form.rubro,
  };
}

/** Suppliers' invoices: read from a photo, approve, and charge to the month being prepared. */
export default function ComunidadFacturas({ comunidadId, moneda }: { comunidadId: number; moneda: string }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}`;
  const [listado, setListado] = useState<Listado | null>(null);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [borrador, setBorrador] = useState<Cabecera | null>(null);
  const [form, setForm] = useState(vacia);
  const [abierto, setAbierto] = useState(false);
  const [leyendo, setLeyendo] = useState(false);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [rechazo, setRechazo] = useState<{ id: number; motivo: string } | null>(null);
  const [foto, setFoto] = useState<File | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    try {
      const [lista, provs, expensas] = await Promise.all([
        panel<Listado>(`${base}/facturas`), panel<{ proveedores: Proveedor[] }>('/api/v1/comunidades/proveedores'),
        panel<{ liquidaciones: Cabecera[] }>(`${base}/expensas`)]);
      setListado(lista); setProveedores(provs.proveedores); setBorrador(expensas.liquidaciones.find((l) => l.estado === 'borrador') ?? null);
    } catch (error) { setEstado(mensaje(error)); }
  }, [base]);
  useEffect(() => { setListado(null); void cargar(); }, [cargar]);

  const operar = async (path: string, body: unknown, listo: string, despues?: () => void) => {
    setOcupado(true); setEstado(null);
    try { await panel(path, { method: 'POST', body }); despues?.(); await cargar(); setEstado(listo); }
    catch (error) { setEstado(MENSAJES[(error as { body?: { reason_code?: string } })?.body?.reason_code ?? ''] ?? mensaje(error)); }
    finally { setOcupado(false); }
  };

  const leerFoto = async (file: File | undefined) => {
    if (!file) return;
    setLeyendo(true); setEstado(null); setAbierto(true);
    try {
      const datos = new FormData(); datos.append('archivo', file);
      setFoto(file);
      const { sugerido } = await panel<{ sugerido: Record<string, string> }>(`${base}/facturas/leer`, { method: 'POST', body: datos });
      setForm((actual) => aplicarLectura(actual, sugerido, proveedores));
      setEstado(Object.keys(sugerido).length ? 'Leímos la factura. Revisá los datos antes de guardarla.' : 'No pudimos leer datos de esa imagen. Completalos a mano.');
    } catch (error) { setEstado(mensaje(error)); } finally { setLeyendo(false); if (archivo.current) archivo.current.value = ''; }
  };

  const guardar = async () => {
    const proveedor = form.proveedor_id ? { proveedor_id: Number(form.proveedor_id) }
      : { proveedor: { nombre: form.nombre, ...(form.cuit.trim() ? { cuit: form.cuit.trim() } : {}), rubro: form.rubro } };
    setOcupado(true); setEstado(null);
    try {
      const { factura } = await panel<{ factura: { id: number } }>(`${base}/facturas`, { method: 'POST', body: { ...proveedor, numero: form.numero,
        fecha: form.fecha, concepto: form.concepto, rubro: form.rubro, importe: form.importe,
        ...(form.vencimiento ? { vencimiento: form.vencimiento } : {}), ...(form.enlace.trim() ? { comprobante_url: form.enlace.trim() } : {}) } });
      let guardada = '';
      if (foto && !form.enlace.trim()) {
        // The photo that was read stays as the invoice's receipt, so every owner can see it later.
        try { const datos = new FormData(); datos.append('archivo', foto);
          await panel(`${base}/facturas/${factura.id}/comprobante`, { method: 'POST', body: datos }); guardada = ' Guardamos la foto como comprobante.'; }
        catch { guardada = ' No pudimos guardar la foto: adjuntala desde la lista.'; }
      }
      setForm({ ...vacia, fecha: hoyIso() }); setFoto(null); setAbierto(false); await cargar();
      setEstado('Factura cargada. Queda para aprobar.' + guardada);
    } catch (error) { setEstado(MENSAJES[(error as { body?: { reason_code?: string } })?.body?.reason_code ?? ''] ?? mensaje(error)); }
    finally { setOcupado(false); }
  };

  if (!listado) return <p className="text-sm text-muted-foreground">{estado ?? 'Cargando facturas…'}</p>;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
      <p className="text-sm">{listado.para_aprobar
        ? <><strong>{listado.para_aprobar} {listado.para_aprobar === 1 ? 'factura' : 'facturas'} para aprobar</strong> por {dinero(listado.para_aprobar_total, moneda)}.</>
        : 'No hay facturas esperando aprobación.'}</p>
      <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>button]:min-h-11 max-sm:[&>button]:flex-1">
        <input ref={archivo} type="file" accept="image/*,application/pdf" capture="environment" className="hidden" aria-label="Foto de la factura"
          onChange={(event) => void leerFoto(event.target.files?.[0])} />
        <Button type="button" onClick={() => archivo.current?.click()} disabled={leyendo}>
          {leyendo ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Camera className="mr-2 h-4 w-4" aria-hidden="true" />}
          {leyendo ? 'Leyendo la factura…' : 'Leer una factura con la cámara'}</Button>
        <Button type="button" variant="secondary" onClick={() => setAbierto((v) => !v)}>Cargar a mano</Button>
      </div>
    </div>
    {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">{estado}</p>}

    {abierto && <form className="grid gap-3 rounded-xl border border-border bg-card p-5 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void guardar(); }}>
      <div className="sm:col-span-2"><Label htmlFor={`${id}-prov`}>Proveedor</Label>
        <select id={`${id}-prov`} className={selectClass} value={form.proveedor_id} onChange={(event) => setForm({ ...form, proveedor_id: event.target.value })}>
          <option value="">Uno nuevo</option>{proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.cuit ? ` · ${p.cuit}` : ''}</option>)}</select></div>
      {!form.proveedor_id && <>
        <div><Label htmlFor={`${id}-nombre`}>Nombre o razón social</Label>
          <Input id={`${id}-nombre`} required maxLength={200} value={form.nombre} onChange={(event) => setForm({ ...form, nombre: event.target.value })} /></div>
        <div><Label htmlFor={`${id}-cuit`}>CUIT (opcional)</Label>
          <Input id={`${id}-cuit`} inputMode="numeric" maxLength={13} value={form.cuit} onChange={(event) => setForm({ ...form, cuit: event.target.value })} /></div>
      </>}
      <div><Label htmlFor={`${id}-numero`}>Número de factura</Label>
        <Input id={`${id}-numero`} required maxLength={40} placeholder="0003-00001234" value={form.numero} onChange={(event) => setForm({ ...form, numero: event.target.value })} /></div>
      <div><Label htmlFor={`${id}-importe`}>Total</Label>
        <Input id={`${id}-importe`} required inputMode="decimal" value={form.importe} onChange={(event) => setForm({ ...form, importe: event.target.value })} /></div>
      <div><Label htmlFor={`${id}-fecha`}>Fecha</Label>
        <Input id={`${id}-fecha`} type="date" required max={hoyIso()} value={form.fecha} onChange={(event) => setForm({ ...form, fecha: event.target.value })} /></div>
      <div><Label htmlFor={`${id}-vence`}>Vence (opcional)</Label>
        <Input id={`${id}-vence`} type="date" value={form.vencimiento} onChange={(event) => setForm({ ...form, vencimiento: event.target.value })} /></div>
      <div><Label htmlFor={`${id}-concepto`}>Concepto</Label>
        <Input id={`${id}-concepto`} required maxLength={200} value={form.concepto} onChange={(event) => setForm({ ...form, concepto: event.target.value })} /></div>
      <div><Label htmlFor={`${id}-rubro`}>Rubro</Label>
        <select id={`${id}-rubro`} className={selectClass} value={form.rubro} onChange={(event) => setForm({ ...form, rubro: event.target.value })}>
          {Object.entries(RUBROS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
      <div className="sm:col-span-2"><Label htmlFor={`${id}-enlace`}>Enlace al comprobante (opcional)</Label>
        <Input id={`${id}-enlace`} type="url" placeholder="https://… (la factura en Drive, por ejemplo)" value={form.enlace} onChange={(event) => setForm({ ...form, enlace: event.target.value })} /></div>
      <Button type="submit" disabled={ocupado} className="sm:col-span-2">Guardar factura</Button>
    </form>}

    {!listado.facturas.length ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
      Todavía no hay facturas. Sacale una foto a la primera y la leemos por vos.</p>
      : <ul className="divide-y divide-border rounded-xl border border-border bg-card">{listado.facturas.map((f) => <li key={f.id} className="p-4 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span><span className="font-semibold">{f.proveedor}</span> · {f.concepto}</span>
          <span className="font-semibold tabular-nums">{dinero(f.importe, moneda)}</span></div>
        <p className="mt-0.5 text-xs text-muted-foreground">Factura {f.numero} del {fechaCorta(f.fecha)}{f.vencimiento ? `, vence el ${fechaCorta(f.vencimiento)}` : ''} · {RUBROS[f.rubro] ?? f.rubro}
</p>
        <Comprobante url={f.comprobante_url} guardado={f.con_comprobante} ruta={`${base}/facturas/${f.id}/comprobante`} puedeAdjuntar etiqueta={`la factura ${f.numero}`}
          alCambiar={() => void cargar()} />
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
          <span className={f.estado === 'pendiente' ? 'rounded bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-800 dark:text-amber-300' : 'rounded bg-muted px-2 py-0.5'}>{f.estado_texto}</span>
          {f.estado === 'rechazada' && f.motivo && <span className="text-muted-foreground">Motivo: {f.motivo}</span>}
          {f.estado === 'pendiente' && rechazo?.id !== f.id && <>
            <button type="button" className="font-semibold underline" disabled={ocupado} onClick={() => void operar(`${base}/facturas/${f.id}/aprobar`, {}, 'Factura aprobada.')}>Aprobar</button>
            <button type="button" className="underline" disabled={ocupado} onClick={() => setRechazo({ id: f.id, motivo: '' })}>Rechazar</button></>}
          {rechazo?.id === f.id && <form className="flex w-full flex-wrap items-end gap-2" onSubmit={(event) => {
            event.preventDefault(); void operar(`${base}/facturas/${f.id}/rechazar`, { motivo: rechazo.motivo }, 'Factura rechazada.', () => setRechazo(null)); }}>
            <Campo etiqueta="Motivo del rechazo" className="min-w-0 flex-1"><Input required maxLength={300} value={rechazo.motivo} onChange={(event) => setRechazo({ ...rechazo, motivo: event.target.value })} /></Campo>
            <Button type="submit" size="sm" variant="destructive" disabled={ocupado}>Rechazar</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setRechazo(null)}>Volver</Button></form>}
          {f.estado === 'aprobada' && (borrador
            ? <button type="button" className="font-semibold underline" disabled={ocupado}
                onClick={() => void operar(`${base}/facturas/${f.id}/imputar`, { liquidacion_id: borrador.id }, 'Factura sumada a los gastos del mes en preparación.')}>Pasar a la liquidación</button>
            : <span className="text-muted-foreground">Prepará el mes en «Expensas del mes» para pasarla a la liquidación.</span>)}
        </div>
      </li>)}</ul>}
  </div>;
}

const MENSAJES: Record<string, string> = {
  factura_repetida: 'Esa factura de ese proveedor ya está cargada.', factura_campo_invalido: 'Revisá los datos de la factura.',
  factura_fecha_invalida: 'La fecha no puede ser futura y el vencimiento no puede ser anterior a la fecha.',
  proveedor_cuit_invalido: 'Ese CUIT no es válido: revisá los 11 números.', proveedor_campo_invalido: 'Revisá los datos del proveedor.',
  factura_ya_revisada: 'Esa factura ya fue revisada.', factura_no_aprobada: 'Primero hay que aprobar la factura.',
  factura_motivo_requerido: 'Escribí el motivo del rechazo.', factura_archivo_invalido: 'Subí una foto o un PDF de hasta 8 MB.',
  liquidacion_ya_emitida: 'Ese mes ya se emitió: prepará el próximo.',
};
