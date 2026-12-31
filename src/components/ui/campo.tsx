import React from 'react';

/**
 * A field with its name always in sight. A placeholder used as the name vanishes with the first letter, and
 * whoever comes back to the form, magnifies the screen or loses the thread no longer knows what each box was for.
 * The name is a real label: a tap on it reaches the field and a screen reader says it.
 *
 * `detalle` completes the name only for a screen reader, for fields repeated in a list: everyone sees «Número»
 * next to its row, and whoever listens hears «Número del teléfono 2».
 */
export default function Campo({ etiqueta, detalle, className = '', children }: {
  etiqueta: string; detalle?: string; className?: string; children: React.ReactNode;
}) {
  return <label className={`grid content-start gap-1 text-xs font-medium text-foreground/80 ${className}`.trim()}>
    <span>{etiqueta}{detalle && <span className="sr-only"> {detalle}</span>}</span>{children}</label>;
}
