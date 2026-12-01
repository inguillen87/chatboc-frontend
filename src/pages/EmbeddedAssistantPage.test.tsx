import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/knowledge/InstitutionalAssistant', () => ({
  default: (props: { tenantSlug: string; mode: string }) => <div data-testid="assistant">{props.tenantSlug}:{props.mode}</div> }));
vi.mock('@/components/knowledge/PublicNightVoice', () => ({ default: () => null }));
vi.mock('@/components/tenant/TenantAccessibilityBar', () => ({
  TenantAccessibilityProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TenantAccessibilityBar: () => <div>Accesibilidad</div> }));
import EmbeddedAssistantPage, { EMBED_HEIGHT_MESSAGE, EMBED_PATH } from './EmbeddedAssistantPage';

afterEach(() => vi.unstubAllGlobals());

describe('embedded institutional assistant', () => {
  it('only matches /iframe/asistente/<slug>', () => {
    expect('/iframe/asistente/tierra-del-fuego'.match(EMBED_PATH)?.[1]).toBe('tierra-del-fuego');
    expect('/iframe/asistente/tierra-del-fuego/'.match(EMBED_PATH)?.[1]).toBe('tierra-del-fuego');
    expect('/iframe'.match(EMBED_PATH)).toBeNull();
    expect('/iframe/asistente/../admin'.match(EMBED_PATH)).toBeNull();
  });

  it('renders the public assistant without Chatboc chrome and reports only its height', () => {
    const post = vi.fn();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const parent = { postMessage: post };
    const spy = vi.spyOn(window, 'parent', 'get').mockReturnValue(parent as unknown as Window);
    render(<EmbeddedAssistantPage tenantSlug="tierra-del-fuego" />);
    expect(screen.getByTestId('assistant')).toHaveTextContent('tierra-del-fuego:public');
    expect(screen.queryByText(/Iniciar sesión/)).toBeNull();
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: EMBED_HEIGHT_MESSAGE, tenant: 'tierra-del-fuego' }), '*');
    expect(Object.keys(post.mock.calls[0][0]).sort()).toEqual(['height', 'tenant', 'type']);
    spy.mockRestore();
  });
});
