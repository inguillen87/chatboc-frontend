import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Keyboard } from 'lucide-react';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';

/**
 * One-key shortcuts for the whole panel.
 *
 * A screen does not register anything: the button (or field) that already does
 * the job declares `data-atajo="r"` and `data-atajo-nombre="Responder"`. The key,
 * the command search (Ctrl+K) and the help card all read it from there, so a
 * shortcut can never do something the visible button would not do.
 */
export interface AccionEnPantalla { tecla: string; nombre: string; ejecutar: () => void }

const seVe = (el: HTMLElement) => (typeof el.checkVisibility === 'function' ? el.checkVisibility() : true);
const sePuede = (el: HTMLElement) => !el.matches(':disabled, [aria-disabled="true"]') && !el.closest('[inert], [aria-hidden="true"]') && seVe(el);

function ejecutar(el: HTMLElement) {
  el.focus();
  if (el.matches('input, textarea')) return;
  // Menus open from the keyboard with the arrow, exactly as a person would do it.
  if (el.getAttribute('aria-haspopup') === 'menu') el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  else el.click();
}

export function leerAccionesEnPantalla(): AccionEnPantalla[] {
  const vistas = new Map<string, AccionEnPantalla>();
  document.querySelectorAll<HTMLElement>('[data-atajo]').forEach((el) => {
    const tecla = (el.dataset.atajo ?? '').toLowerCase();
    if (!tecla || vistas.has(tecla) || !sePuede(el)) return;
    const nombre = el.dataset.atajoNombre || el.getAttribute('aria-label') || el.textContent?.trim() || '';
    if (nombre) vistas.set(tecla, { tecla, nombre, ejecutar: () => ejecutar(el) });
  });
  return [...vistas.values()];
}

const CLAVE = 'chatboc.panel.atajos.v1';
const oyentes = new Set<() => void>();
const activos = () => { try { return localStorage.getItem(CLAVE) !== 'no'; } catch { return true; } };
const guardar = (si: boolean) => { try { localStorage.setItem(CLAVE, si ? 'si' : 'no'); } catch { /* private mode */ } oyentes.forEach((f) => f()); };
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

const ESCRIBIENDO = 'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"], [role="listbox"], [role="menu"]';
const HAY_ALGO_ABIERTO = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]';

const ABRIR_AYUDA = 'chatboc:atajos';
export const abrirAyudaDeAtajos = () => window.dispatchEvent(new Event(ABRIR_AYUDA));

const Tecla = ({ children }: { children: React.ReactNode }) => (
  <kbd className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-md border border-border bg-muted px-1.5 font-sans text-xs font-semibold text-foreground shadow-[inset_0_-1px_0_hsl(var(--border))]">{children}</kbd>
);

/** Listens to the keys and shows the help card with «?». Draws nothing until asked. */
export function AtajosDeTeclado() {
  const encendidos = useSyncExternalStore(suscribir, activos, () => true);
  const [ayuda, setAyuda] = useState<AccionEnPantalla[] | null>(null);

  useEffect(() => {
    const mostrar = () => setAyuda(leerAccionesEnPantalla());
    const tecla = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.key.length !== 1) return;
      const origen = event.target instanceof Element ? event.target : null;
      if (origen?.closest(ESCRIBIENDO) || document.querySelector(HAY_ALGO_ABIERTO)) return;
      if (!activos()) return;
      if (event.key === '?') { event.preventDefault(); mostrar(); return; }
      const accion = leerAccionesEnPantalla().find((a) => a.tecla === event.key.toLowerCase());
      if (!accion) return;
      event.preventDefault();
      accion.ejecutar();
    };
    window.addEventListener('keydown', tecla);
    window.addEventListener(ABRIR_AYUDA, mostrar);
    return () => { window.removeEventListener('keydown', tecla); window.removeEventListener(ABRIR_AYUDA, mostrar); };
  }, []);

  return (
    <Dialog open={ayuda !== null} onOpenChange={(abierta) => { if (!abierta) setAyuda(null); }}>
      <DialogContent className="max-w-md gap-4">
        <div className="flex items-center gap-3 pr-8">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Keyboard className="h-5 w-5" aria-hidden="true" /></span>
          <div>
            <DialogTitle className="text-base">Atajos de teclado</DialogTitle>
            <DialogDescription>Funcionan cuando no estás escribiendo en un campo.</DialogDescription>
          </div>
        </div>
        <dl className="max-h-[50dvh] divide-y divide-border/70 overflow-y-auto rounded-xl border border-border/70">
          {[{ tecla: 'Ctrl K', nombre: 'Buscar o hacer algo en todo el panel' }, ...(encendidos ? [...(ayuda ?? []), { tecla: '?', nombre: 'Ver esta ayuda' }] : [])].map((a) => (
            <div key={a.tecla} className="flex min-h-11 items-center justify-between gap-4 px-3 py-1.5 text-sm">
              <dt className="text-foreground">{a.nombre}</dt>
              <dd className="flex shrink-0 gap-1">{(a.tecla.length > 1 ? a.tecla.split(' ') : [a.tecla.toUpperCase()]).map((t) => <Tecla key={t}>{t}</Tecla>)}</dd>
            </div>
          ))}
        </dl>
        {encendidos && ayuda?.length === 0 ? <p className="text-sm text-muted-foreground">Esta pantalla no tiene atajos propios todavía.</p> : null}
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-xl bg-muted/50 px-3 py-2 text-sm">
          <span><span className="block font-medium text-foreground">Atajos de una sola tecla</span>
            <span className="block text-xs text-muted-foreground">Apagalos si usás dictado por voz o se activan sin querer.</span></span>
          <Switch checked={encendidos} onCheckedChange={guardar} aria-label="Atajos de una sola tecla" />
        </label>
      </DialogContent>
    </Dialog>
  );
}
