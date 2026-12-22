import { useId, useState } from 'react';
import { AlarmClock, CheckCircle2, PhoneCall } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';
import { dinero } from './ComunidadExpensas';

interface Gestion { id: number; tipo_texto: string; resultado: string; resultado_texto: string; nota: string | null; compromiso_fecha: string | null;
  compromiso_importe: string | null; compromiso_vencido: boolean; quien: string | null; cuando: string | null }
interface Unidad { unidad: string; debe: string | null; titular?: string | null; gestiones: Gestion[]; sin_gestion: boolean; compromiso_vencido: boolean }
interface Opcion { clave: string; texto: string }
interface Vista { unidades: Unidad[]; tipos: Opcion[]; resultados: Opcion[]; resumen: { con_deuda: number; sin_gestion: number; compromisos_vencidos: number } }

const fecha = (iso: string | null) => iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) : '';
const campo = 'h-11 w-full rounded-lg border border-input bg-background px-3 text-base';

/**
 * Gestión de cobro: what was done with each unit that owes and what it committed to. Asked for
 * by the pilot administration, so chasing a debt leaves a trail and the next call starts from
 * the last one. Loaded when opened.
 */
export default function GestionesCobro({ comunidadId, moneda }: { comunidadId: number; moneda: string }) {
  const id = useId();
  const [vista, setVista] = useState<Vista | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [form, setForm] = useState({ tipo: 'llamada', resultado: 'sin_respuesta', nota: '', compromiso_fecha: '', compromiso_importe: '' });
  const [ocupado, setOcupado] = useState(false);
  const ruta = `/api/v1/comunidades/${comunidadId}/cobranza/gestiones`;

  const cargar = async () => { try { setVista(await panel<Vista>(ruta)); } catch (error) { setEstado(mensaje(error)); } };
  const guardar = async (unidad: string) => {
    setOcupado(true); setEstado(null);
    const promete = form.resultado === 'promete_pagar';
    try {
      await panel(ruta, { method: 'POST', body: { unidad, tipo: form.tipo, resultado: form.resultado, nota: form.nota.trim() || null,
        compromiso_fecha: promete && form.compromiso_fecha ? form.compromiso_fecha : null,
        compromiso_importe: promete && form.compromiso_importe ? form.compromiso_importe.replace(',', '.') : null } });
      setForm({ tipo: 'llamada', resultado: 'sin_respuesta', nota: '', compromiso_fecha: '', compromiso_importe: '' });
      setAbierta(null); setEstado(`Gestión de ${unidad} guardada.`); await cargar();
    } catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };

  return <details className="mt-5 rounded-lg border border-border" onToggle={(event) => { if ((event.target as HTMLDetailsElement).open && !vista) void cargar(); }}>
    <summary className="cursor-pointer select-none p-4 font-semibold">Gestión de cobro: qué se hizo con cada deuda</summary>
    <div className="space-y-4 border-t border-border p-4">
      {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">{estado}</p>}
      {!vista ? <p className="text-sm text-muted-foreground">Cargando…</p> : <>
        <ul className="grid gap-3 sm:grid-cols-3">
          {[{ n: vista.resumen.con_deuda, t: 'unidades con deuda vencida', c: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', I: PhoneCall },
            { n: vista.resumen.sin_gestion, t: 'sin ninguna gestión', c: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', I: AlarmClock },
            { n: vista.resumen.compromisos_vencidos, t: 'compromisos que no se cumplieron', c: 'bg-rose-500/15 text-rose-700 dark:text-rose-300', I: CheckCircle2 }]
            .map(({ n, t, c, I }) => <li key={t} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
              <span className={`rounded-lg p-2 ${c}`}><I className="h-5 w-5" aria-hidden="true" /></span>
              <p><span className="block text-2xl font-bold leading-none">{n}</span><span className="text-xs text-muted-foreground">{t}</span></p></li>)}
        </ul>
        {vista.unidades.length === 0
          ? <p className="text-sm text-muted-foreground">Ninguna unidad tiene deuda vencida ni gestiones cargadas.</p>
          : <ul className="space-y-3">{vista.unidades.map((u) => <li key={u.unidad} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-base font-semibold">{u.unidad}{u.titular ? <span className="font-normal text-muted-foreground"> · {u.titular}</span> : null}</p>
                {u.debe && <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-800 dark:text-rose-300">Debe {dinero(u.debe, moneda)}</span>}
                {u.compromiso_vencido && <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:text-amber-200">Compromiso vencido</span>}
                {u.sin_gestion && <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">Sin gestión</span>}
                <Button variant="outline" className="ml-auto h-11" aria-expanded={abierta === u.unidad} onClick={() => setAbierta(abierta === u.unidad ? null : u.unidad)}>
                  {abierta === u.unidad ? 'Cerrar' : 'Registrar gestión'}</Button>
              </div>
              {abierta === u.unidad && <form className="mt-3 grid gap-3 rounded-lg bg-muted/40 p-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void guardar(u.unidad); }}>
                <div><label htmlFor={`${id}-t`} className="mb-1 block text-sm font-medium">Cómo fue el contacto</label>
                  <select id={`${id}-t`} className={campo} value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                    {vista.tipos.map((o) => <option key={o.clave} value={o.clave}>{o.texto}</option>)}</select></div>
                <div><label htmlFor={`${id}-r`} className="mb-1 block text-sm font-medium">Qué resultó</label>
                  <select id={`${id}-r`} className={campo} value={form.resultado} onChange={(e) => setForm({ ...form, resultado: e.target.value })}>
                    {vista.resultados.map((o) => <option key={o.clave} value={o.clave}>{o.texto}</option>)}</select></div>
                {form.resultado === 'promete_pagar' && <>
                  <div><label htmlFor={`${id}-f`} className="mb-1 block text-sm font-medium">Fecha del compromiso</label>
                    <Input id={`${id}-f`} type="date" className="h-11" value={form.compromiso_fecha} onChange={(e) => setForm({ ...form, compromiso_fecha: e.target.value })} /></div>
                  <div><label htmlFor={`${id}-i`} className="mb-1 block text-sm font-medium">Importe comprometido</label>
                    <Input id={`${id}-i`} inputMode="decimal" className="h-11" value={form.compromiso_importe} onChange={(e) => setForm({ ...form, compromiso_importe: e.target.value })} /></div>
                </>}
                <div className="sm:col-span-2"><label htmlFor={`${id}-n`} className="mb-1 block text-sm font-medium">Nota (opcional)</label>
                  <Input id={`${id}-n`} className="h-11" maxLength={300} value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })} /></div>
                <div className="sm:col-span-2"><Button type="submit" className="h-11" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar gestión'}</Button></div>
              </form>}
              {u.gestiones.length > 0 && <ol className="mt-3 space-y-2 border-l-2 border-border pl-4">
                {u.gestiones.map((g) => <li key={g.id} className="text-sm">
                  <span className="font-semibold">{g.tipo_texto} · {g.resultado_texto}</span>
                  <span className="text-muted-foreground"> — {fecha(g.cuando)}{g.quien ? `, ${g.quien}` : ''}</span>
                  {g.compromiso_fecha && <span className={`block ${g.compromiso_vencido ? 'font-semibold text-rose-700 dark:text-rose-300' : 'text-muted-foreground'}`}>
                    Compromiso: {g.compromiso_importe ? `${dinero(g.compromiso_importe, moneda)} ` : ''}para el {fecha(g.compromiso_fecha)}{g.compromiso_vencido ? ' (no se cumplió)' : ''}</span>}
                  {g.nota && <span className="block text-muted-foreground">{g.nota}</span>}
                </li>)}</ol>}
            </li>)}</ul>}
      </>}
    </div>
  </details>;
}
