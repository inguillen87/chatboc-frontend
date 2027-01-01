import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ base: vi.fn(), fetch: vi.fn() }));
vi.mock('@/features/metaCredentials/metaCredentialApi', () => ({ metaCredentialApiBase: mocks.base }));
vi.mock('@/utils/api', () => ({ apiFetch: mocks.fetch }));
import { PlatformActivationsCard } from './PlatformActivationsCard';

afterEach(cleanup);
it('says in words that the panel has to be opened from chatboc.ar, without the internal code', async () => {
  mocks.base.mockImplementation(() => { throw new Error('meta_credentials_production_panel_required'); });
  render(<PlatformActivationsCard />);
  expect(await screen.findByText('Abrí el panel desde chatboc.ar para hacer esta operación.')).toBeVisible();
  expect(screen.queryByText(/meta_credentials/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Consultando/)).not.toBeInTheDocument();
  expect(mocks.fetch).not.toHaveBeenCalled();
});
