import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import BienvenidaVecino, { BIENVENIDA_VISTA } from './BienvenidaVecino';
import { IdiomaContext } from './idioma';

const montar = (idioma: 'es' | 'pt' | 'en' = 'es') => render(<IdiomaContext.Provider value={idioma}>
  <BienvenidaVecino nombre="Marta Quiroga (demo)" comunidad="Edificio Sintético" /></IdiomaContext.Provider>);

describe('BienvenidaVecino', () => {
  beforeEach(() => window.localStorage.clear());

  it('welcomes a neighbour by first name the first time, and only then', () => {
    const primera = montar();
    expect(screen.getByRole('dialog', { name: '¡Hola, Marta! Este es tu portal' })).toBeInTheDocument();
    expect(screen.getByText('Todo lo de Edificio Sintético, en tu teléfono.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Empezar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.localStorage.getItem(BIENVENIDA_VISTA)).toBe('1');
    primera.unmount();
    montar();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('speaks the neighbour\'s language', () => {
    montar('pt');
    expect(screen.getByRole('dialog', { name: 'Olá, Marta! Este é o seu portal' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Começar' })).toBeInTheDocument();
  });
});
