import type { SurveyInference } from '@/api/encuestas';
import type { Zone } from './zones';
import { summarize } from './summary';

const COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#a855f7', '#06b6d4', '#ec4899', '#84cc16'];
const INK = '#0f172a';
const MUTED = '#64748b';
const LINE = '#e2e8f0';

const pct = (value: number | null | undefined, digits = 1) =>
  typeof value === 'number' ? `${(value * 100).toFixed(digits).replace('.', ',')}%` : '—';

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export interface ReportInput {
  title: string;
  organization?: string;
  data: SurveyInference;
  zones?: Zone[];
  synthetic?: boolean;
  generatedAt?: Date;
}

/**
 * A printable executive report, drawn as vectors (crisp at any zoom): headline figures,
 * results per question, how each group answered, who wins by area and the technical sheet.
 */
export async function buildSurveyReport(input: ReportInput) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const M = 16;
  const width = W - M * 2;
  let y = 0;
  const when = (input.generatedAt ?? new Date()).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' });

  const text = (value: string, x: number, size: number, color = INK, style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...rgb(color));
    doc.text(value, x, y);
  };
  const ensure = (space: number) => {
    if (y + space > 280) {
      doc.addPage();
      y = 20;
    }
  };
  const section = (title: string) => {
    ensure(18);
    y += 8;
    text(title, M, 13, INK, 'bold');
    y += 2;
    doc.setDrawColor(...rgb(LINE));
    doc.line(M, y, W - M, y);
    y += 6;
  };

  // Header band.
  doc.setFillColor(10, 16, 32);
  doc.rect(0, 0, W, 38, 'F');
  y = 14;
  text(input.organization || 'Informe de resultados', M, 10, '#94a3b8');
  y = 24;
  const titleLines = doc.splitTextToSize(input.title, width) as string[];
  text(titleLines[0] ?? '', M, 17, '#ffffff', 'bold');
  y = 32;
  text(`Generado el ${when}`, M, 9, '#94a3b8');
  if (input.synthetic) {
    doc.setFillColor(245, 158, 11);
    doc.roundedRect(W - M - 52, 10, 52, 8, 2, 2, 'F');
    y = 15.5;
    text('DEMOSTRACIÓN · DATOS SIMULADOS', W - M - 49.5, 6.5, '#111827', 'bold');
  }

  // Headline figures.
  const { data } = input;
  const first = data.results[0];
  const ranked = first ? [...first.options].sort((a, b) => b.share - a.share) : [];
  const lead = ranked.length > 1 ? ranked[0].share - ranked[1].share : null;
  y = 50;
  const cards: Array<[string, string]> = [
    ['Participación', data.sample.responses.toLocaleString('es-AR')],
    ['Va ganando', ranked[0]?.label ?? '—'],
    ['Ventaja', lead !== null ? `${(lead * 100).toFixed(1).replace('.', ',')} pts` : '—'],
    ['Calidad de datos', pct(data.quality.score, 0)],
  ];
  const cw = (width - 9) / 4;
  cards.forEach(([label, value], index) => {
    const x = M + index * (cw + 3);
    doc.setDrawColor(...rgb(LINE));
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, y - 6, cw, 20, 2, 2, 'FD');
    const keep = y;
    y = keep;
    text(label, x + 3, 7.5, MUTED);
    y = keep + 8;
    const shown = (doc.splitTextToSize(value, cw - 6) as string[])[0] ?? value;
    text(shown, x + 3, 12, INK, 'bold');
    y = keep;
  });
  y += 18;
  const reading = summarize(data);
  if (reading.length) {
    y += 5;
    const lines = doc.splitTextToSize(reading.join(' '), width - 8) as string[];
    doc.setFillColor(239, 246, 255);
    doc.roundedRect(M, y - 4, width, lines.length * 4.6 + 6, 2, 2, 'F');
    y += 1;
    text('Lectura rápida', M + 4, 8.5, '#1d4ed8', 'bold');
    y += 4.6;
    lines.forEach((line) => { text(line, M + 4, 9, INK); y += 4.6; });
    y += 3;
  }

  // Results per question.
  section('Resultados');
  for (const question of data.results) {
    const lines = doc.splitTextToSize(question.question, width) as string[];
    ensure(10 + lines.length * 5 + question.options.length * 9);
    lines.forEach((line) => { text(line, M, 10.5, INK, 'bold'); y += 5; });
    y += 1;
    const colorOf = new Map(question.options.map((o, i) => [o.option_id, COLORS[i % COLORS.length]]));
    for (const option of [...question.options].sort((a, b) => b.share - a.share)) {
      const label = (doc.splitTextToSize(option.label ?? 'Opción', 62) as string[])[0];
      text(label, M, 9, INK);
      const barX = M + 66;
      const barW = width - 66 - 24;
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(barX, y - 3.2, barW, 4, 1, 1, 'F');
      doc.setFillColor(...rgb(colorOf.get(option.option_id) ?? COLORS[0]));
      doc.roundedRect(barX, y - 3.2, Math.max(0.8, barW * option.share), 4, 1, 1, 'F');
      text(pct(option.share), W - M - 20, 9, INK, 'bold');
      if (typeof option.low === 'number' && typeof option.high === 'number') {
        y += 3.6;
        text(`entre ${pct(option.low, 0)} y ${pct(option.high, 0)}`, barX, 7, MUTED);
      }
      y += 6;
    }
    text(`${question.answered.toLocaleString('es-AR')} respuestas`, M, 7.5, MUTED);
    y += 7;
  }

  // Groups.
  const crossed = data.results[0] as (typeof data.results)[number] & {
    crosstabs?: Record<string, Array<{ category: string; n: number; too_few: boolean; options: Array<{ option_id: number; share: number }> }>>;
  };
  const tables = Object.entries(crossed?.crosstabs ?? {});
  if (tables.length) {
    section('Cómo respondió cada grupo');
    text(crossed.question, M, 9, MUTED);
    y += 6;
    const colorOf = new Map(crossed.options.map((o, i) => [o.option_id, COLORS[i % COLORS.length]]));
    for (const [field, rows] of tables) {
      ensure(10 + rows.length * 8);
      text(field === 'genero' ? 'Por sexo' : field === 'rango_etario' ? 'Por edad' : field, M, 9.5, INK, 'bold');
      y += 5;
      for (const row of rows) {
        text(`${row.category} (${row.n})`, M, 8.5, INK);
        if (row.too_few) {
          text('muy pocos para leerlos', M + 40, 8, MUTED);
        } else {
          let x = M + 40;
          const barW = width - 40;
          for (const option of row.options) {
            doc.setFillColor(...rgb(colorOf.get(option.option_id) ?? COLORS[0]));
            doc.rect(x, y - 3.2, barW * option.share, 4, 'F');
            x += barW * option.share;
          }
        }
        y += 6.5;
      }
      y += 2;
    }
    let lx = M;
    crossed.options.forEach((option, index) => {
      doc.setFillColor(...rgb(COLORS[index % COLORS.length]));
      doc.rect(lx, y - 2.6, 3, 3, 'F');
      const label = option.label ?? 'Opción';
      text(label, lx + 4.5, 8, MUTED);
      lx += 8 + doc.getTextWidth(label);
    });
    y += 4;
  }

  // Areas.
  if (input.zones?.length) {
    section('Quién gana por zona');
    for (const zone of input.zones.slice(0, 12)) {
      ensure(7);
      text(zone.label, M, 9, INK);
      text(zone.winner ?? '—', M + 70, 9, INK, 'bold');
      text(pct(zone.winnerShare, 0), M + 130, 9, INK);
      text(`${zone.total} respuestas`, M + 150, 8.5, MUTED);
      y += 6;
    }
  }

  // Technical sheet.
  section('Ficha técnica');
  for (const line of data.technical_sheet.lines) {
    const value = doc.splitTextToSize(line.value, width - 48) as string[];
    ensure(value.length * 4.5 + 2);
    text(line.label, M, 8.5, MUTED);
    value.forEach((part, index) => {
      const keep = y;
      y = keep + index * 4.5;
      text(part, M + 48, 8.5, INK);
      y = keep;
    });
    y += value.length * 4.5 + 1.5;
  }
  const note = doc.splitTextToSize(data.technical_sheet.note, width) as string[];
  ensure(note.length * 4 + 4);
  y += 2;
  note.forEach((line) => { text(line, M, 7.5, MUTED); y += 4; });

  // Footer on every page.
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    y = 290;
    text(`Chatboc · ${input.title}`.slice(0, 90), M, 7, MUTED);
    text(`${page} / ${pages}`, W - M - 10, 7, MUTED);
  }
  return doc;
}

export async function downloadSurveyReport(input: ReportInput) {
  const doc = await buildSurveyReport(input);
  const safe = input.title.normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60) || 'informe';
  doc.save(`informe-${safe}.pdf`);
}
