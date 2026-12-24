import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ScrollToTopButton from './ScrollToTopButton';

describe('Volver arriba', () => {
  it('moves focus to the top as well as scrolling, so a screen reader follows', () => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    render(<><main id="main-content"><h1>Inicio</h1></main><ScrollToTopButton showLabel /></>);
    Object.defineProperty(window, 'scrollY', { value: 900, configurable: true });
    act(() => { window.dispatchEvent(new Event('scroll')); });
    fireEvent.click(screen.getByRole('button', { name: 'Volver arriba' }));
    expect(window.scrollTo).toHaveBeenCalled();
    expect(document.getElementById('main-content')).toHaveFocus();
  });

  it('shrinks to its arrow on a phone while reading down and opens again on the way up, keeping its name', () => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    render(<ScrollToTopButton showLabel />);
    const move = (to: number) => { Object.defineProperty(window, 'scrollY', { value: to, configurable: true }); act(() => { window.dispatchEvent(new Event('scroll')); }); };
    move(900);
    const button = screen.getByRole('button', { name: 'Volver arriba' });
    expect(screen.getByText('Volver arriba')).toHaveClass('max-sm:hidden');
    expect(button).toHaveClass('min-h-11', 'min-w-11');
    move(905);                                                    // a tremor of the thumb changes nothing
    expect(screen.getByText('Volver arriba')).toHaveClass('max-sm:hidden');
    move(700);
    expect(screen.getByText('Volver arriba')).not.toHaveClass('max-sm:hidden');
    expect(screen.getByRole('button', { name: 'Volver arriba' })).toBe(button);
  });
});
