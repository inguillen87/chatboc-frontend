import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import EmbedGuide from './EmbedGuide';
import EmbedDemoSitePage, { DEMO_PATH } from '@/pages/EmbedDemoSitePage';

describe('embed guide', () => {
  it('explains the three ways and links to the working example and the direct page', () => {
    render(<EmbedGuide tenantSlug="tierra-del-fuego" siteOrigin="https://www.chatboc.ar" />);
    expect(screen.getByRole('heading', { name: 'Cómo sumar el asistente a tu sitio web' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver ejemplo funcionando/ })).toHaveAttribute('href', 'https://www.chatboc.ar/iframe/ejemplo/tierra-del-fuego');
    expect(screen.getByRole('link', { name: 'https://www.chatboc.ar/t/tierra-del-fuego' })).toBeInTheDocument();
    expect(screen.getByText(/WordPress:/)).toBeInTheDocument();
    expect(screen.getByText(/Google Sites:/)).toBeInTheDocument();
  });

  it('example site is labeled as not official and shows both integrations', () => {
    expect('/iframe/ejemplo/tierra-del-fuego'.match(DEMO_PATH)?.[1]).toBe('tierra-del-fuego');
    render(<EmbedDemoSitePage tenantSlug="tierra-del-fuego" />);
    expect(screen.getByText(/No es un sitio oficial/)).toBeInTheDocument();
    expect(screen.getByTitle('Asistente de atención ciudadana')).toHaveAttribute('src', expect.stringContaining('/iframe/asistente/tierra-del-fuego'));
    // UX review (TDF, 16/12): a skip link, a fixed way into accessibility, one «Información y orientación»
    // heading (the assistant's own) and a tab title that names the service.
    expect(screen.getByRole('link', { name: 'Saltar al contenido principal' })).toHaveAttribute('href', '#demo-main');
    expect(screen.getByRole('button', { name: 'Accesibilidad' })).toHaveAttribute('aria-keyshortcuts', 'Alt+Shift+A');
    expect(screen.queryByRole('heading', { name: 'Información y orientación' })).not.toBeInTheDocument();
    expect(document.title).toBe('Atención ciudadana · Portal de ejemplo');
    const script = document.querySelector('script[src*="/widget.js"]') as HTMLScriptElement;
    expect(script.dataset.tenant).toBe('tierra-del-fuego');
  });
});
