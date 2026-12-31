import {InstitutionalLoginLogo} from '@/components/auth/InstitutionalLoginLogo';
import '@/components/auth/panelLogin.css';

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { apiFetch, ApiError, NetworkError } from "@/utils/api";
import { safeLocalStorage } from "@/utils/safeLocalStorage";
import { useUser } from "@/hooks/useUser";
import GoogleLoginButton from "@/components/auth/GoogleLoginButton";
import { isPasskeySupported, loginPasskey } from "@/services/passkeys";
import { useTenant } from "@/context/TenantContext";
import { buildTenantPath } from "@/utils/tenantPaths";
import { DemoModeDisabledError, enterpriseService, extractDemoFrontendContract, isSupportedDemoFrontendContract, type DemoCatalogEntryPoint, type DemoCatalogTenant, type DemoCatalogResponse, type DemoFrontendContract, type DemoRubro } from "@/services/enterpriseService";
import { getRubrosHierarchy } from "@/api/rubros";
import { createDemoSession } from "@/features/demo/demoApi";
import {
  DEMO_MODE_STORAGE_KEY,
  persistDemoRuntimeStorage,
} from "@/features/demo/demoStorage";
import { mapDemoOptionsFromHierarchy } from "@/utils/enterpriseExperience";
import { useDateSettings } from "@/hooks/useDateSettings";
import { LOCALE_OPTIONS } from "@/utils/localeOptions";
import { getFranchisePartnerConfig } from "@/utils/franchisePartnerConfig";
import { trackFrontendEvent } from "@/utils/frontendTelemetry";
import ClerkAuthButtons from "@/components/auth/ClerkAuthButtons";
import { requiresTenantHostLookup } from "@/utils/tenantHostBinding";
import { getSafeAuthNextPath } from "@/utils/authRedirect";
import { persistPanelLoginSession } from "@/utils/panelLoginSession";
import { hasRequiredRole } from "@/utils/roles";
import { completePanelCredentialLogin, ObsoletePanelLogin } from "@/utils/completePanelCredentialLogin";
import { PanelLoginBoundaryError } from "@/utils/panelLoginResponse";
import { readPanelLoginScope } from "@/utils/panelLoginScope";
import {SessionRetirementNotice} from '@/components/auth/SessionRetirementNotice';
import {captureChatbocSessionRevision,isChatbocSessionRevisionCurrent} from '@/utils/chatbocSessionRevision';
import Campo from "@/components/ui/campo";


const isDevEnvironment = () => {
  const metaEnv = typeof import.meta !== "undefined" ? (import.meta as any)?.env : undefined;
  return Boolean(metaEnv?.DEV || metaEnv?.MODE === "development");
};


const normalizeDemoLoginEndpoint = (endpoint?: string | null) => {
  const trimmed = typeof endpoint === 'string' ? endpoint.trim() : '';
  if (!trimmed) return '/api/v2/demo/session';
  if (trimmed.startsWith('/api/')) return trimmed;
  if (trimmed.startsWith('/auth/')) return `/api${trimmed}`;
  return trimmed;
};

const withRequestIdSuffix = (baseMessage: string, requestId?: string | null) => {
  const trimmed = typeof requestId === "string" ? requestId.trim() : "";
  return trimmed ? `${baseMessage} (ID: ${trimmed})` : baseMessage;
};

