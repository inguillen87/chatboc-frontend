import React, { createContext, useContext } from 'react';

/**
 * Una página tiene un solo contenido principal (`<main>`). El marco común del sitio ya lo pone; las páginas
 * que además escribían el suyo quedaban con dos, uno dentro del otro, y un lector de pantalla ofrecía dos
 * «contenido principal» (y, en un caso, dos elementos con el mismo id).
 *
 * `ContenidoPrincipal` es el `<main>` de la página solo cuando nadie más lo puso: dentro del marco común es
 * un bloque cualquiera; fuera de él (otra cáscara, una prueba) sigue siendo el principal, con el id al que
 * apunta «Saltar al contenido principal».
 */
const YaHayPrincipal = createContext(false);

/** Lo usa el marco que ya escribió el `<main>`. */
export function DentroDelPrincipal({ children }: { children: React.ReactNode }) {
  return <YaHayPrincipal.Provider value>{children}</YaHayPrincipal.Provider>;
}

export default function ContenidoPrincipal({ className, children }: { className?: string; children: React.ReactNode }) {
  const yaHay = useContext(YaHayPrincipal);
  if (yaHay) return <div className={className}>{children}</div>;
  return <main id="main-content" tabIndex={-1} className={className}>{children}</main>;
}
