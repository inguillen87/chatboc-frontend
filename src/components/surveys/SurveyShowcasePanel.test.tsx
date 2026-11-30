import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getSurveyShowcases: vi.fn(), createSurveyShowcase: vi.fn() }));
vi.mock('@/api/encuestas', () => api);
const navigate = vi.hoisted(() => vi.fn());
vi.mock('react-router-dom', async () => ({ ...(await vi.importActual<object>('react-router-dom')), useNavigate: () => navigate }));

import { SurveyShowcasePanel } from './SurveyShowcasePanel';

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/admin/encuestas']}>
        <Routes>
          <Route path="/admin/encuestas" element={<SurveyShowcasePanel tenantSlug="ciudad-demo" />} />
          <Route path="/admin/encuestas/:id/analytics" element={<p>Analítica abierta</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('SurveyShowcasePanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a vote with simulated participants and opens its analytics in demo mode', async () => {
    api.getSurveyShowcases.mockResolvedValue({ available: true, count: 100, kinds: [
      { kind: 'encuesta', label: 'Encuesta de gestión', summary: 'x' },
      { kind: 'votacion', label: 'Votación de obra', summary: 'y' }] });
    api.createSurveyShowcase.mockResolvedValue({ survey_id: 9, kind: 'votacion', title: 't', responses: 100, data_mode: 'synthetic' });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Crear votación de obra' }));
    await waitFor(() => expect(api.createSurveyShowcase).toHaveBeenCalled());
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/admin/encuestas/9/analytics?datos=demo&tenant_slug=ciudad-demo'));
    expect(api.createSurveyShowcase.mock.calls[0][0]).toBe('votacion');
  });

  it('stays hidden for real organizations', async () => {
    api.getSurveyShowcases.mockResolvedValue({ available: false, count: 100, kinds: [] });
    mount();
    await waitFor(() => expect(api.getSurveyShowcases).toHaveBeenCalled());
    expect(screen.queryByTestId('survey-showcase-panel')).toBeNull();
  });
});
