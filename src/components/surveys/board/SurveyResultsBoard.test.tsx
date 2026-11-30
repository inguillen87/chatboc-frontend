import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getSurveyInference: vi.fn(), pulseSurveyShowcase: vi.fn() }));
vi.mock('@/api/encuestas', () => api);
vi.mock('./SurveyHeatmapPro', () => ({
  SurveyHeatmapPro: ({ points, options }: { points: unknown[]; options: Array<{ label: string }> }) => (
    <p>Mapa {points.length} · {options.map((o) => o.label).join('/')}</p>
  ),
}));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

import { SurveyResultsBoard } from './SurveyResultsBoard';

const question = (id: number, text: string) => ({
  question_id: id, question: text, type: 'opcion_unica', answered: 100, effective_n: 90, leader_is_clear: false,
  options: [
    { option_id: 1, label: 'Plaza nueva', count: 38, share: 0.38, raw_share: 0.42, low: 0.3, high: 0.46 },
    { option_id: 2, label: 'Pavimentación', count: 50, share: 0.47, raw_share: 0.44, low: 0.39, high: 0.55 },
    { option_id: 3, label: 'Ciclovía', count: 12, share: 0.15, raw_share: 0.14, low: 0.1, high: 0.2 },
  ],
  crosstabs: { genero: [
    { category: 'Mujeres', n: 62, too_few: false, options: [{ option_id: 1, label: 'Plaza nueva', share: 0.5 }] },
    { category: 'No binarie', n: 2, too_few: true, options: [] }] },
});

describe('SurveyResultsBoard', () => {
  it('reads like a professional board: leader, lead, technical tie, map and groups', async () => {
    api.getSurveyInference.mockResolvedValue({
      design: 'probability', inference_authorized: true,
      sample: { responses: 100, used: 100, excluded: 0, effective_n: 90, design_effect: 1.1, margin_of_error: 0.098, confidence: 0.95 },
      weighting: { applied: true, converged: true, trimmed: 0, variables: [] },
      quality: { responses: 100, flagged: 0, flagged_share: 0, score: 1, reasons: {}, reason_labels: {} },
      results: [question(10, '¿Qué obra querés?'), question(11, '¿Otra?')],
      technical_sheet: { lines: [], note: '', margin_of_error: 0.098 }, config: {},
    });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SurveyResultsBoard surveyId={5} title="Demo" points={[{ lat: -32.9, lng: -68.8, respuestas: 1 }]}
          timeseries={[{ fecha: '2026-11-28', total: 40 }, { fecha: '2026-11-29', total: 60 }] as never} dataMode="synthetic" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Va ganando')).toBeInTheDocument();
    expect(screen.getByTestId('survey-board-summary')).toHaveTextContent('empate técnico');
    expect(screen.getAllByText('Pavimentación').length).toBeGreaterThan(0);
    expect(screen.getByText('9,0 pts')).toBeInTheDocument();
    expect(screen.getByText('Empate técnico: la diferencia entra en el margen')).toBeInTheDocument();
    expect(screen.getByText('Mapa 1 · Plaza nueva/Pavimentación/Ciclovía')).toBeInTheDocument();
    expect(screen.getByText('44,0%')).toBeInTheDocument();  // What people said, struck through.
    expect(screen.getByText(/muy pocos para leerlos: No binarie \(2\)/)).toBeInTheDocument();
    api.pulseSurveyShowcase.mockResolvedValue({ survey_id: 5, added: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Simular votación en vivo' }));
    expect(await screen.findByText('+2 votos recién llegados')).toBeInTheDocument();
    expect(api.pulseSurveyShowcase.mock.calls[0][0]).toBe(5);
    fireEvent.click(screen.getByRole('button', { name: 'Pausar votación' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Pregunta 2' }));
    expect(screen.getAllByText('¿Otra?').length).toBeGreaterThan(0);
  });
});

