// src/pages/Integracion.tsx

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ApiError, apiFetch } from "@/utils/api";
import { buildVerifiedSessionScopeKey } from '@/components/access/SessionAuthorityContext';
import { ViewState } from '@/components/app-shell/ViewState';
import { useUser } from "@/hooks/useUser";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Check,
  Settings,
  RefreshCw,
  Layout,
  MessageCircle,
  Link as LinkIcon,
  Menu as MenuIcon,
  Phone,
  Code,
  Copy,
  Globe,
  ShoppingCart
} from "lucide-react";
import { TenantConfigBundle, TenantConfigUpdate } from "@/types/TenantConfig";
import { organizationTypeLabel } from '@/utils/organizationTypeLabel';
import { captureChatbocSessionRevision, subscribeChatbocSessionRevision } from '@/utils/chatbocSessionRevision';
import { WhatsappNumberInventoryItem } from "@/types/whatsapp";
import MetaAppReviewApproval from "@/components/brand/MetaAppReviewApproval";
import { tenantService } from "@/services/tenantService";
import MenuBuilder from "@/components/tenant/MenuBuilder";
import IntegracionesPage from "@/pages/pyme/integraciones/IntegracionesPage"; // Import new professional integrations page
import { extractDemoExperienceSources, type DemoExperienceSources } from "@/utils/demoExperienceBlueprint";
import WhatsappMetaClaimsSwitch from '@/components/integrations/WhatsappMetaClaimsSwitch';
import EmbedGuide from '@/components/integrations/EmbedGuide';
import PublicVoiceSettingsCard from '@/components/integrations/PublicVoiceSettingsCard';
import RewardsBenefitsPanel from '@/components/integrations/RewardsBenefitsPanel';
import WhatsappTechProviderOnboarding from "@/components/integrations/WhatsappTechProviderOnboarding";
import ChatCustomizer from '@/components/admin/ChatCustomizer';
import { useTenant } from '@/context/TenantContext';
import { normalizeProfileTenantSlug, readExplicitTenantRequest } from '@/utils/profileTenantAuthority';
import { TenantDomainSettings } from '@/components/tenant/TenantDomainSettings';

const readInstitutionalProfile = (bundle: TenantConfigBundle | null, slug: string | null) => {
  const profile = bundle?.organization_profile;
  if (!slug || bundle?.tenant.slug !== slug || profile?.contract_version !== 'organization.profile_settings.v1' ||
    profile.tenant?.slug !== slug || !Number.isInteger(profile.tenant.id) || profile.tenant.id < 1 ||
    profile.tenant.id !== bundle.tenant.id || !/^[0-9a-f]{64}$/.test(profile.revision) ||
    typeof profile.can_edit !== 'boolean' || !['editable', 'read_only'].includes(profile.editability?.mode) ||
    typeof profile.values?.logo_url !== 'string') return null;
  return profile;
};

const emptyDemoSources: DemoExperienceSources = { quickMenu: [], onboardingQuickMenu: [] };

