import { LayoutGrid } from 'lucide-react';

import { categoryIcon } from './ProductPlaceholder';

export interface CategoriaTienda { value: string; label: string; count?: number | null }

/** Categories one tap away, each with its drawing. On a phone the row scrolls sideways instead of stacking up. */
export default function CategoriasTienda({ categorias, elegida, onElegir, todas }: {
  categorias: CategoriaTienda[]; elegida: string; onElegir: (value: string) => void; /** Value that means «no filter». */ todas: string;
}) {
  const opciones: CategoriaTienda[] = [{ value: todas, label: 'Todo' }, ...categorias];
  return (
    <div role="group" aria-label="Categorías" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-1 [&::-webkit-scrollbar]:hidden">
      {opciones.map((c) => {
        const Icono = c.value === todas ? LayoutGrid : categoryIcon(c.label);
        const activa = c.value === elegida;
        return (
          <button key={c.value} type="button" aria-pressed={activa} onClick={() => onElegir(c.value)}
            className={`group flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:[outline-offset:-3px] sm:min-h-10 ${
              activa ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:border-primary/60 hover:bg-primary/5'}`}>
            <Icono aria-hidden="true" className="h-4 w-4 transition-transform group-hover:scale-110 motion-reduce:transform-none" />
            {c.label}
            {typeof c.count === 'number' ? <span className="text-xs tabular-nums">{c.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
