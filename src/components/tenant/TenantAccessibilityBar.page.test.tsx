import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { PAGE_A11Y_MESSAGE, TenantAccessibilityBar, TenantAccessibilityProvider } from './TenantAccessibilityBar';

const mount = () => render(<TenantAccessibilityProvider><TenantAccessibilityBar /></TenantAccessibilityProvider>);

// UX review of the TDF assistant (16/12): the aids apply to the whole page, with a fixed way in.
describe('accessibility for the whole page', () => {
  beforeEach(() => { window.localStorage.clear(); document.documentElement.className = ''; });
  afterEach(() => vi.restoreAllMocks());

  it('adds highlighted links, a large pointer and large buttons, on the whole document', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: /^Accesibilidad/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Resaltar enlaces' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cursor grande' }));
    fireEvent.click(screen.getByRole('button', { name: 'Botones grandes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Letra grande' }));
    expect(document.documentElement).toHaveClass('a11y-links', 'a11y-cursor', 'a11y-targets', 'a11y-large-text');
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer' }));
    expect(document.documentElement.className).not.toMatch(/a11y-(links|cursor|targets|large-text)/);
  });

  it('has quick profiles for deaf people and for autism, and says what the site supports', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: /^Accesibilidad/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Persona sorda o hipoacúsica/ }));
    expect(document.documentElement).toHaveClass('a11y-pictos', 'a11y-legible');
    fireEvent.click(screen.getByRole('button', { name: /^Autismo \(TEA\)/ }));
    expect(document.documentElement).toHaveClass('a11y-still', 'a11y-focus', 'a11y-pictos');
    expect(document.documentElement).not.toHaveClass('a11y-legible');
    expect(screen.getByText('Accesibilidad de este sitio')).toBeInTheDocument();
  });

  it('opens with Alt + Shift + A from anywhere and closes with Esc, giving the focus back', () => {
    mount();
    const toggle = screen.getByRole('button', { name: /^Accesibilidad/ });
    expect(toggle).toHaveAttribute('aria-keyshortcuts', 'Alt+Shift+A');
    fireEvent.keyDown(window, { code: 'KeyU', ctrlKey: true });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.keyDown(window, { code: 'KeyA', altKey: true, shiftKey: true });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Letra grande' }), { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('offers the bubble options only where there is a bubble', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: /^Accesibilidad/ }));
    expect(screen.queryByRole('button', { name: 'A la izquierda' })).not.toBeInTheDocument();
  });

  it('moves or hides the chat bubble and remembers it', () => {
    const bubble = Object.assign(document.createElement('div'), { id: 'chatboc-widget-root' });
    document.body.appendChild(bubble);
    onTestFinished(() => bubble.remove());
    const view = mount();
    fireEvent.click(screen.getByRole('button', { name: /^Accesibilidad/ }));
    fireEvent.click(screen.getByRole('button', { name: 'A la izquierda' }));
    expect(document.documentElement).toHaveClass('a11y-bubble-left');
    fireEvent.click(screen.getByRole('button', { name: 'Oculta' }));
    expect(document.documentElement).toHaveClass('a11y-bubble-hidden');
    expect(document.documentElement).not.toHaveClass('a11y-bubble-left');
    expect(screen.getByRole('status')).toHaveTextContent('Se ocultó la burbuja');
    view.unmount();
    mount();
    expect(screen.getByRole('button', { name: 'Oculta' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('tells the page that embeds it only on/off values, so that page can follow', () => {
    const parent = { postMessage: vi.fn() };
    vi.spyOn(window, 'parent', 'get').mockReturnValue(parent as unknown as Window);
    mount();
    fireEvent.click(screen.getByRole('button', { name: /^Accesibilidad/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Resaltar enlaces' }));
    const last = parent.postMessage.mock.calls.at(-1)!;
    expect(last[0].type).toBe(PAGE_A11Y_MESSAGE);
    expect(last[0].state).toMatchObject({ links: true, largeText: false, highContrast: false, bubble: 'right' });
    expect(Object.values(last[0].state).every((value) => typeof value === 'boolean' || ['right', 'left', 'hidden'].includes(value as string))).toBe(true);
  });
});
