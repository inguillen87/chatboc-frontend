import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ tenant: null, currentSlug: 'qa-equipo' }) }));
vi.mock('@/hooks/useUser', () => ({ useUser: () => ({ user: { id: 1, name: 'Operadora Ejemplo' } }) }));

import ChatMessageBase from './ChatMessageBase';

const mensaje = (isBot: boolean) => ({ id: 1, text: 'Hola', isBot, timestamp: new Date('2026-12-31T18:37:00') }) as any;
const dibujar = (isBot: boolean, equipo?: { persona: string }) =>
  render(<ChatMessageBase message={mensaje(isBot)} isTyping={false} onButtonClick={vi.fn()} equipo={equipo} />).container.firstElementChild as HTMLElement;

describe('ChatMessageBase read by the team', () => {
  afterEach(cleanup);

  it('puts the person on the left under their own name, never under the operator\'s', () => {
    expect(dibujar(false, { persona: 'Ana Prueba' })).toHaveClass('justify-start');
    expect(screen.getByTestId('quien-escribe')).toHaveTextContent('Ana Prueba 31 dic, 18:37');
    expect(screen.queryByText('OE')).not.toBeInTheDocument();
  });

  it('puts the team\'s own replies on the right', () => {
    expect(dibujar(true, { persona: 'Ana Prueba' })).toHaveClass('justify-end');
    expect(screen.getByTestId('quien-escribe')).toHaveTextContent('Equipo');
  });

  it('leaves the person\'s chat window as it was', () => {
    expect(dibujar(true)).toHaveClass('justify-start');
    expect(screen.queryByTestId('quien-escribe')).not.toBeInTheDocument();
  });
});
