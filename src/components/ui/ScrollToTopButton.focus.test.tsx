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
});
