import { useId, useState } from 'react';
import { CalendarOff, FileSignature, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';

interface Novedad { id: number; tipo_texto: string; desde: string; hasta: string | null; nota: string | null; quien: string | null }
interface Empleado { id: number; nombre: string; puesto_texto: string; ingreso: string | null; horario: string | null; ausente_hoy: boolean;
  recibo_del_mes: boolean; novedades: Novedad[] }
interface Opcion { clave: string; texto: string; con_hasta?: boolean }
interface Vista { empleados: Empleado[]; puestos: Opcion[]; tipos: Opcion[]; resumen: { activos: number; ausentes_hoy: number; recibos_del_mes: number } }

const dia = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const campo = 'h-11 w-full rounded-lg border border-input bg-background px-3 text-base';
const ALTA = { nombre: '', puesto: 'encargado', ingreso: '', horario: '' };
const NOVEDAD = { tipo: 'vacaciones', desde: '', hasta: '', nota: '' };

/**
 * Personal de la comunidad: who works there and what happened with each one (leave, holidays,
 * absences, signed payslips). A register with dates and who loaded it — it computes no salary.
 * Loaded when opened.
 */
export default function PersonalComunidad({ comunidadId }: { comunidadId: number }) {
  const id = useId();
  const ruta = `/api/v1/comunidades/${comunidadId}/personal`;
  const [vista, setVista] = useState<Vista | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [alta, setAlta] = useState<typeof ALTA | null>(null);
  const [abierta, setAbierta] = useState<number | null>(null);
  const [novedad, setNovedad] = useState(NOVEDAD);
  const [ocupado, setOcupado] = useState(false);

  const cargar = async () => { try { setVista(await panel<Vista>(ruta)); } catch (error) { setEstado(mensaje(error)); } };
  const hacer = async (camino: string, body: Record<string, unknown>, listo: string, despues: () => void) => {
    setOcupado(true); setEstado(null);
    try { await panel(camino, { method: 'POST', body }); despues(); setEstado(listo); await cargar(); }
    catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };
  const conHasta = vista?.tipos.find((t) => t.clave === novedad.tipo)?.con_hasta ?? false;

  return <details className="mt-5 rounded-lg border border-border" onToggle={(event) => { if ((event.target as HTMLDetailsElement).open && !vista) void cargar(); }}>
    <summary className="cursor-pointer select-none p-4 font-semibold">Personal: quién trabaja acá y sus novedades</summary>
    <div className="space-y-4 border-t border-border p-4">
      {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">{estado}</p>}
      {!vista ? (!estado && <p className="text-sm text-muted-foreground">Cargando…</p>) : <>
        <ul className="grid gap-3 sm:grid-cols-3">
          {[{ n: vista.resumen.activos, t: 'personas trabajando', c: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', I: UsersRound },
            { n: vista.resumen.ausentes_hoy, t: 'ausentes hoy', c: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', I: CalendarOff },
            { n: `${vista.resumen.recibos_del_mes} de ${vista.resumen.activos}`, t: 'recibos firmados este mes', c: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', I: FileSignature }]
            .map(({ n, t, c, I }) => <li key={t} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
              <span className={`rounded-lg p-2 ${c}`}><I className="h-5 w-5" aria-hidden="true" /></span>
              <p><span className="block text-2xl font-bold leading-none">{n}</span><span className="text-xs text-muted-foreground">{t}</span></p></li>)}
        </ul>

        {alta === null ? <Button className="h-11" onClick={() => setAlta(ALTA)}>Agregar a una persona</Button>
          : <form className="grid gap-3 rounded-lg bg-muted/40 p-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault();
              void hacer(ruta, { nombre: alta.nombre, puesto: alta.puesto, ingreso: alta.ingreso || null, horario: alta.horario.trim() || null },
                `${alta.nombre.trim()} quedó en el personal.`, () => setAlta(null)); }}>
              <div><label htmlFor={`${id}-n`} className="mb-1 block text-sm font-medium">Nombre y apellido</label>
                <Input id={`${id}-n`} required maxLength={200} className="h-11" value={alta.nombre} onChange={(e) => setAlta({ ...alta, nombre: e.target.value })} /></div>
              <div><label htmlFor={`${id}-p`} className="mb-1 block text-sm font-medium">Puesto</label>
                <select id={`${id}-p`} className={campo} value={alta.puesto} onChange={(e) => setAlta({ ...alta, puesto: e.target.value })}>
                  {vista.puestos.map((o) => <option key={o.clave} value={o.clave}>{o.texto}</option>)}</select></div>
              <div><label htmlFor={`${id}-i`} className="mb-1 block text-sm font-medium">Trabaja acá desde (opcional)</label>
                <Input id={`${id}-i`} type="date" className="h-11" value={alta.ingreso} onChange={(e) => setAlta({ ...alta, ingreso: e.target.value })} /></div>
              <div><label htmlFor={`${id}-h`} className="mb-1 block text-sm font-medium">Horario (opcional)</label>
                <Input id={`${id}-h`} maxLength={120} className="h-11" placeholder="Lunes a viernes de 7 a 15" value={alta.horario} onChange={(e) => setAlta({ ...alta, horario: e.target.value })} /></div>
              <div className="flex gap-2 sm:col-span-2"><Button type="submit" className="h-11" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</Button>
                <Button type="button" variant="outline" className="h-11" onClick={() => setAlta(null)}>Cancelar</Button></div>
            </form>}

        {vista.empleados.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no cargaste a nadie.</p>
          : <ul className="space-y-3">{vista.empleados.map((e) => <li key={e.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-base font-semibold">{e.nombre}<span className="font-normal text-muted-foreground"> · {e.puesto_texto}</span></p>
                {e.ausente_hoy && <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:text-amber-200">Ausente hoy</span>}
                {e.recibo_del_mes && <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">Recibo del mes firmado</span>}
                <Button variant="outline" className="ml-auto h-11" aria-expanded={abierta === e.id}
                  onClick={() => { setAbierta(abierta === e.id ? null : e.id); setNovedad(NOVEDAD); }}>{abierta === e.id ? 'Cerrar' : 'Cargar novedad'}</Button>
              </div>
              {(e.horario || e.ingreso) && <p className="mt-1 text-sm text-muted-foreground">{[e.horario, e.ingreso ? `desde el ${dia(e.ingreso)}` : null].filter(Boolean).join(' · ')}</p>}
              {abierta === e.id && <form className="mt-3 grid gap-3 rounded-lg bg-muted/40 p-3 sm:grid-cols-2" onSubmit={(ev) => { ev.preventDefault();
                void hacer(`${ruta}/novedades`, { empleado_id: e.id, tipo: novedad.tipo, desde: novedad.desde, hasta: conHasta && novedad.hasta ? novedad.hasta : null, nota: novedad.nota.trim() || null },
                  `Novedad de ${e.nombre} guardada.`, () => setAbierta(null)); }}>
                <div className="sm:col-span-2"><label htmlFor={`${id}-t`} className="mb-1 block text-sm font-medium">Qué pasó</label>
                  <select id={`${id}-t`} className={campo} value={novedad.tipo} onChange={(ev) => setNovedad({ ...novedad, tipo: ev.target.value })}>
                    {vista.tipos.map((o) => <option key={o.clave} value={o.clave}>{o.texto}</option>)}</select></div>
                <div><label htmlFor={`${id}-d`} className="mb-1 block text-sm font-medium">{conHasta ? 'Desde' : 'Fecha'}</label>
                  <Input id={`${id}-d`} type="date" required className="h-11" value={novedad.desde} onChange={(ev) => setNovedad({ ...novedad, desde: ev.target.value })} /></div>
                {conHasta && <div><label htmlFor={`${id}-a`} className="mb-1 block text-sm font-medium">Hasta (opcional)</label>
                  <Input id={`${id}-a`} type="date" className="h-11" min={novedad.desde || undefined} value={novedad.hasta} onChange={(ev) => setNovedad({ ...novedad, hasta: ev.target.value })} /></div>}
                <div className="sm:col-span-2"><label htmlFor={`${id}-o`} className="mb-1 block text-sm font-medium">Nota (opcional)</label>
                  <Input id={`${id}-o`} maxLength={300} className="h-11" aria-describedby={`${id}-oa`} value={novedad.nota} onChange={(ev) => setNovedad({ ...novedad, nota: ev.target.value })} />
                  <p id={`${id}-oa`} className="mt-1 text-xs text-muted-foreground">No escribas diagnósticos ni datos de salud: alcanza con «licencia».</p></div>
                <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" className="h-11" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar novedad'}</Button>
                  <Button type="button" variant="ghost" className="h-11" disabled={ocupado}
                    onClick={() => { if (window.confirm(`¿Dar de baja a ${e.nombre}? Sus novedades quedan guardadas.`)) void hacer(`${ruta}/${e.id}/baja`, {}, `${e.nombre} ya no figura en el personal.`, () => setAbierta(null)); }}>
                    Ya no trabaja acá</Button></div>
              </form>}
              {e.novedades.length > 0 && <ol className="mt-3 space-y-2 border-l-2 border-border pl-4">
                {e.novedades.map((n) => <li key={n.id} className="text-sm"><span className="font-semibold">{n.tipo_texto}</span>
                  <span className="text-muted-foreground"> — {dia(n.desde)}{n.hasta ? ` al ${dia(n.hasta)}` : ''}{n.quien ? `, cargó ${n.quien}` : ''}</span>
                  {n.nota && <span className="block text-muted-foreground">{n.nota}</span>}</li>)}</ol>}
            </li>)}</ul>}
        <p className="text-xs text-muted-foreground">Es un registro: no calcula sueldos ni reemplaza la liquidación de haberes.</p>
      </>}
    </div>
  </details>;
}
