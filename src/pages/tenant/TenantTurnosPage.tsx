import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import { TenantShell } from '@/components/tenant/TenantShell';
import TurnosBooking, { TurnosCancel } from '@/components/knowledge/TurnosBooking';
import { readAppointments, turnosWords, type PublicAgenda, type TurnosUi } from '@/components/knowledge/municipalTurnos';
import { useTenant } from '@/context/TenantContext';

/**
 * The public page where a neighbour books an appointment with the organization. It shows only what the
 * organization loaded: without agendas it says so and offers nothing.
 */
const TenantTurnosPage = () => {
  const params = useParams<{ tenant: string }>();
  const [query] = useSearchParams();
  // The link the assistant hands on WhatsApp carries «via=wa», only so the organization can count those bookings.
  const via = query.get('via') === 'wa' ? 'wa' as const : undefined;
  const { tenant, currentSlug } = useTenant();
  const slug = useMemo(() => (tenant?.slug ?? currentSlug ?? params.tenant ?? '').trim(), [currentSlug, params.tenant, tenant?.slug]);
  const [found, setFound] = useState<{ agendas: PublicAgenda[]; ui: TurnosUi } | null>(null);
  // After a cancellation the form starts again: free hours are read anew and a confirmation of this visit is not left on screen.
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!slug) return undefined;
    let current = true;
    setFound(null);
    void readAppointments(slug).then((result) => { if (current) setFound(result); });
    return () => { current = false; };
  }, [slug]);

  const ui = found?.ui ?? turnosWords(null);
  return (
    <TenantShell titleSection="Turnos">
      <div className="max-w-3xl space-y-6">
        {!slug || !found ? <p role="status" className="text-base">{ui.searching}</p>
          : found.agendas.length ? <>
            <TurnosBooking key={round} tenantSlug={slug} organization={tenant?.nombre ?? ''} agendas={found.agendas} ui={ui} via={via} />
            <TurnosCancel tenantSlug={slug} ui={ui} onCancelled={() => setRound((now) => now + 1)} />
          </> : <p className="rounded-md bg-muted p-4 text-base" data-testid="turnos-empty">{ui.empty}</p>}
      </div>
    </TenantShell>
  );
};

export default TenantTurnosPage;
