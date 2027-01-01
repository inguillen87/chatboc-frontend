import React, { useEffect, useState, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { useMovimientoReducido } from "@/hooks/useMovimientoReducido";
import { apiClient } from "@/api/client";
import { apiFetch } from "@/utils/api";
import { getSuperadminCommandCenterV2, getSuperadminExecutiveSummaryV2 } from "@/api/v2/saas";
import useRequireRole from "@/hooks/useRequireRole";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Plus, LayoutDashboard, Building2, MessageSquare, Radio, Activity, ShieldCheck, ArrowUpRight, RefreshCw, Send, HeartPulse, ArrowLeft, BadgeCheck, BookOpen, CalendarClock, Palette, Settings2, Users } from "lucide-react";
import { toast } from "sonner";
import type { Tenant } from "@/types/superAdmin";
import type { WhatsappExternalNumberPayload, WhatsappNumberCreatePayload, WhatsappNumberInventoryItem } from "@/types/whatsapp";
import { TenantModal } from "@/components/admin/TenantModal";
import {completeNativeImpersonation,impersonationErrorMessage} from '@/utils/completeNativeImpersonation';
import { useSocket } from "@/context/SocketContext";
import SuperadminLeadsPipeline from "@/components/admin/SuperadminLeadsPipeline";
import SuperadminFollowUpQueue from "@/features/crm/followup/SuperadminFollowUpQueue";
import ProductionSmokeReport from "@/components/admin/ProductionSmokeReport";
import { enterpriseService } from "@/services/enterpriseService";
import { OrganizationDirectory } from "@/components/admin/platform/OrganizationDirectory";
import { PlatformOverview, type FiltroDirectorio } from "@/components/admin/platform/PlatformOverview";
import FichaOrganizacion from "@/components/admin/platform/FichaOrganizacion";
import CanalesPlataforma from "@/components/admin/platform/CanalesPlataforma";
import ParaHoy from "@/components/admin/crm/ParaHoy";
import ContactosRecientes from "@/components/admin/platform/ContactosRecientes";
import { buildPlatformOverview } from "@/components/admin/platform/data";
import { useUser } from '@/hooks/useUser';
import { useCapabilities } from '@/context/CapabilitiesContext';
import { normalizeProfileTenantSlug } from '@/utils/profileTenantAuthority';
import WorkspaceModuleFinder from '@/components/navigation/WorkspaceModuleFinder';
import "@/components/admin/platform/platform.css";
import DemosPanel from "@/components/admin/platform/DemosPanel";
import AssistantsHealthPanel from "@/components/admin/platform/AssistantsHealthPanel";
import BrandIdentityPanel from "@/components/admin/brand/BrandIdentityPanel";

const sections = [
  { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
  { id: 'organizations', label: 'Organizaciones', icon: Building2 },
  { id: 'crm', label: 'CRM', icon: MessageSquare },
  { id: 'assistants', label: 'Asistentes', icon: HeartPulse },
  { id: 'demos', label: 'Demos', icon: Send },
  { id: 'channels', label: 'Canales', icon: Radio },
  { id: 'diagnostics', label: 'Diagnóstico', icon: Activity },
] as const;
type Section = typeof sections[number]['id'];
const dateLabel = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Fecha no disponible';
};
const leadSummary = (lead: any) => {
  const value = lead.summary || lead.motivo;
  return typeof value === 'string' && value.trim() && !/^__.*__$/.test(value.trim()) && !value.includes('__INIT__') ? value : 'Conversación iniciada; sin motivo registrado.';
};

