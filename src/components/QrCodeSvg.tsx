import { useMemo } from 'react';
import { qrMatrix } from '@/utils/qrMatrix';

/** A QR drawn as SVG, with a text alternative. Dark on white always, so phones can read it in any theme. */
export function QrCodeSvg({ value, label, size = 144 }: { value: string; label: string; size?: number }) {
  const path = useMemo(() => {
    const matrix = qrMatrix(value);
    let d = '';
    matrix.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
    return { d, size: matrix.length + 8 };
  }, [value]);
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${path.size} ${path.size}`}
      shapeRendering="crispEdges" className="rounded-md bg-white">
      <rect width={path.size} height={path.size} fill="#fff" />
      <path d={path.d} fill="#000" />
    </svg>
  );
}
