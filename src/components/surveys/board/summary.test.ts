import { describe, expect, it } from 'vitest';
import { summarize } from './summary';

const base = (leaderClear: boolean | null) => ({
  sample: { responses: 183 }, quality: { score: 1 },
  results: [{ question: 'Obra', answered: 183, leader_is_clear: leaderClear, options: [
    { option_id: 1, label: 'Plaza nueva', share: 0.372 }, { option_id: 2, label: 'Pavimentación', share: 0.432 }],
    crosstabs: { genero: [
      { category: 'Mujeres', n: 120, too_few: false, options: [{ option_id: 1, share: 0.45 }, { option_id: 2, share: 0.33 }] },
      { category: 'Varones', n: 57, too_few: false, options: [{ option_id: 1, share: 0.25 }, { option_id: 2, share: 0.55 }] }] } }],
}) as never;

describe('summarize', () => {
  it('says who leads, where groups disagree and how many took part', () => {
    expect(summarize(base(null))).toEqual([
      'Pavimentación lidera con 43,2 %, 6,0 puntos por encima de Plaza nueva.',
      'Entre mujeres gana Plaza nueva (45,0 %); entre varones gana Pavimentación (55,0 %).',
      'Participaron 183 personas; 100 % de las respuestas pasó el control de calidad.',
    ]);
  });

  it('calls a technical tie instead of a winner', () => {
    expect(summarize(base(false))[0]).toBe('Pavimentación y Plaza nueva están en empate técnico (43,2 % y 37,2 %).');
  });
});
