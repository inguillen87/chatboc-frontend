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
    expect(screen.getByTitle('Asistente insertado')).toHaveAttribute('src', expect.stringContaining('/iframe/asistente/tierra-del-fuego'));
    const script = document.querySelector('script[src$="/widget.js"]') as HTMLScriptElement;
    expect(script.dataset.tenant).toBe('tierra-del-fuego');
  });
});
