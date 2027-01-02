import InstitutionalAssistant from '@/components/knowledge/InstitutionalAssistant';
import React from 'react';
import { AlertCircle, ArrowLeft, BookOpen, Flag, Settings2 } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import GovernmentJurisdictionReadinessPanel from '@/components/implementation/GovernmentJurisdictionReadinessPanel';
import GovernmentMesaUnicaLaunchPanel from '@/components/implementation/GovernmentMesaUnicaLaunchPanel';
import TenantBlueprintProvisioningPanel from '@/components/implementation/TenantBlueprintProvisioningPanel';
import TenantProvisioningReadinessPanel from '@/components/implementation/TenantProvisioningReadinessPanel';
import ChannelActivationChecklist from '@/components/profile/ChannelActivationChecklist';
import { Button } from '@/components/ui/button';
import { SolapasPanel, idSolapa } from '@/components/ui/solapas-panel';
import { useTenant } from '@/context/TenantContext';
import { useUser } from '@/hooks/useUser';
import { normalizeRole } from '@/utils/roles';
import { captureChatbocSessionRevision } from '@/utils/chatbocSessionRevision';
import {
  activationAuthorizesTenant,
  normalizeProfileTenantSlug,
  readExplicitTenantRequest,
} from '@/utils/profileTenantAuthority';

const PARTES = [
  { id: 'recorrido', label: 'Recorrido', icon: Flag },
  { id: 'contenido', label: 'Contenido del asistente', icon: BookOpen },
  { id: 'base', label: 'Configuración base', icon: Settings2 },
];
/** Where each link into this page (#…) lives now. */
const PARTE_DE: Record<string, string> = { '#configuracion-base': 'base', '#controles-salida': 'recorrido' };

