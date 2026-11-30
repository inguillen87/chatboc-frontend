import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getSurveyWaves: vi.fn() }));
vi.mock('@/api/encuestas', () => api);

import { SurveyWavesPanel } from './SurveyWavesPanel';

describe('SurveyWavesPanel', () => {
  it('shows how each option moved and whether it can be certified', async () => {
    api.getSurveyWaves.mockResolvedValue({
      certified: false, matched_questions: 1, current: { id: 9 }, previous: { id: 8 },
      questions: [{ question: '¿Qué obra?', current_n: 120, previous_n: 100, options: [
        { label: 'Plaza', current: 0.44, previous: 0.38, change: 0.06, significant: null },
        { label: 'Calles', current: 0.56, previous: 0.62, change: -0.06, significant: null }] }],
    });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SurveyWavesPanel surveyId={9} candidates={[{ id: 9, titulo: 'Actual' }, { id: 8, titulo: 'Marzo' }]} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '8' } });
    expect(await screen.findByText('+6,0 pts')).toBeInTheDocument();
    expect(screen.getByText('-6,0 pts')).toBeInTheDocument();
    expect(screen.getByText(/Cambio descriptivo/)).toBeInTheDocument();
    expect(api.getSurveyWaves.mock.calls[0].slice(0, 2)).toEqual([9, 8]);
  });

  it('hides itself when there is no other wave', () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <SurveyWavesPanel surveyId={9} candidates={[{ id: 9, titulo: 'Actual' }]} />
      </QueryClientProvider>,
    );
    expect(container.innerHTML).toBe('');
  });
});
