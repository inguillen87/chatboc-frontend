import React, { useRef, useState } from 'react';
import { Bot, MessageCircle, PackageCheck, Route, ShoppingBag, UserRound, Users, Vote, type LucideIcon } from 'lucide-react';

import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { cn } from '@/lib/utils';

export type EstadoNodo = 'activo' | 'falta' | 'neutro';
export interface RamaDelCanal { id: 'reclamos' | 'pedidos' | 'catalogo' | 'encuestas'; label: string; activo: boolean }

interface Props { canalActivo: boolean; canalDetalle: string; entradasActivas: boolean; ramas: RamaDelCanal[]; onIr: (vista: string) => void }

interface Nodo { id: string; label: string; detalle: string; icon: LucideIcon; estado: EstadoNodo; ir?: string; accion?: string; x: number; y: number; mx: number; my: number; fondo: number }

const ICONOS: Record<RamaDelCanal['id'], LucideIcon> = { reclamos: Route, pedidos: PackageCheck, catalogo: ShoppingBag, encuestas: Vote };
const VISTAS: Record<RamaDelCanal['id'], string> = { reclamos: 'seguimiento', pedidos: 'seguimiento', catalogo: 'contenidos', encuestas: 'contenidos' };
const PALABRA: Record<EstadoNodo, string> = { activo: 'Activo', falta: 'Falta configurar', neutro: '' };

/** Curve between two points, in the direction the drawing flows. */
const curva = (a: [number, number], b: [number, number], vertical: boolean) => vertical
  ? `M${a[0]} ${a[1]} C${a[0]} ${(a[1] + b[1]) / 2}, ${b[0]} ${(a[1] + b[1]) / 2}, ${b[0]} ${b[1]}`
  : `M${a[0]} ${a[1]} C${(a[0] + b[0]) / 2} ${a[1]}, ${(a[0] + b[0]) / 2} ${b[1]}, ${b[0]} ${b[1]}`;

/**
 * The channel at a glance: where a message goes and which part is still missing. Each piece is a button that
 * opens its settings. The drawing leans towards the mouse and lights the path of the piece under it; the same
 * happens with keyboard focus, and nothing moves for whoever asked for less motion.
 */
