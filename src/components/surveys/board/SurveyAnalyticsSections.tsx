import { useLayoutEffect, useRef, useState } from 'react';
import { Activity, BarChart3, ShieldCheck, SlidersHorizontal, type LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

export type AnalyticsSection = 'resultados' | 'rigor' | 'detalle' | 'operacion';

const SECTIONS: Array<{ value: AnalyticsSection; label: string; icon: LucideIcon }> = [
  { value: 'resultados', label: 'Resultados', icon: BarChart3 },
  { value: 'rigor', label: 'Rigor y ficha', icon: ShieldCheck },
  { value: 'detalle', label: 'Detalle y filtros', icon: SlidersHorizontal },
  { value: 'operacion', label: 'Operación', icon: Activity },
];

/** Four short views instead of one endless page; a sliding pill shows where you are. */
export function SurveyAnalyticsSections({ value, onChange }: { value: AnalyticsSection; onChange: (next: AnalyticsSection) => void }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const node = refs.current[value];
    if (node) setPill({ left: node.offsetLeft, width: node.offsetWidth });
  }, [value]);
  return (
    <nav aria-label="Vistas de la analítica" className="sticky top-2 z-20">
      <div role="tablist" className="relative mx-auto flex w-fit max-w-full gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/80 p-1 shadow-lg backdrop-blur">
        <span aria-hidden className="absolute inset-y-1 rounded-xl bg-white motion-safe:transition-all motion-safe:duration-300 motion-safe:ease-out"
          style={{ left: pill.left, width: pill.width }} />
        {SECTIONS.map(({ value: key, label, icon: Icon }) => (
          <button
            key={key}
            ref={(node) => { refs.current[key] = node; }}
            type="button"
            role="tab"
            aria-selected={value === key}
            onClick={() => onChange(key)}
            className={cn('relative z-10 inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition-colors',
              value === key ? 'text-slate-900' : 'text-slate-300 hover:text-white')}
          >
            <Icon className="h-4 w-4" aria-hidden /> {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

export default SurveyAnalyticsSections;
