import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TableroDelPeriodo } from './TableroDelPeriodo';
import { cifra, cifraCorta, momento } from './cifras';
import { analyticsService, type BoardMeasure, type PeriodBoard } from '@/services/analyticsService';
import { apiFetch } from '@/utils/api';

const medida = (id: string, label: string, extra: Partial<BoardMeasure> = {}): BoardMeasure => ({ id, label, help: `Ayuda de ${label}`, unit: 'count', value: 3, previous: 2, change_pct: 50, better: null, series: [1, 2], previous_series: [1, 1], ...extra });
const tablero = (extra: Partial<PeriodBoard> = {}): PeriodBoard => ({
  contract_version: 'analytics.period_board.v1', granularity: 'day', moments: ['2027-01-01T00:00:00-03:00', '2027-01-02T00:00:00-03:00'], compared_with: 'los 2 días anteriores',
  headline: 'En los últimos 2 días entraron 3 casos.', empty: false,
  measures: [medida('cases', 'Casos'), medida('first_reply', 'Primera respuesta', { unit: 'minutes', value: 90, change_pct: -20, better: 'down', series: [null, 90] }), medida('open', 'Siguen abiertos', { change_pct: 30, better: 'down' }), medida('solved', 'Resueltos', { value: null, previous: null, change_pct: null, previous_series: null, series: [null, null] })],
  rankings: [{ id: 'topics', label: 'Temas', filter: 'categoria', total: 3, others: 0, items: [{ label: 'Alumbrado', value: 3, share: 100, filter: 'alumbrado_publico' }] }, { id: 'channels', label: 'Canales', filter: null, total: 3, others: 1, items: [{ label: 'WhatsApp', value: 2, share: 67, filter: null }] }],
  rhythm: { days: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'], values: Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => (d === 5 && h === 11 ? 3 : 0))), peak: { day: 'Sábado', hour: 11, value: 3 } },
  ...extra,
});

describe('the period at a glance', () => {
  afterEach(cleanup);

  it('opens the curve of the number that is chosen', () => {
    render(<TableroDelPeriodo tablero={tablero()} />);
    expect(screen.getByText('En los últimos 2 días entraron 3 casos.')).toBeInTheDocument();
    const casos = screen.getByRole('button', { name: /^Casos/ }), respuesta = screen.getByRole('button', { name: /^Primera respuesta/ });
    expect(casos).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(respuesta);
    expect(respuesta).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { name: 'Primera respuesta' })).toBeInTheDocument();
  });

  it('colours a change only when it is known whether it helps', () => {
    render(<TableroDelPeriodo tablero={tablero()} />);
    const cambio = (nombre: RegExp) => within(screen.getByRole('button', { name: nombre })).getByText(/Subió|Bajó/).parentElement!;
    expect(cambio(/^Casos/).className).toContain('text-muted-foreground');
    expect(cambio(/^Primera respuesta/).className).toContain('emerald');
    expect(cambio(/^Siguen abiertos/).className).toContain('amber');
    expect(cambio(/^Primera respuesta/)).toHaveTextContent('Bajó 20 % contra los 2 días anteriores');
    expect(screen.getByRole('button', { name: /^Resueltos/ })).toHaveTextContent('—Sin datos todavía');
  });

  it('filters by what is touched, with the value the service understands', () => {
    const filtrar = vi.fn();
    render(<TableroDelPeriodo tablero={tablero()} onFiltrar={filtrar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver solo Alumbrado: 3, 100 %' }));
    expect(filtrar).toHaveBeenCalledWith('categoria', 'alumbrado_publico');
    fireEvent.click(screen.getByRole('tab', { name: 'Canales' }));
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).not.toBeInTheDocument();
    expect(screen.getByText('Otros: 1')).toBeInTheDocument();
  });

  it('has the same data in a table and says when people write', () => {
    render(<TableroDelPeriodo tablero={tablero()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tabla' }));
    expect(screen.getByRole('row', { name: 'Viernes, 1 de enero 1 — 1 —' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Días y horas' }));
    expect(screen.getByText('Sábado de 11 a 12 h')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(/Sábado: 3/);
  });

  it('says there was nothing instead of drawing an empty chart', () => {
    render(<TableroDelPeriodo tablero={tablero({ empty: true, rankings: [], rhythm: null, measures: [medida('cases', 'Casos', { value: 0, previous: null, change_pct: null, series: [0, 0], previous_series: null })] })} accionVacia={<a href="/x">Compartir</a>} />);
    expect(screen.getByText('Sin movimiento en este período.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Compartir' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Días y horas' })).not.toBeInTheDocument();
  });
});

describe('numbers as people say them', () => {
  it('never turns a missing figure into zero', () => {
    expect([cifra(null, 'money'), cifra(Number.NaN, 'count'), cifra(0, 'count')]).toEqual(['—', '—', '0']);
    expect([cifra(87270.4, 'money'), cifra(25, 'minutes'), cifra(135, 'minutes'), cifra(2880, 'minutes'), cifra(0.3, 'minutes')]).toEqual(['$\u00A087.270', '25 min', '2 h 15 min', '2 días', 'menos de 1 min']);
    expect([cifraCorta(45000, 'money'), cifraCorta(90, 'minutes')]).toEqual(['$\u00A045\u00A0mil', '1,5\u00A0h']);
    expect([momento('2027-01-01T00:00:00-03:00', false, true), momento('2027-01-01T23:00:00-03:00', true, true)]).toEqual(['Viernes, 1 de enero', '23 a 0 h']);
  });

  it('takes the board only when it is complete', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce({ board: tablero() });
    expect((await analyticsService.getSummary({ scope: 'municipio', context: 'overview' } as never, null)).board?.headline).toContain('3 casos');
    vi.mocked(apiFetch).mockResolvedValueOnce({ board: { ...tablero(), moments: ['2027-01-01'] } });
    expect((await analyticsService.getSummary({ scope: 'municipio', context: 'overview' } as never, null)).board).toBeNull();
  });
});
