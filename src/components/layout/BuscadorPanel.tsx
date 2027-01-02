import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock3, CornerDownLeft, Keyboard, Search, Zap, type LucideIcon } from 'lucide-react';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { abrirAyudaDeAtajos, leerAccionesEnPantalla } from '@/components/layout/AtajosDeTeclado';
import { plano } from '@/utils/buscar';
import { cn } from '@/lib/utils';

export interface DestinoPanel {
  id: string; label: string; icon: LucideIcon; detalle?: string;
  /** Other words people use for the same thing. */
  palabras?: string;
  to?: string; accion?: () => void;
  /** The key that does the same without opening the search. */
  tecla?: string;
  /** What it belongs to. Without one it is a place of the panel. */
  grupo?: 'pantalla' | 'registro';
}
/** Looks for records (cases, people) on the server while the person types. */
export type BuscarRegistros = (consulta: string) => Promise<DestinoPanel[]>;

const TITULOS = { pantalla: 'En esta pantalla', registro: 'Casos y personas', lugar: 'Ir a' } as const;
const AYUDA: DestinoPanel = { id: 'ver-atajos', label: 'Atajos de teclado', icon: Keyboard, tecla: '?', palabras: 'teclas ayuda rapido', accion: abrirAyudaDeAtajos };
const grupoDe = (d: DestinoPanel) => d.grupo ?? 'lugar';

