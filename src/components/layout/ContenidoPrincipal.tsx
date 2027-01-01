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

type Props = Omit<React.HTMLAttributes<HTMLElement>, 'id' | 'role'> & { [dato: `data-${string}`]: string | boolean | undefined };

export default function ContenidoPrincipal({ className, children, ...resto }: Props) {
  const yaHay = useContext(YaHayPrincipal);
  if (yaHay) {
    // Un bloque sin rol no puede llevar nombre: si la página le puso uno, pasa a ser una región con ese nombre.
    const conNombre = Boolean(resto['aria-label'] || resto['aria-labelledby']);
    return <div role={conNombre ? 'region' : undefined} className={className} {...resto}>{children}</div>;
  }
  return <main id="main-content" tabIndex={-1} className={className} {...resto}>{children}</main>;
}
