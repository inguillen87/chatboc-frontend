import { useId, useState } from 'react';
import { FileSpreadsheet, Printer, ScrollText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { mensaje, panel } from './comunidadesApi';
import { dinero, periodoTexto, RUBROS } from './ComunidadExpensas';
import { csv, descargar, hoyLocal, nombreArchivo, numeroPlanilla } from './planilla';

export interface Rendicion {
  comunidad: string; moneda: string; desde: string; hasta: string;
  resumen: { ingresos: string; egresos: string; resultado: string; a_cobrar_al_cierre: string };
  ingresos: { medio: string; pagos: number; importe: string }[];
  egresos_por_rubro: { rubro: string; importe: string }[];
  proveedores: { proveedor: string; importe: string }[];
  liquidaciones: { periodo: string; total: string; vencimiento: string | null }[];
  saldos: { unidad: string; titular: string | null; saldo: string }[];
  pendientes: { reclamos_abiertos: number; reclamos_resueltos: number; gastos_sin_comprobante: number; planes_vigentes: number };
  votaciones: { pregunta: string; estado: string }[];
}

const MEDIOS: Record<string, string> = { transferencia: 'Transferencia', efectivo: 'Efectivo', debito: 'Débito', tarjeta: 'Tarjeta', billetera: 'Billetera virtual', cheque: 'Cheque', otro: 'Otro' };
export { hoyLocal } from './planilla';
const fecha = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR');
const esc = (texto: string) => texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** The account as a printable page: plain, readable on paper, the same numbers as on screen. */
export function htmlParaImprimir(r: Rendicion, organizacion: string | null): string {
  const m = r.moneda;
  const filas = (items: [string, string][]) => items.map(([a, b]) => `<tr><td>${esc(a)}</td><td class="n">${esc(b)}</td></tr>`).join('');
  const deudores = r.saldos.filter((s) => Number(s.saldo) > 0);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Rendición de cuentas · ${esc(r.comunidad)}</title>
<style>body{font:13px/1.45 system-ui,sans-serif;color:#0f172a;margin:32px}h1{font-size:22px;margin:0}h2{font-size:15px;margin:22px 0 6px;border-bottom:2px solid #c7d2fe;padding-bottom:4px}
table{width:100%;border-collapse:collapse}td,th{padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:left}.n{text-align:right;font-variant-numeric:tabular-nums}
.res{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:14px}.res div{border:1px solid #cbd5e1;border-radius:8px;padding:8px}.res b{display:block;font-size:16px}
small{color:#64748b}@media print{body{margin:12mm}}</style></head><body>
<small>${esc(organizacion ?? 'Administración')}</small><h1>Rendición de cuentas · ${esc(r.comunidad)}</h1>
<small>Del ${fecha(r.desde)} al ${fecha(r.hasta)}</small>
<div class="res"><div>Ingresos<b>${dinero(r.resumen.ingresos, m)}</b></div><div>Egresos<b>${dinero(r.resumen.egresos, m)}</b></div>
<div>Resultado<b>${dinero(r.resumen.resultado, m)}</b></div><div>A cobrar al cierre<b>${dinero(r.resumen.a_cobrar_al_cierre, m)}</b></div></div>
<h2>Ingresos por medio de pago</h2><table>${filas(r.ingresos.map((i) => [`${MEDIOS[i.medio] ?? i.medio} (${i.pagos})`, dinero(i.importe, m)]))}</table>
<h2>Egresos por rubro</h2><table>${filas(r.egresos_por_rubro.map((g) => [RUBROS[g.rubro] ?? g.rubro, dinero(g.importe, m)]))}</table>
${r.proveedores.length ? `<h2>Principales proveedores</h2><table>${filas(r.proveedores.map((p) => [p.proveedor, dinero(p.importe, m)]))}</table>` : ''}
<h2>Períodos liquidados</h2><table>${filas(r.liquidaciones.map((l) => [periodoTexto(l.periodo), dinero(l.total, m)]))}</table>
<h2>Saldos al cierre (unidades con deuda)</h2><table>${deudores.length ? filas(deudores.map((s) => [`${s.unidad}${s.titular ? ` · ${s.titular}` : ''}`, dinero(s.saldo, m)])) : '<tr><td>Todas las unidades están al día.</td></tr>'}</table>
<h2>Pendientes para quien recibe</h2><table>${filas([['Reclamos abiertos', String(r.pendientes.reclamos_abiertos)], ['Reclamos resueltos', String(r.pendientes.reclamos_resueltos)],
  ['Gastos sin comprobante', String(r.pendientes.gastos_sin_comprobante)], ['Planes de pago vigentes', String(r.pendientes.planes_vigentes)]])}</table>
${r.votaciones.length ? `<h2>Votaciones</h2><table>${filas(r.votaciones.map((v) => [v.pregunta, v.estado === 'abierta' ? 'Abierta' : 'Cerrada']))}</table>` : ''}
<p><small>Generado con Chatboc Comunidades el ${new Date().toLocaleDateString('es-AR')}.</small></p></body></html>`;
}

/** Year-end account for the owners' meeting, and the handover to a new administration. */
export default function RendicionCuentas({ comunidadId, organizacion }: { comunidadId: number; organizacion: string | null }) {
  const id = useId();
  const anio = new Date().getFullYear();
  const [desde, setDesde] = useState(`${anio}-01-01`);
  const [hasta, setHasta] = useState(hoyLocal());
  const [r, setR] = useState<Rendicion | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const preparar = async () => {
    setOcupado(true); setEstado(null);
    try { setR((await panel<{ rendicion: Rendicion }>(`/api/v1/comunidades/${comunidadId}/rendicion?desde=${desde}&hasta=${hasta}`)).rendicion); }
    catch (error) {
      const code = (error as { body?: { reason_code?: string } })?.body?.reason_code;
      setEstado(code === 'rendicion_fechas_invalidas' ? 'Elegí un rango de hasta dos años que no termine en el futuro.' : mensaje(error));
    } finally { setOcupado(false); }
  };
  const imprimir = () => {
    if (!r) return;
    const ventana = window.open('', '_blank');
    if (!ventana) { setEstado('El navegador bloqueó la ventana. Permití ventanas emergentes para imprimir.'); return; }
    ventana.opener = null;
    ventana.document.write(htmlParaImprimir(r, organizacion)); ventana.document.close(); ventana.focus();
    window.setTimeout(() => ventana.print(), 300);
  };
  const planilla = () => {
    if (!r) return;
    const filas: (string | number | null)[][] = [
      ['Resumen', 'Ingresos', numeroPlanilla(r.resumen.ingresos)], ['Resumen', 'Egresos', numeroPlanilla(r.resumen.egresos)],
      ['Resumen', 'Resultado', numeroPlanilla(r.resumen.resultado)], ['Resumen', 'A cobrar al cierre', numeroPlanilla(r.resumen.a_cobrar_al_cierre)],
      ...r.ingresos.map((i) => ['Ingresos', MEDIOS[i.medio] ?? i.medio, numeroPlanilla(i.importe)]),
      ...r.egresos_por_rubro.map((g) => ['Egresos', RUBROS[g.rubro] ?? g.rubro, numeroPlanilla(g.importe)]),
      ...r.liquidaciones.map((l) => ['Períodos', periodoTexto(l.periodo), numeroPlanilla(l.total)]),
      ...r.saldos.map((s) => ['Saldos al cierre', `${s.unidad}${s.titular ? ` · ${s.titular}` : ''}`, numeroPlanilla(s.saldo)]),
    ];
    descargar(nombreArchivo('Rendición', r.comunidad, `${r.desde} a ${r.hasta}`), csv(['Sección', 'Concepto', 'Importe'], filas));
  };
  const m = r?.moneda ?? 'ARS';
  const tarjetas: [string, string, string][] = r ? [
    ['Ingresos', r.resumen.ingresos, 'from-emerald-500/20 text-emerald-700 dark:text-emerald-300'],
    ['Egresos', r.resumen.egresos, 'from-amber-500/20 text-amber-700 dark:text-amber-300'],
    ['Resultado', r.resumen.resultado, Number(r.resumen.resultado) >= 0 ? 'from-sky-500/20 text-sky-700 dark:text-sky-300' : 'from-rose-500/20 text-rose-700 dark:text-rose-300'],
    ['A cobrar al cierre', r.resumen.a_cobrar_al_cierre, 'from-violet-500/20 text-violet-700 dark:text-violet-300'],
  ] : [];

  return <section aria-labelledby={`${id}-t`} className="rounded-xl border border-border border-t-4 border-t-indigo-500 bg-card p-5 lg:col-span-2">
    <h3 id={`${id}-t`} className="flex items-center gap-2 text-lg font-semibold"><ScrollText className="h-5 w-5 text-indigo-500" aria-hidden="true" />Rendición de cuentas</h3>
    <p className="mt-1 text-sm text-muted-foreground">Para la asamblea anual o para entregar la administración: lo que entró, lo que se gastó, lo que se debe al cierre y lo que queda pendiente.</p>
    <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); void preparar(); }}>
      <div><Label htmlFor={`${id}-d`}>Desde</Label><input id={`${id}-d`} type="date" required value={desde} onChange={(e) => setDesde(e.target.value)} className="mt-1 h-11 rounded-lg border border-input bg-background px-3 text-sm" /></div>
      <div><Label htmlFor={`${id}-h`}>Hasta</Label><input id={`${id}-h`} type="date" required value={hasta} onChange={(e) => setHasta(e.target.value)} className="mt-1 h-11 rounded-lg border border-input bg-background px-3 text-sm" /></div>
      <Button type="submit" size="lg" disabled={ocupado}>{ocupado ? 'Preparando…' : 'Preparar rendición'}</Button>
    </form>
    {estado && <p role="status" className="mt-3 text-sm">{estado}</p>}
    {r && <>
      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{tarjetas.map(([t, v, c]) =>
        <div key={t} className={`rounded-2xl bg-gradient-to-br to-transparent p-4 ${c}`}><dt className="text-sm font-medium">{t}</dt>
          <dd className="mt-1 text-xl font-bold tabular-nums text-foreground">{dinero(v, m)}</dd></div>)}</dl>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div><h4 className="font-semibold">Egresos por rubro</h4>
          <ul className="mt-2 space-y-1.5 text-sm">{r.egresos_por_rubro.map((g) => {
            const pct = Number(r.resumen.egresos) ? (Number(g.importe) / Number(r.resumen.egresos)) * 100 : 0;
            return <li key={g.rubro}><span className="flex justify-between gap-2"><span>{RUBROS[g.rubro] ?? g.rubro}</span><span className="tabular-nums">{dinero(g.importe, m)}</span></span>
              <span className="mt-1 block h-1.5 rounded-full bg-muted"><span className="block h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} /></span></li>;
          })}</ul></div>
        <div><h4 className="font-semibold">Pendientes para quien recibe</h4>
          <ul className="mt-2 space-y-1 text-sm">
            <li>{r.pendientes.reclamos_abiertos} reclamos abiertos · {r.pendientes.reclamos_resueltos} resueltos</li>
            <li>{r.pendientes.gastos_sin_comprobante} gastos sin comprobante</li>
            <li>{r.pendientes.planes_vigentes} planes de pago vigentes</li>
            <li>{r.saldos.filter((s) => Number(s.saldo) > 0).length} unidades con deuda al cierre</li></ul></div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" size="lg" onClick={imprimir}><Printer className="mr-2 h-4 w-4" aria-hidden="true" />Imprimir o guardar en PDF</Button>
        <Button type="button" size="lg" variant="secondary" onClick={planilla}><FileSpreadsheet className="mr-2 h-4 w-4" aria-hidden="true" />Descargar planilla</Button>
      </div>
    </>}
  </section>;
}
