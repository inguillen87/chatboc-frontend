import { useState } from 'react';
import EquipoComunidades from './EquipoComunidades';
import HistorialCambios from './HistorialCambios';

/** «Equipo»: who works where, and what each one changed. */
export default function EquipoYHistorial() {
  const [vista, setVista] = useState<'personas' | 'historial'>('personas');
  return <div>
    <div role="tablist" aria-label="Equipo" className="mb-4 inline-flex max-w-full flex-wrap rounded-xl border border-border bg-card p-1">
      {([['personas', 'Personas y permisos'], ['historial', 'Historial de cambios']] as const).map(([clave, texto]) =>
        <button key={clave} type="button" role="tab" aria-selected={vista === clave} onClick={() => setVista(clave)}
          className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${vista === clave ? 'bg-emerald-600 text-white' : 'text-muted-foreground hover:text-foreground'}`}>{texto}</button>)}
    </div>
    {vista === 'personas' ? <EquipoComunidades /> : <HistorialCambios />}
  </div>;
}
