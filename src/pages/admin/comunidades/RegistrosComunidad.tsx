import React, { useEffect, useId, useState } from 'react';
import { Car, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { panel } from './comunidadesApi';

interface Registro { id: number; tipo: string; emoji: string; nombre: string; detalle: string | null; unidad: string | null }

/** Vehicles and pets of the community; the gate types part of a plate however it reads and finds the unit. */
export default function RegistrosComunidad({ comunidadId }: { comunidadId: number }) {
  const id = useId();
  const [buscar, setBuscar] = useState('');
  const [datos, setDatos] = useState<{ registros: Registro[]; vehiculos: number; mascotas: number } | null>(null);
  useEffect(() => {
    const espera = window.setTimeout(() => {
      const q = buscar.trim() ? `?buscar=${encodeURIComponent(buscar.trim())}` : '';
      panel<typeof datos>(`/api/v1/comunidades/${comunidadId}/registros${q}`).then(setDatos).catch(() => setDatos(null));
    }, 250);
    return () => window.clearTimeout(espera);
  }, [buscar, comunidadId]);
  if (!datos) return null;
  return <section aria-labelledby={`${id}-t`} className="mt-4 rounded-2xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 id={`${id}-t`} className="flex items-center gap-2 font-semibold"><Car className="h-5 w-5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />Vehículos y mascotas
        <span className="text-xs font-normal text-muted-foreground">{datos.vehiculos} 🚗 · {datos.mascotas} 🐾</span></h3>
      <label className="relative w-full sm:w-64"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <Input aria-label="Buscar patente o mascota" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Patente o mascota" className="pl-9" /></label>
    </div>
    {!datos.registros.length ? <p className="mt-3 text-sm text-muted-foreground">{buscar ? 'No hay coincidencias.' : 'Los vecinos los cargan desde su portal, en «Mis vehículos y mascotas».'}</p>
      : <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{datos.registros.map((r) => <li key={r.id} className="flex items-center gap-3 rounded-xl bg-muted/50 p-2 text-sm">
        <span className="text-xl" aria-hidden="true">{r.emoji}</span>
        <span className="min-w-0"><span className={`block font-bold ${r.tipo === 'vehiculo' ? 'font-mono tracking-widest' : ''}`}>{r.nombre}</span>
          <span className="block truncate text-xs text-muted-foreground">{r.unidad}{r.detalle ? ` · ${r.detalle}` : ''}</span></span></li>)}</ul>}
  </section>;
}
