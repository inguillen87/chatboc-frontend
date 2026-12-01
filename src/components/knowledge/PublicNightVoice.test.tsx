import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));
import PublicNightVoice from './PublicNightVoice';

const ui = { open: 'Probar por voz', title: 'Voz TITLE', teaser: 'Voz TEASER', description: 'DESC', consent: 'CONSENT', start: 'START',
  idle: 'IDLE', disabled: 'DISABLED', busy: 'BUSY', limit_notice: 'LIMIT', avatar_notice: 'AVATAR' };
const capability = (extra: Record<string, unknown>) => ({ contract_version: 'public.realtime_voice.v1',
  tenant: { slug: 'tdf' }, ui, enabled: false, ...extra });

describe('PublicNightVoice', () => {
  beforeEach(() => apiFetch.mockReset());

  it('stays hidden while people are attending or the trial is off', async () => {
    apiFetch.mockResolvedValue(capability({ reason_code: 'browser_voice_public_staffed_now' }));
    const { container } = render(<PublicNightVoice tenantSlug="tdf" />);
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(1));
    expect(apiFetch.mock.calls[0][0]).toBe('/api/public/tenants/tdf/realtime/voice/capabilities');
    expect(apiFetch.mock.calls[0][1]).toMatchObject({ skipAuth: true, omitCredentials: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('explains when the line is busy', async () => {
    apiFetch.mockResolvedValue(capability({ reason_code: 'browser_voice_public_busy' }));
    render(<PublicNightVoice tenantSlug="tdf" />);
    expect(await screen.findByText('BUSY')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /START/ })).toBeNull();
  });

  it('offers the call after hours and asks for explicit consent first', async () => {
    apiFetch.mockResolvedValue(capability({ enabled: true, revision: 'r1', limits: { client_duration_seconds: 180 } }));
    render(<PublicNightVoice tenantSlug="tdf" />);
    expect(await screen.findByRole('heading', { name: 'Voz TITLE' })).toBeInTheDocument();
    expect(screen.getByText('Voz TEASER')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Probar por voz/ }));
    const start = screen.getByRole('button', { name: /START/ });
    expect(start).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: 'CONSENT' }));
    expect(start).toBeEnabled();
  });
});
