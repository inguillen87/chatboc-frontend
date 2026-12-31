import { useReducedMotion } from 'framer-motion';

import { useSitioPideMenosMovimiento } from './movimientoDelSitio';

/**
 * Hay que evitar el movimiento: lo pide el dispositivo (prefers-reduced-motion) o lo pide el sitio
 * («Menos movimiento» del botón de accesibilidad, «Sin movimiento» de la barra de un organismo).
 *
 * Las clases del sitio ya frenaban todo lo que se mueve por CSS. Lo que se mueve por código (demos que
 * avanzan solas, entradas animadas) solo miraba el dispositivo: quien lo pedía con un botón del sitio seguía
 * viendo movimiento. Este gancho es la única pregunta que hace falta hacer.
 */
export function useMovimientoReducido(): boolean {
  const dispositivo = useReducedMotion();
  const sitio = useSitioPideMenosMovimiento();
  return Boolean(dispositivo || sitio);
}
