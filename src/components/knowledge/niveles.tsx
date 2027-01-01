import React, { createContext, forwardRef, useContext } from 'react';

/**
 * How many levels the section titles of the assistant's workspace move up.
 *
 * In the panel the assistant's own title is the page's first-level title, so its sections — written as
 * third-level titles, right for the public page where the page has its own title above — skipped a level:
 * a screen reader jumping by second-level titles found none. There they announce one level up. The tag does
 * not change, so every style keyed on it stays as it is; on the public page nothing changes at all.
 */
const Subida = createContext(0);

export const SubidaDeTitulos = Subida.Provider;

type Props = React.HTMLAttributes<HTMLHeadingElement>;

const titulo = (Etiqueta: 'h3' | 'h4' | 'h5', nivel: number) => {
  const Titulo = forwardRef<HTMLHeadingElement, Props>((props, ref) => {
    const sube = useContext(Subida);
    return <Etiqueta ref={ref} aria-level={sube ? nivel - sube : undefined} {...props} />;
  });
  Titulo.displayName = Etiqueta.toUpperCase();
  return Titulo;
};

export const H3 = titulo('h3', 3);
export const H4 = titulo('h4', 4);
export const H5 = titulo('h5', 5);
