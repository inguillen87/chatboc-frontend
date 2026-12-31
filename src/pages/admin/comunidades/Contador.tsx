import React, { useEffect, useRef, useState } from 'react';
import { animate, useInView } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';

/**
 * A number that counts up when it comes into view, and from its old value when it changes. With reduced motion it simply shows the value.
 * Screen readers always get the final value (the moving digits are hidden from them).
 */
export default function Contador({ valor, decimales = 0, sufijo = '', className, formato: propio }: {
  valor: number; decimales?: number; sufijo?: string; className?: string;
  /** How to write each step, e.g. as money; by default a number with the given decimals. */
  formato?: (n: number) => string;
}) {
  const reducir = useMovimientoReducido();
  const ref = useRef<HTMLSpanElement>(null);
  const visto = useInView(ref, { once: true, margin: '-40px' });
  const [mostrado, setMostrado] = useState(reducir ? valor : 0);
  const desde = useRef(0);
  useEffect(() => {
    if (reducir) { setMostrado(valor); return undefined; }
    if (!visto) return undefined;
    // From the last value shown, so a new total climbs from the old one instead of starting over.
    const control = animate(desde.current, valor, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: setMostrado,
      onComplete: () => { desde.current = valor; } });
    return () => { desde.current = valor; control.stop(); };
  }, [valor, visto, reducir]);
  const formato = propio ?? ((n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }));
  return <span ref={ref} className={className}>
    <span aria-hidden="true">{formato(mostrado)}{sufijo}</span>
    <span className="sr-only">{formato(valor)}{sufijo}</span>
  </span>;
}
