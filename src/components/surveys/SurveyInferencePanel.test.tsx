import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getSurveyInference: vi.fn(), saveSurveyInferenceConfig: vi.fn() }));
vi.mock('@/api/encuestas', () => api);

import { SurveyInferencePanel, draftToConfig } from './SurveyInferencePanel';

const payload = (design: string, moe: number | null) => ({
  contract_version: 'surveys.inference.v1',
  design,
  inference_authorized: design === 'probability',
  sample: { responses: 100, used: 100, excluded: 0, effective_n: 84, design_effect: 1.19, margin_of_error: moe, confidence: 0.95 },
  weighting: {
    applied: true, converged: true, trimmed: 0,
    variables: [{ field: 'genero', missing: 0, empty_categories: [], categories: [
      { category: 'Mujer', target: 0.52, sample: 0.7, weighted: 0.52, count: 70 },
      { category: 'Varón', target: 0.48, sample: 0.3, weighted: 0.48, count: 30 }] }],
  },
  quality: { responses: 100, flagged: 3, flagged_share: 0.03, score: 0.97, reasons: { straight_lining: 3 },
             reason_labels: { straight_lining: 'Misma posición en todas las preguntas cerradas' } },
  results: [{ question_id: 1, question: '¿Qué priorizar?', type: 'opcion_unica', answered: 100, effective_n: 84,
              leader_is_clear: design === 'probability' ? false : null,
              options: [{ option_id: 10, label: 'Luminarias', count: 62, share: 0.512,
                          low: design === 'probability' ? 0.41 : null, high: design === 'probability' ? 0.61 : null },
                        { option_id: 11, label: 'Calles', count: 38, share: 0.488, low: null, high: null }] }],
  technical_sheet: { lines: [{ label: 'Margen de error', value: 'No corresponde: la muestra no es probabilística' }],
                     note: 'Los resultados describen a quienes respondieron.', margin_of_error: moe },
  composition: { genero: [{ category: 'Mujeres', key: 'femenino', count: 62, share: 0.62 },
                          { category: 'Varones', key: 'masculino', count: 33, share: 0.33 }] },
  config: { universe: null, universe_label: null, confidence: 0.95, exclude_flagged: false,
            variables: [{ field: 'genero', targets: { Mujer: 52, Varón: 48 } }] },
});

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SurveyInferencePanel surveyId={7} />
    </QueryClientProvider>,
  );

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

describe('SurveyInferencePanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('open participation shows shares without inventing a margin', async () => {
    api.getSurveyInference.mockResolvedValue(payload('nonprobability', null));
    mount();
    expect(await screen.findByText('Participación abierta')).toBeInTheDocument();
    expect(screen.getByText('51,2 %')).toBeInTheDocument();
    expect(screen.queryByText(/margen con/)).not.toBeInTheDocument();
    expect(screen.getByText('No corresponde: la muestra no es probabilística')).toBeInTheDocument();
    expect(screen.getByText('respondió 70 % · población 52 %')).toBeInTheDocument();
    expect(screen.getByText('Resultado corregido por población')).toBeInTheDocument();
    expect(screen.getByText('Mujeres 62 %')).toBeInTheDocument();
    expect(screen.getByText('Misma posición en todas las preguntas cerradas')).toBeInTheDocument();
  });

  it('a probability sample shows the margin, intervals and a technical tie', async () => {
    api.getSurveyInference.mockResolvedValue(payload('probability', 0.098));
    mount();
    expect(await screen.findByText('±9,8 %')).toBeInTheDocument();
    expect(screen.getByText('Empate técnico')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Luminarias: 51,2 %, entre 41,0 % y 61,0 %/ })).toBeInTheDocument();
  });

  it('saves the weighting the organization loads', async () => {
    api.getSurveyInference.mockResolvedValue(payload('nonprobability', null));
    api.saveSurveyInferenceConfig.mockResolvedValue({ config: {} });
    mount();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Corregir por población' }))[0]);
    fireEvent.change(screen.getByLabelText('Cuántas son (opcional)'), { target: { value: '40.000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y recalcular' }));
    await waitFor(() => expect(api.saveSurveyInferenceConfig).toHaveBeenCalled());
    expect(api.saveSurveyInferenceConfig.mock.calls[0][1]).toMatchObject({
      universe: 40000, confidence: 0.95, variables: [{ field: 'genero', targets: { Mujer: 52, Varón: 48 } }] });
  });

  it('drops incomplete variables and accepts decimal commas', () => {
    const config = draftToConfig({ universe: '', universeLabel: ' ', confidence: '0.99', excludeFlagged: true,
      variables: [{ field: 'rango_etario', rows: [{ category: '16-29', share: '30,5' }, { category: '30+', share: '69,5' }] },
                  { field: 'barrio', rows: [{ category: 'Centro', share: '10' }, { category: '', share: '' }] }] });
    expect(config).toEqual({ universe: null, universe_label: null, confidence: 0.99, exclude_flagged: true,
      variables: [{ field: 'rango_etario', targets: { '16-29': 30.5, '30+': 69.5 } }] });
  });
});

describe('SurveyInferencePanel without correction yet', () => {
  it('explains in plain words who answered and offers to correct with those groups', async () => {
    const base = payload('nonprobability', null);
    api.getSurveyInference.mockResolvedValue({ ...base, weighting: { ...base.weighting, applied: false, variables: [] },
      config: { ...base.config, variables: [] } });
    mount();
    expect(await screen.findByText('¿Las respuestas representan a tu población?')).toBeInTheDocument();
    expect(screen.getByText(/62 % de quienes respondieron son mujeres/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Corregir por población' })[1]);
    const categories = screen.getAllByLabelText('Categoría') as HTMLInputElement[];
    expect(categories.map((input) => input.value)).toEqual(['Mujeres', 'Varones']);
  });
});
