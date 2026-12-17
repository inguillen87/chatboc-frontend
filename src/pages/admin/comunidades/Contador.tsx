import React, { useEffect, useRef, useState } from 'react';
import { animate, useInView, useReducedMotion } from 'framer-motion';

/**
 * A number that counts up when it comes into view. With reduced motion it simply shows the value.
 * Screen readers always get the final value (the moving digits are hidden from them).
 */
export default function Contador({ valor, decimales = 0, sufijo = '', className }: {
  valor: number; decimales?: number; sufijo?: string; className?: string;
}) {
  const reducir = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const visto = useInView(ref, { once: true, margin: '-40px' });
  const [mostrado, setMostrado] = useState(reducir ? valor : 0);
  useEffect(() => {
    if (reducir) { setMostrado(valor); return undefined; }
    if (!visto) return undefined;
    const control = animate(0, valor, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: setMostrado });
    return () => control.stop();
  }, [valor, visto, reducir]);
  const formato = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
  return <span ref={ref} className={className}>
    <span aria-hidden="true">{formato(mostrado)}{sufijo}</span>
    <span className="sr-only">{formato(valor)}{sufijo}</span>
  </span>;
}
