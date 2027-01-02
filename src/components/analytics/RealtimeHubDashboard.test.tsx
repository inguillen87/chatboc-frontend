import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import RealtimeHubDashboard from './RealtimeHubDashboard';
import type { RealtimeHubResponse } from '@/services/analyticsService';

vi.mock('@/components/LazyMapLibreMap', () => ({
  default: () => <div data-testid="mock-map">mapa realtime</div>,
}));

const realtimeHubFixture = (): RealtimeHubResponse => ({
  totals: {
    events: 9,
    survey_responses: 4,
    survey_comments: 2,
    live_chat_comments: 1,
  },
  survey_operations: {
    contract_version: 'analytics.survey_operations.v1',
    status: 'live',
    headline: '8 senales de participacion en los ultimos 30 minutos.',
    window_minutes: 30,
    responses: 4,
    comments: 2,
    vote_events: 2,
    engagement: 8,
    live_signal: true,
    recommended_actions: [
      { id: 'moderate_comments', label: 'Moderar comentarios', route: '/admin/encuestas?focus=comments' },
      { id: 'review_live_results', label: 'Revisar resultados en vivo', route: '/admin/encuestas?focus=live' },
    ],
  },
  top_channels: [{ channel: 'whatsapp', count: 5 }],
  top_events: [{ event: 'survey.vote.created', count: 2 }],
  sentiment: { positive: 2, neutral: 1, negative: 0 },
  comments: [
    { channel: 'survey', text: 'Queremos mas turnos online', sentiment: 'neutral', created_at: '2026-06-30T12:00:00Z' },
  ],
  hotspots: [{ label: 'Centro', count: 3 }],
  recommendations: ['Abrir refuerzo por WhatsApp.'],
  ui: {
    labels: {
      survey_ops_title: 'Encuestas y votaciones en vivo',
      survey_ops_quiet: 'Sin actividad de encuestas en este periodo',
      option_all: 'Todos',
      sections_top_channels: 'Canales',
      sections_top_events: 'Eventos',
      sections_sentiment: 'Sentimiento',
      sections_live_comments: 'Comentarios en vivo',
      sections_hotspots_recommendations: 'Hotspots y acciones',
      sections_map: 'Mapa en tiempo real',
      sections_segments: 'Segmentos',
      empty: 'Sin datos',
    },
  },
});

describe('RealtimeHubDashboard', () => {
  afterEach(cleanup);

  it('shows what is going on now, with the surveys one click away', () => {
    render(<RealtimeHubDashboard data={realtimeHubFixture()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Hay actividad en los últimos 30 minutos');
    const figures = screen.getByLabelText('Actividad de ahora');
    expect(within(figures).getByText('Movimientos').nextElementSibling).toHaveTextContent('9');
    expect(within(figures).getByText('Respuestas a encuestas').nextElementSibling).toHaveTextContent('4');
    expect(screen.getByText('Queremos mas turnos online')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Moderar comentarios' })).toHaveAttribute('href', '/admin/encuestas?focus=comments');
    expect(screen.getByRole('link', { name: 'Revisar resultados en vivo' })).toHaveAttribute('href', '/admin/encuestas?focus=live');
  });

  it('names every movement and adds up, without showing it, what has only an inner code', () => {
    const data = { ...realtimeHubFixture(), top_events: [{ event: 'catalog_viewed', count: 2, label: 'Miraron el catálogo' }, { event: 'x_interno', count: 5, label: null }, { event: 'y_interno', count: 1, label: null }], hotspots: [{ label: 'sin_dato', count: 8 }] };
    render(<RealtimeHubDashboard data={data} />);
    expect(screen.queryByRole('tab', { name: 'Zonas' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Qué hacen' }));
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(expect.arrayContaining(['Miraron el catálogo2', 'Otros movimientos6']));
    expect(document.body).not.toHaveTextContent(/x_interno|y_interno|sin_dato/);
  });

  it('says it is quiet, refreshes on request and lets the person stop the automatic refresh', () => {
    const refresh = vi.fn(), auto = vi.fn();
    render(<RealtimeHubDashboard data={{ totals: {} }} onRefresh={refresh} autoRefresh onAutoRefresh={auto} />);
    expect(screen.getByRole('status')).toHaveTextContent('Sin actividad');
    expect(screen.getByText(/Nadie escribió/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Actualizar solo' }));
    expect(refresh).toHaveBeenCalledOnce();
    expect(auto).toHaveBeenCalledWith(false);
  });
});
