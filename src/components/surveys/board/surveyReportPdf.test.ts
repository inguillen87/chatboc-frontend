import { describe, expect, it } from 'vitest';
import { buildSurveyReport } from './surveyReportPdf';

const data = {
  design: 'nonprobability', inference_authorized: false,
  sample: { responses: 120, used: 120, excluded: 0, effective_n: 120, design_effect: 1, margin_of_error: null, confidence: 0.95 },
  weighting: { applied: false, converged: true, trimmed: 0, variables: [] },
  quality: { responses: 120, flagged: 0, flagged_share: 0, score: 1, reasons: {}, reason_labels: {} },
  results: [{ question_id: 1, question: '¿Qué obra querés para tu barrio?', type: 'opcion_unica', answered: 120,
    effective_n: 120, leader_is_clear: null,
    options: [{ option_id: 1, label: 'Pavimentación', count: 60, share: 0.5, low: null, high: null },
              { option_id: 2, label: 'Plaza nueva', count: 60, share: 0.5, low: null, high: null }],
    crosstabs: { genero: [{ category: 'Mujeres', n: 70, too_few: false, options: [{ option_id: 1, share: 0.4 }, { option_id: 2, share: 0.6 }] }] } }],
  technical_sheet: { lines: [{ label: 'Muestra', value: '120 respuestas válidas' }], note: 'Describe a quienes respondieron.', margin_of_error: null },
  config: {},
} as never;

describe('buildSurveyReport', () => {
  it('writes the title, results, groups, areas and technical sheet', async () => {
    const doc = await buildSurveyReport({ title: 'Demo · Obra', data, synthetic: true,
      zones: [{ key: 'b:centro', label: 'Centro', lat: 0, lng: 0, total: 30, winner: 'Pavimentación', winnerShare: 0.6, counts: {} }] });
    const output = doc.output();
    for (const text of ['Demo · Obra', 'Pavimentación', 'Cómo respondió cada grupo', 'Quién gana por zona', 'Ficha técnica', '120 respuestas válidas']) {
      expect(output).toContain(text);
    }
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });
});
