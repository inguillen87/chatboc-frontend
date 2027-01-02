import React from 'react';
import { Ticket } from '@/types/tickets';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useDateSettings } from '@/hooks/useDateSettings';
import {
  formatTicketOptionalLabel,
  formatTicketStatusLabel,
  normalizeTicketStatus,
} from '@/utils/ticketStatus';
import { shiftDateByHours } from '@/utils/date';
import { AlertTriangle, Check, CheckCircle2, Clock, MapPin, Sparkles, UserRound } from 'lucide-react';
import { IdentityAvatar } from '@/components/identity/IdentityAvatar';
import { resolveConsentedAvatar } from '@/utils/avatarConsent';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { TicketSlaClocks } from './TicketSlaClocks';
import { resolveTicketSlaSource } from '@/utils/ticketSla';

interface TicketListItemProps {
  ticket: Ticket;
  isSelected: boolean;
  onClick: () => void;
  compact?: boolean;
  queueIndex?: number;
  tabIndex?: number;
  ariaDescribedBy?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
  /** While several cases are being chosen, the row works as a checkbox. */
  elegido?: boolean;
}

const getCategoryColor = (category?: string) => {
  const cat = (category || '').toLowerCase();
  if (cat.includes('alumbrad') || cat.includes('luz') || cat.includes('electr')) {
    return {
      border: 'border-l-amber-500',
      borderColor: 'var(--brand-accent-1, #f59e0b)',
      bg: 'bg-amber-500/10 text-amber-800 dark:text-amber-300',
    };
  }
  if (cat.includes('bach') || cat.includes('calle') || cat.includes('obra')) {
    return {
      border: 'border-l-primary',
      borderColor: 'var(--brand-accent-2, hsl(var(--primary)))',
      bg: 'bg-primary/10 text-foreground',
    };
  }
  if (cat.includes('arbol') || cat.includes('poda') || cat.includes('verde') || cat.includes('plaza')) {
    return {
      border: 'border-l-primary',
      borderColor: 'var(--brand-accent-4, hsl(var(--primary)))',
      bg: 'bg-primary/10 text-foreground',
    };
  }
  if (cat.includes('limpieza') || cat.includes('higiene') || cat.includes('residu') || cat.includes('basura')) {
    return {
      border: 'border-l-primary',
      borderColor: 'var(--brand-accent-3, #06b6d4)',
      bg: 'bg-muted/70 text-foreground',
    };
  }
  if (cat.includes('seguridad') || cat.includes('transit') || cat.includes('vial')) {
    return {
      border: 'border-l-primary',
      borderColor: 'var(--brand-accent-2, #9333ea)',
      bg: 'bg-muted/70 text-foreground',
    };
  }
  return {
    border: 'border-l-primary',
    borderColor: 'var(--brand-accent-1, hsl(var(--primary)))',
    bg: 'bg-primary/10 text-foreground',
  };
};