const TenantImplementationCenterPage = () => {
  const { hash, key: navegacion } = useLocation();
  const [parte, setParte] = React.useState(() => PARTE_DE[hash] ?? 'recorrido');
  React.useEffect(() => {
    if (!PARTE_DE[hash]) return;
    setParte(PARTE_DE[hash]);
    const cuadro = window.requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' }));
    return () => window.cancelAnimationFrame(cuadro);
  }, [hash, navegacion]);
  // A plain link to a section of this same page does not go through the router.
  React.useEffect(() => {
    const alCambiar = () => { const destino = PARTE_DE[window.location.hash]; if (destino) setParte(destino); };
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);
  const [searchParams] = useSearchParams();
  const { currentSlug, tenant } = useTenant();
  const { user, loading, hasVerifiedSession } = useUser();
  const privateReadSessionKey = JSON.stringify([
    user?.id == null ? null : String(user.id),
    captureChatbocSessionRevision(),
  ]);
  const [activationRevision, setActivationRevision] = React.useState(0);
  const [blueprintRefreshRevision, setBlueprintRefreshRevision] = React.useState(0);
  const [blueprintApplied, setBlueprintApplied] = React.useState(false);

  const explicitTenantRequest = React.useMemo(
    () => readExplicitTenantRequest(searchParams),
    [searchParams],
  );
  const contextTenantSlug = normalizeProfileTenantSlug(currentSlug);
  const sessionTenantSlug = normalizeProfileTenantSlug(
    user?.tenant_slug || user?.tenantSlug || user?.tenant?.slug || user?.tenant?.tenant_slug,
  );
  const tenantSlug = explicitTenantRequest.present
    ? explicitTenantRequest.slug
    : contextTenantSlug || sessionTenantSlug;
  const requestIsInvalid = explicitTenantRequest.present
    && (!explicitTenantRequest.valid || !explicitTenantRequest.slug);
  const initialActivation = activationAuthorizesTenant(user?.channel_activation, tenantSlug)
    ? user?.channel_activation
    : null;
  const contextMatchesScope = Boolean(
    tenantSlug && contextTenantSlug && tenantSlug === contextTenantSlug,
  );
  const tenantLabel = initialActivation?.tenant?.nombre
    || (contextMatchesScope ? tenant?.nombre : null)
    || tenantSlug;
  const profileHref = tenantSlug
    ? `/perfil?tenant_slug=${encodeURIComponent(tenantSlug)}`
    : '/perfil';
  const implementationReturnTo = tenantSlug
    ? `/implementacion?tenant_slug=${encodeURIComponent(tenantSlug)}`
    : '/implementacion';
  const normalizedUserRole = normalizeRole(user?.rol || user?.role);
  const canApplyBlueprint = normalizedUserRole === 'superadmin';
  const canSubmitJurisdictionEvidence = normalizedUserRole === 'tenant_admin';
  const canReviewJurisdictionEvidence = normalizedUserRole === 'superadmin';
  const handleBlueprintApplied = React.useCallback(() => {
    setActivationRevision((value) => value + 1);
  }, []);
  const handleGovernmentLaunchApplied = React.useCallback(() => {
    setBlueprintRefreshRevision((value) => value + 1);
    setActivationRevision((value) => value + 1);
  }, []);
  const handleBlueprintApplicationStateChange = React.useCallback((applied: boolean, blueprintId: string) => {
    if (blueprintId === 'government-core') setBlueprintApplied(applied);
  }, []);

  React.useEffect(() => {
    setBlueprintApplied(false);
  }, [tenantSlug, privateReadSessionKey]);

  if (loading && !tenantSlug && !requestIsInvalid) {
    return (
      <section className="mx-auto w-full max-w-6xl py-8" aria-live="polite">
        <div className="rounded-2xl border border-border/70 bg-card p-6 text-sm text-muted-foreground">
          Validando el espacio de trabajo…
        </div>
      </section>
    );
  }

  if (requestIsInvalid || !tenantSlug) {
    return (
      <section className="mx-auto w-full max-w-3xl py-8">
        <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" />
            <div>
              <h1 className="text-lg font-semibold text-foreground">No pudimos validar el espacio de trabajo</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Volvé al perfil institucional y elegí una organización autorizada antes de continuar.
              </p>
              <Button asChild variant="outline" className="mt-4">
                <Link to="/perfil">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Volver al perfil
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section key={privateReadSessionKey} className="mx-auto w-full max-w-6xl space-y-4 py-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Preparar la organización para operar</h1>
          <p className="text-sm text-muted-foreground">{tenantLabel || tenantSlug} · qué falta para empezar a atender y cómo resolverlo.</p>
        </div>
        <Button asChild variant="outline" className="min-h-11">
          <Link to={profileHref}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver al centro de control
          </Link>
        </Button>
      </header>

      <SolapasPanel nombre="Partes de la implementación" panelId="implementacion-parte" activa={parte} onCambiar={setParte} solapas={PARTES} className="sticky top-[4.5rem] z-30" />

      {/* Every part stays mounted: changing tabs keeps what was being edited. */}
      <div id="implementacion-parte" role="tabpanel" aria-labelledby={idSolapa('implementacion-parte', parte)}>
      <div hidden={parte !== 'recorrido'} className="space-y-4">
      <div
        id="controles-salida"
        className="scroll-mt-24"
        data-testid="implementation-tenant-scope"
        data-tenant-slug={tenantSlug}
      >
        <ChannelActivationChecklist
          key={`${tenantSlug}:${activationRevision}`}
          tenantSlug={tenantSlug}
          privateGuideSessionKey={!loading&&hasVerifiedSession&&user?.id?String(user.id):undefined}
          initialData={initialActivation}
          highlighted
          presentation="launch-journey"
          returnTo={implementationReturnTo}
        />
      </div>
      <TenantProvisioningReadinessPanel tenantSlug={tenantSlug} />
      </div>
      <div hidden={parte !== 'contenido'}>
      <InstitutionalAssistant tenantSlug={tenantSlug} sessionKey={!loading&&hasVerifiedSession&&user?.id?String(user.id):undefined} />
      </div>
      <div hidden={parte !== 'base'} className="space-y-5">
      <div id="configuracion-base" className="scroll-mt-24">
        <TenantBlueprintProvisioningPanel
          tenantSlug={tenantSlug}
          canApply={canApplyBlueprint}
          compactWhenApplied
          refreshRevision={blueprintRefreshRevision}
          onApplicationStateChange={handleBlueprintApplicationStateChange}
          onApplied={handleBlueprintApplied}
        />
      </div>

      {blueprintApplied ? (
        <>
          <GovernmentMesaUnicaLaunchPanel
            tenantSlug={tenantSlug}
            canApply={canApplyBlueprint}
            onApplied={handleGovernmentLaunchApplied}
          />
          <GovernmentJurisdictionReadinessPanel
            tenantSlug={tenantSlug}
            canSubmitEvidence={canSubmitJurisdictionEvidence}
            canReview={canReviewJurisdictionEvidence}
          />
        </>
      ) : null}
      </div>
      </div>
    </section>
  );
};

export default TenantImplementationCenterPage;