const Integracion = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: userLoading, hasVerifiedSession, organizationProfileVerified, refreshUser } = useUser();
  const { currentSlug, tenant: publicTenant, tenantError, isLoadingTenant, refreshTenant } = useTenant();
  const { tenant: routeTenant } = useParams();
  const channelParam = searchParams.get("channel");
  const focusAction = searchParams.get("action");
  const requestedTab = ["general", "marketplace", "whatsapp", "widget", "menus", "contacts"].includes(String(channelParam || ""))
    ? String(channelParam)
    : "general";
  const [config, setConfig] = useState<TenantConfigBundle | null>(null);
  const [configScopeKey, setConfigScopeKey] = useState<string | null>(null);
  const [appearanceDraft, setAppearanceDraft] = useState<{
    scopeKey: string; logo_url: string;
  } | null>(null);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState(requestedTab);
  const [copiado, setCopiado] = useState<"iframe" | "script" | "page" | null>(null);
  const [embed, setEmbed] = useState<{
    scope: string; snippet: string; message: string; demo: DemoExperienceSources;
  } | null>(null);
  const embedRequest = useRef(0);
  const [whatsappNumbers, setWhatsappNumbers] = useState<WhatsappNumberInventoryItem[]>([]);
  const [whatsappNumbersLoading, setWhatsappNumbersLoading] = useState(false);
  const [whatsappNumbersError, setWhatsappNumbersError] = useState<string | null>(null);
  const [selectedWhatsappNumber, setSelectedWhatsappNumber] = useState<string>("");
  const [createPayload, setCreatePayload] = useState({ phone_number: "", sender_id: "" });
  const [externalNumberPayload, setExternalNumberPayload] = useState({ number: "", sender_id: "" });
  const [verificationChecklist, setVerificationChecklist] = useState({
    business: false,
    meta: false,
    template: false,
  });
  const [activatingDemo, setActivatingDemo] = useState(false);

  const explicitQueryTenant = readExplicitTenantRequest(searchParams);
  const normalizedRouteTenant = normalizeProfileTenantSlug(routeTenant);
  const hasConflictingScope = !explicitQueryTenant.valid || Boolean(routeTenant && !normalizedRouteTenant) ||
    Boolean(normalizedRouteTenant && explicitQueryTenant.slug && normalizedRouteTenant !== explicitQueryTenant.slug);
  const tenantSlug = hasConflictingScope ? null : normalizedRouteTenant || explicitQueryTenant.slug ||
    normalizeProfileTenantSlug(user?.tenant_slug || user?.tenantSlug);
  const sessionRevision = useSyncExternalStore(subscribeChatbocSessionRevision, captureChatbocSessionRevision, captureChatbocSessionRevision);
  const verifiedScope = organizationProfileVerified ? buildVerifiedSessionScopeKey({ hasVerifiedSession, tenantSlug, user }) : null;
  const scopeKey = verifiedScope ? JSON.stringify([verifiedScope, sessionRevision]) : null;
  const currentEmbed = embed && embed.scope === scopeKey ? embed : null;
  const demoExperienceSources = currentEmbed?.demo ?? emptyDemoSources;
  const activeScopeRef = useRef(scopeKey);
  const mountedRef = useRef(true);
  activeScopeRef.current = scopeKey;
  useEffect(() => {
    mountedRef.current = true;
    activeScopeRef.current = scopeKey;
    return () => { mountedRef.current = false; activeScopeRef.current = null; };
  }, [scopeKey]);
  const profile = readInstitutionalProfile(config, tenantSlug);
  const institutionalLogo = profile ? profile.values.logo_url : config?.tenant.logo_url || '';
  const canEditInstitutionalLogo = Boolean(scopeKey && configScopeKey === scopeKey &&
    profile?.can_edit === true && profile.editability.mode === 'editable');
  const canManageLegacyWhatsappInventory = useMemo(() => {
    const currentUser = user as any;
    const roles = [
      currentUser?.role,
      currentUser?.rol,
      currentUser?.tipo,
      currentUser?.user_role,
      ...(Array.isArray(currentUser?.roles) ? currentUser.roles : []),
    ]
      .map((role) => String(role || "").toLowerCase())
      .filter(Boolean);

    return roles.includes("superadmin") || roles.includes("super_admin");
  }, [user]);

  const loadConfig = useCallback(async () => {
    if (!tenantSlug || !scopeKey) return;
    const initiatingScope = scopeKey;
    try {
      setLoading(true);
      setConfig(null);
      setConfigScopeKey(null);
      const data = await tenantService.getTenantConfig(tenantSlug);
      if (activeScopeRef.current !== initiatingScope) return;
      if (data?.tenant?.slug !== tenantSlug) throw new Error('tenant_config_scope_mismatch');
      setConfig(data);
      setConfigScopeKey(initiatingScope);
      setAppearanceDraft(current => current?.scopeKey === initiatingScope ? current : {
        scopeKey: initiatingScope,
        logo_url: readInstitutionalProfile(data, tenantSlug)?.values.logo_url ?? data.tenant.logo_url ?? '',
      });
    } catch (error) {
      if (activeScopeRef.current !== initiatingScope) return;
      console.error("Failed to load tenant config", error);
      toast.error("Error cargando configuración del tenant");
    } finally {
      if (activeScopeRef.current === initiatingScope) setLoading(false);
    }
  }, [tenantSlug, scopeKey]);

  const loadWhatsappNumbers = useCallback(async () => {
    if (!tenantSlug || !scopeKey) return;
    const initiatingScope = scopeKey;
    setWhatsappNumbersLoading(true);
    setWhatsappNumbersError(null);
    try {
      const data = await tenantService.listWhatsappNumbers(tenantSlug);
      if (activeScopeRef.current !== initiatingScope) return;
      setWhatsappNumbers(data.numbers || []);
    } catch (error) {
      if (activeScopeRef.current !== initiatingScope) return;
      console.error("Failed to load WhatsApp numbers", error);
      setWhatsappNumbersError("No se pudieron cargar los números disponibles.");
      setWhatsappNumbers([]);
    } finally {
      if (activeScopeRef.current === initiatingScope) setWhatsappNumbersLoading(false);
    }
  }, [tenantSlug, scopeKey]);

  const loadEmbedSnippet = useCallback(async () => {
    if (!tenantSlug || !scopeKey) return;
    const request = ++embedRequest.current;
    const isCurrent = () => activeScopeRef.current === scopeKey && embedRequest.current === request;
    setEmbed(null);
    try {
      const integrationData = await tenantService.getIntegrationEmbed(tenantSlug);
      if (!isCurrent()) return;
      const rawSnippet = integrationData?.widget?.embed_snippet;
      const snippet = typeof rawSnippet === 'string' ? rawSnippet.trim() : '';
      const result = {
        scope: scopeKey, snippet,
        message: snippet ? '' : 'La organización todavía no tiene un código de integración disponible.',
        demo: extractDemoExperienceSources(integrationData, null),
      };
      setEmbed(result);
      const widgetData = await tenantService.getPublicWidgetConfig(tenantSlug).catch(() => null);
      if (isCurrent() && widgetData) setEmbed({ ...result, demo: extractDemoExperienceSources(integrationData, widgetData) });
    } catch (error) {
      if (!isCurrent()) return;
      const status = error instanceof ApiError ? error.status : null;
      let message = 'No pudimos cargar el código de integración. Usá Recargar para volver a intentarlo.';
      if (status === 401) message = 'Iniciá sesión nuevamente para consultar el código de integración.';
      if (status === 403) message = 'Tu cuenta no tiene acceso al código de integración de esta organización.';
      setEmbed({ scope: scopeKey, snippet: '', message, demo: emptyDemoSources });
    }
  }, [tenantSlug, scopeKey]);

  const handleReload = () => {
    loadConfig();
    loadEmbedSnippet();
  };

  useEffect(() => {
    if (!userLoading && tenantSlug) {
      loadConfig();
      loadEmbedSnippet();
    }
  }, [userLoading, tenantSlug, loadConfig, loadEmbedSnippet]);

  useEffect(() => {
    setActiveTab(requestedTab);
  }, [requestedTab]);

  useEffect(() => {
    setSaving(false);
    setAppearanceError(null);
    setAppearanceDraft(null);
  }, [scopeKey]);

  useEffect(() => {
    if (activeTab === "whatsapp" && canManageLegacyWhatsappInventory) {
      loadWhatsappNumbers();
    }
  }, [activeTab, canManageLegacyWhatsappInventory, loadWhatsappNumbers]);

  const handleSave = async (section: 'logo' | 'configs', data: any) => {
    if (!mountedRef.current || !tenantSlug || !config || !scopeKey || activeScopeRef.current !== scopeKey || configScopeKey !== scopeKey || config.tenant.slug !== tenantSlug || saving) return;
    if (section === 'logo' && (!profile || !canEditInstitutionalLogo || typeof data?.logo_url !== 'string')) return;
    const logoToSave = section === 'logo' ? data.logo_url.trim() : null;
    if (section === 'logo' && logoToSave === institutionalLogo) {
      setAppearanceDraft({ scopeKey, logo_url: logoToSave });
      return;
    }
    const initiatingScope = scopeKey;
    const isSaveCurrent = () => mountedRef.current && activeScopeRef.current === initiatingScope;
    const initiatingProfile = profile;

    setSaving(true);
    if (section === 'logo') setAppearanceError(null);
    try {
      const payload: TenantConfigUpdate = section === 'logo'
        ? { expected_revision: initiatingProfile!.revision, organization_profile: { logo_url: logoToSave! } }
        : { configs: { ...config.configs, ...data } };

      const updated = await tenantService.updateTenantConfig(tenantSlug, payload, { isCurrent: isSaveCurrent });
      if (!isSaveCurrent()) return;
      if (updated?.tenant?.slug !== tenantSlug) throw new Error('tenant_config_scope_mismatch');
      const savedProfile = readInstitutionalProfile(updated, tenantSlug);
      if (section === 'logo' && (updated.tenant.logo_url !== logoToSave ||
        updated.tenant.id !== initiatingProfile!.tenant.id || savedProfile?.tenant.id !== initiatingProfile!.tenant.id ||
        savedProfile.values.logo_url !== logoToSave)) throw new Error('organization_logo_save_unconfirmed');
      setConfig(updated);
      setConfigScopeKey(initiatingScope);
      if (section === 'logo') setAppearanceDraft({
        scopeKey: initiatingScope,
        logo_url: updated.tenant.logo_url || '',
      });
      toast.success("Cambios guardados correctamente");
    } catch (error) {
      if (!isSaveCurrent()) return;
      console.error("Failed to save config", error);
      if (section === 'logo') setAppearanceError('No pudimos confirmar el guardado. Conservamos tus cambios: usá Recargar para revisar la versión actual antes de volver a guardar, o descartalos.');
      toast.error("No pudimos guardar los cambios. Reintentá en unos segundos.");
    } finally {
      if (isSaveCurrent()) setSaving(false);
    }
  };

  const handleAssignWhatsapp = async () => {
    if (!tenantSlug) return;
    try {
      const result = await tenantService.assignWhatsappNumber(tenantSlug);
      toast.success(`Número asignado: ${result.phone_number}`);
      loadConfig();
    } catch (error) {
      toast.error("No hay números disponibles ahora o falló la asignación. Reintentá en unos minutos.");
    }
  };

  const handleActivateDemoWhatsapp = async () => {
    const activationEndpoint = demoExperienceSources.activationEndpoint;
    if (!activationEndpoint) return;

    try {
      setActivatingDemo(true);
      await apiFetch(activationEndpoint, {
        method: "POST",
        tenantSlug,
      });

      if (demoExperienceSources.twilioTrial?.wa_deeplink) {
        window.open(
          demoExperienceSources.twilioTrial.wa_deeplink,
          "_blank",
          "noopener,noreferrer",
        );
      }

      toast.success("Demo de WhatsApp activada correctamente.");
      loadEmbedSnippet();
    } catch (error) {
      console.error("No se pudo activar la demo de WhatsApp", error);
      toast.error("No se pudo activar la demo de WhatsApp.");
    } finally {
      setActivatingDemo(false);
    }
  };

  const handleAssignFromInventory = async () => {
    if (!tenantSlug || !selectedWhatsappNumber) return;
    try {
      await tenantService.assignWhatsappNumberFromInventory(tenantSlug, selectedWhatsappNumber);
      toast.success("Número asignado desde inventario.");
      loadConfig();
      loadWhatsappNumbers();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo asignar el número seleccionado.");
    }
  };

  const handleCreateWhatsappNumber = async () => {
    if (!tenantSlug) return;
    try {
      await tenantService.createWhatsappNumber({
        phone_number: createPayload.phone_number,
        sender_id: createPayload.sender_id,
        status: "assigned",
        tenant_slug: tenantSlug,
      });
      toast.success("Número solicitado.");
      setCreatePayload({ phone_number: "", sender_id: "" });
      loadWhatsappNumbers();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo solicitar un nuevo número.");
    }
  };

  const handleRegisterExternalNumber = async () => {
    if (!tenantSlug) return;
    try {
      await tenantService.registerExternalWhatsappNumber(tenantSlug, {
        ...externalNumberPayload,
        status: "verified",
      });
      toast.success("Número externo registrado.");
      setExternalNumberPayload({ number: "", sender_id: "" });
      loadConfig();
    } catch (error) {
      console.error(error);
      toast.error("No se pudo registrar el número externo.");
    }
  };

  const availableNumberGroups = useMemo(() => {
    return whatsappNumbers.filter((item) => item.status === "available").reduce<Record<string, WhatsappNumberInventoryItem[]>>((acc, item) => {
      const labelParts = [item.city, item.state, item.prefix].filter(Boolean);
      const key = labelParts.length ? labelParts.join(" · ") : "Zona sin definir";
      if (!acc[key]) acc[key] = [];
      acc[key].push(item);
      return acc;
    }, {});
  }, [whatsappNumbers]);

  const isVerificationReady = verificationChecklist.business && verificationChecklist.meta && verificationChecklist.template;
  const demoMaxActivations = demoExperienceSources.activationState?.max_activations;
  const demoActivationsUsed = demoExperienceSources.activationState?.activations_used || 0;
  const demoActivationLimitReached = typeof demoMaxActivations === "number" && demoActivationsUsed >= demoMaxActivations;

  const generateEmbedCode = (type: "script" | "iframe" | "page") => {
      if (!config) return "";
      const tenant = config.tenant.slug;
      if (type === "page") {
          // The published assistant inside a page of the organization's own site.
          const site = (import.meta.env.VITE_PUBLIC_SITE_URL || "https://www.chatboc.ar").replace(/\/+$/, "");
          const origin = new URL(site).origin;
          const title = `Asistente de ${config.tenant.nombre || tenant}`.replace(/"/g, "&quot;");
          return `<iframe id="chatboc-asistente" src="${origin}/iframe/asistente/${tenant}" title="${title}" style="width:100%;min-height:720px;border:0" loading="lazy" allow="microphone; clipboard-write"></iframe>\n<script>addEventListener("message",function(e){if(e.origin==="${origin}"&&e.data&&e.data.type==="chatboc:embed-height"){document.getElementById("chatboc-asistente").style.height=e.data.height+"px";}});</script>`;
      }
      if (type === "iframe") {
          if (!currentEmbed?.snippet) return "";
          const site = new URL(import.meta.env.VITE_PUBLIC_SITE_URL || "https://www.chatboc.ar").origin;
          return `<script src="${site}/widget.js" async data-tenant="${tenant}"></script>`;
      }
      if (!currentEmbed?.snippet) return "";

      if (type === "script") {
          return currentEmbed.snippet;
      } else {
          // Short script: the widget loads the saved appearance and public credentials by organization.
          const site = new URL(import.meta.env.VITE_PUBLIC_SITE_URL || "https://www.chatboc.ar").origin;
          return `<script src="${site}/widget.js" async data-tenant="${tenant}"></script>`;
      }
  };

  const copiarCodigo = async (type: "script" | "iframe" | "page") => {
      const text = generateEmbedCode(type);
      if (!text) return;
      try {
          await navigator.clipboard.writeText(text);
          setCopiado(type);
          toast.success("Código copiado");
          setTimeout(() => setCopiado(null), 2000);
      } catch (e) {
          toast.error("No se pudo copiar");
      }
  };

  if (!userLoading && !scopeKey) {
    return <ViewState status="error" title="No pudimos validar la organización"
      action={<Button onClick={() => void refreshUser()}>Reintentar</Button>} />;
  }
  if (userLoading || loading || (config && (config.tenant.slug !== tenantSlug || configScopeKey !== scopeKey))) {
    return <div className="p-8 text-center">Cargando configuración...</div>;
  }

  if (!config) {
    return <ViewState status="error" title="No se pudo cargar la configuración de la organización"
      description={currentEmbed?.message || undefined}
      action={<Button onClick={handleReload}>Reintentar</Button>} />;
  }

  // Helpers to safely access nested config
  const getContactsConfig = () => config.configs?.contacts?.["default"] || {};
  const getLinksConfig = () => config.configs?.links?.["default"] || { items: [] };
  const getMenuConfig = () =>
    config.configs?.menu?.["default"] || { version: 1, main_menu: [], submenus: {} };
  const appearanceHasChanges = appearanceDraft?.scopeKey === scopeKey && appearanceDraft.logo_url !== institutionalLogo;
  const editAppearance = (value: string) => {
    if (saving || !canEditInstitutionalLogo || !scopeKey || activeScopeRef.current !== scopeKey) return;
    setAppearanceDraft(current => current?.scopeKey === scopeKey ? { ...current, logo_url: value } : current);
  };
  const canOpenChatAppearance = !isLoadingTenant && !tenantError && currentSlug === tenantSlug &&
    publicTenant?.slug === tenantSlug && configScopeKey === scopeKey;

  return (
    <div className="container mx-auto max-w-7xl p-4 sm:p-6">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary flex items-center">
            <Settings className="mr-3 h-8 w-8" />
            Integración y configuración
          </h1>
          <p className="mt-2 text-muted-foreground">
            Administrá la apariencia, los menús y los canales de tu organización ({config.tenant.nombre}).
          </p>
        </div>
        <Button onClick={handleReload} variant="outline" className="min-h-11" disabled={loading || saving}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Recargar
        </Button>
      </header>

      {(config.tenant.plan === 'pro' || config.tenant.plan === 'full') ? (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid w-full grid-cols-2 md:grid-cols-6 h-auto rounded-2xl border border-border/60 bg-card/60 p-1 shadow-sm backdrop-blur">
            <TabsTrigger value="general" className="py-3 rounded-xl data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Layout className="mr-2 h-4 w-4" /> General
            </TabsTrigger>
            <TabsTrigger value="marketplace" className="py-3 rounded-xl data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm font-bold">
              <ShoppingCart className="mr-2 h-4 w-4" /> Marketplace
            </TabsTrigger>
            <TabsTrigger value="whatsapp" className="py-3 rounded-xl data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Phone className="mr-2 h-4 w-4" /> WhatsApp
            </TabsTrigger>
            <TabsTrigger value="widget" className="py-3 rounded-xl data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <MessageCircle className="mr-2 h-4 w-4" /> Widget
            </TabsTrigger>
            <TabsTrigger value="menus" className="py-3 rounded-xl data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <MenuIcon className="mr-2 h-4 w-4" /> Menús
            </TabsTrigger>
            <TabsTrigger value="contacts" className="py-3 rounded-xl data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <LinkIcon className="mr-2 h-4 w-4" /> Contactos
            </TabsTrigger>
          </TabsList>

          {/* --- GENERAL TAB --- */}
          <TabsContent value="general">
            <Card>
              <CardHeader>
                <CardTitle>Información de la organización</CardTitle>
                <CardDescription>Datos básicos de la organización.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="integration-institution-name">Nombre / Razón Social</Label>
                    <Input
                      id="integration-institution-name"
                      value={config.tenant.nombre}
                      readOnly
                      aria-describedby="integration-institution-name-help"
                    />
                    <p id="integration-institution-name-help" className="text-sm text-muted-foreground">
                      El nombre, contacto y rubro se actualizan en el perfil institucional.
                    </p>
                    <Button type="button" variant="outline" className="min-h-11 h-auto max-w-full whitespace-normal"
                      disabled={saving || appearanceHasChanges}
                      onClick={() => {
                        if (scopeKey && activeScopeRef.current === scopeKey && configScopeKey === scopeKey && config.tenant.slug === tenantSlug) {
                          navigate(`/perfil?section=general&tenant_slug=${encodeURIComponent(tenantSlug)}`);
                        }
                      }}>
                      {canEditInstitutionalLogo ? 'Editar datos institucionales' : 'Consultar datos institucionales'}
                    </Button>
                    {appearanceHasChanges ? <p className="text-sm text-muted-foreground">Guardá o descartá el logo pendiente antes de abrir el perfil.</p> : null}
                  </div>
                  <div className="space-y-2">
                    <Label>Slug (Identificador)</Label>
                    <Input value={config.tenant.slug} disabled className="bg-muted" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="integration-organization-sector">Sector</Label>
                    <Input id="integration-organization-sector" value={organizationTypeLabel(config.tenant.tipo, config.tenant)} disabled className="bg-muted" />
                  </div>
                  <div className="space-y-2">
                    <Label>Plan</Label>
                    <Input value={config.tenant.plan} disabled className="bg-muted" />
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">Los colores, el nombre y el avatar del asistente se configuran en Apariencia del chat.</p>
                    <Button type="button" variant="outline" className="min-h-11 h-auto max-w-full whitespace-normal" disabled={saving}
                      onClick={() => { if (activeScopeRef.current === scopeKey && configScopeKey === scopeKey) setActiveTab('widget'); }}>
                      Apariencia del chat
                    </Button>
                  </div>
                  <div className="space-y-2">
                      <Label htmlFor="integration-logo-url">Logo institucional (URL)</Label>
                      <Input
                          id="integration-logo-url"
                          value={appearanceDraft?.logo_url || ""}
                          disabled={saving || !canEditInstitutionalLogo}
                          onChange={(e) => editAppearance(e.target.value)}
                      />
                  </div>
                </div>
                <div className="space-y-3 border-t pt-4">
                  <p className="text-sm text-muted-foreground">El logo institucional se guarda al elegir Guardar logo. El avatar del asistente se configura por separado en Apariencia del chat.</p>
                  {!canEditInstitutionalLogo ? <p className="text-sm text-muted-foreground">El perfil institucional está disponible para consulta. Recargá para verificar si tu cuenta puede editarlo.</p> : null}
                  {appearanceError ? <p role="alert" className="text-sm text-destructive">{appearanceError}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" className="min-h-11 h-auto whitespace-normal"
                      disabled={saving || !canEditInstitutionalLogo || !appearanceHasChanges}
                      onClick={() => void handleSave('logo', { logo_url: appearanceDraft?.logo_url })}>
                      {saving ? 'Guardando logo...' : 'Guardar logo'}
                    </Button>
                    <Button type="button" variant="outline" className="min-h-11 h-auto whitespace-normal"
                      disabled={saving || !appearanceHasChanges}
                      onClick={() => {
                        if (!scopeKey || activeScopeRef.current !== scopeKey || configScopeKey !== scopeKey) return;
                        setAppearanceDraft({ scopeKey, logo_url: institutionalLogo });
                        setAppearanceError(null);
                      }}>
                      Descartar cambios
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
            {profile && scopeKey && configScopeKey === scopeKey ? <TenantDomainSettings key={scopeKey} tenant={profile.tenant} scopeKey={scopeKey} /> : null}
          </TabsContent>

          {/* --- MARKETPLACE & INTEGRATIONS (NEW PRO FEATURES) --- */}
          <TabsContent value="marketplace">
             {/* We render the professional IntegracionesPage here, which includes:
                 - Integrations List (ML, TN, WhatsApp)
                 - Chat Customizer (Live Preview)
                 - Notification Settings
                 - Dispatch Config
             */}
             <IntegracionesPage />
          </TabsContent>

          {/* --- WHATSAPP TAB (Legacy/Inventory Management) --- */}
          <TabsContent value="whatsapp">
            <Card>
              <CardHeader>
                <CardTitle>Tu WhatsApp</CardTitle>
                <CardDescription>
                  Conectá el número de tu organización para atender, vender y cobrar por WhatsApp.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <WhatsappTechProviderOnboarding key={scopeKey} tenantSlug={tenantSlug} focusAction={focusAction} />

                {tenantSlug && config?.tenant?.slug === tenantSlug && config.tenant.tipo === 'municipio' ? (
                  <WhatsappMetaClaimsSwitch key={`claims-${scopeKey}`} tenantSlug={tenantSlug} />
                ) : null}
                {tenantSlug && config?.tenant?.slug === tenantSlug ? (
                  <RewardsBenefitsPanel key={`rewards-${scopeKey}`} tenantSlug={tenantSlug} />
                ) : null}
                {tenantSlug && config?.tenant?.slug === tenantSlug ? (
                  <PublicVoiceSettingsCard key={`voice-${scopeKey}`} tenantSlug={tenantSlug} />
                ) : null}

                {config.whatsapp?.has_number ? (
                  <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Número activo: <span className="font-mono">{config.whatsapp.phone_number}</span>
                  </p>
                ) : null}

                <MetaAppReviewApproval />

                {canManageLegacyWhatsappInventory ? (
                <details className="rounded-xl border bg-muted/20">
                  <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
                    Herramientas internas de Chatboc (solo superadmin)
                  </summary>
                  <div className="space-y-6 px-4 pb-4">
                <Button variant="outline" onClick={() => navigate('/integracion/meta/credenciales')}>
                  Carga privada de credenciales Meta
                </Button>

                {config.whatsapp?.has_number ? (
                  <div className="rounded-md border bg-green-50 p-4 dark:bg-green-900/20">
                    <div className="flex items-center gap-2 text-green-700 dark:text-green-300">
                      <Check className="h-5 w-5" />
                      <span className="font-semibold">Número asignado correctamente</span>
                    </div>
                    <div className="mt-4 grid gap-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Número:</span>
                        <span className="font-mono">{config.whatsapp.phone_number}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Sender ID:</span>
                        <span className="font-mono">{config.whatsapp.sender_id}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-md border bg-yellow-50 p-4 dark:bg-yellow-900/20">
                    <p className="text-yellow-800 dark:text-yellow-200 mb-4">
                      Sin número de la bolsa de Chatboc (Twilio) asignado.
                    </p>
                    <Button onClick={handleAssignWhatsapp}>
                      Asignar número automáticamente
                    </Button>
                  </div>
                )}

                <div className="space-y-6">
                  {(demoExperienceSources.twilioTrial || demoExperienceSources.onboardingQuickMenu.length > 0) && (
                    <div className="rounded-lg border p-4 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-semibold text-foreground">Demo WhatsApp por rubro</h3>
                          {demoExperienceSources.twilioTrial?.display_number && demoExperienceSources.twilioTrial?.join_phrase ? (
                            <p className="text-sm text-muted-foreground mt-1">
                              Enviá <span className="font-mono">{demoExperienceSources.twilioTrial.join_phrase}</span> al número{" "}
                              <span className="font-mono">{demoExperienceSources.twilioTrial.display_number}</span>.
                            </p>
                          ) : null}
                        </div>
                        {typeof demoExperienceSources.twilioTrial?.security_limits?.messages_per_session === "number" ? (
                          <span className="rounded-full border px-3 py-1 text-xs font-medium text-foreground bg-muted">
                            Demo ({demoExperienceSources.twilioTrial.security_limits.messages_per_session} mensajes)
                          </span>
                        ) : null}
                      </div>

                      {demoExperienceSources.activationEndpoint ? (
                        <Button
                          onClick={handleActivateDemoWhatsapp}
                          disabled={activatingDemo || demoActivationLimitReached}
                        >
                          {activatingDemo ? "Activando..." : "Activar demo en WhatsApp"}
                        </Button>
                      ) : null}

                      {demoActivationLimitReached ? (
                        <p className="text-xs text-muted-foreground">
                          Esta demo ya alcanzó el máximo de activaciones permitidas para el tenant.
                        </p>
                      ) : null}

                      {demoExperienceSources.onboardingQuickMenu.length > 0 ? (
                        <div className="space-y-2">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">Menú demo disponible</p>
                          <div className="grid gap-2 md:grid-cols-2">
                            {demoExperienceSources.onboardingQuickMenu.map((item, index) => (
                              <div key={`${item.id || item.label}-${index}`} className="rounded-md border p-3">
                                <p className="text-sm font-medium">{item.label}</p>
                                {item.description ? (
                                  <p className="text-xs text-muted-foreground mt-1">{item.description}</p>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}

                  <div>
                    <h3 className="text-lg font-semibold text-foreground">Activación autogestionada</h3>
                    <p className="text-sm text-muted-foreground">Elegí cómo activar tu canal de WhatsApp en tres pasos.</p>
                  </div>

                  <div className="rounded-lg border p-4 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-foreground">Paso 1 · Elegí un número</h4>
                        <p className="text-xs text-muted-foreground">Seleccioná un número disponible por zona.</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={loadWhatsappNumbers} disabled={whatsappNumbersLoading}>
                        <RefreshCw className={`mr-2 h-4 w-4 ${whatsappNumbersLoading ? 'animate-spin' : ''}`} />
                        Actualizar
                      </Button>
                    </div>

                    {whatsappNumbersError && (
                      <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                        {whatsappNumbersError}
                      </div>
                    )}

                    {whatsappNumbersLoading ? (
                      <div className="text-sm text-muted-foreground">Cargando números disponibles...</div>
                    ) : Object.keys(availableNumberGroups).length === 0 ? (
                      <div className="text-sm text-muted-foreground">No hay números disponibles por ahora.</div>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-2">
                        {Object.entries(availableNumberGroups).map(([label, entries]) => (
                          <div key={label} className="rounded-md border p-3 space-y-2">
                            <div className="text-sm font-semibold text-foreground">{label}</div>
                            <div className="space-y-2">
                              {(entries as WhatsappNumberInventoryItem[]).map((entry) => (
                                <label
                                  key={String(entry.id)}
                                  className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted/40"
                                >
                                  <span className="font-mono">{entry.phone_number}</span>
                                  <input
                                    type="radio"
                                    name="whatsapp-number"
                                    className="h-4 w-4 accent-primary"
                                    checked={selectedWhatsappNumber === String(entry.id)}
                                    onChange={() => setSelectedWhatsappNumber(String(entry.id))}
                                  />
                                </label>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <Button onClick={handleAssignFromInventory} disabled={!selectedWhatsappNumber}>
                        Asignar número elegido
                      </Button>
                      <Button
                        variant="outline"
                        onClick={handleCreateWhatsappNumber}
                        disabled={!createPayload.phone_number || !createPayload.sender_id}
                      >
                        Pedir nuevo número
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-lg border p-4 space-y-4">
                    <div>
                      <h4 className="font-semibold text-foreground">Paso 2 · Verificación</h4>
                      <p className="text-xs text-muted-foreground">Si usás un número propio, completá la validación en Meta.</p>
                    </div>

                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="space-y-2">
                        <Label>Número propio</Label>
                        <Input
                          value={externalNumberPayload.number}
                          onChange={(event) => setExternalNumberPayload((prev) => ({ ...prev, number: event.target.value }))}
                          placeholder="Ej: +549261555111"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Sender ID</Label>
                        <Input
                          value={externalNumberPayload.sender_id}
                          onChange={(event) => setExternalNumberPayload((prev) => ({ ...prev, sender_id: event.target.value }))}
                          placeholder="Sender ID"
                        />
                      </div>
                    </div>

                    <div className="grid gap-2 md:grid-cols-3">
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox
                          checked={verificationChecklist.business}
                          onCheckedChange={(checked) => setVerificationChecklist((prev) => ({ ...prev, business: Boolean(checked) }))}
                        />
                        Empresa verificada en Meta Business Manager.
                      </label>
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox
                          checked={verificationChecklist.meta}
                          onCheckedChange={(checked) => setVerificationChecklist((prev) => ({ ...prev, meta: Boolean(checked) }))}
                        />
                        Número aprobado como remitente oficial.
                      </label>
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox
                          checked={verificationChecklist.template}
                          onCheckedChange={(checked) => setVerificationChecklist((prev) => ({ ...prev, template: Boolean(checked) }))}
                        />
                        Plantillas iniciales revisadas.
                      </label>
                    </div>

                    <Button
                      variant="outline"
                      onClick={handleRegisterExternalNumber}
                      disabled={!isVerificationReady || !externalNumberPayload.number || !externalNumberPayload.sender_id}
                    >
                      Ya verifiqué en Meta
                    </Button>
                  </div>

                  <div className="rounded-lg border p-4 space-y-4">
                    <div>
                      <h4 className="font-semibold text-foreground">Paso 3 · Confirmación y activación</h4>
                      <p className="text-xs text-muted-foreground">Validá la solicitud y activá el canal cuando esté listo.</p>
                    </div>
                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="space-y-2">
                        <Label>Número</Label>
                        <Input
                          value={createPayload.phone_number}
                          onChange={(event) => setCreatePayload((prev) => ({ ...prev, phone_number: event.target.value }))}
                          placeholder="Ej: +549261555111"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Sender ID</Label>
                        <Input
                          value={createPayload.sender_id}
                          onChange={(event) => setCreatePayload((prev) => ({ ...prev, sender_id: event.target.value }))}
                          placeholder="whatsapp:+549261555111"
                        />
                      </div>
                    </div>
                    <Button
                      onClick={handleCreateWhatsappNumber}
                      disabled={!createPayload.phone_number || !createPayload.sender_id}
                    >
                      Confirmar solicitud
                    </Button>
                  </div>
                </div>
                  </div>
                </details>
                ) : null}
              </CardContent>
            </Card>
          </TabsContent>

          {/* --- WIDGET TAB --- */}
          <TabsContent value="widget">
            <div className="space-y-6">
              <Card>
                 <CardHeader>
                    <CardTitle>Apariencia del chat</CardTitle>
                    <CardDescription>Colores, avatar y mensajes del asistente para esta organización.</CardDescription>
                 </CardHeader>
                 <CardContent className="space-y-4">
                    {canOpenChatAppearance ? <ChatCustomizer key={scopeKey} /> : <ViewState
                      status={isLoadingTenant ? 'loading' : 'error'} title="Verificando la organización del chat"
                      description="Necesitamos confirmar la misma organización antes de abrir su editor de apariencia."
                      action={<Button className="min-h-11" disabled={isLoadingTenant} onClick={() => void refreshTenant().catch(() => toast.error('No pudimos verificar la organización del chat. Volvé a intentar.'))}>Reintentar</Button>} />}
                 </CardContent>
              </Card>

              <EmbedGuide tenantSlug={config.tenant.slug}
                siteOrigin={new URL((import.meta.env.VITE_PUBLIC_SITE_URL || "https://www.chatboc.ar")).origin} />

              <Card>
                <CardHeader>
                    <CardTitle>1. Burbuja de chat (script)</CardTitle>
                    <CardDescription>Copiá y pegá este código en tu sitio web. Aparece como un botón en la esquina.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="rounded-md bg-muted p-4 font-mono text-xs overflow-x-auto">
                        {generateEmbedCode("script")}
                    </div>
                    {currentEmbed?.message && <p role="alert">{currentEmbed.message}</p>}
                    <Button className="w-full" disabled={!currentEmbed?.snippet} onClick={() => copiarCodigo("script")}>
                        {copiado === "script" ? <Check className="mr-2 h-4 w-4"/> : <Copy className="mr-2 h-4 w-4"/>}
                        Copiar script (recomendado)
                    </Button>
                    <p className="text-sm font-medium mt-4">Versión corta (una sola línea, toma la configuración guardada):</p>
                    <div className="rounded-md bg-muted p-4 font-mono text-xs overflow-x-auto">
                        {generateEmbedCode("iframe")}
                    </div>
                    <Button variant="outline" className="w-full" disabled={!currentEmbed?.snippet} onClick={() => copiarCodigo("iframe")}>
                        {copiado === "iframe" ? <Check className="mr-2 h-4 w-4"/> : <Copy className="mr-2 h-4 w-4"/>}
                        Copiar versión corta
                    </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                    <CardTitle>2. Insertar el asistente en una página de tu sitio</CardTitle>
                    <CardDescription>
                      El asistente completo, con temas, fuentes y accesibilidad, dentro de una página de tu web, sin la cabecera de Chatboc.
                      Se adapta al ancho y crece en alto solo. Mostrá la información que tengas publicada.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="rounded-md bg-muted p-4 font-mono text-xs overflow-x-auto whitespace-pre-wrap break-all">
                        {generateEmbedCode("page")}
                    </div>
                    <Button className="w-full" onClick={() => copiarCodigo("page")}>
                        {copiado === "page" ? <Check className="mr-2 h-4 w-4"/> : <Copy className="mr-2 h-4 w-4"/>}
                        Copiar código para insertar en una página
                    </Button>
                    <p className="text-sm text-muted-foreground">
                      Para verlo en modo claro u oscuro fijo, agregá <code>?tema=claro</code> o <code>?tema=oscuro</code> al final de la dirección.
                    </p>
                </CardContent>
              </Card>
            </div>

            {(demoExperienceSources.demoOnboarding || demoExperienceSources.widget || demoExperienceSources.quickMenu.length > 0) && (
              <Card className="mt-6">
                <CardHeader>
                  <CardTitle>Resumen de módulos y flujos</CardTitle>
                  <CardDescription>
                    Vista previa de los bloques y recorridos configurados para esta organización.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {demoExperienceSources.demoOnboarding?.component_pack?.length ? (
                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold text-foreground">Demo onboarding · Component pack</h4>
                      <div className="grid gap-2 md:grid-cols-2">
                        {demoExperienceSources.demoOnboarding.component_pack.map((item, index) => (
                          <div key={`${item.id || item.label}-${index}`} className="rounded-md border p-3">
                            <p className="text-sm font-medium">{item.label}</p>
                            {item.description ? (
                              <p className="text-xs text-muted-foreground mt-1">{item.description}</p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {demoExperienceSources.widget?.component_pack?.length ? (
                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold text-foreground">Widget · Component pack</h4>
                      <div className="grid gap-2 md:grid-cols-2">
                        {demoExperienceSources.widget.component_pack.map((item, index) => (
                          <div key={`${item.id || item.label}-${index}`} className="rounded-md border p-3">
                            <p className="text-sm font-medium">{item.label}</p>
                            {item.description ? (
                              <p className="text-xs text-muted-foreground mt-1">{item.description}</p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {Object.entries(demoExperienceSources.widget?.channel_playbooks || {}).map(([channel, items]) => (
                    <div key={channel} className="space-y-3">
                      <h4 className="text-sm font-semibold text-foreground">{channel} · Channel playbooks</h4>
                      <div className="grid gap-2 md:grid-cols-2">
                        {(items as NonNullable<DemoExperienceSources['widget']>['component_pack']).map((item, index) => (
                          <div key={`${item.id || item.label}-${index}`} className="rounded-md border p-3">
                            <p className="text-sm font-medium">{item.label}</p>
                            {item.description ? (
                              <p className="text-xs text-muted-foreground mt-1">{item.description}</p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  {demoExperienceSources.quickMenu.length > 0 ? (
                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold text-foreground">Menú rápido</h4>
                      <div className="grid gap-2 md:grid-cols-2">
                        {demoExperienceSources.quickMenu.map((item, index) => (
                          <div key={`${item.id || item.label}-${index}`} className="rounded-md border p-3">
                            <p className="text-sm font-medium">{item.label}</p>
                            {item.description ? (
                              <p className="text-xs text-muted-foreground mt-1">{item.description}</p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* --- MENUS TAB --- */}
          <TabsContent value="menus">
            <MenuBuilder
              value={getMenuConfig()}
              onChange={(newMenu) => handleSave("configs", { menu: { default: newMenu } })}
            />
          </TabsContent>

          {/* --- CONTACTS TAB --- */}
          <TabsContent value="contacts">
              <div className="grid gap-6 md:grid-cols-2">
                  <Card>
                      <CardHeader>
                          <CardTitle>Información de contacto</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                          <div className="space-y-2">
                              <Label>Teléfono</Label>
                              <Input
                                  value={getContactsConfig().telefono || ""}
                                  onChange={(e) => handleSave("configs", { contacts: { default: { ...getContactsConfig(), telefono: e.target.value } } })}
                              />
                          </div>
                          <div className="space-y-2">
                              <Label>WhatsApp (atención humana)</Label>
                              <Input
                                  value={getContactsConfig().whatsapp_humano || ""}
                                  onChange={(e) => handleSave("configs", { contacts: { default: { ...getContactsConfig(), whatsapp_humano: e.target.value } } })}
                              />
                          </div>
                           <div className="space-y-2">
                              <Label>Email</Label>
                              <Input
                                  value={getContactsConfig().email || ""}
                                  onChange={(e) => handleSave("configs", { contacts: { default: { ...getContactsConfig(), email: e.target.value } } })}
                              />
                          </div>
                      </CardContent>
                  </Card>

                  {/* Future implementation: Links builder */}
                  <Card>
                      <CardHeader>
                          <CardTitle>Enlaces y trámites</CardTitle>
                          <CardDescription>Próximamente: editor de enlaces directos.</CardDescription>
                      </CardHeader>
                      <CardContent>
                          <p className="text-muted-foreground text-sm">Esta función va a estar disponible en la próxima actualización.</p>
                      </CardContent>
                  </Card>
              </div>
          </TabsContent>
        </Tabs>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Información de la organización</CardTitle>
              <CardDescription>Datos básicos de la organización.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Nombre / Razón social</Label>
                  <Input value={config.tenant.nombre} disabled className="bg-muted" />
                </div>
                <div className="space-y-2">
                  <Label>Plan</Label>
                  <Input value={config.tenant.plan} disabled className="bg-muted" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
                <CardTitle>Código de integración</CardTitle>
                <CardDescription>Copiá y pegá este código en tu sitio web.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="rounded-md bg-muted p-4 font-mono text-xs overflow-x-auto">
                    {generateEmbedCode("script")}
                </div>
                {currentEmbed?.message && <p role="alert">{currentEmbed.message}</p>}
                <Button className="w-full" disabled={!currentEmbed?.snippet} onClick={() => copiarCodigo("script")}>
                    {copiado === "script" ? <Check className="mr-2 h-4 w-4"/> : <Copy className="mr-2 h-4 w-4"/>}
                    Copiar script (recomendado)
                </Button>
            </CardContent>
          </Card>
          <Card className="border-primary">
            <CardHeader>
              <CardTitle>Mejorá tu plan</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center text-muted-foreground p-8">
                <p>Pasate a un plan Pro o Full para personalizar el widget, armar menús interactivos y conectar WhatsApp.</p>
                <Button className="mt-4" onClick={() => navigate(`/${tenantSlug}/perfil`)}>Ver planes</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default Integracion;
