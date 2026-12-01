import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { TenantAccessibilityBar, TenantAccessibilityProvider } from './TenantAccessibilityBar';

describe('reading aids', () => {
  beforeEach(() => { window.localStorage.clear(); document.documentElement.className = ''; });
  it('toggles comfortable spacing, the reading guide and no motion, and remembers them', () => {
    const view = render(<TenantAccessibilityProvider><TenantAccessibilityBar /></TenantAccessibilityProvider>);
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
});