const TicketListItem: React.FC<TicketListItemProps> = ({
  ticket,
  isSelected,
  onClick,
  compact = false,
  queueIndex,
  tabIndex,
  ariaDescribedBy,
  onKeyDown,
  elegido,
}) => {
  const eligiendo = elegido !== undefined;
  const normalizeText = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    return String(value).trim();
  };

  const priorityLabel = formatTicketOptionalLabel(ticket.priority);
  const slaSource = resolveTicketSlaSource(ticket);
  const slaDescriptionId = React.useId();
  const assignedLabel = normalizeText(
    ticket.assignedAgent?.nombre_usuario ||
      ticket.user?.nombre_usuario,
  );
  const nextAction = formatTicketOptionalLabel(ticket.recommended_next_action);
  const priorityTone = (priorityLabel || '').toLowerCase();
  const unreadViewers = Number(ticket.collaboration_state?.unread_viewer_count || 0);
  // How many messages, when the service says so. How many people have not read it is another number, not this one.
  const unreadMessages = Number((ticket.collaboration_state as { unread_count?: number } | null | undefined)?.unread_count || 0);
  const activeViewers = Number(ticket.collaboration_state?.active_viewers_count || 0);
  const hasUnread = ticket.hasUnreadMessages || ticket.collaboration_state?.has_unread === true || unreadMessages > 0 || unreadViewers > 0;
  const unreadMark = hasUnread && !isSelected ? (
    <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground', unreadMessages > 0 ? 'min-h-5 min-w-5 px-1' : 'h-2.5 w-2.5')}>
      {unreadMessages > 0 ? unreadMessages : null}<span className="sr-only"> sin leer</span>
    </span>
  ) : null;

  const { timezone, locale } = useDateSettings();
  const createdDate = shiftDateByHours(ticket.fecha, -3);
  const formattedTime = createdDate
    ? createdDate.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: timezone,
      })
    : '-';

  const categoryLabel = formatTicketOptionalLabel(
    ticket.categoria || ticket.categoria_principal || ticket.categoria_simple,
  );
  const distritoLabel = formatTicketOptionalLabel(ticket.distrito || ticket.barrio);
  const rawSubject = formatTicketOptionalLabel(ticket.asunto || ticket.title) || '';
  const descriptionLabel = formatTicketOptionalLabel(ticket.description || ticket.lastMessage) || '';
  const subjectLooksLikeCategory =
    Boolean(categoryLabel && rawSubject) &&
    categoryLabel.toLowerCase() === rawSubject.toLowerCase();
  const subject =
    rawSubject && !subjectLooksLikeCategory
      ? rawSubject
      : descriptionLabel || rawSubject || categoryLabel || 'Sin asunto';
  const displayName = normalizeText(ticket.display_name) || 'Contacto sin nombre';
  const avatar = resolveConsentedAvatar(
    ticket as unknown as Record<string, unknown>,
    ticket.user as unknown as Record<string, unknown> | null | undefined,
  );
  const avatarUrl = normalizeText(avatar.avatarUrl);
  const avatarSource = normalizeText(avatar.source || ticket.avatar_source) || (avatarUrl ? 'imagen consentida' : 'iniciales');
  const ticketNumber = normalizeText(ticket.nro_ticket) || `#${ticket.id}`;
  const normalizedStatus = normalizeTicketStatus(ticket.estado);
  const statusLabel = formatTicketStatusLabel(ticket.estado);
  
  const reduceMotion = Boolean(useMovimientoReducido());
  const statusClass = cn(
    'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
    normalizedStatus === 'nuevo' && 'bg-primary/10 text-foreground border-primary/30',
    normalizedStatus === 'esperando_agente_en_vivo' && 'bg-primary/10 text-foreground border-primary/35',
    normalizedStatus === 'en_vivo' && 'bg-primary/10 text-foreground border-primary/30',
    normalizedStatus === 'en_proceso' && 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    normalizedStatus === 'resuelto' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    !normalizedStatus && 'bg-muted text-muted-foreground border-border/80',
  );

  const categoryColors = getCategoryColor(categoryLabel);

  if (compact) {
    return (
      <motion.button
        type="button"
        whileHover={reduceMotion ? undefined : { x: 2 }}
        whileTap={reduceMotion ? undefined : { scale: 0.99 }}
        style={{ borderLeftColor: categoryColors.borderColor }}
        className={cn(
          'relative w-full p-2.5 text-left transition-all rounded-xl border-l-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          categoryColors.border,
          (eligiendo ? elegido : isSelected)
            ? 'bg-primary/10 shadow-sm border border-primary/35'
            : 'bg-card/80 hover:bg-muted/60 border-t border-r border-b border-border/60',
          hasUnread && !isSelected && 'bg-primary/[0.04]',
        )}
        onClick={onClick}
        onKeyDown={onKeyDown}
        tabIndex={tabIndex}
        data-ticket-queue-index={queueIndex}
        {...(eligiendo ? { role: 'checkbox', 'aria-checked': elegido } : { 'aria-pressed': isSelected })}
        aria-describedby={[ariaDescribedBy, slaSource ? slaDescriptionId : undefined].filter(Boolean).join(' ') || undefined}
        aria-label={`${eligiendo ? 'Elegir' : 'Abrir'} caso ${ticket.nro_ticket || ticket.id}${eligiendo ? `, ${subject}` : ''}`}
      >
        <div className="flex min-w-0 items-start gap-2.5">
          {eligiendo ? (
            <span aria-hidden="true" className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 transition-colors', elegido ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50 bg-background text-transparent')}>
              <Check className="h-4 w-4" strokeWidth={3} />
            </span>
          ) : <IdentityAvatar
            name={displayName}
            avatarUrl={avatarUrl}
            source={avatarSource}
            consented={avatar.consented}
            size="sm"
          />}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="line-clamp-1 text-xs font-bold leading-4 text-foreground" title={subject}>
                  {subject}
                </h2>
                <p
                  className="line-clamp-1 text-[11px] text-slate-700 dark:text-slate-300"
                  title={`${ticketNumber} - ${displayName}`}
                  aria-label={`Caso ${ticketNumber}, contacto ${displayName}`}
                >
                  <span className="font-bold text-foreground/80">{ticketNumber}</span>
                  <span aria-hidden="true" className="mx-1 text-muted-foreground/60">•</span>
                  {displayName}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="flex items-center gap-1.5 text-[10px] font-medium text-slate-700 dark:text-slate-300">{unreadMark}{formattedTime}</span>
                <span className={statusClass}>{statusLabel}</span>
              </div>
            </div>
            {categoryLabel && (
              <div className="mt-1.5 flex min-w-0 items-center gap-1 overflow-hidden">
                <span className={cn("truncate rounded-lg px-2 py-0.5 text-[10px] font-extrabold", categoryColors.bg)}>
                  {categoryLabel}
                </span>
                {distritoLabel && (
                  <span className="truncate rounded-lg bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground flex items-center gap-0.5">
                    <MapPin className="w-2.5 h-2.5" />
                    {distritoLabel}
                  </span>
                )}
              </div>
            )}
            {slaSource ? (
              <div id={slaDescriptionId} className="mt-1.5 flex min-w-0">
                <TicketSlaClocks sla={slaSource} compact className="h-5 max-w-full px-1.5" />
              </div>
            ) : null}
            {nextAction ? (
              <p
                className="mt-1.5 line-clamp-1 rounded-md border border-primary/20 bg-primary/5 px-2 py-1 text-[11px] font-medium leading-4 text-primary"
                title={`Próximo paso: ${nextAction}`}
              >
                <span className="font-semibold">Próximo paso: </span>
                {nextAction}
              </p>
            ) : null}
          </div>
        </div>
      </motion.button>
    );
  }

  return (
    <motion.button
      type="button"
      whileHover={reduceMotion ? undefined : { y: -1.5, scale: 1.008 }}
      whileTap={reduceMotion ? undefined : { scale: 0.99 }}
      transition={{ duration: reduceMotion ? 0 : 0.15 }}
      className={cn(
        'relative w-full rounded-2xl border text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary border-l-[5px]',
        categoryColors.border,
        'p-3.5 shadow-sm',
        isSelected
          ? 'border-primary/60 bg-gradient-to-r from-primary/10 via-primary/5 to-background shadow-md ring-1 ring-primary/25'
          : 'border-border/70 bg-card/80 backdrop-blur-sm hover:bg-muted/40 hover:shadow-md',
        hasUnread && !isSelected && 'border-primary/40 bg-primary/[0.02]',
      )}
      onClick={onClick}
      onKeyDown={onKeyDown}
      tabIndex={tabIndex}
      data-ticket-queue-index={queueIndex}
      aria-pressed={isSelected}
      aria-describedby={ariaDescribedBy}
      aria-label={`Abrir caso ${ticket.nro_ticket || ticket.id}`}
    >
      <div className="mb-2.5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <IdentityAvatar name={displayName} avatarUrl={avatarUrl} source={avatarSource} consented={avatar.consented} size="lg" />
          <div className="min-w-0 space-y-0.5">
            <h2 className="line-clamp-2 text-sm font-extrabold leading-snug text-foreground tracking-tight" title={subject}>
              {subject}
            </h2>
            <div
              className="flex min-w-0 flex-wrap items-center gap-1.5 pt-0.5"
              title={`${ticketNumber} - ${displayName}`}
              aria-label={`Caso ${ticketNumber}, contacto ${displayName}`}
            >
              <span className="font-black text-xs text-primary">{ticketNumber}</span>
              <span aria-hidden="true" className="text-muted-foreground/60 text-xs">•</span>
              <span className="truncate text-xs font-semibold text-foreground/85" title={displayName}>
                {displayName}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
            {unreadMark}
            <Clock className="w-3 h-3 text-muted-foreground/70" />
            {formattedTime}
          </span>
          <span className={statusClass}>
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Badges strip */}
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5 overflow-hidden pl-[48px]">
        {categoryLabel ? (
          <span className={cn("truncate rounded-lg px-2.5 py-0.5 text-[10px] font-semibold", categoryColors.bg)}>
            {categoryLabel}
          </span>
        ) : null}

        {distritoLabel ? (
          <span className="truncate rounded-lg bg-muted/80 px-2 py-0.5 text-[10px] font-bold text-muted-foreground flex items-center gap-1">
            <MapPin className="w-3 h-3 text-primary/70" />
            {distritoLabel}
          </span>
        ) : null}

        {priorityLabel ? (
          <Badge
            variant="outline"
            className={cn(
              'gap-1 text-[10px] font-bold rounded-lg px-2 py-0.5',
              (priorityTone.includes('alta') || priorityTone.includes('urgent')) &&
                'border-amber-400/70 bg-amber-500/15 text-amber-700 dark:text-amber-300',
            )}
          >
            <AlertTriangle className="h-3 w-3" />
            {priorityLabel}
          </Badge>
        ) : null}

        {slaSource ? <TicketSlaClocks sla={slaSource} compact className="h-5 px-1.5" /> : null}

        {assignedLabel ? (
          <Badge variant="secondary" className="gap-1 text-[10px] font-semibold rounded-lg px-2 py-0.5">
            <UserRound className="h-3 w-3" />
            {assignedLabel}
          </Badge>
        ) : null}
      </div>

      <p className="line-clamp-2 pl-[48px] text-xs leading-relaxed text-muted-foreground font-normal">
        {descriptionLabel || 'Sin mensajes adicionales'}
      </p>

      {nextAction ? (
        <div className="mt-2.5 line-clamp-1 rounded-xl border border-primary/25 bg-primary/10 px-3 py-1.5 text-[11px] font-bold leading-none text-primary ml-[48px] flex items-center gap-1.5 shadow-sm">
          <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
          <span className="truncate">
            <span className="mr-1 text-[9px] font-semibold text-primary/70">Próximo paso:</span>
            {nextAction}
          </span>
        </div>
      ) : null}
    </motion.button>
  );
};

export default TicketListItem;
