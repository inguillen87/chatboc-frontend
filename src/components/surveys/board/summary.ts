import type { SurveyInference } from '@/api/encuestas';

type Crosstab = Record<string, Array<{ category: string; n: number; too_few: boolean; options: Array<{ option_id: number; share: number }> }>>;

const pct = (value: number) => `${(value * 100).toFixed(1).replace('.', ',')} %`;
const pts = (value: number) => `${(value * 100).toFixed(1).replace('.', ',')} puntos`;

/**
 * Two or three plain sentences a mayor can read aloud: who leads and by how much, where groups
 * disagree, and how many took part. Built only from the numbers on screen, never invented.
 */
export function summarize(data: SurveyInference, questionIndex = 0): string[] {
  const question = data.results[questionIndex] as (SurveyInference['results'][number] & { crosstabs?: Crosstab }) | undefined;
  if (!question || !question.options.length || !question.answered) return [];
  const ranked = [...question.options].sort((a, b) => b.share - a.share);
  const [first, second] = ranked;
  const sentences: string[] = [];
  if (second && question.leader_is_clear === false) {
    sentences.push(`${first.label} y ${second.label} están en empate técnico (${pct(first.share)} y ${pct(second.share)}).`);
  } else if (second) {
    sentences.push(`${first.label} lidera con ${pct(first.share)}, ${pts(first.share - second.share)} por encima de ${second.label}.`);
  } else {
    sentences.push(`${first.label} reúne ${pct(first.share)} de las respuestas.`);
  }
  const label = new Map(question.options.map((o) => [o.option_id, o.label ?? 'Opción']));
  for (const field of ['genero', 'rango_etario']) {
    const rows = (question.crosstabs?.[field] ?? []).filter((row) => !row.too_few && row.options.length);
    const winners = rows.map((row) => {
      const top = [...row.options].sort((a, b) => b.share - a.share)[0];
      return { category: row.category, option: label.get(top.option_id) ?? 'Opción', share: top.share };
    });
    const differs = winners.filter((w) => w.option !== first.label);
    if (differs.length && winners.length > 1) {
      const groupWord = field === 'genero' ? '' : 'de ';
      const parts = winners.slice(0, 3).map((w) => `entre ${groupWord}${w.category.toLowerCase()} gana ${w.option} (${pct(w.share)})`);
      sentences.push(`${parts.join('; ')}.`.replace(/^e/, 'E'));
      break;
    }
  }
  const quality = data.quality.score;
  sentences.push(
    `Participaron ${data.sample.responses.toLocaleString('es-AR')} personas`
    + (typeof quality === 'number' ? `; ${Math.round(quality * 100)} % de las respuestas pasó el control de calidad.` : '.'),
  );
  return sentences;
}
