import { useSyncExternalStore } from 'react';

/**
 * «Menos movimiento» pedido con un botón del sitio, no en el dispositivo: el botón de accesibilidad
 * («Menos movimiento», clase `a11y-reduced-motion`) o la barra de accesibilidad de un organismo
 * («Sin movimiento», clase `a11y-still`). Quien enciende cualquiera de los dos cambia la clase de <html>;
 * acá se la escucha, sin depender de quién la cambió.
 *
 * Sin dependencias: lo puede usar cualquier parte del sitio (mapas incluidos) sin arrastrar la biblioteca
 * de animaciones.
 */
const CLASES = ['a11y-reduced-motion', 'a11y-still'];

export const sitioPideMenosMovimiento = (): boolean =>
  typeof document !== 'undefined' && CLASES.some((clase) => document.documentElement.classList.contains(clase));

const oyentes = new Set<() => void>();
let observador: MutationObserver | null = null;

const suscribir = (avisar: () => void) => {
  oyentes.add(avisar);
  if (!observador && typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    observador = new MutationObserver(() => oyentes.forEach((oyente) => oyente()));
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  return () => {
    oyentes.delete(avisar);
    if (!oyentes.size && observador) {
      observador.disconnect();
      observador = null;
    }
  };
};

/** El sitio tiene encendido «Menos movimiento» o «Sin movimiento». Se actualiza al cambiar el botón. */
export function useSitioPideMenosMovimiento(): boolean {
  return useSyncExternalStore(suscribir, sitioPideMenosMovimiento, () => false);
}

/** Para preguntar en el momento (al desplazar, al iniciar un efecto): lo pide el dispositivo o lo pide el sitio. */
export const movimientoReducidoAhora = (): boolean =>
  (typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches))
  || sitioPideMenosMovimiento();
