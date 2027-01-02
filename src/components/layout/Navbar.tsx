import {PrivateWorkspaceBrand} from '@/components/brand/PrivateWorkspaceBrand';
import { hasSelectedNativePanelImpersonation } from '@/utils/nativePanelSelection';
import {usePrivateWorkspaceBrandTheme} from '@/components/brand/usePrivateWorkspaceBrandTheme';
import {brandGradientColors} from '@/utils/publicBrandIdentity';
import {usePrivateWorkspacePresentation} from '@/hooks/usePrivateWorkspacePresentation';
import {InstitutionalAccessBrand} from '@/components/brand/InstitutionalAccessBrand';
import {readPanelLoginScope} from '@/utils/panelLoginScope';
import {exactInstitutionSlug,readPublishedTenantIdentity} from '@/utils/publishedTenantIdentity';
import '@/components/auth/panelLogin.css';
// src/components/layout/Navbar.tsx

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link as RouterLink, useLocation,useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  Database,
  GraduationCap,
  Layout,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  ScrollText,
  Sparkles,
  ShoppingCart,
  Settings,
  ShieldCheck,
  Sun,
  Tag,
  Ticket as TicketIcon,
  UserCog,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import ChatbocBrandLockup from "@/components/brand/ChatbocBrandLockup";
import { useClerkRuntime } from "@/components/auth/ClerkRuntimeContext";
import { setMobileNavigationOpen } from "@/components/app-shell/mobileNavigationOverlay";
import IdentityAvatar from "@/components/identity/IdentityAvatar";
import { BuscadorPanel, type BuscarRegistros, type DestinoPanel } from "@/components/layout/BuscadorPanel";
import { AtajosDeTeclado } from "@/components/layout/AtajosDeTeclado";
import { formatTicketStatusLabel } from "@/utils/ticketStatus";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FEATURE_ENCUESTAS } from "@/config/featureFlags";
import { useCapabilities } from "@/context/CapabilitiesContext";
import { useSessionAuthority } from "@/components/access/SessionAuthorityContext";
import { useTenant } from "@/context/TenantContext";
import useCartCount from "@/hooks/useCartCount";
import { useUser } from "@/hooks/useUser";
import { hasRequiredRole, isBackofficeRole } from "@/utils/roles";
import { safeLocalStorage } from "@/utils/safeLocalStorage";
import { getValidStoredToken } from "@/utils/authTokens";
import { buildTenantPath, TENANT_ROUTE_PREFIXES } from "@/utils/tenantPaths";
import { TICKET_DESK_PATH } from "@/utils/backofficeRoutes";
import { resolveConsentedAvatar } from "@/utils/avatarConsent";
import { ORDER_READ_CAPABILITIES, TICKET_READ_CAPABILITIES } from "@/utils/moduleCapabilities";
import { hasPersistedClerkSession, logoutChatbocSession } from "@/utils/sessionLogout";
import { normalizeProfileTenantSlug, readExplicitTenantRequest } from '@/utils/profileTenantAuthority';
import { readCanonicalTenantSlugFromPath } from '@/utils/tenantPaths';
import { hasOrganizationIdentityContracts, readVerifiedOrganizationIdentity } from '@/utils/verifiedOrganizationIdentity';
import { isPanelScreenPath, isTenantShellManagedPath, isTenantStorefrontPath } from '@/utils/pageTitles';
import { movimientoReducidoAhora } from "@/hooks/movimientoDelSitio";

interface AdminNavLink {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: string[];
  requiredAnyCapabilities?: string[];
}

const landingNavItems = [
  { id: "sistema-operativo", label: "Plataforma" },
  { id: "solucion", label: "Soluciones" },
  { id: "demos", label: "Casos" },
  { id: "precios", label: "Planes" },
];

/** Other words people type when they look for each place. */
const OTRAS_PALABRAS: Record<string, string> = {
  Reclamos: "casos tickets pedidos de vecinos bandeja atender responder", Casos: "reclamos tickets consultas bandeja atender responder",
  Pedidos: "ventas compras ordenes envios", Turnos: "agenda citas reservas calendario", Usuarios: "clientes contactos vecinos personas",
  Empleados: "equipo personal permisos roles accesos contraseña", "Fuentes de conocimiento": "respuestas asistente informacion tramites cargar documentos",
  "Categorías": "rubros tipos de reclamo", "Estadísticas": "metricas reportes graficos numeros analytics mapa",
  Comunidades: "consorcios expensas barrios clubes cobranza", "Ver sitio público": "pagina web portal publico", Organizaciones: "clientes altas tenants",
  "CRM comercial": "contactos ventas interesados leads", "Canales y WhatsApp": "numero conexion meta", "Diagnóstico operativo": "estado errores salud sistema",
};

const MOBILE_MENU_ID = "chatboc-mobile-navigation";
const DESKTOP_NAVIGATION_QUERY = "(min-width: 768px)";

const getScrollBehavior = (): ScrollBehavior => {
  if (typeof window === "undefined") return "auto";
  return movimientoReducidoAhora()
    ? "auto"
    : "smooth";
};

