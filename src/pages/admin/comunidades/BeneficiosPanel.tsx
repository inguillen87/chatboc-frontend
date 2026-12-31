import { useCallback, useEffect, useId, useState } from 'react';
import { Gift } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';
import Campo from './Campo';

interface Beneficio { id: number; comercio: string; titulo: string; detalle: string | null; puntos: number; cupo: number | null; quedan: number | null;
  canjeados: number; vence: string | null; estado: string; disponible: boolean }
interface Canje { id: number; comercio: string; titulo: string; puntos: number; estado: string; fecha: string | null; unidad: string }
const MENSAJES: Record<string, string> = {
  beneficio_campo_invalido: 'Revisá el comercio, el beneficio y los puntos (número mayor a cero).',
  canje_codigo_invalido: 'El código tiene 6 cifras.',
  canje_codigo_no_encontrado: 'Ese código no corresponde a un canje pendiente (o ya se usó).',
};
const VACIO = { comercio: '', titulo: '', detalle: '', puntos: '', cupo: '', vence: '' };

/** Benefits from neighbourhood shops that neighbours get with their participation points. */
export default function BeneficiosPanel({ comunidadId }: { comunidadId: number }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}/beneficios`;
  const [datos, setDatos] = useState<{ beneficios: Beneficio[]; canjes: Canje[] } | null>(null);
  const [nuevo, setNuevo] = useState(VACIO);
  const [codigo, setCodigo] = useState('');
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    try { setDatos(await panel<{ beneficios: Beneficio[]; canjes: Canje[] }>(base)); } catch (error) { setEstado(mensaje(error)); }
  }, [base]);
  useEffect(() => { void cargar(); }, [cargar]);
  const operar = async (path: string, body: unknown, listo: (r: { canje?: Canje }) => string, despues?: () => void) => {
    setOcupado(true); setEstado(null);
    try { const r = await panel<{ canje?: Canje }>(`${base}${path}`, { method: 'POST', body }); despues?.(); await cargar(); setEstado(listo(r)); }
    catch (error) { setEstado(MENSAJES[(error as { body?: { reason_code?: string } })?.body?.reason_code ?? ''] ?? mensaje(error)); }
    finally { setOcupado(false); }
  };

  return <section aria-labelledby={`${id}-t`} className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
    <div className="flex items-center gap-2"><Gift className="h-5 w-5 text-rose-500" aria-hidden="true" />
      <h3 id={`${id}-t`} className="font-semibold">Beneficios del barrio</h3></div>
    <p className="text-xs text-muted-foreground">Acordá con comercios cercanos un beneficio y cargalo acá. Los vecinos lo canjean con los puntos que ganan por participar y muestran un código de 6 cifras en el comercio. No se mueve plata por Chatboc.</p>

    <form className="mt-4 flex flex-wrap items-end gap-3 rounded-xl bg-rose-500/10 p-3" onSubmit={(e) => { e.preventDefault();
      void operar('/canjes/usar', { codigo }, (r) => `✅ Canje usado: ${r.canje?.titulo} · Unidad ${r.canje?.unidad}`, () => setCodigo('')); }}>
      <Campo etiqueta="Código del canje (6 cifras)" className="w-48"><Input inputMode="numeric" autoComplete="off" maxLength={7} value={codigo}
        onChange={(e) => setCodigo(e.target.value.replace(/[^\d ]/g, ''))} className="h-12 text-center font-mono text-xl font-bold tracking-[0.3em]" /></Campo>
      <Button type="submit" disabled={ocupado || codigo.replace(/\D/g, '').length !== 6} className="h-12 bg-rose-600 px-6 text-base font-bold text-white hover:bg-rose-700">Marcar como usado</Button>
    </form>
    {estado && <p role="status" className="mt-3 text-sm text-muted-foreground">{estado}</p>}

    <form className="mt-4 grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault();
      void operar('', { comercio: nuevo.comercio, titulo: nuevo.titulo, detalle: nuevo.detalle || undefined, puntos: Number(nuevo.puntos),
        cupo: nuevo.cupo ? Number(nuevo.cupo) : undefined, vence: nuevo.vence || undefined }, () => 'Beneficio publicado: los vecinos ya lo ven en su portal.', () => setNuevo(VACIO)); }}>
      <Campo etiqueta="Comercio"><Input required maxLength={120} value={nuevo.comercio} onChange={(e) => setNuevo({ ...nuevo, comercio: e.target.value })} /></Campo>
      <Campo etiqueta="Beneficio" className="sm:col-span-2"><Input required maxLength={120} placeholder="Ej.: 15 % de descuento" value={nuevo.titulo} onChange={(e) => setNuevo({ ...nuevo, titulo: e.target.value })} /></Campo>
      <Campo etiqueta="Puntos"><Input required type="number" min={1} value={nuevo.puntos} onChange={(e) => setNuevo({ ...nuevo, puntos: e.target.value })} /></Campo>
      <Campo etiqueta="Cupo (opcional)"><Input type="number" min={1} value={nuevo.cupo} onChange={(e) => setNuevo({ ...nuevo, cupo: e.target.value })} /></Campo>
      <Campo etiqueta="Vence"><Input type="date" value={nuevo.vence} onChange={(e) => setNuevo({ ...nuevo, vence: e.target.value })} /></Campo>
      <Campo etiqueta="Condiciones (opcional)" className="sm:col-span-2"><Input maxLength={300} value={nuevo.detalle} onChange={(e) => setNuevo({ ...nuevo, detalle: e.target.value })} /></Campo>
      <Button type="submit" variant="secondary" disabled={ocupado} className="self-end">Publicar beneficio</Button>
    </form>

    {datos === null ? <p className="mt-4 text-sm text-muted-foreground">Cargando…</p> : <>
      {!datos.beneficios.length ? <p className="mt-4 text-sm text-muted-foreground">Todavía no hay beneficios. Empezá por un comercio conocido del barrio.</p>
        : <ul className="mt-4 divide-y divide-border text-sm">{datos.beneficios.map((b) => <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className={b.disponible ? '' : 'text-muted-foreground'}><span className="font-medium">{b.titulo}</span> · {b.comercio}
            <span className="block text-xs text-muted-foreground">{b.puntos} puntos · {b.canjeados} canjeados{b.quedan != null ? ` · quedan ${b.quedan}` : ''}{b.vence ? ` · vence ${b.vence}` : ''}{b.estado === 'pausado' ? ' · pausado' : ''}</span></span>
          <button type="button" className="min-h-9 sm:min-h-7 text-xs underline" disabled={ocupado}
            onClick={() => void operar(`/${b.id}/${b.estado === 'pausado' ? 'activar' : 'pausar'}`, {}, () => (b.estado === 'pausado' ? 'Beneficio activado.' : 'Beneficio pausado.'))}>
            {b.estado === 'pausado' ? 'Activar' : 'Pausar'}</button>
        </li>)}</ul>}
      {!!datos.canjes.length && <><h4 className="mt-4 text-sm font-semibold">Últimos canjes</h4>
        <ul className="mt-1 space-y-1 text-xs text-muted-foreground">{datos.canjes.slice(0, 8).map((c) => <li key={c.id}>
          Unidad {c.unidad} · {c.titulo} ({c.comercio}) · {c.estado === 'usado' ? 'usado' : 'pendiente'}</li>)}</ul></>}
    </>}
  </section>;
}
