import React from 'react';
import { ArrowRight, Building2, GraduationCap, Landmark, Store, type LucideIcon } from 'lucide-react';
import { DEMOS, RUTAS_DEMO, type RutaDemo } from '@/demoLinks';

export const TARJETA: Record<RutaDemo, { nombre: string; icono: LucideIcon; color: string }> = {
  '/municipios/probar': { nombre: 'Municipios', icono: Landmark, color: 'bg-sky-300' },
  '/comunidades/probar': { nombre: 'Consorcios y barrios', icono: Building2, color: 'bg-amber-300' },
  '/comercios/probar': { nombre: 'Comercios', icono: Store, color: 'bg-emerald-300' },
  '/colegios/probar': { nombre: 'Colegios', icono: GraduationCap, color: 'bg-fuchsia-300' },
};

/** Under every demo: the other three, one tap away. The same platform, seen from each kind of organization. */
export default function OtrasDemos({ actual }: { actual: string }) {
  const otras = RUTAS_DEMO.filter((ruta) => ruta !== actual);
  if (otras.length === RUTAS_DEMO.length) return null;
  return <nav aria-label="Otras demos" className="mt-10 border-t border-white/15 pt-8">
    <h2 className="text-balance text-xl font-black">La misma plataforma, para otros lugares</h2>
    <ul className="mt-4 grid gap-3 sm:grid-cols-3">{otras.map((ruta) => { const { nombre, icono: Icono, color } = TARJETA[ruta]; return <li key={ruta}>
      <a href={ruta} className="group flex h-full min-h-20 items-center gap-3 rounded-2xl bg-white/10 p-4 transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-sky-300 sm:flex-col sm:items-start">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-[#0B1B3A] ${color}`}><Icono className="h-6 w-6" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><b className="flex items-center gap-1 text-lg">{nombre}<ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" /></b>
          <span className="block text-sm text-slate-200">{DEMOS[ruta].texto}</span></span></a></li>; })}</ul>
  </nav>;
}
