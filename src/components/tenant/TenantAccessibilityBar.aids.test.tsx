import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { TenantAccessibilityBar, TenantAccessibilityProvider } from './TenantAccessibilityBar';

describe('reading aids', () => {
  beforeEach(() => { window.localStorage.clear(); document.documentElement.className = ''; });
  it('toggles comfortable spacing, the reading guide and no motion, and remembers them', () => {
    const view = render(<TenantAccessibilityProvider><TenantAccessibilityBar /></TenantAccessibilityProvider>);
    fireEvent.click(screen.getByRole('button', { name: /^Accesibilidad/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Espaciado cómodo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sin animaciones' }));
    expect(document.documentElement).toHaveClass('a11y-spacing', 'a11y-still');
    fireEvent.click(screen.getByRole('button', { name: 'Guía de lectura' }));
    fireEvent.pointerMove(window, { clientY: 200 });
    expect(screen.getByRole('button', { name: 'Guía de lectura' })).toHaveAttribute('aria-pressed', 'true');
    view.unmount();
    render(<TenantAccessibilityProvider><TenantAccessibilityBar /></TenantAccessibilityProvider>);
    expect(screen.getByRole('button', { name: 'Espaciado cómodo' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('starts closed: one control before the content, with the aids behind it', () => {
    render(<TenantAccessibilityProvider><TenantAccessibilityBar /></TenantAccessibilityProvider>);
    const toggle = screen.getByRole('button', { name: /^Accesibilidad/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Letra grande' })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Letra clara' })).toBeInTheDocument();
  });

  it('applies a quick profile, announces it, and resets every aid', () => {
    render(<TenantAccessibilityProvider><TenantAccessibilityBar /></TenantAccessibilityProvider>);
    fireEvent.click(screen.getByRole('button', { name: /^Accesibilidad/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Dislexia/ }));
    expect(document.documentElement).toHaveClass('a11y-legible', 'a11y-spacing', 'a11y-ruler');
    expect(screen.getByRole('button', { name: 'Letra clara' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Perfil Dislexia aplicado');
    fireEvent.click(screen.getByRole('button', { name: /^Concentración/ }));
    expect(document.documentElement).toHaveClass('a11y-focus', 'a11y-still');
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer' }));
    for (const name of ['a11y-legible', 'a11y-spacing', 'a11y-ruler', 'a11y-focus', 'a11y-still'])
      expect(document.documentElement).not.toHaveClass(name);
    expect(screen.getByRole('status')).toHaveTextContent('Se quitaron todas las ayudas');
  });
});