const LoginSession = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshUser, setUser } = useUser();
  const { timezone, locale, updateSettings } = useDateSettings();
  const { currentSlug, tenant, isLoadingTenant, tenantError, hostBinding } = useTenant();
  const credentialPathname = hostBinding && /^\/login\/?$/i.test(location.pathname)
    ? `/t/${encodeURIComponent(hostBinding.tenant.slug)}/login` : location.pathname;
  const accessScope = readPanelLoginScope(credentialPathname);
  // White label: an organization's own domain admits only its accounts, so it never offers
  // creating a new one. Fails closed on any host that is not an exact platform host.
  const ownDomainAccess = Boolean(hostBinding) || requiresTenantHostLookup(typeof window === 'undefined' ? null : window.location.hostname);
  const institutionalIdentity = !isLoadingTenant && !tenantError && accessScope.tenantSlug &&
    tenant?.slug?.toLowerCase() === accessScope.tenantSlug && tenant.publishedIdentity?.tenantSlug === accessScope.tenantSlug
      ? tenant.publishedIdentity : null;
  const organizationName = institutionalIdentity?.name || null;
  const credentialRequest = useRef({ active: true, busy: false });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  useEffect(() => {
    const attempt = { active: true, busy: false };
    credentialRequest.current = attempt;
    setIsLoading(false);
    return () => { attempt.active = false; };
  }, [location.pathname, location.search, hostBinding?.host]);
  const [isPasskeyAvailable, setIsPasskeyAvailable] = useState(false);
  const [isPasskeyLoading, setIsPasskeyLoading] = useState(false);
  const [isDemoLoading, setIsDemoLoading] = useState(false);
  const [isActivatingDemoWhatsapp, setIsActivatingDemoWhatsapp] = useState(false);
  const [demoRubro, setDemoRubro] = useState<DemoRubro | null>('municipio');
  const [demoOptions, setDemoOptions] = useState<Array<{ value: DemoRubro; label: string }>>([
    { value: 'municipio', label: 'Municipio' },
    { value: 'pyme', label: 'PyME' },
  ]);
  const [demoEntryPoints, setDemoEntryPoints] = useState<DemoCatalogEntryPoint[]>([]);
  const [demoTenantDemos, setDemoTenantDemos] = useState<DemoCatalogTenant[]>([]);
  const [demoLoginEnabled, setDemoLoginEnabled] = useState(true);
  const [demoLoginEndpoint, setDemoLoginEndpoint] = useState("/api/v2/demo/session");
  const [demoFrontendContract, setDemoFrontendContract] = useState<DemoFrontendContract>({});
  const [demoSector, setDemoSector] = useState<'gobierno' | 'empresas'>('gobierno');
  const [upgradeBlockedFeature, setUpgradeBlockedFeature] = useState<string | null>(null);
  const franchisePartner = getFranchisePartnerConfig();

  const isGlobalLogin = !hostBinding && (location.pathname === '/login' || location.pathname === '/login/');
  const safeNextPath = getSafeAuthNextPath(location.search);

  const normalizeDemoRubro = (raw: unknown): DemoRubro | null => {
    if (typeof raw !== 'string') return null;
    const normalized = raw.trim().toLowerCase();
    if (normalized.includes('mun')) return 'municipio';
    if (normalized.includes('pym') || normalized.includes('emp')) return 'pyme';
    if (normalized === 'municipio' || normalized === 'pyme') return normalized;
    return null;
  };

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const resolveSectorFromRubro = (rubro?: DemoRubro | null): 'gobierno' | 'empresas' => {
    if (rubro === 'pyme') return 'empresas';
    return 'gobierno';
  };
  const normalizePublicDemoSector = (
    sector?: string | null,
    rubro?: DemoRubro | null,
    payload?: Record<string, unknown> | null,
  ): "educacion" | "gobierno" | "empresas" => {
    const candidates = [
      sector,
      typeof payload?.sector === "string" ? payload.sector : null,
      typeof payload?.pillar === "string" ? payload.pillar : null,
      typeof payload?.rubro === "string" ? payload.rubro : null,
      typeof payload?.tenant_slug === "string" ? payload.tenant_slug : null,
      rubro,
    ];
    const joined = candidates.filter(Boolean).join(" ").toLowerCase();
    if (joined.includes("educ") || joined.includes("coleg") || joined.includes("escuela")) return "educacion";
    if (joined.includes("empresa") || joined.includes("pyme") || joined.includes("bodega") || joined.includes("comerc")) return "empresas";
    return "gobierno";
  };
  const resolveDefaultDemoTenantSlug = (sector?: string | null) => {
    if (sector === "educacion") return "colegio-demo";
    if (sector === "empresas") return "bodega";
    return "municipio";
  };

  const isSectorFirstMode = demoFrontendContract.demo_selector?.mode === 'sector_first';
  const needsRubroSelection = !isSectorFirstMode || demoSector === 'empresas';
  const selectedRubroForDemo = demoRubro || (demoSector === 'gobierno' ? 'municipio' : 'pyme');
  const twilioTrial = demoFrontendContract.onboarding?.twilio_trial;
  const trialMessagesLimit = twilioTrial?.security_limits?.messages_per_session;
  const quickActions = demoFrontendContract.onboarding?.menus_by_tipo?.[selectedRubroForDemo] || [];
  const upgradeRequiredFor = twilioTrial?.security_limits?.upgrade_required_for || [];
  const demoFeatureAccess = demoFrontendContract.onboarding?.demo_feature_access || {};
  const demoActivationState = demoFrontendContract.onboarding?.activation_state;
  const demoActivationEndpoint = demoFrontendContract.onboarding?.activation_endpoint;
  const demoActivationLimitReached =
    typeof demoActivationState?.max_activations === "number" &&
    (demoActivationState.activations_used || 0) >= demoActivationState.max_activations;

  const isFeatureBlockedInDemo = (featureId?: string) => {
    if (!featureId) return false;
    const normalized = featureId.trim().toLowerCase();
    if (!normalized) return false;
    if (upgradeRequiredFor.some((feature) => feature.trim().toLowerCase() === normalized)) {
      return true;
    }
    if (demoFeatureAccess[normalized] === false) {
      return true;
    }
    return false;
  };

  const activateDemoWhatsapp = useCallback(async () => {
    if (!twilioTrial?.wa_deeplink) return;
    if (demoActivationLimitReached) {
      setUpgradeBlockedFeature("demo_limit");
      return;
    }

    try {
      setIsActivatingDemoWhatsapp(true);
      if (demoActivationEndpoint) {
        await apiFetch(demoActivationEndpoint, {
          method: "POST",
          omitTenant: true,
          skipAuth: true,
        });
      }
      window.open(twilioTrial.wa_deeplink, '_blank', 'noopener,noreferrer');
    } catch (activationError) {
      console.error("No se pudo activar la demo en WhatsApp", activationError);
      setError("No se pudo activar la demo de WhatsApp. Probá nuevamente.");
    } finally {
      setIsActivatingDemoWhatsapp(false);
    }
  }, [demoActivationEndpoint, demoActivationLimitReached, twilioTrial?.wa_deeplink]);


  const getDemoCatalogWithRetry = useCallback(async (): Promise<DemoCatalogResponse> => {
    const retryDelaysMs = [350];
    let lastError: unknown = null;

    const shouldRetry = (error: unknown) => {
      if (error instanceof DemoModeDisabledError) return false;
      if (error instanceof NetworkError) return true;
      if (error instanceof ApiError) {
        return error.status >= 500 || error.status === 429;
      }
      return false;
    };

    for (let attempt = 0; attempt < retryDelaysMs.length + 1; attempt += 1) {
      try {
        return await enterpriseService.getDemoCatalog();
      } catch (error) {
        lastError = error;
        if (attempt >= retryDelaysMs.length || !shouldRetry(error)) {
          break;
        }
        await wait(retryDelaysMs[attempt]);
      }
    }

    throw lastError ?? new Error('No se pudo cargar el catálogo demo.');
  }, []);

  const getEnabledTenants = (tenants: DemoCatalogTenant[] = []): DemoCatalogTenant[] => {
    return tenants.filter((tenant) => tenant?.enabled !== false);
  };

  const getDemoEntryPoints = (entryPoints: DemoCatalogEntryPoint[] = []): DemoCatalogEntryPoint[] => {
    return entryPoints.filter((entry) => {
      if (entry?.enabled === false) return false;
      const rubro = normalizeDemoRubro(entry?.rubro);
      const label = typeof entry?.label === 'string' ? entry.label.trim() : '';
      return Boolean(rubro && label);
    });
  };

  const getDemoOptionsFromCatalog = (tenants: DemoCatalogTenant[] = []): Array<{ value: DemoRubro; label: string }> => {
    const values = new Set<DemoRubro>();
    const labelsByValue = new Map<DemoRubro, string>();

    tenants.forEach((tenant) => {
      const rawRubro = typeof tenant.rubro === 'string' && tenant.rubro.trim()
        ? tenant.rubro.trim()
        : (typeof tenant.tipo === 'string' ? tenant.tipo.trim() : '');

      const rubro = normalizeDemoRubro(rawRubro);
      if (!rubro) return;

      values.add(rubro);
      if (rawRubro && !labelsByValue.has(rubro)) {
        labelsByValue.set(rubro, rawRubro);
      }
    });

    return Array.from(values).map((value) => ({
      value,
      label: labelsByValue.get(value) || value,
    }));
  };


  const buildDemoPayload = useCallback((
    basePayload: Record<string, unknown>,
    rubro?: DemoRubro | null,
    tenantSlug?: string | null,
    sector?: 'gobierno' | 'empresas',
  ) => {
    const payload: Record<string, unknown> = { ...basePayload };
    const selector = demoFrontendContract.demo_selector;

    const resolvedSector = sector || resolveSectorFromRubro(rubro);
    if (isSectorFirstMode && payload.sector === undefined) {
      payload.sector = resolvedSector;
    }

    if (selector?.require_rubro_by_sector && resolvedSector === 'empresas' && rubro && payload.rubro === undefined) {
      payload.rubro = rubro;
    }

    if (isSectorFirstMode && resolvedSector === 'gobierno' && payload.rubro !== undefined) {
      delete payload.rubro;
    }

    const tenantSlugField = selector?.tenant_slug_field || 'tenant_slug';
    if (tenantSlug && payload[tenantSlugField] === undefined) {
      payload[tenantSlugField] = tenantSlug;
    }

    return payload;
  }, [demoFrontendContract, isSectorFirstMode]);

  const runDemoPreloadHints = useCallback(async (tenantSlugHint?: string | null) => {
    const preloadHints = new Set((demoFrontendContract.preload_before_login || []).map((item) => item.trim().toLowerCase()));
    if (preloadHints.size === 0) return;

    const tenantSlug = tenantSlugHint || resolveDefaultDemoTenantSlug(demoSector);
    const jobs: Promise<unknown>[] = [];

    if (preloadHints.has('catalog')) {
      jobs.push(enterpriseService.getDemoCatalog().catch(() => undefined));
    }

    if (preloadHints.has('tenant-info') || preloadHints.has('tenant_info')) {
      jobs.push(apiFetch('/pwa/tenant-info', {
        skipAuth: true,
        tenantSlug,
        omitCredentials: true,
        persistTenantSlug: false,
      }).catch(() => undefined));
    }

    if (preloadHints.has('anon-id') || preloadHints.has('anon_id')) {
      jobs.push(apiFetch('/pwa/anon-id', {
        skipAuth: true,
        tenantSlug,
        omitCredentials: true,
        persistTenantSlug: false,
      }).catch(() => undefined));
    }

    await Promise.all(jobs);
  }, [demoFrontendContract.preload_before_login, demoSector]);

  const navigateToTenantCatalog = useCallback(
    (tenantSlug?: string | null) => {
      const storedSlug = safeLocalStorage.getItem("tenantSlug");
      const fallbackSlug = tenantSlug?.toString()?.trim() || currentSlug || storedSlug || null;
      const target = buildTenantPath("/productos", fallbackSlug);
      navigate(target);
    },
    [currentSlug, navigate],
  );

  const navigateToTenantProfile = useCallback(
    (tenantSlug?: string | null) => {
      const storedSlug = safeLocalStorage.getItem("tenantSlug");
      const fallbackSlug = tenantSlug?.toString()?.trim() || currentSlug || storedSlug || null;
      const target = buildTenantPath("/perfil", fallbackSlug);
      navigate(target);
    },
    [currentSlug, navigate],
  );

  useEffect(() => {
    let mounted = true;
    const loadDemoOptions = async () => {
      if (hostBinding) return;
      try {
        const catalog = await getDemoCatalogWithRetry();
        if (!mounted) return;

        const resolvedCatalog = (catalog || {}) as DemoCatalogResponse;
        const frontendContract = extractDemoFrontendContract(resolvedCatalog);
        setDemoFrontendContract(frontendContract);
        const defaultSector = frontendContract.onboarding?.default_sector || (frontendContract.demo_selector?.sector_default === 'pyme' ? 'empresas' : 'gobierno');
        setDemoSector(defaultSector);

        if (!isSupportedDemoFrontendContract(frontendContract.frontend_contract_version) && isDevEnvironment()) {
          console.warn('[Login] Unsupported demo frontend contract version', frontendContract.frontend_contract_version);
        }

        if (typeof resolvedCatalog.demo_login_enabled === "boolean") {
          setDemoLoginEnabled(resolvedCatalog.demo_login_enabled);
        }
        if (typeof resolvedCatalog.demo_login_endpoint === 'string' && resolvedCatalog.demo_login_endpoint.trim()) {
          setDemoLoginEndpoint(normalizeDemoLoginEndpoint(resolvedCatalog.demo_login_endpoint));
        }

        const backendEntryPoints = getDemoEntryPoints(resolvedCatalog.entry_points);
        if (backendEntryPoints.length > 0) {
          setDemoEntryPoints(backendEntryPoints);
        }

        const tenantDemos = getEnabledTenants(resolvedCatalog.tenant_demos ?? resolvedCatalog.tenants);
        if (tenantDemos.length > 0) {
          setDemoTenantDemos(tenantDemos);
        }

        const catalogOptions = getDemoOptionsFromCatalog(tenantDemos);
        if (catalogOptions.length > 0) {
          setDemoOptions(catalogOptions);
          const defaultRubro = frontendContract.demo_selector?.sector_default;
          setDemoRubro((prev) => {
            if (prev && catalogOptions.some((option) => option.value === prev)) return prev;
            if (defaultRubro && catalogOptions.some((option) => option.value === defaultRubro)) return defaultRubro;
            return catalogOptions[0].value;
          });
          return;
        }

        const hierarchy = await getRubrosHierarchy();
        if (!mounted || !Array.isArray(hierarchy)) return;
        const nextOptions = mapDemoOptionsFromHierarchy(hierarchy);
        if (nextOptions.length > 0) {
          setDemoOptions(nextOptions);
          const defaultRubro = frontendContract.demo_selector?.sector_default;
          setDemoRubro((prev) => {
            if (prev && nextOptions.some((option) => option.value === prev)) return prev;
            if (defaultRubro && nextOptions.some((option) => option.value === defaultRubro)) return defaultRubro;
            return nextOptions[0].value;
          });
        }
      } catch (err) {
        if (err instanceof DemoModeDisabledError) {
          if (isDevEnvironment()) {
            console.warn("[Login] Demo mode disabled by backend contract", {
              requestId: err.requestId,
              contractVersion: err.contractVersion,
            });
          }
          trackFrontendEvent("demo_mode_disabled", {
            request_id: err.requestId,
            contract_version: err.contractVersion,
            screen_name: "login",
            endpoint: "GET /api/v2/demo/catalog",
          });
          setDemoLoginEnabled(false);
          setError(withRequestIdSuffix("Demo mode desactivado temporalmente.", err.requestId));
          return;
        }

        if (isDevEnvironment()) {
          console.warn('No se pudieron cargar rubros demo desde backend', err);
        }
        setDemoOptions((prev) => (prev.length ? prev : [
          { value: 'municipio', label: 'Municipio' },
          { value: 'pyme', label: 'PyME' },
        ]));
        setDemoRubro((prev) => prev || 'municipio');
      }
    };
    loadDemoOptions();

    return () => {
      mounted = false;
    };
  }, [hostBinding?.host]);

  useEffect(() => {
    let mounted = true;
    isPasskeySupported()
      .then((supported) => {
        if (mounted) setIsPasskeyAvailable(supported);
      })
      .catch(() => {
        if (mounted) setIsPasskeyAvailable(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loginWithCredentials = async (nextEmail: string, nextPassword: string) => {
    const attempt = credentialRequest.current;
    if (attempt.busy || isPasskeyLoading || isDemoLoading) return;
    attempt.busy = true; setError(""); setIsLoading(true);
    try {
      const result = await completePanelCredentialLogin({ email: nextEmail.trim(), password: nextPassword,
        pathname: credentialPathname, search: location.search, isCurrent: () => attempt.active,
        setUser: setUser as any });
      if (!attempt.active) return;
      setPassword(''); navigate(result.destination);
      void refreshUser().catch(() => undefined);
    } catch (err) {
      if (!attempt.active || err instanceof ObsoletePanelLogin) return;
      if (err instanceof PanelLoginBoundaryError) setError(err.message);
      else if (err instanceof ApiError) setError(err.status >= 500
        ? "Servicio temporalmente no disponible. Intentá nuevamente en unos minutos."
        : (err.body?.error || "Credenciales inválidas o error en el servidor."));
      else setError("No se pudo conectar con el servidor.");
    } finally { attempt.busy = false; if (attempt.active) setIsLoading(false); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await loginWithCredentials(email, password);
  };

  const handlePasskeyLogin = async () => {
    const passkeyRevision=captureChatbocSessionRevision();const attempt=credentialRequest.current;
    setError("");
    setIsPasskeyLoading(true);
    try {
      const result = await loginPasskey();
      if(!attempt.active||!isChatbocSessionRevisionCurrent(passkeyRevision))return;
      const responseTenantSlug = (result as any)?.tenantSlug || (result as any)?.tenant_slug;
      const resultRole = (result as any)?.user?.rol || (result as any)?.user?.role;
      persistPanelLoginSession({
        token: result?.token,
        sessionRetirement:result?.session_retirement,
        user: (result as any)?.user,
        entityToken: result?.entityToken,
        tipoChat: (result as any)?.tipo_chat,
        tenantSlugHint: responseTenantSlug,
        setUser: setUser as any,
      });
      const isSuperAdmin = hasRequiredRole(resultRole, ["superadmin"]);
      const isAdmin = isSuperAdmin || hasRequiredRole(resultRole, ["tenant_admin", "employee", "catalog_manager", "analytics_viewer"]);

      if (safeNextPath) {
        navigate(safeNextPath);
      } else if (isSuperAdmin) {
        navigate("/superadmin");
      } else if (isAdmin) {
        navigate("/perfil");
      } else {
        navigateToTenantCatalog(responseTenantSlug);
      }

      refreshUser().catch(() => undefined);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "No se pudo iniciar sesión con Passkey.";
      setError(message);
    } finally {
      setIsPasskeyLoading(false);
    }
  };



  const handleDemoLogin = async (rubroOverride?: DemoRubro, payloadOverride?: Record<string, unknown>, _endpointOverride?: string) => {
    setError("");
    setIsDemoLoading(true);
    try {
      const resolvedRubro = rubroOverride || demoRubro;
      const resolvedSector = isSectorFirstMode ? demoSector : resolveSectorFromRubro(resolvedRubro);
      const resolvedPayload = payloadOverride || (needsRubroSelection
        ? (resolvedRubro ? { rubro: resolvedRubro } : null)
        : { sector: resolvedSector });
      if (!resolvedPayload) return;
      const resolvedPayloadRecord = resolvedPayload as Record<string, unknown>;

      const tenantSlugHint =
        (typeof resolvedPayloadRecord.tenant_slug === 'string' && resolvedPayloadRecord.tenant_slug) ||
        (typeof resolvedPayloadRecord.tenantSlug === 'string' && resolvedPayloadRecord.tenantSlug) ||
        null;

      void runDemoPreloadHints(tenantSlugHint);
      const requestPayload = buildDemoPayload(resolvedPayloadRecord, resolvedRubro, tenantSlugHint, resolvedSector);
      const publicDemoSector = normalizePublicDemoSector(resolvedSector, resolvedRubro, requestPayload);
      const session = await createDemoSession({
        ...requestPayload,
        sector: publicDemoSector,
        tenant_slug:
          typeof requestPayload.tenant_slug === "string"
            ? requestPayload.tenant_slug
            : publicDemoSector === "educacion"
              ? "colegio-demo"
              : publicDemoSector === "empresas"
                ? "bodega"
                : "municipio",
      });
      const sessionId = session.chat_session_id || session.session_id;
      if (!sessionId) {
        throw new Error("La demo real no devolvio chat_session_id.");
      }
      safeLocalStorage.setItem(DEMO_MODE_STORAGE_KEY, "true");
      persistDemoRuntimeStorage(session);
      navigate(`/demo?sector=${publicDemoSector}&session=${encodeURIComponent(sessionId)}`, {
        state: {
          demoSession: session,
          sector: publicDemoSector,
          rubroLabel: session.workspace?.title || publicDemoSector,
          rubroSlug: publicDemoSector,
        },
      });
    } catch (err) {
      if (err instanceof DemoModeDisabledError) {
        trackFrontendEvent("demo_mode_disabled", {
          request_id: err.requestId,
          contract_version: err.contractVersion,
          screen_name: "login",
          endpoint: normalizeDemoLoginEndpoint(demoLoginEndpoint),
        });
        setError(withRequestIdSuffix("Demo mode desactivado temporalmente.", err.requestId));
        return;
      }
      if (err instanceof ApiError) {
        setError(err.body?.error || "No se pudo iniciar demo.");
      } else {
        setError("No se pudo conectar con el servidor.");
      }
    } finally {
      setIsDemoLoading(false);
    }
  };

  const registerTarget = isGlobalLogin ? '/register' : buildTenantPath("/register", currentSlug);
  const publicDemoLaunchOptions = [
    {
      id: "educacion",
      title: "Demo colegio",
      description: "Secretaria, familias, inasistencias, documentos y derivación humana.",
      payload: { sector: "educacion", tenant_slug: "colegio-demo", rubro: "colegios" },
    },
    {
      id: "gobierno",
      title: "Demo gobierno",
      description: "Reclamos, trámites, ubicaciones, noticias y seguimiento ciudadano.",
      payload: { sector: "gobierno", tenant_slug: "municipio", rubro: "municipio" },
    },
    {
      id: "empresas",
      title: "Demo empresa",
      description: "Catálogo, consultas, pedidos, carrito y contacto comercial.",
      payload: { sector: "empresas", tenant_slug: "bodega", rubro: "local_comercial_general" },
    },
  ] as const;

  return (
    <div className="panel-login-workspace min-h-[calc(100vh-80px)] flex items-center justify-center px-4 bg-gradient-to-br from-background via-card to-muted text-foreground">
      <div className="w-full max-w-md bg-card p-8 rounded-xl shadow-xl border border-border">
        {institutionalIdentity && <InstitutionalLoginLogo identity={institutionalIdentity}/>}
        <h1 className="text-2xl font-bold mb-2 text-center text-foreground">
          {organizationName ? `Ingresar a ${organizationName}` : "Iniciar Sesión"}
        </h1>
        <SessionRetirementNotice/>
        <p className="mb-4 text-sm text-center text-muted-foreground" aria-label="Alcance del acceso">{accessScope.tenantSlug ? `Acceso para la organización ${accessScope.tenantSlug}. Usá tu cuenta institucional.` : "Acceso central. Tu cuenta determina a qué organización podés ingresar."}</p>
        {accessScope.tenantSlug && <p className="mb-4 text-center text-sm">{hostBinding
          ? <a href="https://www.chatboc.ar/login" className="underline underline-offset-4">Ir al acceso central de ChatBoc</a>
          : <Link to="/login" className="underline underline-offset-4">Ir al acceso central de ChatBoc</Link>}</p>}
        {franchisePartner.partnerName ? (
          <p className="text-xs text-center text-muted-foreground mb-4">{franchisePartner.partnerName}</p>
        ) : null}
        <div className="mb-4">
          <span id="login-idioma" className="mb-1 block text-xs font-medium text-foreground/80">Idioma</span>
          <Select
            value={locale}
            onValueChange={(nextLocale) => {
              const nextOption = LOCALE_OPTIONS.find((option) => option.locale === nextLocale);
              if (nextOption) updateSettings(nextOption.timezone, nextOption.locale);
            }}
          >
            <SelectTrigger aria-labelledby="login-idioma">
              <SelectValue placeholder="Idioma / Language" />
            </SelectTrigger>
            <SelectContent>
              {LOCALE_OPTIONS.map((option) => (
                <SelectItem key={`${option.locale}-${option.timezone}`} value={option.locale}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground mt-2">Zona horaria activa: {timezone}</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Campo etiqueta="Correo electrónico"><Input
            type="email"
            placeholder="nombre@ejemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={isLoading || isPasskeyLoading}
            autoComplete="username"
            className="bg-input border-input text-foreground placeholder:text-slate-600 dark:placeholder:text-slate-400 focus:border-primary focus:ring-primary"
          /></Campo>
          <Campo etiqueta="Contraseña"><Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={isLoading || isPasskeyLoading}
            autoComplete="current-password"
            className="bg-input border-input text-foreground placeholder:text-slate-600 dark:placeholder:text-slate-400 focus:border-primary focus:ring-primary"
          /></Campo>
          {error && <p role="alert" className="text-destructive text-sm text-center">{error}</p>}
          <Button
            type="submit"
            className="panel-login-submit w-full py-2.5 text-base"
            disabled={isLoading || isPasskeyLoading}
          >
            {isLoading ? "Ingresando..." : "Iniciar Sesión"}
          </Button>
          <div className="space-y-2">
            <ClerkAuthButtons
              mode="login"
              // Un acceso de organización (dominio propio o /t/<slug>/login) es exclusivo de sus cuentas.
              tenantSlug={accessScope.tenantSlug}
              allowSignUp={!ownDomainAccess}
              className="pt-1"
              disabled={isLoading || isPasskeyLoading || isDemoLoading || isActivatingDemoWhatsapp}
            />
            {isPasskeyAvailable && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handlePasskeyLogin}
                disabled={isPasskeyLoading || isLoading}
              >
                {isPasskeyLoading ? "Verificando Passkey..." : "Entrar con Passkey"}
              </Button>
            )}
            <GoogleLoginButton
              className="w-full"
              disabled={isLoading || isPasskeyLoading || isDemoLoading || isActivatingDemoWhatsapp}
              onLoggedIn={() => navigateToTenantCatalog()}
            />
          </div>
        </form>
        {isGlobalLogin && <div className="mt-6 border-t border-border pt-4 space-y-3">
          {!demoLoginEnabled ? (
            <p className="text-xs text-muted-foreground">Demo no disponible actualmente.</p>
          ) : null}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
            <p className="text-sm font-semibold text-foreground">Entrar a una demo guiada</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Elegí un sector para probar el chat, los recursos, el seguimiento y la vista operativa sin credenciales.
            </p>
          </div>
          <div className="grid gap-2">
            {publicDemoLaunchOptions.map((option) => (
              <Button
                key={option.id}
                type="button"
                variant="outline"
                className="h-auto w-full min-w-0 !whitespace-normal justify-between gap-3 rounded-xl border-border/80 px-4 py-3 text-left hover:border-primary/60 hover:bg-primary/10"
                onClick={() => { void handleDemoLogin(undefined, option.payload); }}
                disabled={!demoLoginEnabled || isDemoLoading || isLoading || isPasskeyLoading}
                aria-label={`Abrir ${option.title}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{option.title}</span>
                  <span className="mt-1 block break-words text-xs font-normal leading-relaxed text-muted-foreground">
                    {option.description}
                  </span>
                </span>
                <span aria-hidden="true" className="shrink-0 text-lg">-&gt;</span>
              </Button>
            ))}
          </div>
          {twilioTrial?.wa_deeplink ? (
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-2">
              <p className="text-sm font-medium">Demo WhatsApp por rubro</p>
              <p className="text-xs text-muted-foreground">
                Activá el trial en {twilioTrial.display_number || 'WhatsApp'} con la frase{' '}
                <span className="font-semibold">{twilioTrial.join_phrase || 'join demo'}</span>.
              </p>
              {trialMessagesLimit ? (
                <p className="text-xs inline-flex rounded-full border px-2 py-0.5">
                  Demo ({trialMessagesLimit} mensajes)
                </p>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => { void activateDemoWhatsapp(); }}
                disabled={isDemoLoading || isLoading || isPasskeyLoading || isActivatingDemoWhatsapp || demoActivationLimitReached}
              >
                {isActivatingDemoWhatsapp ? "Activando demo..." : "Activar demo en WhatsApp"}
              </Button>
              {demoActivationLimitReached ? (
                <p className="text-[11px] text-muted-foreground">
                  Esta demo alcanzó el máximo de activaciones permitidas.
                </p>
              ) : null}
              {quickActions.length ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {quickActions.map((action) => (
                    <button
                      key={action.id || action.label}
                      type="button"
                      className="rounded-md border bg-background/70 p-2 text-left transition-colors hover:bg-background"
                      onClick={() => {
                        if (isFeatureBlockedInDemo(action.id)) {
                          setUpgradeBlockedFeature(action.id || action.label || "feature");
                        }
                      }}
                    >
                      <p className="text-xs font-medium">{action.label}</p>
                      {action.description ? (
                        <p className="text-[11px] text-muted-foreground">{action.description}</p>
                      ) : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          {demoEntryPoints.length > 0 ? (
            <div className="grid gap-2">
              {demoEntryPoints.map((entry) => {
                const rubro = normalizeDemoRubro(entry.rubro);
                if (!rubro) return null;
                return (
                  <Button
                    key={entry.id || `${rubro}-${entry.label}`}
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setDemoRubro(rubro);
                      const payload = entry.login_payload && Object.keys(entry.login_payload).length > 0
                        ? entry.login_payload
                        : { rubro };
                      void handleDemoLogin(rubro, payload, entry.login_endpoint || demoLoginEndpoint);
                    }}
                    disabled={!demoLoginEnabled || entry.enabled === false || isDemoLoading || isLoading || isPasskeyLoading}
                  >
                    {entry.label}
                  </Button>
                );
              })}
            </div>
          ) : null}
          {demoTenantDemos.length > 0 ? (
            <div className="grid gap-2">
              {demoTenantDemos.map((tenantDemo, index) => {
                const rubro = normalizeDemoRubro(tenantDemo.rubro || tenantDemo.tipo);
                const payload = tenantDemo.login_payload && Object.keys(tenantDemo.login_payload).length > 0
                  ? tenantDemo.login_payload
                  : (rubro ? { rubro } : null);
                return (
                  <Button
                    key={tenantDemo.id || tenantDemo.slug || `${tenantDemo.nombre || 'demo'}-${index}`}
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (rubro) setDemoRubro(rubro);
                      if (!payload) return;
                      void handleDemoLogin(rubro || undefined, payload, tenantDemo.login_endpoint || demoLoginEndpoint);
                    }}
                    disabled={!demoLoginEnabled || tenantDemo.enabled === false || !payload || isDemoLoading || isLoading || isPasskeyLoading}
                  >
                    {tenantDemo.nombre || tenantDemo.slug || 'Demo'}
                  </Button>
                );
              })}
            </div>
          ) : null}
        </div>}

        {isGlobalLogin && franchisePartner.salesUrl ? (
          <Button
            type="button"
            variant="secondary"
            className="w-full mt-4"
            onClick={() => window.open(franchisePartner.salesUrl, '_blank', 'noopener,noreferrer')}
          >
            Programa de partners
          </Button>
        ) : null}

        {!ownDomainAccess ? (
          <div className="text-center text-sm text-muted-foreground mt-4">
            ¿No tenés cuenta?{" "}
            <button onClick={() => navigate(registerTarget)} className="text-primary hover:underline">
              Registrate
            </button>
          </div>
        ) : null}

        <AlertDialog open={Boolean(upgradeBlockedFeature)} onOpenChange={(open) => { if (!open) setUpgradeBlockedFeature(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Límite de demo alcanzado</AlertDialogTitle>
              <AlertDialogDescription>
                Llegaste al límite de demo. Activá plan Full para continuar con catálogos en Qdrant y automatizaciones avanzadas.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction onClick={() => setUpgradeBlockedFeature(null)}>
                Entendido
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
};

export default function Login() {
  const location = useLocation();
  return <LoginSession key={location.pathname + location.search} />;
}
