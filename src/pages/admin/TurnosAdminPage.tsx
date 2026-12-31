import React from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useTenant } from '@/context/TenantContext';
import { useUser } from '@/hooks/useUser';
import KnowledgeAppointments from '@/components/knowledge/KnowledgeAppointments';
import { normalizeProfileTenantSlug, readExplicitTenantRequest } from '@/utils/profileTenantAuthority';
import { hasRequiredRole } from '@/utils/roles';
import { ViewState } from '@/components/app-shell/ViewState';

/**
 * Appointments for any organization: a shop, a school, a municipality without a knowledge base. The same card the
 * knowledge panel shows, on a page of its own. The organization comes from the verified session; only the platform
 * may name another one.
 */
export const TurnosAdminPage: React.FC = () => {
  const [params] = useSearchParams();
  const { currentSlug } = useTenant();
  const { user, loading, hasVerifiedSession, organizationProfileVerified } = useUser();
  const requested = readExplicitTenantRequest(params);
  const invalidExplicit = ['tenant', 'tenant_slug'].some((key) => {
    if (!params.has(key)) return false;
    const values = params.getAll(key), raw = values[0] ?? '';
    return values.length !== 1 || normalizeProfileTenantSlug(raw) !== raw.trim().normalize('NFC').toLowerCase();
  });
  const sessionTenant = normalizeProfileTenantSlug(user?.tenant_slug || user?.tenantSlug || user?.tenant?.slug || user?.tenant?.tenant_slug);
  const isSuperadmin = hasRequiredRole(user?.rol || user?.role, ['superadmin']);
  const tenantSlug = requested.present
    ? requested.valid ? requested.slug : null
    : isSuperadmin ? normalizeProfileTenantSlug(currentSlug) || sessionTenant : sessionTenant;
  if (loading || !hasVerifiedSession || !organizationProfileVerified || !user?.id) return null;
  if (invalidExplicit || !requested.valid || (!isSuperadmin && tenantSlug !== sessionTenant)) return <Navigate to="/403" replace state={{ reason: 'tenant', from: '/admin/turnos' }} />;
  if (!tenantSlug) return <ViewState status="empty" title="Elegí una organización desde el directorio" />;
  return <section className="mx-auto w-full max-w-4xl py-6">
    <h1 className="text-2xl font-semibold">Turnos</h1>
    <p className="mb-4 mt-1 text-base text-muted-foreground">Tus clientes o vecinos eligen día y horario solos, desde el celular. Vos ves quién viene cada día.</p>
    <KnowledgeAppointments key={tenantSlug} tenantSlug={tenantSlug} standalone />
  </section>;
};