const CLAVE = 'chatboc.panel.recientes.v1';
/** What this device opened last: only the ids of places, never names or data. */
const leerRecientes = (): string[] => { try { const v = JSON.parse(localStorage.getItem(CLAVE) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const recordar = (id: string) => { try { localStorage.setItem(CLAVE, JSON.stringify([id, ...leerRecientes().filter((x) => x !== id)].slice(0, 4))); } catch { /* private mode */ } };

/** Name first, then other words and description. Every word typed has to appear somewhere. */
export function buscarDestinos(destinos: DestinoPanel[], consulta: string) {
  const palabras = plano(consulta).split(/\s+/).filter(Boolean);
  if (!palabras.length) return destinos;
  return destinos.map((d) => {
    const nombre = plano(d.label); const todo = `${nombre} ${plano(d.palabras ?? '')} ${plano(d.detalle ?? '')}`;
    if (!palabras.every((p) => todo.includes(p))) return null;
    return { d, puntos: nombre.startsWith(palabras[0]) ? 0 : palabras.every((p) => nombre.includes(p)) ? 1 : 2 };
  }).filter((x): x is { d: DestinoPanel; puntos: number } => x !== null).sort((a, b) => a.puntos - b.puntos).map((x) => x.d);
}

/** «Buscar» in the header of the panel (Ctrl+K): type what you need and go, without opening menus. */
export function BuscadorPanel({ destinos, buscarRegistros, compacto = false }: { destinos: DestinoPanel[]; buscarRegistros?: BuscarRegistros; compacto?: boolean }) {
  const navigate = useNavigate();
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState('');
  const [activo, setActivo] = useState(0);
  const [recientes, setRecientes] = useState<string[]>([]);
  const [acciones, setAcciones] = useState<DestinoPanel[]>([]);
  const [registros, setRegistros] = useState<{ consulta: string; items: DestinoPanel[] }>({ consulta: '', items: [] });
  const [buscando, setBuscando] = useState(false);
  // What was chosen runs once the window has closed, so the focus lands where the action leaves it.
  const pendiente = useRef<(() => void) | null>(null);

  const abrir = () => { setConsulta(''); setActivo(0); setRecientes(leerRecientes());
    // Read before opening: once the window is open the screen behind it is out of reach.
    setAcciones(leerAccionesEnPantalla().map((a) => ({ id: `accion-${a.tecla}`, label: a.nombre, icon: Zap, tecla: a.tecla, grupo: 'pantalla', accion: a.ejecutar })));
    setAbierto(true); };
  useEffect(() => {
    if (compacto) return; // the phone button and the wide one are both drawn: only one listens
    const tecla = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k') { event.preventDefault(); abrir(); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [compacto]);

  const texto = consulta.trim();
  useEffect(() => {
    if (!abierto || !buscarRegistros || texto.length < 2) { setBuscando(false); return; }
    let vigente = true;
    setBuscando(true);
    const espera = window.setTimeout(() => {
      buscarRegistros(texto)
        .then((items) => { if (vigente) setRegistros({ consulta: texto, items }); })
        .catch(() => { if (vigente) setRegistros({ consulta: texto, items: [] }); })
        .finally(() => { if (vigente) setBuscando(false); });
    }, 250);
    return () => { vigente = false; window.clearTimeout(espera); };
  }, [abierto, buscarRegistros, texto]);

  const resultados = useMemo(() => {
    const lugares = [...destinos, AYUDA];
    if (texto) return [...buscarDestinos(acciones, texto), ...buscarDestinos(lugares, texto), ...(registros.consulta === texto ? registros.items : [])];
    const primero = recientes.map((r) => destinos.find((d) => d.id === r)).filter((d): d is DestinoPanel => Boolean(d));
    return [...acciones, ...primero, ...lugares.filter((d) => !primero.includes(d))];
  }, [acciones, destinos, recientes, registros, texto]);

  const elegir = (d?: DestinoPanel) => {
    if (!d) return;
    if (!d.grupo) recordar(d.id); // only places: never a case or a person
    if (d.accion && (d.grupo === 'pantalla' || d === AYUDA)) pendiente.current = d.accion;
    setAbierto(false);
    if (d.to) navigate(d.to); else if (d.accion && !pendiente.current) d.accion();
  };
  const mover = (i: number) => { setActivo(i); document.getElementById(`${id}-${i}`)?.scrollIntoView?.({ block: 'nearest' }); };

  if (!destinos.length) return null;
  return (
    <>
      <button type="button" onClick={abrir} aria-haspopup="dialog" aria-label="Buscar en el panel" aria-keyshortcuts="Control+K"
        className={cn('group inline-flex min-h-11 items-center gap-2 rounded-[8px] border border-border/70 bg-card/80 text-sm text-muted-foreground shadow-sm transition-colors hover:border-primary/60 hover:text-foreground', compacto ? 'w-11 justify-center' : 'px-3')}>
        <Search className="h-4 w-4 transition-transform group-hover:scale-110 motion-reduce:transform-none" aria-hidden="true" />
        {compacto ? null : <><span className="lg:min-w-28 lg:text-left">Buscar</span><kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-xs text-foreground lg:inline">Ctrl K</kbd></>}
      </button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="top-[12%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0"
          onCloseAutoFocus={(event) => { const f = pendiente.current; if (!f) return; event.preventDefault(); pendiente.current = null; f(); }}>
          <DialogTitle className="sr-only">Buscar en el panel</DialogTitle>
          <DialogDescription className="sr-only">Escribí lo que necesitás y elegí con las flechas y Enter.</DialogDescription>
          <div className="flex items-center gap-2 border-b border-border px-4 pr-12">
            <Search className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <input autoFocus role="combobox" aria-expanded="true" aria-controls={`${id}-lista`} aria-autocomplete="list" aria-label="¿Qué necesitás hacer?"
              aria-activedescendant={resultados[activo] ? `${id}-${activo}` : undefined} value={consulta} placeholder="¿Qué necesitás hacer?"
              onChange={(e) => { setConsulta(e.target.value); setActivo(0); }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' && resultados.length) { e.preventDefault(); mover((activo + 1) % resultados.length); }
                else if (e.key === 'ArrowUp' && resultados.length) { e.preventDefault(); mover((activo - 1 + resultados.length) % resultados.length); }
                else if (e.key === 'Enter') { e.preventDefault(); elegir(resultados[activo]); }
              }}
              className="my-1.5 h-11 w-full rounded-lg bg-transparent px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:[outline-offset:-3px]" />
          </div>
          <p role="status" className="sr-only">{buscando ? 'Buscando…' : texto ? `${resultados.length} ${resultados.length === 1 ? 'resultado' : 'resultados'}.` : ''}</p>
          <ul id={`${id}-lista`} role="listbox" aria-label="Resultados" className="max-h-[min(24rem,55dvh)] overflow-y-auto p-2">
            {resultados.map((d, i) => {
              const Icono = d.icon;
              const reciente = !texto && recientes.includes(d.id);
              const empieza = i === 0 || grupoDe(resultados[i - 1]) !== grupoDe(d);
              return (
                <React.Fragment key={d.id}>
                {empieza ? <li role="presentation" className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground">{TITULOS[grupoDe(d)]}</li> : null}
                <li id={`${id}-${i}`} role="option" aria-selected={i === activo} onClick={() => elegir(d)} onPointerMove={() => setActivo(i)}
                  className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 py-2', i === activo && 'bg-primary/10')}>
                  <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors', i === activo ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}><Icono className="h-4 w-4" aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-foreground">{d.label}</span>
                    {d.detalle ? <span className="block text-xs text-muted-foreground">{d.detalle}</span> : null}</span>
                  {reciente ? <Clock3 className="h-4 w-4 text-muted-foreground" aria-label="Usado hace poco" role="img" /> : null}
                  {d.tecla ? <kbd className="inline-flex min-h-6 min-w-6 items-center justify-center rounded border border-border bg-muted px-1.5 font-sans text-xs font-semibold text-foreground" aria-label={`Tecla ${d.tecla}`}>{d.tecla.toUpperCase()}</kbd> : null}
                  {i === activo ? <CornerDownLeft className="h-4 w-4 text-primary" aria-hidden="true" /> : null}
                </li>
                </React.Fragment>
              );
            })}
          </ul>
          {buscando ? <div className="h-0.5 overflow-hidden bg-primary/10" aria-hidden="true"><div className="h-full w-1/3 animate-pulse bg-primary motion-reduce:animate-none" /></div> : null}
          {!resultados.length && !buscando ? <p className="px-4 pb-6 pt-2 text-sm text-muted-foreground">No encontramos «{consulta.trim()}». Probá con otra palabra, por ejemplo «reclamos» o «WhatsApp».</p> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
