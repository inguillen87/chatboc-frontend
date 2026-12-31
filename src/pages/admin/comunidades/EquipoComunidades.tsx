import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, UserCog, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';
import { contiene } from '@/utils/buscar';
import ResultadosBusqueda from '@/components/ui/resultados-busqueda';

export type Nivel = 'nada' | 'ver' | 'operar';
interface Miembro { id: number; nombre: string; email: string; rol: 'administrador' | 'empleado'; accesos: { comunidad_id: number; nivel: 'ver' | 'operar' }[] }
interface Comunidad { id: number; nombre: string; tipo: string }

export const NIVELES: { valor: Nivel; texto: string; activo: string }[] = [
  { valor: 'nada', texto: 'Sin acceso', activo: 'bg-muted text-foreground' },
  { valor: 'ver', texto: 'Ver', activo: 'bg-sky-700 text-white' },
  { valor: 'operar', texto: 'Operar', activo: 'bg-emerald-700 text-white' },
];

/** The grants to send: only communities with access, never «nada». */
export const accesosParaEnviar = (mapa: Record<number, Nivel>) =>
  Object.entries(mapa).filter(([, nivel]) => nivel !== 'nada').map(([id, nivel]) => ({ comunidad_id: Number(id), nivel }));

/** Who works on which buildings: the owner sees everything; each employee only what is granted here. */
export default function EquipoComunidades() {
  const id = useId();
  const [miembros, setMiembros] = useState<Miembro[] | null>(null);
  const [comunidades, setComunidades] = useState<Comunidad[]>([]);
  const [elegido, setElegido] = useState<number | null>(null);
  const [mapa, setMapa] = useState<Record<number, Nivel>>({});
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = async () => {
    try {
      const r = await panel<{ miembros: Miembro[]; comunidades: Comunidad[] }>('/api/v1/comunidades/equipo');
      setMiembros(r.miembros); setComunidades(r.comunidades);
    } catch (error) { setMiembros([]); setEstado(mensaje(error)); }
  };
  useEffect(() => { void cargar(); }, []);
  const empleados = (miembros ?? []).filter((m) => m.rol === 'empleado');
  const actual = empleados.find((m) => m.id === elegido) ?? null;
  const abrir = (m: Miembro) => {
    setElegido(m.id); setEstado(null); setBusqueda('');
    setMapa(Object.fromEntries(m.accesos.map((a) => [a.comunidad_id, a.nivel])));
  };
  const visibles = useMemo(() => comunidades.filter((c) => contiene(c.nombre, busqueda)), [comunidades, busqueda]);
  const todos = (nivel: Nivel) => setMapa((previo) => ({ ...previo, ...Object.fromEntries(visibles.map((c) => [c.id, nivel])) }));
  const guardar = async () => {
    if (!actual) return;
    setOcupado(true); setEstado(null);
    try {
      await panel(`/api/v1/comunidades/equipo/${actual.id}/accesos`, { method: 'POST', body: { accesos: accesosParaEnviar(mapa) } });
      setEstado(`Listo: permisos de ${actual.nombre} guardados.`); await cargar();
    } catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };
  const resumen = (m: Miembro) => {
    const operar = m.accesos.filter((a) => a.nivel === 'operar').length, ver = m.accesos.length - operar;
    return !m.accesos.length ? 'Sin comunidades asignadas' : [operar && `opera ${operar}`, ver && `ve ${ver}`].filter(Boolean).join(' · ');
  };

  return <section aria-labelledby={`${id}-t`}>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 id={`${id}-t`} className="text-2xl font-semibold">Equipo</h1>
        <p className="text-sm text-muted-foreground">Elegí en qué consorcios trabaja cada persona. La administración ve todo.</p></div>
      <Button asChild variant="outline"><Link to="/empleados"><UserPlus className="mr-2 h-4 w-4" aria-hidden="true" />Sumar una persona</Link></Button>
    </div>
    {estado && <p role="status" className="mt-4 rounded-lg border border-border bg-card p-3 text-sm">{estado}</p>}
    {miembros === null ? <p className="mt-6 text-sm text-muted-foreground">Cargando el equipo…</p>
      : <div className="mt-5 grid gap-4 lg:grid-cols-[18rem_1fr]">
        <ul className="space-y-2" aria-label="Personas del equipo">
          {miembros.filter((m) => m.rol === 'administrador').map((m) => <li key={m.id}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
            <span className="rounded-xl bg-indigo-500/15 p-2 text-indigo-800 dark:text-indigo-300"><ShieldCheck className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{m.nombre}</span>
              <span className="block text-xs text-muted-foreground">Administración · ve todo</span></span></li>)}
          {empleados.map((m) => <li key={m.id}><button type="button" onClick={() => abrir(m)} aria-pressed={m.id === elegido}
            className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${m.id === elegido ? 'border-emerald-500 bg-emerald-500/10' : 'border-border bg-card hover:bg-muted/50'}`}>
            <span className="rounded-xl bg-teal-500/15 p-2 text-teal-800 dark:text-teal-300"><UserCog className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{m.nombre}</span>
              <span className="block truncate text-xs text-muted-foreground">{resumen(m)}</span></span></button></li>)}
          {!empleados.length && <li className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            Todavía no hay empleados. Sumalos con «Sumar una persona» y después elegí sus consorcios acá.</li>}
        </ul>

        {!actual ? <div className="hidden rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground lg:block">
          Elegí una persona para ver y cambiar sus consorcios.</div>
          : <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="font-semibold">{actual.nombre}</h2><p className="text-xs text-muted-foreground">{actual.email}</p></div>
              <Button onClick={() => void guardar()} disabled={ocupado} className="bg-emerald-700 text-white hover:bg-emerald-800">Guardar permisos</Button>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Input aria-label="Buscar consorcio" placeholder="Buscar consorcio" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="h-9 w-full sm:w-64" />
              <span className="text-xs text-muted-foreground">A {busqueda ? 'los que se ven' : 'todos'}:</span>
              {NIVELES.map((n) => <button key={n.valor} type="button" onClick={() => todos(n.valor)}
                className="min-h-9 rounded-full border border-border px-3 py-1 text-xs font-medium hover:bg-muted sm:min-h-7">{n.texto}</button>)}
            </div>
            <ul className="mt-4 divide-y divide-border">{visibles.map((c) => { const nivel = mapa[c.id] ?? 'nada'; return (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span className="text-sm font-medium">{c.nombre}</span>
                <span role="radiogroup" aria-label={`Acceso a ${c.nombre}`} className="inline-flex rounded-full border border-border p-0.5">
                  {NIVELES.map((n) => <button key={n.valor} type="button" role="radio" aria-checked={nivel === n.valor}
                    onClick={() => setMapa({ ...mapa, [c.id]: n.valor })}
                    className={`min-h-9 rounded-full px-3 py-1 text-xs font-semibold transition-colors sm:min-h-7 ${nivel === n.valor ? n.activo : 'text-muted-foreground hover:text-foreground'}`}>
                    {n.texto}</button>)}
                </span></li>); })}</ul>
            <ResultadosBusqueda className="mt-2" activa={busqueda.trim() !== ''} cantidad={visibles.length} total={comunidades.length}
              uno="consorcio" varios="consorcios" buscado={busqueda} onBorrar={() => setBusqueda('')} />
            <p className="mt-3 text-xs text-muted-foreground">«Operar» es cobrar, cargar reclamos, avisos, reservas y facturas de ese consorcio. Crear consorcios y manejar el equipo queda para la administración.</p>
          </div>}
      </div>}
  </section>;
}