const isRecord = (value: unknown): value is Record<string, any> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const parseStoredUser = (raw: string | null) => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const Navbar: React.FC<{ inFlow?: boolean }> = ({ inFlow = false }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef=useRef<HTMLElement>(null);
  const privateBrandRef=useRef<HTMLAnchorElement>(null);
  const privateShell=usePrivateWorkspacePresentation();
  const privateBrand=usePrivateWorkspaceBrandTheme(privateShell.identity,privateShell.active);
  const privateBandColors=privateBrand?brandGradientColors(privateBrand):[];
  const [isDark, setIsDark] = useState(false);
  const brandHomeButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const desktopThemeButtonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const navigate=useNavigate();
  const { user, organizationProfileVerified, loading: userLoading } = useUser();
  const { currentSlug,tenant,isLoadingTenant,tenantError,hostBinding } = useTenant();
  // TenantShell owns the public institutional home and its service pages. They
  // keep the same organization identity instead of falling back to Chatboc.
  let publicTenantSlug: string | null = null;
  if (!hostBinding && !privateShell.active && isTenantShellManagedPath(location.pathname)) {
    try { publicTenantSlug = exactInstitutionSlug(readCanonicalTenantSlugFromPath(location.pathname)); }
    catch { /* Invalid or legacy routes without an explicit tenant stay neutral. */ }
  }
  // A tenant's store wears the tenant's published identity too, while keeping
  // the buyer's cart and account controls.
  let storefrontSlug: string | null = null;
  if (!hostBinding && !privateShell.active && !publicTenantSlug && isTenantStorefrontPath(location.pathname)) {
    try { storefrontSlug = exactInstitutionSlug(readCanonicalTenantSlugFromPath(location.pathname)); }
    catch { /* Invalid store routes stay neutral. */ }
  }
  const brandTenantSlug = publicTenantSlug ?? storefrontSlug;
  const isPublicTenantPage = Boolean(publicTenantSlug);
  const isInstitutionalPublicChrome = Boolean(hostBinding || isPublicTenantPage);
  let publicIdentity: ReturnType<typeof readPublishedTenantIdentity> = null;
  const published = tenant?.publishedIdentity;
  if (brandTenantSlug && !isLoadingTenant && !tenantError
    && exactInstitutionSlug(currentSlug) === brandTenantSlug && exactInstitutionSlug(tenant?.slug) === brandTenantSlug
    && published && Number.isSafeInteger(published.tenantId) && published.tenantId > 0) {
    try {
      publicIdentity = readPublishedTenantIdentity({ id: published.tenantId, slug: published.tenantSlug,
        nombre: published.name, logo_url: published.logoUrl }, brandTenantSlug);
    } catch { /* A retained or mismatched public identity must not brand this route. */ }
  }
  // In a store the person who signs in is the buyer: their own door, not the platform's.
  const publicLoginPath = publicIdentity && isPublicTenantPage ? buildTenantPath('/login', publicIdentity.tenantSlug)
    : storefrontSlug ? buildTenantPath('/user/login', storefrontSlug) : null;
  // Tenant commerce is not a platform upsell; no published type or URL disables it.
  const showTenantCart = !isPublicTenantPage || Boolean(publicIdentity);
  const cartCount = useCartCount(!privateShell.active && !hostBinding && showTenantCart);
  // An organization's public home offers the cart once it holds something. Many
  // spaces publish no commerce, and an empty cart there reads as platform noise;
  // commerce routes keep the link always, and a cart with items is never hidden.
  const showCartLink = showTenantCart && (!isPublicTenantPage || cartCount > 0);
  const clerkRuntime = useClerkRuntime();
  const institutionBrandRef=useRef<HTMLAnchorElement>(null);
  const loginScope=readPanelLoginScope(location.pathname);
  const accessIdentity=loginScope.valid&&loginScope.tenantSlug&&!isLoadingTenant&&!tenantError
    &&currentSlug?.toLowerCase()===loginScope.tenantSlug&&tenant?.slug?.toLowerCase()===loginScope.tenantSlug
    &&tenant.publishedIdentity?.tenantSlug===loginScope.tenantSlug?tenant.publishedIdentity:null;
  const { capabilities, hasAnyCapability } = useCapabilities();
  const { hasVerifiedSession } = useSessionAuthority();

  const isLanding = location.pathname === "/" && !hostBinding;
  const hasValidStoredToken = Boolean(getValidStoredToken("authToken") || getValidStoredToken("chatAuthToken"));
  const hasPersistedSession = hasValidStoredToken || hasPersistedClerkSession();
  const isLoggedIn = Boolean(
    hasVerifiedSession &&
      (user || (hasPersistedSession && safeLocalStorage.getItem("user"))),
  );
  const cartPath = useMemo(() => buildTenantPath("/cart", currentSlug), [currentSlug]);
  const storedUserRaw = useMemo(
    () => (isLoggedIn ? safeLocalStorage.getItem("user") : null),
    [isLoggedIn],
  );
  const storedUser = useMemo(() => parseStoredUser(storedUserRaw), [storedUserRaw]);
  const effectiveUser = user ?? storedUser;
  const authenticatedOrganization = readVerifiedOrganizationIdentity(user, {
    hasVerifiedSession, profileVerified: organizationProfileVerified, loading: userLoading,
  });
  const showAccountMenu = isLoggedIn && !isPublicTenantPage && (!hostBinding || Boolean(
    authenticatedOrganization && authenticatedOrganization.tenantId === hostBinding.tenant.id &&
    authenticatedOrganization.tenantSlug === hostBinding.tenant.slug,
  ));
  const showHostSessionAction = Boolean(hostBinding && isLoggedIn && !showAccountMenu);
  const hasOrganizationContracts = hasOrganizationIdentityContracts(effectiveUser);

  const userRole = typeof effectiveUser?.rol === "string" ? effectiveUser.rol : undefined;
  const contextPath = location.pathname.toLowerCase();
  const explicitTenantScope = Boolean(hostBinding) || TENANT_ROUTE_PREFIXES.some((prefix) => contextPath.startsWith(`/${prefix}/`)) ||
    contextPath.startsWith('/portal/') || /^\/[^/]+\/(?:analytics|estadisticas)(?:\/|$)/.test(contextPath) ||
    ['tenant', 'tenant_slug', 'endpoint'].some((key) => new URLSearchParams(location.search).has(key));
  const isPlatformRoute = ['/superadmin', '/admin/tenants'].includes(contextPath.replace(/\/+$/, ''));
  const isPlatformAdmin = isLoggedIn && hasRequiredRole(userRole, ['superadmin']) && (isPlatformRoute || !explicitTenantScope);
  const isAdminLike = useMemo(() => isBackofficeRole(userRole), [userRole]);
  const isTenantOwnerLike = useMemo(() => hasRequiredRole(userRole, ["tenant_admin", "superadmin"]), [userRole]);
  const canOpenKnowledge = Boolean(isLoggedIn && organizationProfileVerified && hasAnyCapability(['knowledge.read']));
  const requestedKnowledgeTenant = readExplicitTenantRequest(new URLSearchParams(location.search));
  const selectedKnowledgeTenant = requestedKnowledgeTenant.present
    ? requestedKnowledgeTenant.valid ? requestedKnowledgeTenant.slug : null
    : normalizeProfileTenantSlug(readCanonicalTenantSlugFromPath(location.pathname) || /^\/([^/]+)\/(?:analytics|estadisticas)(?:\/|$)/i.exec(location.pathname)?.[1]);
  const isSelectedPlatformTenant = Boolean(isLoggedIn && hasRequiredRole(userRole, ['superadmin']) && !isPlatformAdmin && explicitTenantScope);
  const selectedTenantIdentity = isSelectedPlatformTenant && organizationProfileVerified && !isLoadingTenant && !tenantError && selectedKnowledgeTenant &&
    normalizeProfileTenantSlug(currentSlug) === selectedKnowledgeTenant && normalizeProfileTenantSlug(tenant?.slug) === selectedKnowledgeTenant &&
    tenant?.publishedIdentity?.tenantSlug === selectedKnowledgeTenant ? tenant.publishedIdentity : null;
  const selectedTenantType = selectedTenantIdentity ? String(tenant?.tipo || '').trim().toLowerCase() : '';
  const organizationProfileHref = isSelectedPlatformTenant && selectedKnowledgeTenant
    ? `/perfil?tab=perfil&tenant_slug=${encodeURIComponent(selectedKnowledgeTenant)}`
    : !hasRequiredRole(userRole, ['superadmin']) && authenticatedOrganization
      ? `/perfil?tab=perfil&tenant_slug=${encodeURIComponent(authenticatedOrganization.tenantSlug)}&section=general`
      : '/perfil?tab=perfil';
  const ordersWorkspaceTenant = isSelectedPlatformTenant
    ? selectedTenantIdentity?.tenantSlug
    : !hasRequiredRole(userRole, ['superadmin']) ? authenticatedOrganization?.tenantSlug : null;
  const ordersHref = ordersWorkspaceTenant
    ? `/perfil?tab=pedidos&tenant_slug=${encodeURIComponent(ordersWorkspaceTenant)}`
    : '/perfil?tab=pedidos';
  const employeesHref = hasVerifiedSession && organizationProfileVerified && !userLoading && ordersWorkspaceTenant
    ? `/empleados?tenant_slug=${encodeURIComponent(ordersWorkspaceTenant)}`
    : null;
  const ticketDeskHref = ordersWorkspaceTenant
    ? `${TICKET_DESK_PATH}&${new URLSearchParams({ tenant_slug: ordersWorkspaceTenant }).toString()}`
    : TICKET_DESK_PATH;
  const surveyWorkspaceTenant = hasVerifiedSession && organizationProfileVerified && !userLoading
    ? ordersWorkspaceTenant : null;
  const surveysHref = surveyWorkspaceTenant
    ? `/admin/encuestas?tenant_slug=${encodeURIComponent(surveyWorkspaceTenant)}` : null;
  const publicSiteSlug = isSelectedPlatformTenant ? selectedKnowledgeTenant
    : privateShell.active ? privateShell.identity?.tenantSlug : currentSlug;
  const knowledgeHref = hasRequiredRole(user?.rol || user?.role, ['superadmin'])
    ? selectedKnowledgeTenant ? `/admin/knowledge?tenant_slug=${encodeURIComponent(selectedKnowledgeTenant)}` : '/superadmin?section=organizations'
    : '/admin/knowledge';
  const isMunicipal = isSelectedPlatformTenant ? selectedTenantType === 'municipio'
    : authenticatedOrganization ? authenticatedOrganization.isMunicipal
      : !hasOrganizationContracts && effectiveUser?.tipo_chat === "municipio";
  const analyticsPath = isMunicipal ? "/estadisticas" : "/analytics";
  const liveChatPath = isAdminLike ? `${ticketDeskHref}&focus=live_chat` : "/chat";
  const userDisplayName =
    String(effectiveUser?.nombre || effectiveUser?.name || effectiveUser?.nombre_empresa || effectiveUser?.email || "").trim() ||
    "Mi cuenta";
  const organizationName = isSelectedPlatformTenant ? selectedTenantIdentity?.name || 'Organización seleccionada' : privateShell.active ? privateShell.identity?.name || 'Organización' :
    isPlatformAdmin ? 'ChatBoc · Plataforma' : authenticatedOrganization?.name || (hasOrganizationContracts ? 'Organización' : String(
      effectiveUser?.nombre_empresa ||
        effectiveUser?.tenant?.nombre ||
        effectiveUser?.tenant?.name ||
        effectiveUser?.organization_name ||
        "",
    ).trim() || "Organización");
  const organizationType = isPlatformAdmin ? 'Superadministrador' : isSelectedPlatformTenant
    ? selectedTenantType === 'municipio' ? 'Municipio' : ['pyme','empresa'].includes(selectedTenantType) ? 'Empresa' : 'Organización'
    : authenticatedOrganization?.organizationTypeLabel || (hasOrganizationContracts ? 'Organización' : isMunicipal ? "Municipio" : "Empresa");
  const normalizedPlan = String(effectiveUser?.plan || effectiveUser?.tenant?.plan || "").trim().toLowerCase();
  const readablePlanName = normalizedPlan
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  const planLabel =
    normalizedPlan === "full"
      ? "Plan Full"
      : normalizedPlan === "pro"
        ? "Plan Pro"
        : normalizedPlan === "gratis" || normalizedPlan === "free"
          ? "Plan Inicial"
          : normalizedPlan
            ? `Plan ${readablePlanName}`
            : "Plan sin identificar";
  const userAvatar = resolveConsentedAvatar(effectiveUser as Record<string, unknown> | null | undefined);

  const adminLinks = useMemo(() => {
    if (isPlatformAdmin) return [
      { to: '/superadmin', label: 'Super Admin', icon: ShieldCheck },
      { to: '/superadmin?section=organizations', label: 'Organizaciones', icon: Building2 },
      { to: '/superadmin?section=crm', label: 'CRM comercial', icon: Users },
      { to: '/superadmin?section=channels', label: 'Canales y WhatsApp', icon: MessageCircle },
      { to: '/superadmin?section=diagnostics', label: 'Diagnóstico operativo', icon: Activity },
      ...(canOpenKnowledge ? [{ to: knowledgeHref, label: 'Fuentes de conocimiento', icon: BookOpen }] : []),
    ] as AdminNavLink[];
    if (!isAdminLike) {
      return [] as AdminNavLink[];
    }

    const links: AdminNavLink[] = [
      // An administration of buildings, gated communities or clubs starts from its own panel.
      ...(organizationType === "Comunidades" ? [{
        to: "/admin/comunidades",
        label: "Comunidades",
        icon: Building2,
        roles: ["tenant_admin", "employee", "superadmin"],
      }] : []),
      // A school starts from what the families asked for.
      ...(organizationType === "Educación" && ordersWorkspaceTenant ? [{
        to: buildTenantPath("/educacion/staff/inbox", ordersWorkspaceTenant),
        label: "Pedidos de las familias",
        icon: GraduationCap,
        roles: ["tenant_admin", "employee", "superadmin"],
      }] : []),
      {
        to: ticketDeskHref,
        label: isMunicipal ? "Reclamos" : "Casos",
        icon: TicketIcon,
        roles: ["tenant_admin", "employee", "superadmin"],
        requiredAnyCapabilities: TICKET_READ_CAPABILITIES,
      },
      {
        to: ordersHref,
        label: "Pedidos",
        icon: ClipboardList,
        requiredAnyCapabilities: ORDER_READ_CAPABILITIES,
      },
      // Appointments any organization can offer. Communities book their shared places from their own panel.
      ...(organizationType !== "Comunidades" ? [{
        to: "/admin/turnos",
        label: "Turnos",
        icon: CalendarCheck,
        roles: ["tenant_admin", "employee"],
      }] : []),
      {
        to: "/usuarios",
        label: "Usuarios",
        icon: Users,
        requiredAnyCapabilities: ["users.read", "tenant.users.read", "internal_users.read"],
      },
      ...(employeesHref ? [{
        to: employeesHref,
        label: "Empleados",
        icon: UserCog,
        requiredAnyCapabilities: ["employees.read", "tenant.employees.read"],
      }] : []),
    ];
    if (canOpenKnowledge) links.push({ to: knowledgeHref, label: 'Fuentes de conocimiento', icon: BookOpen });

    if (isMunicipal) {
      links.push({
        to: "/municipal/categorias",
        label: "Categorías",
        icon: Tag,
        requiredAnyCapabilities: ["categories.manage", "municipal.categories.manage", "catalog.categories.manage"],
      });
    }

    links.push({
      to: analyticsPath,
      label: "Estadísticas",
      icon: BarChart3,
      requiredAnyCapabilities: ["analytics.read", "dashboard.read", "reports.read"],
    });

    links.push({
      to: "/logs",
      label: "Logs",
      icon: ScrollText,
      requiredAnyCapabilities: ["logs.read", "diagnostics.read", "admin.logs.read"],
    });

    links.push({
      to: "/superadmin",
      label: "Super Admin",
      icon: Database,
      roles: ["super_admin", "superadmin"],
    });

    if(publicSiteSlug)links.push({ to: hostBinding && publicSiteSlug === hostBinding.tenant.slug ? hostBinding.paths.home : buildTenantPath("/", publicSiteSlug), label: "Ver sitio público", icon: Layout });

    const hasBackendCapabilities = capabilities.length > 0;

    return links.filter((link) => {
      if (link.roles?.length && !hasRequiredRole(userRole, link.roles)) {
        return false;
      }

      if (!hasBackendCapabilities || !link.requiredAnyCapabilities?.length || isTenantOwnerLike) {
        return true;
      }

      return hasAnyCapability(link.requiredAnyCapabilities);
    });
  }, [analyticsPath, capabilities, publicSiteSlug, hasAnyCapability, isAdminLike, isMunicipal, isPlatformAdmin, isTenantOwnerLike, userRole, canOpenKnowledge, knowledgeHref, ordersHref, employeesHref, ticketDeskHref, hostBinding, organizationType, ordersWorkspaceTenant]);

  const menuScope=JSON.stringify([location.pathname,location.search,hasVerifiedSession,user?.id,user?.tenant_slug,userRole,privateShell.identity?.tenantSlug]);
  useLayoutEffect(()=>{setMenuOpen(false);},[menuScope]);
  useEffect(()=>{
    if(!menuOpen)return;
    const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!headerRef.current?.contains(event.target))setMenuOpen(false);};
    document.addEventListener('pointerdown',outside);
    return()=>document.removeEventListener('pointerdown',outside);
  },[menuOpen]);
  useEffect(() => {
    const currentTheme = safeLocalStorage.getItem("theme");
    if (currentTheme === "dark") {
      document.documentElement.classList.add("dark");
      setIsDark(true);
      return;
    }

    document.documentElement.classList.remove("dark");
    setIsDark(false);
  }, []);

  useLayoutEffect(() => {
    setMobileNavigationOpen(menuOpen);
    return () => setMobileNavigationOpen(false);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      mobileMenuButtonRef.current?.focus();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen || typeof window.matchMedia !== "function") return;

    const desktopNavigation = window.matchMedia(DESKTOP_NAVIGATION_QUERY);
    const closeForDesktop = () => {
      setMenuOpen(false);
      (privateBrandRef.current || institutionBrandRef.current || brandHomeButtonRef.current || desktopThemeButtonRef.current)?.focus({ preventScroll: true });
    };
    const handleBreakpointChange = (event: MediaQueryListEvent) => {
      if (event.matches) closeForDesktop();
    };

    if (desktopNavigation.matches) closeForDesktop();
    desktopNavigation.addEventListener("change", handleBreakpointChange);
    return () => desktopNavigation.removeEventListener("change", handleBreakpointChange);
  }, [menuOpen]);

  const toggleDarkMode = () => {
    const html = document.documentElement;
    const currentlyDark = html.classList.contains("dark");

    if (currentlyDark) {
      html.classList.remove("dark");
      safeLocalStorage.setItem("theme", "light");
      setIsDark(false);
      return;
    }

    html.classList.add("dark");
    safeLocalStorage.setItem("theme", "dark");
    setIsDark(true);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el && isLanding) {
      el.scrollIntoView({ behavior: getScrollBehavior() });
      setMenuOpen(false);
      return;
    }
    window.location.href = `/#${id}`;
  };

  const handleLogoClick = () => {
    if (isPlatformAdmin) {
      window.location.href = '/superadmin';
    } else if (isLanding) {
      window.scrollTo({ top: 0, behavior: getScrollBehavior() });
    } else {
      window.location.href = "/";
    }
    setMenuOpen(false);
  };

  const handleLogout = () => {
    setMenuOpen(false);
    void logoutChatbocSession({ clerkEnabled: clerkRuntime.enabled });
    navigate('/login',{replace:true});
  };

  const navButtonClass =
    "rounded-[8px] px-3 py-2 text-sm font-medium text-foreground/70 transition-colors hover:bg-primary/5 hover:text-primary";
  const mobileItemClass =
    "flex min-h-11 w-full items-center rounded-[8px] px-3 py-2 text-left text-sm font-medium text-foreground/80 transition-colors hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

  // Only what this person can already open from their menu: the search never offers a place they cannot enter.
  const esDeLaOrganizacion = !isPlatformAdmin && !isSelectedPlatformTenant;
  const conBuscador = showAccountMenu && adminLinks.length > 0 && !isLanding && !isPublicTenantPage && !location.pathname.startsWith('/admin/comunidades');
  const destinosDelPanel: DestinoPanel[] = !conBuscador ? [] : [
    ...adminLinks.map(({ to, label, icon }) => ({ id: label, to, label, icon, palabras: OTRAS_PALABRAS[label] })),
    ...(!isPlatformAdmin ? [
      { id: 'chat', to: liveChatPath, label: 'Chat en vivo', icon: MessageCircle, palabras: 'conversaciones mensajes responder inbox' },
      { id: 'organizacion', to: organizationProfileHref, label: 'Perfil y organización', icon: Settings, palabras: 'logo nombre colores datos configuracion horario direccion' },
    ] : []),
    ...(FEATURE_ENCUESTAS && !isPlatformAdmin && surveysHref ? [{ id: 'encuestas', to: surveysHref, label: 'Panel de encuestas', icon: BarChart3, palabras: 'votaciones participacion opinion preguntas' }] : []),
    ...(esDeLaOrganizacion ? [
      { id: 'wa-estado', to: '/perfil/plantillas-respuesta?vista=mapa', label: 'Estado de WhatsApp', icon: MessageCircle, detalle: 'Mapa del canal y qué falta configurar', palabras: 'numero conexion activo' },
      { id: 'wa-respuestas', to: '/perfil/plantillas-respuesta?vista=respuestas', label: 'Respuestas rápidas', icon: Sparkles, detalle: 'Textos listos para el equipo', palabras: 'plantillas mensajes guardados' },
      { id: 'wa-plantillas', to: '/perfil/plantillas-respuesta?vista=oficiales', label: 'Plantillas de WhatsApp', icon: MessageCircle, detalle: 'Mensajes oficiales por rubro', palabras: 'meta aprobadas avisos' },
      ...(isTenantOwnerLike ? [{ id: 'asistente', to: '/admin/asistente', label: 'Tu asistente', icon: Bot, detalle: 'Nombre, tono y prueba antes de publicar', palabras: 'bot chatbot ia personalidad responde saludo voz instrucciones' }] : []),
      ...(isTenantOwnerLike ? [{ id: 'plan', to: '/perfil?tab=perfil&section=plan', label: 'Plan y facturación', icon: CreditCard, palabras: 'precio pagar uso limites factura' }] : []),
    ] : []),
    { id: 'tema', accion: toggleDarkMode, label: isDark ? 'Pasar a modo claro' : 'Pasar a modo oscuro', icon: isDark ? Sun : Moon, palabras: 'tema colores noche dia' },
  ];

  // Typing a name, a number or a subject brings the cases themselves, not only the page where they live.
  const puedeBuscarCasos = conBuscador && !isPlatformAdmin && Boolean(ordersWorkspaceTenant) && adminLinks.some((link) => link.to === ticketDeskHref);
  const rutaDePersonas = adminLinks.find((link) => link.to === '/usuarios')?.to ?? null;
  const buscarRegistros = useMemo<BuscarRegistros | undefined>(() => !puedeBuscarCasos ? undefined : async (consulta) => {
    const { getTickets } = await import('@/services/ticketService');
    const { tickets } = await getTickets(ordersWorkspaceTenant, { q: consulta, perPage: 5, quiet: true });
    const casos: DestinoPanel[] = tickets.slice(0, 5).map((ticket) => ({
      id: `caso-${ticket.source_model ?? ''}-${ticket.id}`, grupo: 'registro', icon: TicketIcon,
      label: String(ticket.asunto || ticket.title || 'Caso sin asunto'),
      detalle: [ticket.nro_ticket || `#${ticket.id}`, formatTicketStatusLabel(ticket.estado)].filter(Boolean).join(' · '),
      to: `${ticketDeskHref}&${new URLSearchParams({ ticket_id: String(ticket.id), ...(ticket.source_model ? { source_model: String(ticket.source_model) } : {}) })}`,
    }));
    return rutaDePersonas ? [...casos, { id: 'personas', grupo: 'registro', icon: Users, label: `Buscar «${consulta}» entre las personas`, to: `${rutaDePersonas}?${new URLSearchParams({ q: consulta })}` }] : casos;
  }, [puedeBuscarCasos, ordersWorkspaceTenant, ticketDeskHref, rutaDePersonas]);

  return (
    <header ref={headerRef} data-private-workspace={privateShell.active ? "active" : undefined} onBlurCapture={(event)=>{if(event.relatedTarget instanceof Node&&!event.currentTarget.contains(event.relatedTarget))setMenuOpen(false);}} className={`${hostBinding || isPublicTenantPage ? 'bg-background/[.94] px-4 py-2' : 'chatboc-brand-navbar'} ${inFlow ? 'relative shrink-0' : 'fixed left-0 right-0 top-0'} z-50 border-b border-border/70 shadow-[0_10px_30px_rgba(15,23,42,0.08)] backdrop-blur-xl transition-all`}>
      {privateShell.active&&privateBandColors.length>=2?<span aria-hidden="true" className="private-workspace-band" data-testid="private-workspace-band"
        style={{backgroundImage:`linear-gradient(90deg, ${privateBandColors.join(', ')})`}}/>:null}
      <div className={`mx-auto flex items-center justify-between gap-3 ${isPlatformAdmin ? 'max-w-[100rem]' : 'max-w-7xl'}`}>
        {hostBinding ? <InstitutionalAccessBrand key={JSON.stringify([hostBinding.host,hostBinding.identity.logoUrl])} identity={hostBinding.identity} homePath={hostBinding.paths.home} subtitle={hostBinding.host} ref={institutionBrandRef}/> : privateShell.active ? <PrivateWorkspaceBrand key={JSON.stringify([privateShell.identity?.tenantSlug,privateShell.identity?.logoUrl,privateBrand?.logo?.mark])} identity={privateShell.identity} markUrl={privateBrand?.logo?.mark??null} ref={privateBrandRef}/> : accessIdentity ? <InstitutionalAccessBrand key={JSON.stringify([accessIdentity.tenantId,accessIdentity.logoUrl])} identity={accessIdentity} subtitle={accessIdentity.tenantSlug} ref={institutionBrandRef}/> : publicIdentity ? <InstitutionalAccessBrand key={JSON.stringify([publicIdentity.tenantId,publicIdentity.tenantSlug,publicIdentity.logoUrl])} identity={publicIdentity} ref={institutionBrandRef}/> : brandTenantSlug ? <span className="institutional-access-brand" data-testid="public-workspace-pending" aria-hidden="true"><Building2 size={30}/></span> : <button
          ref={brandHomeButtonRef}
          type="button"
          onClick={handleLogoClick}
          className="group flex min-h-11 items-center rounded-lg px-1.5 py-1 transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          aria-label={isPlatformAdmin ? 'Ir al panel de ChatBoc' : 'Ir al inicio de Chatboc'}
          title={isPlatformAdmin ? 'ChatBoc · Super Admin' : 'Chatboc.ar · Inicio'}
        >
          <ChatbocBrandLockup
            size="nav"
            tone="auto"
          />
        </button>}

        {isLanding ? (
          <nav aria-label="Navegación principal" className="hidden flex-1 items-center justify-center gap-1 md:flex">
            {landingNavItems.map((item) => (
              <button key={item.id} onClick={() => scrollToSection(item.id)} className={navButtonClass}>
                {item.label}
              </button>
            ))}
            <RouterLink to="/comunidades" className={navButtonClass}>
              Comunidades
            </RouterLink>
          </nav>
        ) : null}

        <div className="hidden items-center gap-3 md:flex">
          {conBuscador ? <><BuscadorPanel destinos={destinosDelPanel} buscarRegistros={buscarRegistros} /><AtajosDeTeclado /></> : null}
          {!isLanding && !isPlatformAdmin && !privateShell.active && !hostBinding && showCartLink && !isPanelScreenPath(location.pathname) && organizationType !== "Educación" ? (
            <RouterLink
              to={cartPath}
              className="relative inline-flex min-h-11 items-center gap-2 rounded-[8px] border border-border/70 bg-card/80 px-3 py-1.5 text-sm shadow-sm transition-colors hover:border-primary/50 hover:text-primary"
              aria-label="Ver carrito"
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              <span>Carrito</span>
              {cartCount > 0 ? (
                <span className="ml-2 inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-primary px-2 text-xs text-primary-foreground">
                  {cartCount}
                </span>
              ) : null}
            </RouterLink>
          ) : null}

          {showAccountMenu ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className={`flex items-center gap-2 rounded-[8px] border border-border/70 bg-card/80 px-3 py-1.5 text-sm shadow-sm transition-colors hover:bg-accent ${isInstitutionalPublicChrome ? 'min-h-11' : ''}`}
                >
                  <IdentityAvatar
                    name={userDisplayName}
                    avatarUrl={userAvatar.avatarUrl}
                    source={userAvatar.source || "iniciales"}
                    consented={userAvatar.consented}
                    size="sm"
                  />
                  <span className="hidden font-medium text-foreground md:inline">{isPlatformAdmin ? 'Super Admin' : 'Mi cuenta'}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 p-2">
                <DropdownMenuLabel className="px-3 py-2 font-normal">
                  <span className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-primary">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {isPlatformAdmin ? 'Administración de plataforma' : 'Organización'}
                      </span>
                      <span className="mt-0.5 block truncate text-sm font-semibold text-foreground">{organizationName}</span>
                      <span className="block text-xs text-muted-foreground">{organizationType}</span>
                      {isPlatformAdmin && effectiveUser?.email ? <span className="mt-1 block break-all text-xs text-muted-foreground">{effectiveUser.email}</span> : null}
                    </span>
                  </span>
                </DropdownMenuLabel>
                {!isPlatformAdmin && <>
                {!isSelectedPlatformTenant && <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground">
                  Plan y facturación
                </DropdownMenuLabel>
                <DropdownMenuItem asChild className="rounded-lg">
                  <RouterLink to="/perfil?tab=perfil&section=plan" className="flex items-start gap-3 px-3 py-2.5 text-sm">
                    <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>
                      <span className="block font-semibold text-foreground">{planLabel}</span>
                      <span className="block text-xs text-muted-foreground">Ver uso, límites y facturación</span>
                    </span>
                  </RouterLink>
                </DropdownMenuItem>
                </>}
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground">
                  Configuración
                </DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <RouterLink to={organizationProfileHref} className="flex items-center gap-2 text-sm">
                    <Settings className="h-4 w-4" />
                    Perfil y organización
                  </RouterLink>
                </DropdownMenuItem>
                {isTenantOwnerLike && !isSelectedPlatformTenant ? <DropdownMenuItem asChild>
                  <RouterLink to="/admin/asistente" className="flex items-center gap-2 text-sm">
                    <Bot className="h-4 w-4" />
                    Tu asistente
                  </RouterLink>
                </DropdownMenuItem> : null}
                <DropdownMenuItem asChild>
                  <RouterLink to={liveChatPath} className="flex items-center gap-2 text-sm">
                    <MessageCircle className="h-4 w-4" />
                    Chat en vivo
                  </RouterLink>
                </DropdownMenuItem>
                </>}
                {adminLinks.length > 0 ? (
                  <>
                    <DropdownMenuSeparator />
                    {adminLinks.map(({ to, label, icon: Icon }) => (
                      <DropdownMenuItem asChild key={to}>
                        <RouterLink to={to} className="flex items-center gap-2 text-sm">
                          <Icon className="h-4 w-4" />
                          {label}
                        </RouterLink>
                      </DropdownMenuItem>
                    ))}
                  </>
                ) : null}
                {FEATURE_ENCUESTAS && !isPlatformAdmin && surveysHref ? (
                  <DropdownMenuItem asChild>
                    <RouterLink to={surveysHref} className="flex items-center gap-2 text-sm">
                      <BarChart3 className="h-4 w-4" />
                      Panel de encuestas
                    </RouterLink>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground">
                  Sesión
                </DropdownMenuLabel>
                <DropdownMenuItem className="flex items-center gap-2 rounded-lg text-destructive focus:text-destructive" onSelect={handleLogout}>
                  <LogOut className="h-4 w-4" />
                  Cerrar sesión
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              {!isPublicTenantPage || publicLoginPath ? <RouterLink to={publicLoginPath ?? "/login"} className={`${isInstitutionalPublicChrome ? 'inline-flex min-h-11 items-center border bg-primary text-primary-foreground' : 'chatboc-cta-secondary'} rounded-[8px] px-3 py-1.5 text-sm font-semibold`}>
                Iniciar sesión
              </RouterLink> : null}
              {showHostSessionAction ? <button type="button" onClick={handleLogout} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold"><LogOut className="h-4 w-4" />Cerrar sesión</button> : null}
              {!hostBinding && !brandTenantSlug ? <RouterLink to="/demo" className="chatboc-cta-primary rounded-[8px] px-3 py-1.5 text-sm font-semibold">
                Ver demo
              </RouterLink> : null}
            </>
          )}

          <button
            ref={desktopThemeButtonRef}
            onClick={toggleDarkMode}
            title="Modo claro / oscuro"
            aria-label={isDark ? "Activar modo claro" : "Activar modo oscuro"}
            className={isInstitutionalPublicChrome
              ? 'inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent'
              : 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full p-2 text-foreground transition-colors hover:bg-accent'}
          >
            {isDark ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
            {isInstitutionalPublicChrome ? <span>{isDark ? 'Modo claro' : 'Modo oscuro'}</span> : null}
          </button>
        </div>

        <div className={`flex shrink-0 items-center md:hidden ${isInstitutionalPublicChrome || conBuscador ? 'pl-2' : 'pl-14'}`}>
          {/* The accessibility button floats in the gap between the two. */}
          {conBuscador ? <span className={isInstitutionalPublicChrome ? 'mr-2' : 'mr-14'}><BuscadorPanel destinos={destinosDelPanel} buscarRegistros={buscarRegistros} compacto /></span> : null}
          <button
            ref={mobileMenuButtonRef}
            type="button"
            className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            onClick={() => setMenuOpen((current) => !current)}
            aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={menuOpen}
            aria-controls={MOBILE_MENU_ID}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            {isInstitutionalPublicChrome ? <span>{menuOpen ? 'Cerrar' : 'Menú'}</span> : null}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id={MOBILE_MENU_ID}
          data-chatboc-mobile-menu
          aria-label="Navegación principal móvil"
          className="chatboc-mobile-menu mx-auto mt-2 max-w-7xl rounded-[8px] border border-border/70 bg-card/95 p-3 shadow-lg backdrop-blur md:hidden"
        >
          <div className="flex flex-col gap-1 text-foreground">
            {isLanding
              ? landingNavItems.map((item) => (
                  <button key={item.id} onClick={() => scrollToSection(item.id)} className={mobileItemClass}>
                    {item.label}
                  </button>
                ))
              : null}
            {isLanding ? (
              <RouterLink to="/comunidades" onClick={() => setMenuOpen(false)} className={mobileItemClass}>
                Comunidades
              </RouterLink>
            ) : null}
            {!isLanding && !isPlatformAdmin && !privateShell.active && !hostBinding && showCartLink && !isPanelScreenPath(location.pathname) && organizationType !== "Educación" ? (
              <RouterLink to={cartPath} onClick={() => setMenuOpen(false)} className={`${mobileItemClass} flex items-center gap-2`}>
                <ShoppingCart className="h-4 w-4" />
                Carrito
                {cartCount > 0 ? (
                  <span className="ml-auto inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-primary px-2 text-xs text-primary-foreground">
                    {cartCount}
                  </span>
                ) : null}
              </RouterLink>
            ) : null}

            {showAccountMenu ? (
              <>
                <div className="mt-1 rounded-lg border border-border/70 bg-muted/25 p-3">
                  <p className="text-xs font-semibold text-muted-foreground">{isPlatformAdmin ? 'Administración de plataforma' : 'Organización'}</p>
                  <p className="mt-1 truncate text-sm font-semibold text-foreground">{organizationName}</p>
                  <p className="text-xs text-muted-foreground">{organizationType}</p>
                  {isPlatformAdmin && effectiveUser?.email ? <p className="mt-1 break-all text-xs text-muted-foreground">{effectiveUser.email}</p> : null}
                </div>
                {!isPlatformAdmin && <>
                {!isSelectedPlatformTenant &&
                <div className="mt-2 space-y-1 border-t border-border/60 pt-3">
                  <p className="px-3 text-xs font-semibold text-muted-foreground">Plan y facturación</p>
                  <RouterLink
                    to="/perfil?tab=perfil&section=plan"
                    onClick={() => setMenuOpen(false)}
                    className={`${mobileItemClass} flex items-center gap-2`}
                  >
                    <CreditCard className="h-4 w-4" />
                    <span className="flex-1">
                      <span className="block font-semibold">{planLabel}</span>
                      <span className="block text-xs font-normal text-muted-foreground">Uso, límites y facturación</span>
                    </span>
                  </RouterLink>
                </div>}
                <div className="mt-2 space-y-1 border-t border-border/60 pt-3">
                  <p className="px-3 text-xs font-semibold text-muted-foreground">Configuración</p>
                  <RouterLink to={organizationProfileHref} onClick={() => setMenuOpen(false)} className={`${mobileItemClass} flex items-center gap-2`}>
                    <Settings className="h-4 w-4" />
                    Perfil y organización
                  </RouterLink>
                  {isTenantOwnerLike && !isPlatformAdmin && !isSelectedPlatformTenant ? <RouterLink to="/admin/asistente" onClick={() => setMenuOpen(false)} className={`${mobileItemClass} flex items-center gap-2`}>
                    <Bot className="h-4 w-4 text-primary" />
                    Tu asistente
                  </RouterLink> : null}
                  <RouterLink to={liveChatPath} onClick={() => setMenuOpen(false)} className={`${mobileItemClass} flex items-center gap-2`}>
                    <MessageCircle className="h-4 w-4" />
                    Chat
                  </RouterLink>
                </div>
                </>}
                {adminLinks.length > 0 || FEATURE_ENCUESTAS ? (
                  <div className="mt-2 space-y-2 border-t border-border/60 pt-3">
                    <p className="px-3 text-xs font-semibold text-muted-foreground/80">{isPlatformAdmin ? 'Gestión de ChatBoc' : 'Panel admin'}</p>
                    <div className="flex flex-col gap-1">
                      {adminLinks.map(({ to, label, icon: Icon }) => (
                        <RouterLink
                          key={to}
                          to={to}
                          onClick={() => setMenuOpen(false)}
                          className="flex min-h-11 items-center gap-2 rounded-[8px] border border-border/70 px-3 py-2 text-sm transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                          <Icon className="h-4 w-4" />
                          {label}
                        </RouterLink>
                      ))}
                      {FEATURE_ENCUESTAS && !isPlatformAdmin && surveysHref ? (
                        <RouterLink
                          to={surveysHref}
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2 rounded-[8px] border border-border/70 px-3 py-2 text-sm transition-colors hover:border-primary/50 hover:text-primary"
                        >
                          <BarChart3 className="h-4 w-4" />
                          Panel de encuestas
                        </RouterLink>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                <div className="mt-2 border-t border-border/60 pt-3">
                  <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">Sesión</p>
                  <button onClick={handleLogout} className={`${mobileItemClass} flex items-center gap-2 text-destructive hover:text-destructive`}>
                    <LogOut className="h-4 w-4" />
                    Cerrar sesión
                  </button>
                </div>
              </>
            ) : (
              <>
                {!isPublicTenantPage || publicLoginPath ? <RouterLink to={publicLoginPath ?? "/login"} onClick={() => setMenuOpen(false)} className={mobileItemClass}>
                  Iniciar sesión
                </RouterLink> : null}
                {showHostSessionAction ? <button type="button" onClick={handleLogout} className={`${mobileItemClass} flex items-center gap-2`}><LogOut className="h-4 w-4" />Cerrar sesión</button> : null}
                {!hostBinding && !brandTenantSlug ? <RouterLink
                  to="/demo"
                  onClick={() => setMenuOpen(false)}
                  className="chatboc-cta-primary mt-1 rounded-[8px] px-4 py-2 text-center text-sm font-semibold"
                >
                  Ver demo
                </RouterLink> : null}
              </>
            )}

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={isDark ? "Activar modo claro" : "Activar modo oscuro"}
              className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 rounded-[8px] px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
            >
              {isDark ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
              <span>{isDark ? 'Modo claro' : 'Modo oscuro'}</span>
            </button>
          </div>
        </nav>
      ) : null}
      {privateShell.active && hasSelectedNativePanelImpersonation() ? (
        <div role="status" className="border-t border-amber-500/40 bg-amber-100 px-4 py-2 text-sm text-amber-950 dark:bg-amber-950/60 dark:text-amber-100">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p>
              <strong className="font-semibold">Acceso de soporte.</strong>{' '}
              Estás viendo el panel de {organizationName} como su administración. Lo que hagas acá queda registrado.
            </p>
            <button type="button" onClick={handleLogout} className="inline-flex min-h-9 items-center rounded-md border border-amber-700/50 px-3 font-medium hover:bg-amber-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 dark:hover:bg-amber-900/60">
              Terminar acceso de soporte
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
};

export default Navbar;