export default function SuperAdminDashboard() {
  useRequireRole(["super_admin"]);
  const navigate = useNavigate();
  const { user, organizationProfileVerified, hasVerifiedSession } = useUser();
  const { hasCapability } = useCapabilities();
  const canOpenKnowledge = organizationProfileVerified && hasVerifiedSession && hasCapability('knowledge.read');
  const openKnowledge = (tenant: Tenant) => {
    const slug = normalizeProfileTenantSlug(tenant.slug);
    if (canOpenKnowledge && tenant.is_active === true && slug) navigate(`/admin/knowledge?tenant_slug=${encodeURIComponent(slug)}`);
  };
  const openInstitutionProfile = (tenant: Tenant) => {
    const slug = normalizeProfileTenantSlug(tenant.slug);
    if (organizationProfileVerified && tenant.is_active === true && slug) {
      navigate(`/perfil?section=general&tenant_slug=${encodeURIComponent(slug)}`);
    }
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const section: Section = sections.some((item) => item.id === searchParams.get('section')) ? searchParams.get('section') as Section : 'overview';
  const reducedMotion = useMovimientoReducido();
  const { socket, isConnected } = useSocket();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [directoryUpdatedAt, setDirectoryUpdatedAt] = useState<string | null>(null);
  const listRevision = useRef(0);
  const [whatsappNumbers, setWhatsappNumbers] = useState<WhatsappNumberInventoryItem[]>([]);
  const [whatsappLoading, setWhatsappLoading] = useState(true);
  const [whatsappError, setWhatsappError] = useState<string | null>(null);
  const [executiveSummary, setExecutiveSummary] = useState<any | null>(null);
  const [commandCenter, setCommandCenter] = useState<any | null>(null);
  const [executiveLoading, setExecutiveLoading] = useState(true);
  const [executiveError, setExecutiveError] = useState(false);
  const [commandError, setCommandError] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [tenantProfile360, setTenantProfile360] = useState<any | null>(null);
  const selectedProfileSlug = section === 'organizations' ? searchParams.get('organization') || '' : '';
  const [crmLeads, setCrmLeads] = useState<any[]>([]);
  const [crmLeadsSummary, setCrmLeadsSummary] = useState<Record<string, number>>({});
  const [crmLeadsLoading, setCrmLeadsLoading] = useState(true);
  const [crmError, setCrmError] = useState<string | null>(null);
  const crmRevision = useRef(0);
  const [crmRealtimeAt, setCrmRealtimeAt] = useState<string | null>(null);
  const [demoPedidos, setDemoPedidos] = useState(0);
  const [assistantAlerts, setAssistantAlerts] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [modalTab, setModalTab] = useState<'general' | 'users' | 'integrations'>('general');
  const [purgeTenant, setPurgeTenant] = useState<Tenant | null>(null);
  const [pauseTenant, setPauseTenant] = useState<Tenant | null>(null);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [purgeConfirmed, setPurgeConfirmed] = useState(false);
  const [purgeUsers, setPurgeUsers] = useState(true);
  const impersonationAttempt=useRef(0),impersonationPending=useRef(false);
  useEffect(()=>()=>{impersonationAttempt.current+=1;},[]);

  const sectionUrl = (id: Section, slug?: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('section', id);
    if (slug) next.set('organization', slug); else next.delete('organization');
    for (const clave of ['vista', 'rubro', 'plan', 'estado', ...(id === 'crm' ? [] : ['tenant_slug', 'since_days', 'sort', 'sla_only', 'q'])]) next.delete(clave);
    return next;
  };
  const openSection = (id: Section) => setSearchParams(sectionUrl(id));
  const openProfile = (slug: string) => setSearchParams(sectionUrl('organizations', slug));
  const openDirectory = (filtro: FiltroDirectorio = {}) => {
    const next = sectionUrl('organizations');
    for (const [clave, valor] of Object.entries(filtro)) if (valor) next.set(clave, valor);
    setSearchParams(next);
  };
  const closeProfile = () => { const slug = selectedProfileSlug; openSection('organizations'); requestAnimationFrame(() => document.getElementById(`org-${slug}`)?.focus()); };
  const brandView = selectedProfileSlug !== '' && searchParams.get('vista') === 'marca';

  const fetchTenants = async (nextPage = 1) => {
    const revision = ++listRevision.current;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.superAdminListTenants(nextPage, 100);
      if (revision !== listRevision.current) return;
      if (!Array.isArray(data?.tenants)) throw new Error('Invalid directory');
      setTenants((previous) => nextPage === 1 ? data.tenants : [...new Map([...previous, ...data.tenants].map((item) => [item.id, item])).values()]);
      setTotal(Number.isSafeInteger(data.total) && data.total >= 0 ? data.total : null);
      setPage(nextPage);
      setDirectoryUpdatedAt(new Date().toISOString());
    } catch {
      if (revision !== listRevision.current) return;
      setError('No se pudo cargar el directorio. Volvé a intentarlo.');
      if (nextPage === 1) { setTenants([]); setTotal(null); }
    } finally {
      if (revision === listRevision.current) setLoading(false);
    }
  };
  const fetchWhatsappNumbers = async () => {
    setWhatsappLoading(true); setWhatsappError(null);
    try {
      const data = await apiClient.superAdminListWhatsappNumbers();
      if (!Array.isArray(data?.numbers)) throw new Error('Invalid inventory');
      setWhatsappNumbers(data.numbers);
    } catch { setWhatsappError('No se pudo cargar el inventario de WhatsApp.'); setWhatsappNumbers([]); }
    finally { setWhatsappLoading(false); }
  };
  const fetchExecutive = async () => {
    setExecutiveLoading(true); setExecutiveError(false); setCommandError(false);
    const [executive, command] = await Promise.allSettled([getSuperadminExecutiveSummaryV2(), getSuperadminCommandCenterV2()]);
    setExecutiveSummary(executive.status === 'fulfilled' ? executive.value : null);
    setExecutiveError(executive.status === 'rejected');
    setCommandCenter(command.status === 'fulfilled' ? command.value : null);
    setCommandError(command.status === 'rejected');
    setExecutiveLoading(false);
  };
  const fetchCrmLeads = React.useCallback(async () => {
    const revision = ++crmRevision.current;
    setCrmLeadsLoading(true); setCrmError(null);
    try {
      const response = await apiFetch<{ items?: any[]; summary?: Record<string, number> }>('/api/admin/crm/leads?limit=8', {
        omitTenant: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false,
        singleAttempt: true, allowStartupRecovery: true,
      });
      if (revision !== crmRevision.current) return;
      if (!Array.isArray(response?.items)) throw new Error('Invalid CRM selection');
      setCrmLeads(response.items); setCrmLeadsSummary(response.summary || {});
    } catch { if (revision === crmRevision.current) { setCrmLeads([]); setCrmLeadsSummary({}); setCrmError('No se pudieron cargar los contactos recientes.'); } }
    finally { if (revision === crmRevision.current) setCrmLeadsLoading(false); }
  }, []);
  useEffect(() => { void fetchTenants(); void fetchWhatsappNumbers(); void fetchExecutive(); void fetchCrmLeads(); }, [fetchCrmLeads]);
  useEffect(() => {
    // People who asked to be called show on the tab from any section.
    apiFetch<{ contactos?: unknown[] }>('/api/admin/demo-enlaces', { omitTenant: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false, singleAttempt: true })
      .then((r) => setDemoPedidos(Array.isArray(r?.contactos) ? r.contactos.length : 0)).catch(() => undefined);
  }, []);
  useEffect(() => {
    // Assistants that need attention show on the tab from any section.
    apiFetch<{ with_alerts?: unknown }>('/api/admin/institutional-assistants/health', { omitTenant: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false, singleAttempt: true })
      .then((r) => setAssistantAlerts(Number.isSafeInteger(r?.with_alerts) && (r!.with_alerts as number) > 0 ? r!.with_alerts as number : 0)).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!socket) return;
    const refresh = () => { setCrmRealtimeAt(new Date().toISOString()); void fetchCrmLeads(); };
    const events = ['crm.contact.updated', 'crm_contact_updated', 'crm.notification.updated', 'crm_notification_updated', 'notification.updated', 'notification.sent', 'notification.failed'];
    events.forEach((event) => socket.on(event, refresh));
    return () => { events.forEach((event) => socket.off(event, refresh)); };
  }, [socket, fetchCrmLeads]);
  useEffect(() => {
    let cancelled = false;
    setTenantProfile360(null); setProfileError(null);
    if (!selectedProfileSlug) { setProfileLoading(false); return; }
    setProfileLoading(true);
    enterpriseService.getTenantProfile360(selectedProfileSlug, { since_days: 30 }).then((response) => {
      if (cancelled) return;
      if (!response?.tenant || response.tenant.slug !== selectedProfileSlug) throw new Error('Profile identity mismatch');
      setTenantProfile360(response);
    }).catch(() => { if (!cancelled) setProfileError('No se pudo verificar la ficha de esta organización.'); })
      .finally(() => { if (!cancelled) setProfileLoading(false); });
    return () => { cancelled = true; };
  }, [selectedProfileSlug]);
  // On a phone the seven sections do not fit in one strip: bring the open one into view, without moving the page.
  const navigation = useRef<HTMLElement>(null);
  useEffect(() => {
    const strip = navigation.current, current = strip?.querySelector<HTMLElement>('[aria-current=page]');
    if (strip && current) strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
  }, [section]);
  useEffect(() => {
    if (!selectedProfileSlug) return;
    const heading = document.getElementById('platform-profile-title');
    heading?.focus({ preventScroll: true });
    // Beside the list there is nowhere to go; on a phone the sheet takes the place of the list.
    if (!window.matchMedia?.('(min-width: 1024px)').matches) window.scrollTo?.({ top: 0 });
  }, [selectedProfileSlug, tenantProfile360, reducedMotion]);

  const handleReserveNumber = async (payload: {
    number_id: string | number;
    tenant_slug?: string | null;
  }) => {
    try {
      await apiClient.superAdminReserveWhatsappNumber(payload);
      toast.success("Número reservado.");
      fetchWhatsappNumbers();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo reservar el número.");
    }
  };

  const handleReleaseNumber = async (payload: {
    number_id: string | number;
  }) => {
    try {
      await apiClient.superAdminReleaseWhatsappNumber(payload);
      toast.success("Número liberado.");
      fetchWhatsappNumbers();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo liberar el número.");
    }
  };

  const handleAssignNumber = async (payload: {
    number_id: string | number;
    tenant_slug: string;
  }) => {
    try {
      await apiClient.superAdminAssignWhatsappNumber(payload);
      toast.success("Número asignado.");
      fetchWhatsappNumbers();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo asignar el número.");
    }
  };

  const handleCreateNumber = async (payload: WhatsappNumberCreatePayload) => {
    try {
      await apiClient.superAdminCreateWhatsappNumber(payload);
      toast.success("Número creado.");
      fetchWhatsappNumbers();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo crear el número.");
    }
  };

  const handleRegisterExternal = async (payload: WhatsappExternalNumberPayload) => {
    try {
      await apiClient.superAdminRegisterExternalWhatsappNumber(payload);
      toast.success("Número externo registrado.");
      fetchWhatsappNumbers();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo registrar el número externo.");
    }
  };

  const handleCreate = () => {
    setEditingTenant(null);
    setModalTab("general");
    setIsModalOpen(true);
  };

  const handleEdit = (
    tenant: Tenant,
    tab: "general" | "users" | "integrations" = "general",
  ) => {
    setEditingTenant(tenant);
    setModalTab(tab);
    setIsModalOpen(true);
  };

  const handleImpersonate = async (tenant: Tenant) => {
    if(impersonationPending.current)return;
    impersonationPending.current=true;const attempt=++impersonationAttempt.current;
    try {
      const {destination}=await completeNativeImpersonation(tenant.slug,()=>attempt===impersonationAttempt.current);
      toast.success(`Accediendo a ${tenant.nombre}...`);
      navigate(destination,{replace:true});
    } catch (error) {
      if(attempt===impersonationAttempt.current)toast.error(impersonationErrorMessage(error));
    }finally{if(attempt===impersonationAttempt.current)impersonationPending.current=false;}
  };

  // Turning an organization off stops its service, so it is asked first; turning it on is not.
  const handleToggleStatus = async (tenant: Tenant, confirmed = false) => {
    if (tenant.is_active && !confirmed) { setPauseTenant(tenant); return; }
    setPauseTenant(null);
    try {
      await apiClient.superAdminUpdateTenant(tenant.slug, {
        is_active: !tenant.is_active,
      });
      toast.success(
        `${tenant.nombre || tenant.slug} quedó ${tenant.is_active ? "inactiva" : "activa"}.`,
      );
      fetchTenants();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo cambiar el estado de la organización.");
    }
  };

  const handlePurge = (tenant: Tenant) => {
    setPurgeTenant(tenant);
    setPurgeConfirmed(false);
    setPurgeUsers(true);
    setPurgeOpen(true);
  };

  const handleConfirmPurge = async () => {
    if (!purgeTenant || !purgeConfirmed) return;
    try {
      await apiClient.superAdminPurgeTenant(purgeTenant.slug, {
        confirm: true,
        purge_users: purgeUsers,
      });
      toast.success(`${purgeTenant.nombre || purgeTenant.slug} se eliminó.`);
      setPurgeOpen(false);
      setPurgeTenant(null);
      fetchTenants();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo eliminar la organización.");
    }
  };

  const overview = buildPlatformOverview({ tenants, total, tenantsError: Boolean(error), commandCenter, commandError, executiveSummary, executiveError, crmItems: crmLeads, crmSummary: crmLeadsSummary, crmError: Boolean(crmError) });
  const selectedTenant = tenants.find((tenant) => tenant.slug === selectedProfileSlug);
  const profile = tenantProfile360?.tenant?.slug === selectedProfileSlug ? tenantProfile360.tenant : null;
  const owner = tenantProfile360?.owner;
  const updatedAt = tenantProfile360?.meta?.last_updated_at;
  return <div className="platform-workspace" data-testid="platform-workspace">
    <header className="platform-header"><h1>Operación de la plataforma</h1><div className="flex items-center gap-2">
      {hasVerifiedSession ? <WorkspaceModuleFinder iconOnPhone
        contextKey={JSON.stringify(["platform", user?.id, user?.rol, hasVerifiedSession, organizationProfileVerified, selectedProfileSlug, section])}
        items={sections.map(({ id, label, icon }) => ({ id, label, icon, group: "Plataforma", active: section === id, onSelect: () => openSection(id) }))}
      /> : null}
      <Button className="min-h-11" onClick={handleCreate}><Plus className="h-4 w-4" aria-hidden="true" /><span className="sr-only sm:not-sr-only">Nueva organización</span></Button></div></header>
    <nav ref={navigation} className="platform-navigation" aria-label="Secciones de plataforma">{sections.map(({ id, label, icon: Icon }) => <Link key={id} to={{ search: `?${sectionUrl(id)}` }} aria-current={section === id ? 'page' : undefined}><Icon size={17} aria-hidden="true" />{label}{id === 'demos' && demoPedidos > 0 ? <span className="ml-1 rounded-full bg-emerald-700 px-2 text-xs font-bold text-white"><span className="sr-only">, </span>{demoPedidos}<span className="sr-only"> {demoPedidos === 1 ? 'pedido de contacto' : 'pedidos de contacto'}</span></span> : null}{id === 'assistants' && assistantAlerts > 0 ? <span className="ml-1 rounded-full bg-amber-700 px-2 text-xs font-bold text-white"><span className="sr-only">, </span>{assistantAlerts}<span className="sr-only"> {assistantAlerts === 1 ? 'asistente con alertas' : 'asistentes con alertas'}</span></span> : null}</Link>)}</nav>
    <motion.div key={section} initial={reducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : .18 }} className="platform-section" data-testid={`platform-section-${section}`}>
      {section === 'overview' && <PlatformOverview data={overview} directoryLoading={loading} crmLoading={crmLeadsLoading} healthLoading={executiveLoading} onOrganizations={openDirectory} onCrm={() => openSection('crm')} onProfile={openProfile} onRefresh={() => { void Promise.all([fetchTenants(), fetchExecutive(), fetchCrmLeads()]); }} />}
      {section === 'organizations' && (brandView && hasVerifiedSession ? <div className="grid gap-3">
        <Button variant="ghost" className="min-h-11 justify-self-start" onClick={() => openProfile(selectedProfileSlug)}><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Volver a {profile?.nombre || selectedTenant?.nombre || selectedProfileSlug}</Button>
        <BrandIdentityPanel key={selectedProfileSlug} slug={selectedProfileSlug} organizationName={profile?.nombre || selectedTenant?.nombre || selectedProfileSlug} /></div>
        : <OrganizationDirectory key={[searchParams.get('rubro'), searchParams.get('plan'), searchParams.get('estado')].join('|')} tenants={tenants} total={total} loading={loading} error={error} onRefresh={() => void fetchTenants()} onLoadMore={() => void fetchTenants(page + 1)} onProfile={openProfile} onEdit={handleEdit} onImpersonate={handleImpersonate} onToggleStatus={(tenant) => void handleToggleStatus(tenant)} onPurge={handlePurge} onKnowledge={canOpenKnowledge ? openKnowledge : undefined} onInstitutionProfile={organizationProfileVerified ? openInstitutionProfile : undefined}
          inicial={{ rubro: searchParams.get('rubro'), plan: searchParams.get('plan'), estado: searchParams.get('estado') }} elegida={selectedProfileSlug}
          ficha={selectedProfileSlug ? <FichaOrganizacion nombre={profile?.nombre || selectedTenant?.nombre || selectedProfileSlug} activa={profile?.is_active ?? selectedTenant?.is_active ?? null} cargando={profileLoading} error={profileError} onCerrar={closeProfile}
            datos={profile ? [
              { nombre: 'Responsable', valor: owner?.name || owner?.nombre || owner?.email || 'No disponible' }, { nombre: 'Correo', valor: owner?.email || 'No disponible' },
              { nombre: 'Plan', valor: profile.plan ? profile.plan.charAt(0).toUpperCase() + profile.plan.slice(1) : 'No disponible' }, { nombre: 'Última actualización', valor: dateLabel(updatedAt) },
            ] : []}
            acciones={selectedTenant ? [
              { id: 'datos', label: 'Editar datos institucionales', icon: Settings2, disabled: selectedTenant.is_active !== true || !organizationProfileVerified, onClick: () => openInstitutionProfile(selectedTenant) },
              { id: 'plan', label: 'Administrar plan y estado', icon: BadgeCheck, onClick: () => handleEdit(selectedTenant) },
              { id: 'acceso', label: 'Administrar acceso', icon: Users, onClick: () => handleEdit(selectedTenant, 'users') },
              { id: 'canales', label: 'Configurar canales', icon: Radio, onClick: () => handleEdit(selectedTenant, 'integrations') },
              ...(hasVerifiedSession ? [{ id: 'marca', label: 'Identidad de marca', icon: Palette, onClick: () => setSearchParams((antes) => { const next = new URLSearchParams(antes); next.set('vista', 'marca'); return next; }) }] : []),
              ...(canOpenKnowledge && selectedTenant.is_active === true ? [{ id: 'fuentes', label: 'Fuentes de conocimiento', icon: BookOpen, onClick: () => openKnowledge(selectedTenant) }] : []),
            ] : []} /> : undefined} />)}
      {section === 'crm' && <SuperadminLeadsPipeline inicio={{ label: 'Para hoy', icon: CalendarClock, nodo: <ParaHoy agenda={<SuperadminFollowUpQueue />}
        contactos={<ContactosRecientes contactos={crmLeads} cargando={crmLeadsLoading} error={crmError} enVivo={isConnected} ultimaSenal={crmRealtimeAt} resumen={leadSummary} enlaceOrganizacion={(slug) => `?${sectionUrl('organizations', slug)}`} onActualizar={() => void fetchCrmLeads()} />} /> }} />}
      {section === 'assistants' && <AssistantsHealthPanel />}
      {section === 'demos' && <DemosPanel onPedidos={setDemoPedidos} />}
      {section === 'channels' && <CanalesPlataforma numbers={whatsappNumbers} tenants={tenants} loading={whatsappLoading} error={whatsappError} onRefresh={fetchWhatsappNumbers} onReserve={handleReserveNumber} onRelease={handleReleaseNumber} onAssign={handleAssignNumber} onCreateNumber={handleCreateNumber} onRegisterExternal={handleRegisterExternal} />}
      {section === 'diagnostics' && <><section className="platform-panel"><div className="platform-panel-heading"><div><h2>Disponibilidad de la información</h2><p>Lo que este panel pudo consultar recién. No dice si toda la plataforma está en línea.</p></div><Button variant="outline" disabled={loading || executiveLoading || whatsappLoading || crmLeadsLoading} onClick={() => { void fetchTenants(); void fetchExecutive(); void fetchWhatsappNumbers(); void fetchCrmLeads(); }}><RefreshCw className="mr-2 h-4 w-4" />Reconsultar</Button></div><div className="platform-panel-body">{[
        { label: 'Directorio de organizaciones', loading, failed: Boolean(error) },
        { label: 'Evaluaciones operativas', loading: executiveLoading, failed: executiveError },
        { label: 'Resumen de seguimiento', loading: executiveLoading, failed: commandError },
        { label: 'Contactos recientes', loading: crmLeadsLoading, failed: Boolean(crmError) },
        { label: 'Inventario de WhatsApp', loading: whatsappLoading, failed: Boolean(whatsappError) },
      ].map((item) => <div className="platform-service-row" key={item.label}><span>{item.label}</span><span className="platform-plan">{item.loading ? 'Consultando…' : item.failed ? 'No disponible' : 'Consulta recibida'}</span></div>)}</div></section><section className="platform-panel"><details className="platform-technical-details"><summary>Ver comprobaciones técnicas de producción</summary><div><ProductionSmokeReport /></div></details></section></>}
    </motion.div>
    <TenantModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSuccess={fetchTenants} tenantToEdit={editingTenant} initialTab={modalTab} onInstitutionProfile={organizationProfileVerified ? openInstitutionProfile : undefined} />
      <AlertDialog open={pauseTenant !== null} onOpenChange={(open) => { if (!open) setPauseTenant(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desactivar {pauseTenant?.nombre || pauseTenant?.slug}</AlertDialogTitle>
            <AlertDialogDescription>La organización queda inactiva y conserva todos sus datos. Podés activarla de nuevo desde este mismo menú.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (pauseTenant) void handleToggleStatus(pauseTenant, true); }}>Desactivar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={purgeOpen} onOpenChange={setPurgeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar {purgeTenant?.nombre || purgeTenant?.slug || 'la organización'}</AlertDialogTitle>
            <AlertDialogDescription>
              Se borran la organización y sus datos asociados. No se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={purgeConfirmed}
                onCheckedChange={(checked) =>
                  setPurgeConfirmed(Boolean(checked))
                }
              />
              Confirmo que quiero eliminar esta organización.
            </label>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={purgeUsers}
                onCheckedChange={(checked) => setPurgeUsers(Boolean(checked))}
              />
              Eliminar usuarios asociados.
            </label>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmPurge}
              disabled={!purgeConfirmed}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
  </div>;
}
