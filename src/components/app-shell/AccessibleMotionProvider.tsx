import type { ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';

import { useSitioPideMenosMovimiento } from '@/hooks/movimientoDelSitio';

/**
 * Makes every framer-motion animation under the app root follow a request for less motion, wherever the
 * person made it:
 *  - on their device: with `reducedMotion="user"`, transform and layout animations are skipped for people who
 *    asked the operating system for less motion, while opacity and colour transitions are kept so state
 *    changes stay visible;
 *  - on the site: the accessibility button («Menos movimiento») or an organization's accessibility bar
 *    («Sin movimiento») switch it to "always" right away, for everyone under this provider.
 */
export function AccessibleMotionProvider({ children }: { children: ReactNode }) {
  const sitioQuieto = useSitioPideMenosMovimiento();
  return <MotionConfig reducedMotion={sitioQuieto ? 'always' : 'user'}>{children}</MotionConfig>;
}

export default AccessibleMotionProvider;
