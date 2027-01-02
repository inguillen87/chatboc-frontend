import React from 'react';
import { fmtARWithOffset } from '@/utils/date';
import { CheckCircle, Clock, MessageSquare } from 'lucide-react';
import { TicketHistoryEvent, Message, Ticket } from '@/types/tickets';
import {
  formatTicketStatusLabel,
  normalizeTicketStatus,
  replaceTicketVocabulary,
} from '@/utils/ticketStatus';

const LazyTicketMap = React.lazy(() => import('../TicketMap'));

interface TicketTimelineProps {
  history: TicketHistoryEvent[];
  messages?: Message[];
  ticket: Ticket | null;
}

type TimelineEvent =
  | { type: 'status'; status: string; date: string; notes?: string }
  | {
      type: 'message';
      date: string;
      author: string;
      origin: 'agent' | 'user';
      content: string;
    };

const TicketTimeline: React.FC<TicketTimelineProps> = ({ history, messages = [], ticket }) => {
  const events: TimelineEvent[] = [
    ...(history || []).map((h) => ({ type: 'status' as const, ...h })),
    ...messages.map((m) => ({
      type: 'message' as const,
      date: m.timestamp,
      author: m.agentName || (m.author === 'agent' ? 'Agente' : 'Vecino'),
      origin: m.author,
      content: m.content || '',
    })),
  ].sort(
    (a, b) =>
      (new Date(a.date).getTime() || 0) - (new Date(b.date).getTime() || 0)
  );

  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">No hay historial disponible.</p>;
  }

  const lastStatusIndex = events.reduce(
    (last, evt, idx) => (evt.type === 'status' ? idx : last),
    -1
  );

  const hasLocation = ticket && (ticket.latitud || ticket.longitud);

  return (
    <ol className="relative border-l border-gray-200 dark:border-gray-700">
      {events.map((event, index) => {
        const isStatus = event.type === 'status';
        const isLastStatus = index === lastStatusIndex;
        const isResolvedStatus = isStatus && normalizeTicketStatus(event.status) === 'resuelto';
        const icon = isStatus
          ? isLastStatus
            ? <CheckCircle size={16} />
            : <Clock size={16} />
          : <MessageSquare size={16} />;
        const circleClass =
          isResolvedStatus
            ? 'bg-emerald-700 text-white'
            : isStatus && isLastStatus
              ? 'bg-primary text-primary-foreground'
            : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300';
        return (
          <li key={index} className="mb-8 ml-6">
            <span className={`absolute -left-3 flex items-center justify-center w-6 h-6 rounded-full ring-8 ring-white dark:ring-gray-900 ${circleClass}`}>
              {icon}
            </span>
            {isStatus ? (
              <div className="flex flex-col gap-1">
                <h4 className="font-semibold">{formatTicketStatusLabel(event.status)}</h4>
                <time className="text-sm text-muted-foreground">
                  {fmtARWithOffset(event.date, -3)}
                </time>
                {'notes' in event && event.notes && (
                  <p className="text-sm mt-1">{replaceTicketVocabulary(event.notes)}</p>
                )}
                {hasLocation && (
                  <div className="mt-2">
                    <React.Suspense
                      fallback={
                        <div className="flex h-40 items-center justify-center rounded-lg border border-border bg-muted/40 text-xs text-muted-foreground">
                          Cargando mapa...
                        </div>
                      }
                    >
                      <LazyTicketMap ticket={ticket} />
                    </React.Suspense>
                  </div>
                )}
              </div>
            ) : (
              <div className={`flex flex-col gap-1 ${event.origin === 'agent' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`px-3 py-2 rounded-lg max-w-[80%] ${
                    event.origin === 'agent'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted'
                  }`}
                >
                  <p className="text-sm">{replaceTicketVocabulary(event.content)}</p>
                </div>
                <time className="text-sm text-muted-foreground">
                  {fmtARWithOffset(event.date, -3)}
                </time>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
};

export default TicketTimeline;
