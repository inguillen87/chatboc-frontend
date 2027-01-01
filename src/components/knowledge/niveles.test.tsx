import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { H3, H4, H5, SubidaDeTitulos } from './niveles';

afterEach(cleanup);

const Titulos = () => <><H3 id="a">Sección</H3><H4>Parte</H4><H5>Detalle</H5></>;

describe('section titles of the assistant workspace', () => {
  it('keep their own level where the page has a title above them', () => {
    render(<Titulos />);
    expect(screen.getByRole('heading', { level: 3, name: 'Sección' }).getAttribute('aria-level')).toBeNull();
    expect(screen.getByRole('heading', { level: 4, name: 'Parte' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 5, name: 'Detalle' })).toBeTruthy();
  });

  it('announce one level up where the assistant title is the page title, without changing the tag', () => {
    render(<SubidaDeTitulos value={1}><Titulos /></SubidaDeTitulos>);
    const seccion = screen.getByRole('heading', { level: 2, name: 'Sección' });
    expect(seccion.tagName).toBe('H3');
    expect(seccion.id).toBe('a');
    expect(screen.getByRole('heading', { level: 3, name: 'Parte' }).tagName).toBe('H4');
    expect(screen.getByRole('heading', { level: 4, name: 'Detalle' }).tagName).toBe('H5');
  });

  it('hands the element to a ref, as the workspace does to move focus to a title', () => {
    const ref = React.createRef<HTMLHeadingElement>();
    render(<H3 ref={ref} tabIndex={-1}>Con foco</H3>);
    expect(ref.current?.tagName).toBe('H3');
    expect(ref.current?.tabIndex).toBe(-1);
  });
});
