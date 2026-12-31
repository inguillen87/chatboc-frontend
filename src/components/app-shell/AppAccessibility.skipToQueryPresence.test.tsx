import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppAccessibility } from '@/components/app-shell/AppAccessibility';

vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ hostBinding: null }) }));
vi.mock('@/components/chat/AccessibilityToggle', () => ({
  default: () => <button type="button">Accesibilidad</button>,
  ACCESSIBILITY_INTENT_EVENT: 'chatboc:a11y-user-intent',
  DEFAULT_ACCESSIBILITY_PREFS: { dyslexia: false, simplified: true, highContrast: false, largeControls: false, captions: false, reducedMotion: false },
  applyAccessibilityPrefs: vi.fn(),
  persistAccessibilityPrefs: vi.fn(),
  readAccessibilityPrefs: vi.fn(() => ({})),
}));

const renderAt = (pathname: string) => render(<MemoryRouter initialEntries={[pathname]}><AppAccessibility /></MemoryRouter>);
const addQueryBox = () => {
  const form = document.createElement('form');
  form.className = 'institutional-assistant__composer';
  form.appendChild(document.createElement('textarea'));
  document.body.appendChild(form);
  return form;
};

afterEach(() => { cleanup(); document.querySelectorAll('.institutional-assistant__composer').forEach((node) => node.remove()); });

describe('«Ir a la consulta» only when there is a query box to go to', () => {
  it('is not offered while the organization page has no query box (not found, still loading)', () => {
    renderAt('/t/organizacion-que-no-existe');
    expect(screen.getByText('Saltar al contenido principal')).toBeInTheDocument();
    expect(screen.queryByText('Ir a la consulta')).not.toBeInTheDocument();
  });

  it('appears as soon as the query box is on the page, and takes the keyboard there', async () => {
    renderAt('/t/organizacion-demo');
    expect(screen.queryByText('Ir a la consulta')).not.toBeInTheDocument();
    let form!: HTMLFormElement;
    await act(async () => { form = addQueryBox(); await Promise.resolve(); });
    const link = await screen.findByText('Ir a la consulta');
    link.click();
    expect(document.activeElement).toBe(form.querySelector('textarea'));
  });

  it('is there from the start when the page already shows the box, and leaves with it', async () => {
    const form = addQueryBox();
    renderAt('/t/organizacion-demo');
    expect(await screen.findByText('Ir a la consulta')).toBeInTheDocument();
    await act(async () => { form.remove(); await Promise.resolve(); });
    expect(screen.queryByText('Ir a la consulta')).not.toBeInTheDocument();
  });

  it('is never offered on pages that do not open with a query box', async () => {
    addQueryBox();
    renderAt('/t/organizacion-demo/reclamos/nuevo');
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText('Ir a la consulta')).not.toBeInTheDocument();
  });
});