export function MapaDelCanal({ canalActivo, canalDetalle, entradasActivas, ramas, onIr }: Props) {
  const quieto = useMovimientoReducido();
  const caja = useRef<HTMLDivElement>(null);
  const [mirado, setMirado] = useState<string | null>(null);

  const paso = ramas.length > 1 ? 76 / (ramas.length - 1) : 0;
  const nodos: Nodo[] = [
    { id: 'persona', label: 'La persona', detalle: 'Escribe, manda un audio o comparte su ubicación.', icon: UserRound, estado: 'neutro', x: 9, y: 50, mx: 50, my: 8, fondo: 6 },
    { id: 'whatsapp', label: 'WhatsApp', detalle: canalDetalle, icon: MessageCircle, estado: canalActivo ? 'activo' : 'falta', ir: 'conexion', accion: 'Abrir la conexión', x: 30, y: 50, mx: 50, my: 29, fondo: 10 },
    { id: 'asistente', label: 'Asistente', detalle: entradasActivas ? 'Entiende lo que le mandan y responde.' : 'Falta elegir qué puede recibir: texto, audio, fotos.', icon: Bot, estado: entradasActivas ? 'activo' : 'falta', ir: 'conversacion', accion: 'Abrir la conversación', x: 51, y: 50, mx: 50, my: 50, fondo: 14 },
    ...ramas.map((r, i): Nodo => ({
      id: r.id, label: r.label, icon: ICONOS[r.id], estado: r.activo ? 'activo' : 'falta', ir: VISTAS[r.id], accion: 'Abrir su configuración',
      detalle: r.activo ? 'La persona ya lo puede usar desde el chat.' : 'Todavía no está disponible en el chat.',
      x: 73, y: ramas.length > 1 ? 12 + paso * i : 50,
      // Narrow: two columns, so four pieces never overlap.
      mx: ramas.length > 1 ? (i % 2 ? 74 : 26) : 50, my: ramas.length > 2 ? 65 + Math.floor(i / 2) * 13 : 71, fondo: 9,
    })),
    { id: 'equipo', label: 'Tu equipo', detalle: 'Recibe lo que necesita una persona y lo resuelve.', icon: Users, estado: 'neutro', x: 93, y: 50, mx: 50, my: 92, fondo: 6 },
  ];
  const ids = ramas.map((r) => r.id as string);
  const por = Object.fromEntries(nodos.map((n) => [n.id, n]));
  const lineas = [['persona', 'whatsapp'], ['whatsapp', 'asistente'], ...(ids.length ? ids.flatMap((id) => [['asistente', id], [id, 'equipo']]) : [['asistente', 'equipo']])];
  const enCamino = ([a, b]: string[]) => !mirado || a === mirado || b === mirado || (!ids.includes(a) && !ids.includes(b)) || !ids.includes(mirado);
  const actual = mirado ? por[mirado] : null;
  const faltan = nodos.filter((n) => n.estado === 'falta');

  const mover = (event: React.PointerEvent) => {
    if (quieto || event.pointerType === 'touch' || !caja.current) return;
    const r = caja.current.getBoundingClientRect();
    const x = (event.clientX - r.left) / r.width; const y = (event.clientY - r.top) / r.height;
    caja.current.style.setProperty('--luz-x', `${x * 100}%`); caja.current.style.setProperty('--luz-y', `${y * 100}%`);
    caja.current.style.setProperty('--px', String(x - 0.5)); caja.current.style.setProperty('--py', String(y - 0.5));
  };
  const soltar = () => { setMirado(null); caja.current?.style.setProperty('--px', '0'); caja.current?.style.setProperty('--py', '0'); };

  const dibujo = (vertical: boolean) => (
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className={cn('absolute inset-0 h-full w-full', vertical ? 'sm:hidden' : 'hidden sm:block')}>
      {lineas.map((l) => {
        const [a, b] = [por[l[0]], por[l[1]]];
        const d = vertical ? curva([a.mx, a.my], [b.mx, b.my], true) : curva([a.x, a.y], [b.x, b.y], false);
        const abierta = a.estado !== 'falta' && b.estado !== 'falta';
        return <path key={l.join('-')} d={d} fill="none" vectorEffect="non-scaling-stroke" strokeWidth={mirado && enCamino(l) ? 3 : 2} strokeLinecap="round"
          strokeDasharray={abierta ? '7 7' : '2 7'} style={{ opacity: enCamino(l) ? 1 : 0.2 }}
          className={cn('transition-opacity duration-200', abierta ? 'stroke-primary' : 'stroke-muted-foreground/60', abierta && !quieto && 'mapa-canal-flujo')} />;
      })}
    </svg>
  );

  return (
    <section aria-label="Mapa del canal" className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
      <div ref={caja} onPointerMove={mover} onPointerLeave={soltar}
        className="relative h-[29rem] [--luz-x:50%] [--luz-y:50%] [--px:0] [--py:0] sm:h-[19rem]"
        style={{ backgroundImage: 'radial-gradient(22rem circle at var(--luz-x) var(--luz-y), hsl(var(--primary) / 0.12), transparent 70%)' }}>
        {dibujo(false)}{dibujo(true)}
        {nodos.map((n) => {
          const Icono = n.icon;
          const clases = cn('mapa-canal-nodo absolute z-10 flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-xl border bg-background px-2.5 py-1.5 text-left text-xs font-semibold text-foreground shadow-sm transition-[border-color,box-shadow] duration-200 sm:text-sm',
            n.estado === 'falta' ? 'border-dashed border-amber-500' : 'border-border', n.ir && 'hover:border-primary hover:shadow-md', mirado === n.id && 'border-primary shadow-md');
          const estilo = { '--dx': `${n.x}%`, '--dy': `${n.y}%`, '--mx': `${n.mx}%`, '--my': `${n.my}%`, '--fondo': `${n.fondo}px` } as React.CSSProperties;
          const dentro = <><span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', n.estado === 'falta' ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200' : 'bg-primary/10 text-primary')}><Icono className="h-4 w-4" aria-hidden="true" /></span>
            <span className="whitespace-nowrap">{n.label}{PALABRA[n.estado] ? <span className="sr-only">: {PALABRA[n.estado]}</span> : null}</span>
            {n.estado !== 'neutro' ? <span aria-hidden="true" className={cn('h-2 w-2 shrink-0 rounded-full', n.estado === 'activo' ? 'bg-emerald-500' : 'bg-amber-500')} /> : null}</>;
          return n.ir
            ? <button key={n.id} type="button" className={clases} style={estilo} onPointerEnter={() => setMirado(n.id)} onFocus={() => setMirado(n.id)} onBlur={() => setMirado(null)} onClick={() => onIr(n.ir!)}>{dentro}</button>
            : <div key={n.id} className={clases} style={estilo} onPointerEnter={() => setMirado(n.id)}>{dentro}</div>;
        })}
      </div>
      <div className="flex min-h-12 items-center border-t border-border/70 bg-muted/30 px-4 py-2 text-sm text-muted-foreground">
        {actual
          ? <span><strong className="text-foreground">{actual.label}.</strong> {actual.detalle}{actual.accion ? ` Tocá para: ${actual.accion.toLowerCase()}.` : ''}</span>
          : faltan.length
            ? <span>Falta configurar: <strong className="text-foreground">{faltan.map((n) => n.label).join(', ')}</strong>. Tocá cada parte para completarla.</span>
            : <span>Todo el recorrido está activo. Tocá una parte para ver su configuración.</span>}
      </div>
    </section>
  );
}
