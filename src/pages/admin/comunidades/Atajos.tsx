import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { AREAS, type Area } from './areas';

export interface Destino { clave: string; titulo: string; detalle?: string; area?: Area; ir: () => void }

const NOMBRES: Record<Area, string> = { resumen: 'Resumen', expensas: 'Expensas del mes', cobranza: 'Cobranza', facturas: 'Proveedores',
  atencion: 'Reclamos y avisos', vida: 'Vida en común', consejo: 'Consejo y cuentas claras', vecinos: 'Unidades y vecinos' };
export const nombreArea = (area: Area) => NOMBRES[area];

const CLAVE = 'chatboc.comunidades.usos.v1';
/** How often each place was opened on this device. Only counts: no names, no data. */
export const leerUsos = (): Record<string, number> => {
  try { const v = JSON.parse(window.localStorage.getItem(CLAVE) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};
export const registrarUso = (clave: string) => {
  try {
    const usos = leerUsos(); usos[clave] = (usos[clave] ?? 0) + 1;
    // Keep the 40 most used so the list never grows without end.
    const recorte = Object.fromEntries(Object.entries(usos).sort((a, b) => b[1] - a[1]).slice(0, 40));
    window.localStorage.setItem(CLAVE, JSON.stringify(recorte));
  } catch { /* private mode: the menu still works, it just does not learn */ }
};
export const masUsados = (destinos: Destino[], usos: Record<string, number>, cantidad = 4) =>
  destinos.filter((d) => usos[d.clave]).sort((a, b) => (usos[b.clave] ?? 0) - (usos[a.clave] ?? 0)).slice(0, cantidad);

const normal = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const filtrar = (destinos: Destino[], consulta: string) => {
  const palabras = normal(consulta).split(/\s+/).filter(Boolean);
  if (!palabras.length) return destinos;
  return destinos.filter((d) => { const texto = normal(`${d.titulo} ${d.detalle ?? ''}`); return palabras.every((p) => texto.includes(p)); });
};

function Fila({ destino, activo, onElegir }: { destino: Destino; activo: boolean; onElegir: () => void }) {
  const area = destino.area ? AREAS[destino.area] : null;
  const Icono = area?.icono ?? Sparkles;
  return <button type="button" role="option" aria-selected={activo} onClick={onElegir}
    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${activo ? 'bg-muted' : 'hover:bg-muted/60'}`}>
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${area?.chip ?? 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-300'}`}>
      <Icono className="h-4 w-4" aria-hidden="true" /></span>
    <span className="min-w-0"><span className="block truncate font-medium">{destino.titulo}</span>
      {destino.detalle && <span className="block truncate text-xs text-muted-foreground">{destino.detalle}</span>}</span>
  </button>;
}

/** «Ir a…» with Ctrl+K: every community and every area, the most used first. */
export function Buscador({ destinos }: { destinos: Destino[] }) {
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState('');
  const [activo, setActivo] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const tecla = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setAbierto(true); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  const lista = useMemo(() => {
    if (consulta.trim()) return filtrar(destinos, consulta).slice(0, 12);
    const usos = leerUsos();
    const primeros = masUsados(destinos, usos, 5);
    return [...primeros, ...destinos.filter((d) => !primeros.includes(d))].slice(0, 12);
  }, [destinos, consulta, abierto]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setActivo(0), [consulta, abierto]);
  const elegir = (destino: Destino | undefined) => {
    if (!destino) return;
    registrarUso(destino.clave); setAbierto(false); setConsulta(''); destino.ir();
  };

  return <>
    <button type="button" onClick={() => setAbierto(true)}
      className="flex w-full items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm text-muted-foreground hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      <Search className="h-4 w-4" aria-hidden="true" /><span className="flex-1 text-left">Buscar o ir a…</span>
      <kbd className="hidden rounded border border-border px-1.5 text-[10px] font-semibold sm:inline">Ctrl K</kbd></button>
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogContent className="max-w-lg gap-0 p-0" onOpenAutoFocus={(event) => { event.preventDefault(); entrada.current?.focus(); }}>
        <DialogTitle className="sr-only">Buscar o ir a</DialogTitle>
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 focus-within:shadow-[inset_0_-2px_0_hsl(var(--ring))]">
          <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <input ref={entrada} value={consulta} onChange={(event) => setConsulta(event.target.value)} placeholder="Cobranza Mirador, reclamos, votación…"
            aria-label="Buscar" role="combobox" aria-expanded="true" aria-controls="atajos-lista"
            className="flex-1 bg-transparent text-base outline-none"
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') { event.preventDefault(); setActivo((i) => Math.min(lista.length - 1, i + 1)); }
              else if (event.key === 'ArrowUp') { event.preventDefault(); setActivo((i) => Math.max(0, i - 1)); }
              else if (event.key === 'Enter') { event.preventDefault(); elegir(lista[activo]); }
            }} /></div>
        <div id="atajos-lista" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
          {!consulta.trim() && masUsados(destinos, leerUsos(), 1).length > 0 && <p className="px-3 pb-1 pt-1 text-xs text-muted-foreground">Lo que más usás primero</p>}
          {lista.length ? lista.map((destino, i) => <Fila key={destino.clave} destino={destino} activo={i === activo} onElegir={() => elegir(destino)} />)
            : <p className="p-4 text-center text-sm text-muted-foreground">No encontramos nada con «{consulta}».</p>}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}

/** The four places this person opens the most, as big buttons on the home screen. */
export function MasUsados({ destinos }: { destinos: Destino[] }) {
  const lista = masUsados(destinos, leerUsos(), 4);
  if (!lista.length) return null;
  return <section aria-label="Lo que más usás" className="mb-5">
    <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Lo que más usás</h2>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{lista.map((destino) => {
      const area = destino.area ? AREAS[destino.area] : null;
      const Icono = area?.icono ?? Sparkles;
      return <button key={destino.clave} type="button" onClick={() => { registrarUso(destino.clave); destino.ir(); }}
        className={`rounded-2xl border border-border border-l-4 bg-card p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${area?.borde ?? 'border-l-indigo-500'}`}>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${area?.chip ?? 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-200'}`}><Icono className="h-5 w-5" aria-hidden="true" /></span>
        <span className="mt-2 block truncate font-semibold">{destino.titulo}</span>
        {destino.detalle && <span className="block truncate text-xs text-muted-foreground">{destino.detalle}</span>}
      </button>;
    })}</div>
  </section>;
}
