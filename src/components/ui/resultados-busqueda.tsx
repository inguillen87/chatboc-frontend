import React from 'react';

/**
 * Lo que una búsqueda encontró: dicho en voz alta siempre, y mostrado cuando no encontró nada.
 *
 * Quien usa un lector de pantalla escribe en el buscador y no ve que la lista se achicó: acá se le avisa,
 * sin interrumpirlo, cuántos quedaron (WCAG 4.1.3, mensajes de estado). Y cuando no queda ninguno, en vez
 * de una tabla vacía se ve por qué y cómo volver a verlos todos.
 *
 * La región de aviso está siempre en la página (vacía mientras no se busca): un lector de pantalla solo
 * anuncia los cambios de una región que ya existía.
 */
export default function ResultadosBusqueda({ activa, cantidad, total, uno, varios, buscado = '', onBorrar, className = '' }: {
  /** Hay una búsqueda escrita o un filtro elegido. */
  activa: boolean;
  /** Cuántos quedaron a la vista. */
  cantidad: number;
  /** Cuántos hay sin filtrar. */
  total: number;
  /** El nombre de lo que se lista, en singular y en plural: «unidad», «unidades». */
  uno: string;
  varios: string;
  /** Lo que se escribió, para decirlo en el aviso. */
  buscado?: string;
  /** Vuelve a mostrar todo. */
  onBorrar?: () => void;
  className?: string;
}) {
  const texto = buscado.trim();
  const aviso = !activa ? ''
    : cantidad === 0 ? `Sin resultados: no hay ${varios} que coincidan.`
      : `${cantidad} de ${total} ${cantidad === 1 ? uno : varios}.`;
  return <>
    <p role="status" className="sr-only">{aviso}</p>
    {activa && cantidad === 0 && (
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-muted/30 p-4 text-sm ${className}`.trim()}>
        <p className="text-foreground">
          {texto ? <>No hay {varios} que coincidan con <strong className="font-semibold">«{texto}»</strong>.</> : <>No hay {varios} en este filtro.</>}
          {texto && <span className="block text-muted-foreground">Se busca sin distinguir mayúsculas ni tildes.</span>}
        </p>
        {onBorrar && (
          <button type="button" onClick={onBorrar}
            className="min-h-10 rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            Ver todo
          </button>
        )}
      </div>
    )}
  </>;
}
