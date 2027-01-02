// src/components/chat/ChatWidgetInner.tsx

import { useWidgetSessionStore } from '@/stores';
import React, { Suspense, useState, useEffect, useCallback, useRef, useMemo, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { useDarkMode } from "@/hooks/useDarkMode";
import { getCurrentTipoChat } from "@/utils/tipoChat";
import { cn } from "@/lib/utils";
import { safeLocalStorage } from "@/utils/safeLocalStorage";
import { hasPersistedClerkSession } from "@/utils/sessionLogout";
import { extractRubroKey } from "@/utils/rubros";
import { trackWidgetEvent } from "@/utils/widgetTelemetry";
import { getOrCreateAnonId } from "@/utils/anonIdGenerator";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import type { AnimatePresenceProps } from "framer-motion";
import { useUser } from "@/hooks/useUser";
import { apiFetch, getErrorMessage } from "@/utils/api";
import ChatPanel from "./ChatPanel";
import BrandBotAvatar, { type RenderBrandAvatar } from "./BrandBotAvatar";
import { brandAccentVariables, brandFontStack, ensureBrandStylesheet, readPublicBrandIdentity } from "@/utils/publicBrandIdentity";
import ReadingRuler from "./ReadingRuler";
import {
  resolveMobileOpenViewportStyle,
  useMobileVisualViewport,
} from "./mobileVisualViewport";
import { useEffectiveReducedMotion } from '@/hooks/useEffectiveReducedMotion';
import { ACCESSIBILITY_EVENT, readAccessibilityPrefs, type Prefs } from "./AccessibilityToggle";
import { useCartCount } from "@/hooks/useCartCount";
import { buildTenantNavigationUrl, TENANT_ROUTE_PREFIXES } from "@/utils/tenantPaths"; // Fixed import
import { useTenant } from "@/context/TenantContext";
import { toast } from "sonner";
import { tenantService } from "@/services/tenantService";
import { ChatWidgetProps } from "./types";
import { useProactiveGreeting, type ProactiveGreetingMessage } from './useProactiveGreeting';
import { ensureOptionalFonts } from '@/utils/optionalFonts';
import { accessibleForegroundHsl, normalizeColorHsl } from "@/utils/color";
import { applyWidgetThemeVariables, widgetThemeVariables } from "@/utils/widgetTheme";
import { apiClient } from "@/api/client";
import { esRubroPublico } from "@/utils/chatEndpoints";
import {
  CHATBOC_AGENT_AVATAR,
  CHATBOC_AGENT_LAUNCHER_STATIC,
  CHATBOC_AGENT_MARK,
  getChatbocBotAvatar,
} from "@/utils/brandAssets";
import { createDemoSession, persistDemoRuntimeSession } from "@/features/demo/demoApi";
import { normalizeRequestedDemoTenantSlug } from "@/features/demo/demoTenantSelection";
import { clearDemoRuntimeStorage } from "@/features/demo/demoStorage";
import getOrCreateChatSessionId, { persistChatSessionId, resetChatSessionId } from "@/utils/chatSessionId";
import { isPublicPlatformSurfacePath } from "@/utils/widgetTenantResolution";
import {
  isTenantSlugDeploymentHostnameMirror,
  readTenantSlugFromHostname,
} from '@/utils/tenantHostname';
import {
  getWidgetCartSnapshot,
  getWidgetCommerceSession,
  getWidgetTenantHistory,
} from "@/api/widgetCommerce";
import type {
  WidgetCommerceCartSnapshot,
  WidgetCommerceHistory,
  WidgetCommerceSession,
} from "@/types/widgetCommerce";
import type { ChatWidgetUiHints } from "@/types/chat";
import { isBackofficeRole } from "@/utils/roles";
import {
  clearCachedWidgetToken,
  clearWidgetRuntimeCacheForTenantSwitch,
  normalizeWidgetTenantScopeSlug,
  resolveWidgetTokenForTenant,
} from "@/utils/widgetTokenScope";
import {
  mergeActionMenus,
  readWorkspaceActionMenu,
} from "@/utils/widgetActionMenu";

// Use constants from new file
import { TENANT_PLACEHOLDER_SLUGS } from "@/constants/tenant";

// Alias for backward compatibility if needed locally, though direct usage is preferred
const PLACEHOLDER_SLUGS_SET = TENANT_PLACEHOLDER_SLUGS;

const MOBILE_PORTAL_NAV_BREAKPOINT_PX = 768;
const MOBILE_PORTAL_NAV_HEIGHT = "4rem";

const isPlatformDefaultCopy = (value?: string | null) => {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!normalized) return false;
  return (
    normalized === "asistente virtual" ||
    normalized === "chatboc" ||
    normalized.includes("chatboc")
  );
};

export const STANDALONE_MOBILE_OPEN_VIEWPORT = Object.freeze({
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  width: "100dvw",
  height: "100dvh",
  maxWidth: "100dvw",
  maxHeight: "100dvh",
} satisfies React.CSSProperties);

export const isUserPortalSurfacePath = (pathname: string) => {
  const segments = pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.toLowerCase());
  const portalIndex = segments.indexOf('portal');

  if (portalIndex === 0 || portalIndex === 1) return true;
  return (
    portalIndex === 2 &&
    TENANT_ROUTE_PREFIXES.some((prefix) => prefix === segments[0])
  );
};

export const resolveStandaloneLauncherBottom = ({
  pathname,
  viewportWidth,
  isMobileView,
  closedOffsetBottom,
}: {
  pathname: string;
  viewportWidth: number;
  isMobileView: boolean;
  closedOffsetBottom: number;
}) => {
  const hasMobilePortalNavigation =
    viewportWidth > 0 &&
    viewportWidth < MOBILE_PORTAL_NAV_BREAKPOINT_PX &&
    isUserPortalSurfacePath(pathname);

  if (hasMobilePortalNavigation) {
    return `calc(env(safe-area-inset-bottom) + ${MOBILE_PORTAL_NAV_HEIGHT} + ${closedOffsetBottom}px)`;
  }

  return isMobileView
    ? `calc(env(safe-area-inset-bottom) + ${closedOffsetBottom}px)`
    : `${closedOffsetBottom}px`;
};

export const restoreDialogFocus = (
  previousElement: HTMLElement | null,
  launcherElement: HTMLElement | null,
) => {
  const candidates = [previousElement, launcherElement].filter(
    (element, index, elements): element is HTMLElement =>
      Boolean(element?.isConnected) && elements.indexOf(element) === index,
  );

  for (const candidate of candidates) {
    candidate.focus({ preventScroll: true });
    if (document.activeElement === candidate) return true;
  }

  return false;
};

const readFirstString = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
};

const readFirstNumber = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
};

const readOptionalBoolean = (value: unknown, fallback = false) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "si", "on", "enabled"].includes(normalized)) return true;
    if (["false", "0", "no", "off", "disabled"].includes(normalized)) return false;
  }
  return fallback;
};

const readCssPixelValue = (value: string) => {
  const trimmed = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  const match = trimmed.match(/^(\d+(?:\.\d+)?)px$/);
  return match ? Number(match[1]) : null;
};

export const resolveIframeOpenWidth = (requestedWidth: string, viewportWidth: number) => {
  const desired = readCssPixelValue(requestedWidth);
  return desired !== null && Number.isFinite(viewportWidth) && viewportWidth > 0
    ? `${Math.min(desired, viewportWidth)}px`
    : requestedWidth;
};

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const normalizeRubroSelectorOptions = (selector: unknown) => {
  const record = isPlainRecord(selector) ? selector : {};
  const categories = Array.isArray(record.categories)
    ? record.categories
    : Array.isArray(record.items)
      ? record.items
      : [];

  return categories
    .map((item, index) => {
      if (typeof item === "string") {
        const label = item.trim();
        const rubro = extractRubroKey(label);
        return label && rubro ? { id: `rubro-${index}`, label, rubro, sector: "empresas" } : null;
      }
      if (!isPlainRecord(item)) return null;
      const label = readFirstString(item.label, item.title, item.name, item.text, item.display_name, item.slug, item.value, item.key);
      const rubro = extractRubroKey(
        readFirstString(item.rubro, item.rubro_slug, item.rubro_key, item.slug, item.value, item.key, label),
      );
      if (!label || !rubro) return null;
      const payload = isPlainRecord(item.payload)
        ? item.payload
        : isPlainRecord(item.data)
          ? item.data
          : null;
      return {
        id: readFirstString(item.id, item.key, item.slug, item.value) || `rubro-${index}`,
        label,
        title: readFirstString(item.title, item.name) || null,
        description: readFirstString(item.description, item.subtitle, item.detail) || null,
        sector: "empresas",
        rubro,
        payload,
      };
    })
    .filter(Boolean);
};

const getSessionRubroSelector = (session: any) =>
  session?.workspace?.rubro_selector ||
  session?.widget_onboarding?.rubro_selector ||
  session?.frontend_contract?.rubro_selector ||
  null;

const isRubroSelectionDemoSession = (session: any) => {
  const nextStep = readFirstString(session?.next_step, session?.frontend_contract?.next_step).toLowerCase();
  const status = readFirstString(session?.widget_onboarding?.status).toLowerCase();
  const renderAs = readFirstString(session?.frontend_contract?.render_as, session?.workspace?.rubro_selector?.render_as).toLowerCase();
  return Boolean(
    session?.requires_rubro_selection === true ||
      nextStep === "select_rubro" ||
      status === "select_rubro" ||
      renderAs === "demo_rubro_selector" ||
      renderAs === "rubro_selector",
  );
};

const pickMenuSource = (...sources: unknown[]) => {
  for (const source of sources) {
    if (!source) continue;
    if (Array.isArray(source) && source.length) return { items: source };
    if (isPlainRecord(source)) {
      if (Array.isArray(source.items) && source.items.length) return source;
      if (Array.isArray(source.options) && source.options.length) return { ...source, items: source.options };
      if (Array.isArray(source.buttons) && source.buttons.length) return { ...source, items: source.buttons };
      if (Array.isArray(source.botones) && source.botones.length) return { ...source, items: source.botones };
    }
  }
  return null;
};

function normalizeCtaMessages(rawMessages: any): ProactiveGreetingMessage[] {
  if (!Array.isArray(rawMessages)) return [];

  return rawMessages
    .map((msg: any) => {
      if (typeof msg === 'string') return { text: msg.trim() };
      const text = msg?.text || msg?.message;
      return {
        text: typeof text === 'string' ? text.trim() : '',
        action: typeof msg?.action === 'string' ? msg.action : undefined,
        payload: msg?.payload,
      };
    })
    .filter((msg: ProactiveGreetingMessage) => msg.text.length > 0);
}

const resolveCtaMessages = (rawMessages: any, override?: string) => {
  const messages = Array.isArray(rawMessages) ? rawMessages : [];
  if (!override) return messages;
  const matching = messages.find(message => {
    const text = typeof message === 'string' ? message : message?.text || message?.message;
    return typeof text === 'string' && text.trim() === override.trim();
  });
  return [matching ?? { text: override }];
};

function buildPlatformWidgetFallbackConfig() {
  const quickMenu = [
    {
      id: "gobierno",
      sector: "gobierno",
      label: "Gobiernos",
      description: "Reclamos, trámites y atención ciudadana.",
    },
    {
      id: "empresas",
      sector: "empresas",
      label: "Empresas",
      description: "Ventas, pedidos, catálogos y soporte comercial.",
    },
    {
      id: "educacion",
      sector: "educacion",
      label: "Colegios",
      description: "Familias, cuotas, comprobantes y gestión escolar.",
    },
  ];

  return {
    contract_version: "public.widget_config.v1",
    tenant: {
      slug: "chatboc-platform",
      tipo: "platform",
      nombre: "Chatboc",
      white_label: false,
    },
    onboarding: {
      contract_version: "public.widget_onboarding.v1",
      mode: "platform_sector_selector",
      title: "Demos de Chatboc",
      entry_question: "¿Qué querés probar?",
      required_step: "select_sector",
      autostart_after_selection: true,
      selection_endpoint: "/api/v2/demo/session",
      catalog_endpoint: "/api/v2/demo/catalog",
      chat_header_policy: "use_chat_bootstrap_from_demo_session",
      quick_menu: quickMenu,
    },
    ui_hints: {
      contract_version: "widget.ui_hints.v1",
      density: "compact",
      max_visible_quick_replies: 3,
      collapse_extra_quick_replies: true,
      composer: {
        single_row_actions: true,
        icon_buttons_only: true,
        show_labels_on_hover: true,
        hide_disabled_actions: true,
        send_button_always_visible: true,
      },
      toolbar: {
        position: "composer",
        avoid_header_action_overload: true,
        show: ["attach_file", "share_location", "record_audio", "emoji"],
        collapse: ["whatsapp", "voice_call", "video_call", "catalog"],
      },
    },
    realtime: {
      socket_enabled: false,
      socket_url: null,
      fallback_mode: "http_chat",
    },
    visibility_rules: {
      allow_websocket: false,
      allow_realtime_live_chat: false,
      fallback_mode: "http_chat",
    },
    support_channels: {
      live_chat: {
        enabled: false,
        realtime: false,
        available: false,
        socket_enabled: false,
        socket_url: null,
        fallback_mode: "http_chat",
      },
    },
    quick_menu: quickMenu,
  };
}

function isPlatformWidgetConfig(config: any) {
  if (!config || typeof config !== "object") return false;
  const tenant = config.tenant && typeof config.tenant === "object" ? config.tenant : {};
  return (
    config.onboarding?.mode === "platform_sector_selector" ||
    tenant.tipo === "platform" ||
    tenant.slug === "chatboc-platform"
  );
}

function normalizePlatformWidgetConfig(rawConfig: any) {
  const fallback = buildPlatformWidgetFallbackConfig();
  if (!isPlatformWidgetConfig(rawConfig)) return null;

  const quickMenu = Array.isArray(rawConfig.quick_menu) && rawConfig.quick_menu.length > 0
    ? rawConfig.quick_menu
    : Array.isArray(rawConfig.onboarding?.quick_menu) && rawConfig.onboarding.quick_menu.length > 0
      ? rawConfig.onboarding.quick_menu
      : fallback.quick_menu;

  return {
    ...fallback,
    ...rawConfig,
    tenant: {
      ...fallback.tenant,
      ...(rawConfig.tenant || {}),
    },
    onboarding: {
      ...fallback.onboarding,
      ...(rawConfig.onboarding || {}),
      quick_menu: Array.isArray(rawConfig.onboarding?.quick_menu) && rawConfig.onboarding.quick_menu.length > 0
        ? rawConfig.onboarding.quick_menu
        : quickMenu,
    },
    ui_hints: rawConfig.ui_hints || fallback.ui_hints,
    realtime: rawConfig.realtime || rawConfig.widget?.realtime || fallback.realtime,
    visibility_rules: rawConfig.visibility_rules || fallback.visibility_rules,
    support_channels: rawConfig.support_channels || rawConfig.widget?.support_channels || fallback.support_channels,
    quick_menu: quickMenu,
  };
}


function SafeAnimatePresence({ children = null, ...rest }: React.PropsWithChildren<AnimatePresenceProps>) {
  return <AnimatePresence {...rest}>{children}</AnimatePresence>;
}

const ChatHeader = React.lazy(() => import("./ChatHeader"));
const ChatUserRegisterPanel = React.lazy(() => import("./ChatUserRegisterPanel"));
const ChatUserLoginPanel = React.lazy(() => import("./ChatUserLoginPanel"));
const ChatUserPanel = React.lazy(() => import("./ChatUserPanel"));
const EntityInfoPanel = React.lazy(() => import("./EntityInfoPanel"));
const ProactiveBubble = React.lazy(() => import("./ProactiveBubble"));
// Embedded (iframe) launcher: a 60px round avatar in an 88px frame, so its soft
// shadow is never clipped into a square. While the greeting shows, the frame
// widens so the bubble fits beside the avatar; then it shrinks back and stops
// covering the page.
const IFRAME_LAUNCHER_FRAME = 88;
const IFRAME_LAUNCHER_SIZE = 60;

// Shapes the host page clips the closed frame to (offsets from the frame's
// bottom-right corner, which is where the launcher is anchored). Whatever paints
// the frame backdrop (a forced dark mode, an extension), only the avatar and the
// greeting stay visible: never a box around them.
export type LauncherClipShape = { k: "rr" | "tri"; right: number; bottom: number; w: number; h: number; r?: number };

export function measureLauncherClipShapes(doc: Document = document): LauncherClipShape[] {
  const view = doc.defaultView;
  if (!view) return [];
  const width = doc.documentElement.clientWidth || view.innerWidth;
  const height = view.innerHeight;
  // Layout position (ignores the float and entrance transforms).
  const layoutRect = (el: HTMLElement) => {
    let x = 0;
    let y = 0;
    let node: HTMLElement | null = el;
    while (node) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  const round = (value: number) => Math.round(value * 10) / 10;
  const shapes: LauncherClipShape[] = [];
  const launcher = doc.querySelector<HTMLElement>(".chatboc-agent-launcher");
  if (launcher && launcher.offsetWidth > 0) {
    const r = layoutRect(launcher);
    // Room for the 3px float.
    shapes.push({ k: "rr", right: width - (r.x + r.w) - 1, bottom: height - (r.y + r.h) - 4, w: r.w + 2, h: r.h + 8, r: r.w / 2 + 1 });
  }
  const bubble = doc.querySelector<HTMLElement>('[data-chatboc-clip="bubble"]');
  if (bubble && bubble.offsetWidth > 0) {
    const r = layoutRect(bubble);
    shapes.push({ k: "rr", right: width - (r.x + r.w) - 1, bottom: height - (r.y + r.h) - 1, w: r.w + 2, h: r.h + 2, r: 9 });
    shapes.push({ k: "tri", right: width - (r.x + r.w) - 16, bottom: height - (r.y + r.h / 2) - 11, w: 18, h: 22 });
  }
  return shapes.map((shape) => ({
    ...shape,
    right: round(shape.right),
    bottom: round(shape.bottom),
    w: round(shape.w),
    h: round(shape.h),
    ...(shape.r !== undefined ? { r: round(shape.r) } : {}),
  }));
}
const IFRAME_GREETING_FRAME = { width: 420, height: 200 };
// A published institutional reader embedded in the page announces itself on
// <html> (InstitutionalAssistant sets the attribute and dispatches the event).
const EMBEDDED_INSTITUTIONAL_READER_EVENT = 'chatboc:embedded-institutional-reader';
const subscribeEmbeddedInstitutionalReader = (listener: () => void) => {
  window.addEventListener(EMBEDDED_INSTITUTIONAL_READER_EVENT, listener);
  return () => window.removeEventListener(EMBEDDED_INSTITUTIONAL_READER_EVENT, listener);
};
const readEmbeddedInstitutionalReader = () => document.documentElement.hasAttribute('data-embedded-institutional-reader');

function sanitizeTenantSlug(slug?: string | null) {
  try {
    if (!slug) return null;
    const trimmed = slug.trim();
    if (!trimmed) return null;

    const lowered = trimmed.toLowerCase();

    if (TENANT_PLACEHOLDER_SLUGS.has(lowered)) return null;
    if (
      lowered === "localhost" ||
      lowered === "::1" ||
      /^\d+$/.test(lowered) ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(lowered)
    ) {
      return null;
    }

    return trimmed;
  } catch (e) {
    console.warn("Error sanitizing tenant slug", e);
    return null;
  }
}

export type PublicDemoSurveyBootstrap = {
  key: string;
  sector: "gobierno" | "empresas" | "educacion";
  tenantSlug: string;
  rubro: string;
};

const PUBLIC_DEMO_SURVEY_PATH = /^\/e\/demo-(gobierno|empresas|educacion)(?:-|\/|$)/;

export const isPublicDemoSurveyPath = (pathname: string) =>
  PUBLIC_DEMO_SURVEY_PATH.test(String(pathname || "").toLowerCase());

export const resolvePublicDemoSurveyBootstrap = (
  pathname: string,
  search: string,
): PublicDemoSurveyBootstrap | null => {
  const match = String(pathname || "")
    .toLowerCase()
    .match(PUBLIC_DEMO_SURVEY_PATH);
  if (!match) return null;

  const params = new URLSearchParams(search || "");
  const explicitTenantValues = [
    ...params.getAll("tenant_slug"),
    ...params.getAll("tenant"),
  ];
  if (!explicitTenantValues.length) return null;

  const normalizedTenantValues = explicitTenantValues.map((value) =>
    normalizeRequestedDemoTenantSlug(value),
  );
  if (normalizedTenantValues.some((value) => !value)) return null;

  const uniqueTenantValues = new Set(normalizedTenantValues as string[]);
  if (uniqueTenantValues.size !== 1) return null;
  const normalizedTenant = normalizedTenantValues[0] as string;

  const sector = match[1] as PublicDemoSurveyBootstrap["sector"];
  return {
    key: `${sector}:${normalizedTenant}`,
    sector,
    tenantSlug: normalizedTenant,
    rubro: normalizedTenant,
  };
};

const readCaseInsensitiveHeaders = (
  headers: Record<string, unknown>,
  headerName: string,
) => {
  return Object.entries(headers)
    .filter(([key]) => key.toLowerCase() === headerName.toLowerCase())
    .map(([, value]) => readFirstString(value));
};

const collectPublicDemoBootstrapTenantScopes = (bootstrap: unknown) => {
  const values: unknown[] = [];
  const visit = (value: unknown, depth: number) => {
    if (depth > 8) return;
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, depth + 1));
      return;
    }
    if (!isPlainRecord(value)) return;
    for (const [key, nestedValue] of Object.entries(value)) {
      const normalizedKey = key.toLowerCase();
      if (
        normalizedKey === "tenant_slug" ||
        normalizedKey === "tenantslug" ||
        normalizedKey === "x-tenant-slug"
      ) {
        values.push(nestedValue);
      } else if (normalizedKey === "tenant") {
        if (typeof nestedValue === "string") {
          values.push(nestedValue);
        } else if (isPlainRecord(nestedValue)) {
          values.push(
            nestedValue.slug,
            nestedValue.tenant_slug,
            nestedValue.tenantSlug,
          );
        }
      }
      visit(nestedValue, depth + 1);
    }
  };
  visit(bootstrap, 0);
  return values.filter((value) => value !== undefined && value !== null);
};

const collectPublicDemoBootstrapSessionIds = (
  bootstrap: unknown,
  targetKey: "chat_session_id" | "demo_session_id",
) => {
  const values: string[] = [];
  const visit = (value: unknown, depth: number) => {
    if (depth > 8) return;
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, depth + 1));
      return;
    }
    if (!isPlainRecord(value)) return;
    for (const [key, nestedValue] of Object.entries(value)) {
      if (key.toLowerCase() === targetKey) {
        values.push(readFirstString(nestedValue));
      }
      visit(nestedValue, depth + 1);
    }
  };
  visit(bootstrap, 0);
  return values;
};

export const isPublicDemoChatBootstrapReady = ({
  activeTenantSlug,
  bootstrap,
  chatSessionId,
  demoSessionId,
  expectedTenantSlug,
}: {
  activeTenantSlug?: string | null;
  bootstrap?: unknown;
  chatSessionId?: string | null;
  demoSessionId?: string | null;
  expectedTenantSlug?: string | null;
}) => {
  const expected = normalizeRequestedDemoTenantSlug(expectedTenantSlug);
  const active = normalizeRequestedDemoTenantSlug(activeTenantSlug);
  if (!expected || active !== expected || !isPlainRecord(bootstrap)) return false;

  const headers = isPlainRecord(bootstrap.headers) ? bootstrap.headers : {};
  const headerTenantValues = readCaseInsensitiveHeaders(headers, "X-Tenant-Slug");
  if (
    !headerTenantValues.length ||
    headerTenantValues.some(
      (value) => normalizeRequestedDemoTenantSlug(value) !== expected,
    )
  ) {
    return false;
  }

  const optionalTenantScopes = collectPublicDemoBootstrapTenantScopes(bootstrap);
  if (
    optionalTenantScopes.some(
      (value) => normalizeRequestedDemoTenantSlug(String(value)) !== expected,
    )
  ) {
    return false;
  }

  const demoSessionHeaders = [
    ...readCaseInsensitiveHeaders(headers, "X-Demo-Session-Id"),
    ...readCaseInsensitiveHeaders(headers, "X-Demo-Session"),
  ];
  const chatSessionHeaders = readCaseInsensitiveHeaders(headers, "X-Chat-Session-Id");
  const demoSessionValues = [
    ...demoSessionHeaders,
    ...collectPublicDemoBootstrapSessionIds(bootstrap, "demo_session_id"),
    ...(demoSessionId ? [demoSessionId] : []),
  ];
  const chatSessionValues = [
    ...chatSessionHeaders,
    ...collectPublicDemoBootstrapSessionIds(bootstrap, "chat_session_id"),
    ...(chatSessionId ? [chatSessionId] : []),
  ];
  return Boolean(
    demoSessionHeaders.length &&
      chatSessionHeaders.length &&
      demoSessionValues.every(Boolean) &&
      chatSessionValues.every(Boolean) &&
      new Set(demoSessionValues).size === 1 &&
      new Set(chatSessionValues).size === 1,
  );
};

const readResponseTenantSlug = (value: unknown): string | null => {
  if (!isPlainRecord(value)) return null;
  const tenant = isPlainRecord(value.tenant) ? value.tenant : null;
  const session = isPlainRecord(value.session) ? value.session : null;
  return readFirstString(
    tenant?.slug,
    tenant?.tenant_slug,
    value.tenant_slug,
    session?.tenant_slug,
    session?.tenant,
  ) || null;
};

const responseMatchesTenant = (value: unknown, activeTenantSlug?: string | null) => {
  const responseTenant = normalizeWidgetTenantScopeSlug(readResponseTenantSlug(value));
  const activeTenant = normalizeWidgetTenantScopeSlug(activeTenantSlug);
  return !responseTenant || !activeTenant || responseTenant === activeTenant;
};

function readTenantFromScripts(): string | null {
  if (typeof document === "undefined") return null;

  try {
    const scripts = Array.from(document.querySelectorAll("script"));
    for (const script of scripts) {
      const dataset = (script as HTMLScriptElement).dataset;
      if (!dataset) continue;

      const slug =
        dataset.tenant?.trim() ||
        dataset.tenantSlug?.trim() ||
        dataset.tenant_slug?.trim() ||
        null;

      if (slug) return slug;
    }
  } catch (e) {
    console.warn("Error reading tenant from scripts", e);
  }

  return null;
}

function readTenantFromSubdomain(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return readTenantSlugFromHostname(window.location.hostname);
  } catch (e) {
    console.warn("Error reading tenant from subdomain", e);
    return null;
  }
}

function ChatWidgetInner({
  mode = "standalone",
  defaultOpen = false,
  initialView = 'chat',
  widgetId = "chatboc-widget-iframe",
  ownerToken: suppliedOwnerToken,
  initialRubro,
  openWidth = "420px",
  openHeight = "680px",
  closedWidth = "64px",
  closedHeight = "64px",
  tipoChat,
  initialPosition = { bottom: 24, right: 24 },
  ctaMessage,
  customLauncherLogoUrl,
  logoAnimation,
  headerLogoUrl,
  welcomeTitle,
  welcomeSubtitle,
  tenantSlug: explicitTenantSlug,
  primaryColor,
  accentColor,
  userMsgColor,
  chatBackground,
  borderRadius,
  fontFamily,
}: ChatWidgetProps) {
  const location = useLocation();
  const { tenant, currentSlug, hostBinding } = useTenant();
  // A bound domain starts from its canonical public profile, not an ambient owner token.
  const ownerToken = hostBinding ? undefined : suppliedOwnerToken;
  const CHATBOC_WIDGET_STATIC = CHATBOC_AGENT_LAUNCHER_STATIC;
  const CHATBOC_WIDGET_PNG_FALLBACK = CHATBOC_AGENT_MARK;
  const CHATBOC_WIDGET_FALLBACK = CHATBOC_AGENT_AVATAR;
  const DEFAULT_WIDGET_UX = {
    preset: 'premium' as string,
    motionLevel: 'balanced' as string,
    // Solid by default: a translucent panel over someone else's page is hard to read.
    glassmorphism: false,
    logoRing: true,
    gradientStart: '#0f172a',
    gradientEnd: '#007aff',
    typingAnimation: 'wave-dots',
    bubbleAnimation: 'soft-rise',
    launcherAnimation: 'none',
    messageEnterAnimation: 'fade-up',
    logoBadgeStyle: 'ring',
    cursorTrail: false,
    ambientParticles: false,
  };

  const normalizeUxBool = (value: unknown, fallback: boolean) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true') return true;
      if (normalized === 'false') return false;
    }
    return fallback;
  };

  const normalizeUxString = (value: unknown, fallback: string) => {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : fallback;
  };

  const resolveWidgetUxConfig = (publicConfig: any, fallbackTipoChat: 'municipio' | 'pyme') => {
    const attrs = publicConfig?.widget?.attributes || {};
    const ux = publicConfig?.builder_config?.ux || {};
    const defaultPreset = fallbackTipoChat === 'municipio' ? 'civic-premium' : 'commerce-neon';

    return {
      preset: normalizeUxString(attrs['data-widget-preset'] ?? ux.preset, defaultPreset),
      motionLevel: normalizeUxString(attrs['data-motion-level'] ?? ux.motion_level, DEFAULT_WIDGET_UX.motionLevel),
      glassmorphism: normalizeUxBool(attrs['data-glassmorphism'] ?? ux.glassmorphism, DEFAULT_WIDGET_UX.glassmorphism),
      logoRing: normalizeUxBool(attrs['data-logo-ring'] ?? ux.logo_ring, DEFAULT_WIDGET_UX.logoRing),
      gradientStart: normalizeUxString(attrs['data-gradient-start'] ?? ux.gradient_start, DEFAULT_WIDGET_UX.gradientStart),
      gradientEnd: normalizeUxString(attrs['data-gradient-end'] ?? ux.gradient_end, DEFAULT_WIDGET_UX.gradientEnd),
      typingAnimation: normalizeUxString(attrs['data-typing-animation'] ?? ux.typing_animation, DEFAULT_WIDGET_UX.typingAnimation),
      bubbleAnimation: normalizeUxString(attrs['data-bubble-animation'] ?? ux.bubble_animation, DEFAULT_WIDGET_UX.bubbleAnimation),
      launcherAnimation: DEFAULT_WIDGET_UX.launcherAnimation,
      messageEnterAnimation: normalizeUxString(attrs['data-message-enter-animation'] ?? ux.message_enter_animation, DEFAULT_WIDGET_UX.messageEnterAnimation),
      logoBadgeStyle: normalizeUxString(attrs['data-logo-badge-style'] ?? ux.logo_badge_style, DEFAULT_WIDGET_UX.logoBadgeStyle),
      cursorTrail: normalizeUxBool(attrs['data-cursor-trail'] ?? ux.cursor_trail, DEFAULT_WIDGET_UX.cursorTrail),
      ambientParticles: normalizeUxBool(attrs['data-ambient-particles'] ?? ux.ambient_particles, DEFAULT_WIDGET_UX.ambientParticles),
    };
  };

  const isDarkMode = useDarkMode();
  const [a11yPrefs, setA11yPrefs] = useState<Prefs>(readAccessibilityPrefs);
  const widgetContainerRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(() => {
    if (mode !== 'standalone' && typeof defaultOpen === 'string') {
      return defaultOpen === 'true';
    }
    return !!defaultOpen;
  });
  const [muted, setMuted] = useState(() => {
    if (typeof window === 'undefined') return false;
    return safeLocalStorage.getItem('chatboc_muted') === '1';
  });
  const [view, setView] = useState<'chat' | 'register' | 'login' | 'user' | 'info'>(initialView);
  const { user } = useUser();
  const isBackofficeUser = isBackofficeRole(user?.rol);
  const [contextOverride, setContextOverride] = useState<any>(null);
  const [resolvedTipoChat, setResolvedTipoChat] = useState<'pyme' | 'municipio'>(() => {
    return tipoChat || getCurrentTipoChat();
  });
  const [entityInfo, setEntityInfo] = useState<any | null>(null);
  const [isProfileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [platformSelectionLoadingId, setPlatformSelectionLoadingId] = useState<string | null>(null);
  const [platformSelectionError, setPlatformSelectionError] = useState<string | null>(null);
  const [activeDemoTenantSlug, setActiveDemoTenantSlug] = useState<string | null>(null);
  const autoDemoBootstrapAttemptRef = useRef<string | null>(null);
  const publicDemoScopeKeyRef = useRef<string | null>(null);
  const publicDemoManagedSessionRef = useRef(false);
  const publicDemoRouteCleanupRef = useRef(false);
  const [publicDemoBootstrapRetryNonce, setPublicDemoBootstrapRetryNonce] = useState(0);
  const [chatPanelResetKey, setChatPanelResetKey] = useState(0);
  // What the platform widget showed before a demonstration was chosen, so the visitor
  // can go back and try another category without reloading the page.
  const platformStartRef = useRef<{ info: any; tipo: any } | null>(null);
  const [requireCatalogAuth, setRequireCatalogAuth] = useState(false);
  const [catalogInfo, setCatalogInfo] = useState<any | null>(null);
  const [widgetCommerceSession, setWidgetCommerceSession] = useState<WidgetCommerceSession | null>(null);
  const [widgetCommerceHistory, setWidgetCommerceHistory] = useState<WidgetCommerceHistory | null>(null);
  const [widgetCommerceCart, setWidgetCommerceCart] = useState<WidgetCommerceCartSnapshot | null>(null);

  const [duplicateInstance, setDuplicateInstance] = useState(false);
  const isEmbedded = mode !== "standalone";
  const isPublicPlatformSurface = useMemo(() => {
    if (typeof window === "undefined" || isEmbedded || hostBinding) return false;
    return isPublicPlatformSurfacePath(window.location.pathname);
  }, [isEmbedded, hostBinding]);

  const resolvedOwnerToken = useMemo(() => {
    const isDemoSessionContext =
      Boolean(activeDemoTenantSlug) ||
      entityInfo?.onboarding?.mode === "demo_session" ||
      entityInfo?.widget_onboarding?.status === "ready";
    if (isDemoSessionContext && !ownerToken) return null;
    if (isDemoSessionContext && isPublicPlatformSurface) return null;
    if (ownerToken) return ownerToken;
    return (
      entityInfo?.owner_token ||
      entityInfo?.entity_token ||
      entityInfo?.widget_token ||
      entityInfo?.token ||
      null
    );
  }, [activeDemoTenantSlug, entityInfo, isPublicPlatformSurface, ownerToken]);
  const openPanelRef = useRef<HTMLDivElement>(null);
  const launcherButtonRef = useRef<HTMLButtonElement>(null);
  const lastFocusedElementRef = useRef<HTMLElement | null>(null);
  const restoreFocusPendingRef = useRef(false);
  const wasOpenRef = useRef(isOpen);
  const registerLauncherButton = useCallback((button: HTMLButtonElement | null) => {
    launcherButtonRef.current = button;
    if (
      button &&
      restoreFocusPendingRef.current &&
      restoreDialogFocus(lastFocusedElementRef.current, button)
    ) {
      restoreFocusPendingRef.current = false;
    }
  }, []);

  const [isMobileView, setIsMobileView] = useState(
    typeof window !== "undefined" && window.innerWidth < 640
  );
  const reduceMotion = useEffectiveReducedMotion(a11yPrefs.reducedMotion);
  const [launcherImageSrc, setLauncherImageSrc] = useState(CHATBOC_WIDGET_STATIC);
  const [hideClosedLauncherForHeroPreview, setHideClosedLauncherForHeroPreview] = useState(false);

  const storedTenantSlug = useMemo(() => {
    const candidate = sanitizeTenantSlug(safeLocalStorage.getItem("tenantSlug"));
    if (
      typeof window !== 'undefined' &&
      isTenantSlugDeploymentHostnameMirror(candidate, window.location.hostname)
    ) {
      return null;
    }
    return candidate;
  }, []);

  const catalogMetadata = useMemo(() => {
    if (!catalogInfo) return null;
    return (
      catalogInfo?.metadata ?? {
        title: catalogInfo?.title,
        description: catalogInfo?.description,
        banner_url: catalogInfo?.banner_url,
        enabled: catalogInfo?.enabled,
        is_public: catalogInfo?.is_public,
        share_on_intent: catalogInfo?.share_on_intent,
        prefer_pdf_on_whatsapp: catalogInfo?.prefer_pdf_on_whatsapp,
        default_message: catalogInfo?.default_message,
      }
    );
  }, [catalogInfo]);

  const catalogLinks = useMemo(() => {
    if (!catalogInfo) return null;
    return (
      catalogInfo?.links ?? {
        view_url: catalogInfo?.view_url,
        download_url: catalogInfo?.download_url,
        download_url_json: catalogInfo?.download_url_json,
        view_label: catalogInfo?.view_label,
        download_label: catalogInfo?.download_label,
        cta_label: catalogInfo?.cta_label,
      }
    );
  }, [catalogInfo]);

  const catalogCard = useMemo(
    () => ({
      bannerUrl: catalogMetadata?.banner_url ?? null,
      viewUrl: catalogLinks?.view_url ?? null,
      downloadUrl: catalogLinks?.download_url ?? null,
      viewLabel: catalogLinks?.view_label ?? null,
      downloadLabel: catalogLinks?.download_label ?? null,
    }),
    [catalogLinks, catalogMetadata],
  );

  const catalogCtaLabel = catalogLinks?.cta_label ?? catalogLinks?.view_label;
  const supportChannels = useMemo(
    () => entityInfo?.widget?.support_channels || entityInfo?.support_channels || null,
    [entityInfo],
  );
  const realtimeVoice = useMemo(
    () =>
      entityInfo?.realtime_voice ||
      entityInfo?.widget?.realtime_voice ||
      supportChannels?.voice_call?.capabilities ||
      null,
    [entityInfo, supportChannels?.voice_call?.capabilities],
  );
  const realtimeConfig = useMemo(() => {
    const attrs = entityInfo?.widget?.attributes || {};
    const realtimeMeta =
      entityInfo?.builder_config?.enterprise_iteration?.realtime || {};
    const publicRealtime = entityInfo?.realtime || entityInfo?.widget?.realtime || {};
    const avatarMeta = entityInfo?.avatar || entityInfo?.widget?.avatar || publicRealtime?.avatar || {};
    const voiceHandoff = realtimeMeta?.voice_handoff || {};
    const toBool = (value: unknown, fallback = false) => {
      if (typeof value === 'boolean') return value;
      if (typeof value === 'number') return value === 1;
      if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (['true', '1', 'yes', 'si', 'on', 'enabled'].includes(normalized)) return true;
        if (['false', '0', 'no', 'off', 'disabled'].includes(normalized)) return false;
      }
      return fallback;
    };
    const toText = (value: unknown, fallback = '') => (typeof value === 'string' && value.trim() ? value.trim() : fallback);
    const toList = (value: unknown): string[] => {
      if (!Array.isArray(value)) return [];
      return value
        .map((item) => (typeof item === 'string' && item.trim() ? item.trim() : null))
        .filter((item): item is string => Boolean(item));
    };

    return {
      model: toText(
        attrs['data-realtime-model'],
        toText(
          realtimeVoice?.recommended_model,
          toText(realtimeMeta?.model, supportChannels?.voice_call?.model || supportChannels?.video_call?.model || ''),
        ),
      ),
      fallbackModel: toText(
        attrs['data-realtime-fallback-model'],
        toText(realtimeVoice?.fallback_model, toText(realtimeMeta?.fallback_model, supportChannels?.voice_call?.fallback_model || '')),
      ),
      voice: toText(
        attrs['data-realtime-voice'],
        toText(realtimeVoice?.voice, toText(realtimeMeta?.voice, supportChannels?.voice_call?.voice || '')),
      ),
      transport: toText(
        attrs['data-realtime-transport'],
        toText(realtimeMeta?.transport, toText(realtimeVoice?.transports?.browser, 'webrtc')),
      ),
      profile: toText(
        attrs['data-realtime-profile'],
        toText(realtimeMeta?.profile, toText(supportChannels?.voice_call?.profile, 'realtime_voice_native')),
      ),
      voiceEnabled: toBool(attrs['data-realtime-voice-enabled'], Boolean(supportChannels?.voice_call?.enabled)),
      videoEnabled: toBool(attrs['data-realtime-video-enabled'], Boolean(supportChannels?.video_call?.enabled)),
      liveVideoAnalysis: toBool(
        attrs['data-realtime-live-video-analysis'],
        Boolean(
          realtimeVoice?.features?.live_video_analysis ||
            realtimeVoice?.features?.video_analysis_ready ||
            realtimeVoice?.features?.multimodal_capture ||
            supportChannels?.video_call?.features?.live_video_analysis ||
            supportChannels?.video_call?.features?.video_analysis_ready ||
            supportChannels?.video_call?.features?.analysis_ready ||
            supportChannels?.video_call?.features?.multimodal_capture ||
            supportChannels?.video_call?.features?.visual_capture,
        ),
      ),
      avatarEnabled: toBool(attrs['data-avatar-enabled'], toBool(avatarMeta?.enabled, false)),
      avatarContractVersion: toText(attrs['data-avatar-contract-version'], toText(avatarMeta?.contract_version, '')),
      avatarType: toText(attrs['data-avatar-type'], toText(avatarMeta?.type, 'robot')),
      avatarPersona: toText(attrs['data-avatar-persona'], toText(avatarMeta?.persona, '')),
      avatarDisplayName: toText(attrs['data-avatar-display-name'], toText(avatarMeta?.display_name, '')),
      avatarStateSource: toText(attrs['data-avatar-state-source'], toText(avatarMeta?.state_source, '')),
      voiceLabel: toText(attrs['data-realtime-voice-label'], toText(supportChannels?.voice_call?.label, '')),
      videoLabel: toText(attrs['data-realtime-video-label'], toText(supportChannels?.video_call?.label, '')),
      socketEnabled: toBool(
        publicRealtime?.socket_enabled ?? supportChannels?.live_chat?.socket_enabled,
        false,
      ),
      socketUrl: toText(
        publicRealtime?.socket_url,
        toText(supportChannels?.live_chat?.socket_url, ''),
      ) || null,
      fallbackMode: toText(
        publicRealtime?.fallback_mode,
        toText(supportChannels?.live_chat?.fallback_mode, ''),
      ) || null,
      voiceHandoff: {
        enabled: toBool(voiceHandoff?.enabled, false),
        supportsWhatsAppFollowup: toBool(
          voiceHandoff?.supports_whatsapp_followup ?? voiceHandoff?.supportsWhatsAppFollowup,
          false,
        ),
        supportsConfirmationCards: toBool(
          voiceHandoff?.supports_confirmation_cards ?? voiceHandoff?.supportsConfirmationCards,
          false,
        ),
        preferredChannels: toList(
          voiceHandoff?.preferred_channels ?? voiceHandoff?.preferredChannels,
        ),
      },
    };
  }, [
    entityInfo?.builder_config?.enterprise_iteration?.realtime,
    entityInfo?.realtime,
    entityInfo?.avatar,
    entityInfo?.widget?.avatar,
    entityInfo?.widget?.attributes,
    entityInfo?.widget?.realtime,
    supportChannels?.live_chat?.fallback_mode,
    supportChannels?.live_chat?.socket_enabled,
    supportChannels?.live_chat?.socket_url,
    realtimeVoice,
    supportChannels?.video_call?.enabled,
    supportChannels?.video_call?.features,
    supportChannels?.video_call?.label,
    supportChannels?.video_call?.model,
    supportChannels?.voice_call?.enabled,
    supportChannels?.voice_call?.fallback_model,
    supportChannels?.voice_call?.label,
    supportChannels?.voice_call?.model,
    supportChannels?.voice_call?.profile,
    supportChannels?.voice_call?.voice,
  ]);
  const showCatalogCta =
    !!catalogCtaLabel &&
    !!catalogLinks?.view_url &&
    catalogMetadata?.enabled !== false &&
    catalogMetadata?.is_public !== false;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const globalAny = window as any;
    if (typeof globalAny._t !== "function") {
      globalAny._t = (value: any) => value;
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (mode === "preview") return;

    if ((window as any).__chatbocWidgetMounted) {
      setDuplicateInstance(true);
      return;
    }

    (window as any).__chatbocWidgetMounted = true;

    return () => {
      delete (window as any).__chatbocWidgetMounted;
    };
  }, [mode]);

  const derivedEntityTitle =
    (typeof entityInfo?.nombre_empresa === "string" && entityInfo.nombre_empresa.trim()) ||
    (typeof entityInfo?.nombre === "string" && entityInfo.nombre.trim()) ||
    (typeof entityInfo?.nombre_publico === "string" && entityInfo.nombre_publico.trim()) ||
    (typeof entityInfo?.nombre_fantasia === "string" && entityInfo.nombre_fantasia.trim()) ||
    (typeof entityInfo?.nombreFantasia === "string" && entityInfo.nombreFantasia.trim()) ||
    (typeof entityInfo?.nombre_asistente === "string" && entityInfo.nombre_asistente.trim()) ||
    (typeof entityInfo?.nombreAsistente === "string" && entityInfo.nombreAsistente.trim()) ||
    (typeof entityInfo?.bot_nombre === "string" && entityInfo.bot_nombre.trim()) ||
    (typeof entityInfo?.botNombre === "string" && entityInfo.botNombre.trim()) ||
    (typeof entityInfo?.display_name === "string" && entityInfo.display_name.trim()) ||
    (typeof entityInfo?.municipio_nombre === "string" && entityInfo.municipio_nombre.trim()) ||
    (typeof entityInfo?.municipio === "string" && entityInfo.municipio.trim()) ||
    "";

  const derivedEntitySubtitle =
    (typeof entityInfo?.rubro === "string" && entityInfo.rubro.trim()) ||
    (typeof entityInfo?.descripcion === "string" && entityInfo.descripcion.trim()) ||
    (typeof entityInfo?.descripcion_corta === "string" && entityInfo.descripcion_corta.trim()) ||
    (typeof entityInfo?.tagline === "string" && entityInfo.tagline.trim()) ||
    (typeof entityInfo?.eslogan === "string" && entityInfo.eslogan.trim()) ||
    (typeof entityInfo?.slogan === "string" && entityInfo.slogan.trim()) ||
    "";

  // The public appearance contract stores the assistant name below the greeting.
  const hasPublicAppearance = entityInfo?.contract_version === 'public.widget_config.v1';
  const publicHeaderTitle = hasPublicAppearance && typeof entityInfo?.welcome_subtitle === 'string'
    ? entityInfo.welcome_subtitle.trim()
    : '';
  const publicHeaderSubtitle = hasPublicAppearance && typeof entityInfo?.welcome_title === 'string'
    ? entityInfo.welcome_title.trim()
    : '';
  const isScopedOrganizationStandalone = !isEmbedded && !isPublicPlatformSurface;
  const scopedFallbackTitle = welcomeTitle && !isPlatformDefaultCopy(welcomeTitle) ? welcomeTitle.trim() : '';
  const scopedFallbackSubtitle = welcomeSubtitle && !isPlatformDefaultCopy(welcomeSubtitle) ? welcomeSubtitle.trim() : '';
  // In standalone mode the welcome props are the platform's own texts. On an
  // organization's surface they never leak while loading or replace its
  // published identity; the header stays neutral until the organization responds.
  const headerTitle = isEmbedded
    ? (welcomeTitle || publicHeaderTitle || derivedEntityTitle)
    : isScopedOrganizationStandalone
      ? hasPublicAppearance
        ? (publicHeaderTitle || derivedEntityTitle)
        : (publicHeaderTitle || derivedEntityTitle || scopedFallbackTitle)
      : welcomeTitle;
  const headerSubtitle = isEmbedded
    ? (welcomeSubtitle || publicHeaderSubtitle || derivedEntitySubtitle)
    : isScopedOrganizationStandalone
      ? hasPublicAppearance
        ? (publicHeaderSubtitle || derivedEntitySubtitle)
        : (publicHeaderSubtitle || derivedEntitySubtitle || scopedFallbackSubtitle)
      : welcomeSubtitle;
  const isHeaderIdentityLoading =
    isScopedOrganizationStandalone &&
    isProfileLoading &&
    !hasPublicAppearance &&
    !(typeof headerTitle === 'string' && headerTitle.trim());

  // Mientras carga, el widget de una organización no anuncia la marca de la
  // plataforma: nombra al asistente del tenant si ya se conoce y, si no, a
  // ninguno.
  const loadingAssistantLabel =
    typeof headerTitle === 'string' && headerTitle.trim()
      ? `Cargando el asistente de ${headerTitle.trim()}`
      : 'Cargando el asistente';

  const tenantSlugFromEntity = useMemo(() => {
    if (entityInfo?.onboarding?.mode === "demo_session") return null;

    const candidates = [
      entityInfo?.slug,
      entityInfo?.slug_publico,
      entityInfo?.slugPublico,
      entityInfo?.tenant_slug,
      entityInfo?.tenantSlug,
      entityInfo?.tenant,
      entityInfo?.endpoint,
      entityInfo?.municipio_slug,
      entityInfo?.municipioSlug,
      entityInfo?.public_slug,
      entityInfo?.publicSlug,
      entityInfo?.empresa_slug,
      entityInfo?.empresaSlug,
    ];

    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }

    return null;
  }, [entityInfo]);

  const tenantSlugFromLocation = useMemo(() => {
    if (typeof window === 'undefined') return null;

    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = params.get('tenant_slug') || params.get('tenant');
      const sanitizedFromQuery = sanitizeTenantSlug(fromQuery);
      if (sanitizedFromQuery) {
        return sanitizedFromQuery;
      }

      const segments = window.location.pathname.split('/').filter(Boolean);
      if (segments[0] && TENANT_ROUTE_PREFIXES.includes(segments[0] as (typeof TENANT_ROUTE_PREFIXES)[number]) && segments[1]) {
        return sanitizeTenantSlug(decodeURIComponent(segments[1]));
      }

      if (segments[0]) {
        const maybeSlug = decodeURIComponent(segments[0]);
        return sanitizeTenantSlug(maybeSlug);
      }
    } catch (error) {
      console.warn('No se pudo resolver tenant_slug desde la URL', error);
    }

    return null;
  }, []);

  const tenantSlugFromScripts = useMemo(() => sanitizeTenantSlug(readTenantFromScripts()), []);
  const tenantSlugFromSubdomain = useMemo(() => sanitizeTenantSlug(readTenantFromSubdomain()), []);

  const tenantSlugFromGlobalConfig = useMemo(() => {
    if (typeof window === "undefined") return null;
    const cfg = (window as any).CHATBOC_CONFIG || {};
    return sanitizeTenantSlug(cfg.tenant || cfg.tenantSlug || cfg.tenant_slug);
  }, []);

  const explicitResolvedTenantSlug = useMemo(() => {
    if (hostBinding) return hostBinding.tenant.slug;
    const candidates = [
      contextOverride?.tenantSlug,
      explicitTenantSlug,
      tenantSlugFromEntity,
      tenantSlugFromLocation,
      tenantSlugFromScripts,
      tenantSlugFromSubdomain,
      tenantSlugFromGlobalConfig,
    ];

    for (const candidate of candidates) {
      const sanitized = sanitizeTenantSlug(candidate);
      if (sanitized) return sanitized;
    }

    return null;
  }, [
    hostBinding,
    contextOverride,
    explicitTenantSlug,
    tenantSlugFromEntity,
    tenantSlugFromLocation,
    tenantSlugFromScripts,
    tenantSlugFromSubdomain,
    tenantSlugFromGlobalConfig,
  ]);

  const accountTenantSlug = useMemo(() => {
    const candidates = [currentSlug, tenant?.slug];

    for (const candidate of candidates) {
      const sanitized = sanitizeTenantSlug(candidate);
      if (sanitized) return sanitized;
    }

    return null;
  }, [currentSlug, tenant?.slug]);

  const embeddedTenantSlug = useMemo(() => {
    if (explicitResolvedTenantSlug) return explicitResolvedTenantSlug;
    if (isPublicPlatformSurface) return null;
    return accountTenantSlug;
  }, [accountTenantSlug, explicitResolvedTenantSlug, isPublicPlatformSurface]);

  const resolvedTenantSlug = useMemo(() => {
    if (isEmbedded) {
      return embeddedTenantSlug;
    }

    if (embeddedTenantSlug) return embeddedTenantSlug;
    if (isPublicPlatformSurface) return null;
    return storedTenantSlug;
  }, [embeddedTenantSlug, isEmbedded, isPublicPlatformSurface, storedTenantSlug]);
  const chatTenantSlug = activeDemoTenantSlug || resolvedTenantSlug;
  const chatBootstrap = entityInfo?.chat_bootstrap ?? entityInfo?.workspace?.chat_bootstrap ?? null;
  const publicDemoSurveyBootstrap = useMemo(
    () => resolvePublicDemoSurveyBootstrap(location.pathname, location.search),
    [location.pathname, location.search],
  );
  const isPublicDemoSurveyRoute = isPublicDemoSurveyPath(location.pathname);
  publicDemoScopeKeyRef.current = publicDemoSurveyBootstrap?.key ?? null;
  const publicDemoScopeReady = Boolean(
    publicDemoSurveyBootstrap &&
      isPublicDemoChatBootstrapReady({
        activeTenantSlug: activeDemoTenantSlug,
        bootstrap: chatBootstrap,
        expectedTenantSlug: publicDemoSurveyBootstrap.tenantSlug,
      }),
  );
  const isRetiringPublicDemoSession =
    !isPublicDemoSurveyRoute && publicDemoManagedSessionRef.current;
  useEffect(() => {
    if (!isPublicDemoSurveyRoute) {
      if (!publicDemoRouteCleanupRef.current) return;
      publicDemoRouteCleanupRef.current = false;
      setEntityInfo(null);
      setActiveDemoTenantSlug(null);
      setSelectedRubro(null);
      setChatPanelResetKey((current) => current + 1);
      return;
    }

    publicDemoRouteCleanupRef.current = false;
    clearDemoRuntimeStorage();
    setEntityInfo(null);
    setActiveDemoTenantSlug(null);
    return () => {
      publicDemoRouteCleanupRef.current = true;
      autoDemoBootstrapAttemptRef.current = null;
      clearDemoRuntimeStorage();
      if (publicDemoManagedSessionRef.current) {
        resetChatSessionId();
        publicDemoManagedSessionRef.current = false;
      }
    };
  }, [isPublicDemoSurveyRoute, publicDemoSurveyBootstrap?.key]);
  const effectiveUiHints: ChatWidgetUiHints | null = useMemo(() => {
    const base = (entityInfo?.ui_hints ?? widgetCommerceSession?.ui_hints ?? null) as ChatWidgetUiHints | null;
    const accessibility =
      entityInfo?.ui_hints?.accessibility ??
      widgetCommerceSession?.ui_hints?.accessibility ??
      widgetCommerceSession?.accessibility ??
      null;

    if (!base && !accessibility) return null;
    return {
      ...(base ?? {}),
      ...(accessibility ? { accessibility } : {}),
    };
  }, [entityInfo?.ui_hints, widgetCommerceSession?.accessibility, widgetCommerceSession?.ui_hints]);
  const demoSessionId = readFirstString(
    entityInfo?.demo_session_id,
    entityInfo?.session_id,
    entityInfo?.workspace?.demo_session_id,
    chatBootstrap?.payload?.demo_session_id,
    chatBootstrap?.query?.demo_session_id,
    widgetCommerceSession?.session?.demo_session_id,
  );
  const commerceTenantSlug = readFirstString(
    widgetCommerceSession?.tenant?.slug,
    widgetCommerceSession?.tenant?.tenant_slug,
    chatTenantSlug,
  );

  useEffect(() => {
    if (hostBinding) return;
    if (entityInfo?.onboarding?.mode === "demo_session") return;

    const sanitized = sanitizeTenantSlug(resolvedTenantSlug);
    if (sanitized) {
      safeLocalStorage.setItem("tenantSlug", sanitized);
      return;
    }

    if (isEmbedded || isPublicPlatformSurface) {
      safeLocalStorage.removeItem("tenantSlug");
    }
  }, [entityInfo?.onboarding?.mode, isEmbedded, isPublicPlatformSurface, resolvedTenantSlug, hostBinding]);

  useEffect(() => {
    if (!isEmbedded) return;

    const embeddedSourceSlug = sanitizeTenantSlug(explicitTenantSlug) || embeddedTenantSlug;
    setContextOverride((prev: any) => {
      if (!prev?.tenantSlug) return prev;
      if (!embeddedSourceSlug) {
        const { tenantSlug: _tenantSlug, ...rest } = prev;
        return Object.keys(rest).length ? rest : null;
      }
      const sanitizedPrev = sanitizeTenantSlug(prev.tenantSlug);
      return sanitizedPrev === embeddedSourceSlug ? prev : { ...prev, tenantSlug: embeddedSourceSlug };
    });
  }, [embeddedTenantSlug, explicitTenantSlug, isEmbedded]);

  useEffect(() => {
    const checkMobile = () => {
      if (typeof window !== "undefined") {
        setIsMobileView(window.innerWidth < 640);
      }
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    const toggleHeroPreviewVisibilityClass = (visible: boolean) => {
      document.documentElement.classList.toggle("chatboc-hero-preview-visible", visible);
    };

    if (
      typeof window === "undefined" ||
      mode !== "standalone" ||
      !isMobileView ||
      isOpen
    ) {
      setHideClosedLauncherForHeroPreview(false);
      if (typeof document !== "undefined") {
        toggleHeroPreviewVisibilityClass(false);
      }
      return;
    }

    let animationFrame = 0;
    const timers: number[] = [];
    let mutationObserver: MutationObserver | null = null;

    const checkHeroPreview = () => {
      const heroPreview = document.querySelector(".chatboc-hero-preview");
      if (!heroPreview) {
        setHideClosedLauncherForHeroPreview(false);
        toggleHeroPreviewVisibilityClass(false);
        return;
      }

      const rect = heroPreview.getBoundingClientRect();
      const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
      const visibleRatio = visibleHeight / Math.max(rect.height, 1);
      const launcherOverlapZoneTop = window.innerHeight - 120;
      const overlapsLauncherZone = rect.top < window.innerHeight && rect.bottom > launcherOverlapZoneTop;
      const shouldHideLauncher = visibleRatio > 0.08 || overlapsLauncherZone;
      setHideClosedLauncherForHeroPreview(shouldHideLauncher);
      toggleHeroPreviewVisibilityClass(shouldHideLauncher);
    };

    const scheduleCheck = () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(checkHeroPreview);
    };

    checkHeroPreview();
    timers.push(window.setTimeout(checkHeroPreview, 250));
    timers.push(window.setTimeout(checkHeroPreview, 850));
    timers.push(window.setTimeout(checkHeroPreview, 1600));
    timers.push(window.setTimeout(checkHeroPreview, 2600));
    timers.push(window.setTimeout(checkHeroPreview, 4200));
    window.addEventListener("scroll", scheduleCheck, { passive: true });
    window.addEventListener("resize", scheduleCheck);
    window.addEventListener("load", scheduleCheck);

    if ("MutationObserver" in window && document.body) {
      mutationObserver = new MutationObserver(scheduleCheck);
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("scroll", scheduleCheck);
      window.removeEventListener("resize", scheduleCheck);
      window.removeEventListener("load", scheduleCheck);
      mutationObserver?.disconnect();
      toggleHeroPreviewVisibilityClass(false);
    };
  }, [isMobileView, isOpen, mode]);

  useEffect(() => {
    getOrCreateAnonId();
  }, []);

  useEffect(() => {
    const fromEntity =
      (entityInfo as any)?.require_login_for_catalog ??
      (entityInfo as any)?.requireLoginForCatalog ??
      (entityInfo as any)?.catalog_requires_login;

    if (typeof fromEntity === "boolean") {
      setRequireCatalogAuth(fromEntity);
      return;
    }

    if (typeof fromEntity === "string") {
      setRequireCatalogAuth(fromEntity === "true" || fromEntity === "1");
    }
  }, [entityInfo]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("requireLoginForCatalog") || params.get("catalogRequiresLogin");
    if (fromQuery) {
      setRequireCatalogAuth(fromQuery === "true" || fromQuery === "1");
      return;
    }

    const scripts = Array.from(document.querySelectorAll<HTMLScriptElement>("script[data-owner-token], script[data-tenant], script[data-tenant-slug], script[data-tenant_slug]"));

    for (const script of scripts) {
      const { dataset } = script;
      const matchesOwner = ownerToken && dataset.ownerToken === ownerToken;
      if (!matchesOwner && ownerToken) {
        continue;
      }

      const requireLogin = dataset.requireLoginForCatalog || dataset.requireLoginForMarket || dataset.catalogRequiresLogin;
      if (requireLogin) {
        setRequireCatalogAuth(requireLogin === "true" || requireLogin === "1");
        return;
      }
    }
  }, [ownerToken]);

  const [authTokenState, setAuthTokenState] = useState<string | null>(() =>
    safeLocalStorage.getItem("authToken") || safeLocalStorage.getItem("chatAuthToken"),
  );

  useEffect(() => {
    setAuthTokenState(
      safeLocalStorage.getItem("authToken") || safeLocalStorage.getItem("chatAuthToken"),
    );
  }, [user]);

  const [widgetUx, setWidgetUx] = useState(DEFAULT_WIDGET_UX);
  const [cursorTrailPoint, setCursorTrailPoint] = useState<{ x: number; y: number } | null>(null);
  const applyWidgetFallbackProfile = useCallback(() => {
    const inferredTipo = tipoChat === 'municipio' ? 'municipio' : 'pyme';
    const fallbackTitle = isScopedOrganizationStandalone
      ? scopedFallbackTitle
      : (welcomeTitle || (inferredTipo === 'municipio' ? 'Asistente ciudadano' : 'Asistente virtual'));
    const fallbackSubtitle = isScopedOrganizationStandalone
      ? (scopedFallbackSubtitle || 'Atención disponible en modo básico.')
      : (welcomeSubtitle || 'Atención con IA disponible en modo básico.');
    setEntityInfo({
      nombre_empresa: fallbackTitle,
      descripcion: fallbackSubtitle,
      slug: resolvedTenantSlug || 'chatboc-platform',
      tipo_chat: inferredTipo,
      quick_menu: [],
      degraded_mode: true,
    });
    setWidgetUx(DEFAULT_WIDGET_UX);
    setResolvedTipoChat(inferredTipo);
    setProfileError(null);
  }, [isScopedOrganizationStandalone, resolvedTenantSlug, scopedFallbackSubtitle, scopedFallbackTitle, tipoChat, welcomeSubtitle, welcomeTitle]);

  // Apply Theme Config
  useEffect(() => {
    // Priority:
    // 1. Backend provided theme config (entityInfo.theme_config) - Apply BASE theme (bg, text)
    // 2. URL/Prop provided colors (primaryColor, accentColor) - OVERRIDE primary/secondary

    // Avoid polluting global styles if on main landing page and running as a widget
    // We only apply this if we are in iframe/embed mode OR if we are on a specific tenant page
    // If we are on the root landing page, we should preserve the landing page's branding
    if (typeof window !== 'undefined' && window.location.pathname === '/' && (mode === 'standalone' || mode === 'script')) {
        return;
    }

    const root = document.documentElement;
    // Strictly scope to container unless we are in full-page iframe mode.
    // This prevents the widget from polluting the host page's global styles (like dark mode background).
    const target = mode === 'iframe' ? root : widgetContainerRef.current;

    if (!target) return;
    // The host/iframe already resolves the user's theme preference. The saved
    // organization default must not force a light surface into their dark UI.
    const palette = isDarkMode ? entityInfo?.theme_config?.dark : entityInfo?.theme_config?.light;
    const alternate = isDarkMode ? entityInfo?.theme_config?.light : entityInfo?.theme_config?.dark;
    const theme = {
      ...(palette && typeof palette === 'object' && !Array.isArray(palette) ? palette : {}),
      primary: normalizeColorHsl(palette?.primary) ?? normalizeColorHsl(alternate?.primary),
      secondary: normalizeColorHsl(palette?.secondary) ?? normalizeColorHsl(alternate?.secondary),
    };
    // A missing palette inherits the host's semantic surfaces while retaining
    // available published brand colors; high contrast owns the text choice.
    const variables = widgetThemeVariables(theme, {primary: primaryColor, secondary: accentColor, highContrast: a11yPrefs.highContrast});

    // Additional Customizations
    if (target) {
        const userMessageColor = normalizeColorHsl(userMsgColor);
        if (userMessageColor) {
             variables['--user-msg-bg'] = `hsl(${userMessageColor})`;
             variables['--user-msg-fg'] = `hsl(${accessibleForegroundHsl(userMessageColor)})`;
        }
        if (chatBackground) {
             variables['--chat-bg'] = chatBackground;
        }
        if (borderRadius !== undefined) {
             variables['--radius'] = `${borderRadius}px`;
        }
        if (fontFamily) {
             // Basic font mapping or direct usage
             let fontStack = 'Inter, sans-serif';
             if (fontFamily === 'Roboto') fontStack = 'Roboto, sans-serif';
             if (fontFamily === 'Montserrat') fontStack = 'Montserrat, sans-serif';
             if (fontFamily === 'Open Sans') fontStack = '"Open Sans", sans-serif';

             variables['--font-sans'] = fontStack;
        }
    }
    const publishedBrand = isPublicPlatformSurface ? null : readPublicBrandIdentity(entityInfo?.brand_identity);
    const brandTypography = publishedBrand?.typography;
    const brandStack = brandFontStack(brandTypography);
    if (brandStack) {
      variables['--font-sans'] = brandStack;
      ensureBrandStylesheet(brandTypography?.stylesheetUrl);
    }
    Object.assign(variables, brandAccentVariables(publishedBrand));
    const previousFont = target.style.fontFamily;
    const previousSpacing = target.style.letterSpacing;
    const previousBrandMarker = target.dataset.brandIdentity;
    if (publishedBrand) target.dataset.brandIdentity = 'published';
    else delete target.dataset.brandIdentity;
    const restore = applyWidgetThemeVariables(target, variables);
    if (variables['--font-sans']) target.style.fontFamily = variables['--font-sans'];
    if (brandTypography?.letterSpacing) target.style.letterSpacing = brandTypography.letterSpacing;
    // Roboto, Montserrat and Open Sans are requested only by widgets configured with them.
    if (!brandStack) ensureOptionalFonts(variables['--font-sans']);
    return () => {
      restore();
      target.style.fontFamily = previousFont;
      target.style.letterSpacing = previousSpacing;
      if (previousBrandMarker === undefined) delete target.dataset.brandIdentity;
      else target.dataset.brandIdentity = previousBrandMarker;
    };

  }, [entityInfo, primaryColor, accentColor, userMsgColor, chatBackground, borderRadius, fontFamily, mode, isDarkMode, a11yPrefs.highContrast]);

  const embeddedInstitutionalReader = useSyncExternalStore(subscribeEmbeddedInstitutionalReader, readEmbeddedInstitutionalReader, () => false);
  const proactiveMessages = useMemo(() => {
    const backendMessages = normalizeCtaMessages(entityInfo?.cta_messages || entityInfo?.interaction?.cta_messages);
    const propText = typeof ctaMessage === 'string' ? ctaMessage.trim() : '';
    const propMessage = propText ? [backendMessages.find(message => message.text === propText) ?? { text: propText }] : [];
    return [...propMessage, ...backendMessages].filter((message, index, current) => current.findIndex(item => item.text === message.text) === index);
  }, [entityInfo, ctaMessage]);

  // Retire greeting callbacks on SPA navigation without changing chat identity.
  const greetingRouteTenant = useMemo(() => {
    try {
      const query = new URLSearchParams(location.search);
      const selected = sanitizeTenantSlug(query.get('tenant_slug') || query.get('tenant'));
      if (selected) return selected;
      const segments = location.pathname.split('/').filter(Boolean);
      return TENANT_ROUTE_PREFIXES.includes(segments[0] as typeof TENANT_ROUTE_PREFIXES[number]) && segments[1]
        ? sanitizeTenantSlug(decodeURIComponent(segments[1])) : null;
    } catch { return null; }
  }, [location.pathname, location.search]);
  const greetingTenant = normalizeWidgetTenantScopeSlug(
    hostBinding?.tenant.slug || contextOverride?.tenantSlug || explicitTenantSlug || greetingRouteTenant || chatTenantSlug,
  ) || 'chatboc-platform';
  const greetingProfileTenant = normalizeWidgetTenantScopeSlug(tenantSlugFromEntity || entityInfo?.slug) || 'chatboc-platform';
  const proactiveGreeting = useProactiveGreeting({
    scopeKey: JSON.stringify([widgetId, greetingTenant]),
    bindingKey: `${location.pathname}${location.search}`,
    messages: proactiveMessages,
    // On a phone, a published reader embedded in this page is already the
    // invitation to ask; only a greeting the organization explicitly forces is
    // raised over it. On a wider screen the greeting has room beside it.
    ready: Boolean(entityInfo) && !isProfileLoading && !profileError && greetingProfileTenant === greetingTenant
      && (!embeddedInstitutionalReader || !isMobileView || entityInfo?.force_proactive === true),
    isOpen, isMobile: isMobileView, containerRef: widgetContainerRef,
    initialDelay: entityInfo?.force_proactive === true ? 3000 : ctaMessage?.trim() ? 2500 : 6000,
  });
  const showProactiveBubble = Boolean(proactiveGreeting.message);
  const dismissProactiveGreeting = useCallback((restoreFocus: boolean) => {
    proactiveGreeting.dismiss();
    if (restoreFocus) launcherButtonRef.current?.focus({ preventScroll: true });
  }, [proactiveGreeting.dismiss]);

  const toggleChat = useCallback(() => {
    const sharedAudioContext =
      typeof window !== "undefined"
        ? ((window as any).chatbocAudioContext as AudioContext | undefined)
        : undefined;
    if (sharedAudioContext?.state === "suspended") {
      void sharedAudioContext.resume();
    }

    setIsOpen((prevIsOpen) => {
      const nextIsOpen = !prevIsOpen;
      if (nextIsOpen && typeof document !== "undefined") {
        const activeElement = document.activeElement;
        lastFocusedElementRef.current = activeElement instanceof HTMLElement && activeElement !== document.body
          ? activeElement
          : launcherButtonRef.current;
      }
      if (!nextIsOpen) {
          safeLocalStorage.setItem('widget_manually_closed', '1');
      }
      
      if (nextIsOpen) {
        trackWidgetEvent('widget_opened');
      }
      return nextIsOpen;
    });
  }, [isOpen]);

  const handleOpenPanelKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      if (event.defaultPrevented) return;
      event.preventDefault();
      setIsOpen(false);
      safeLocalStorage.setItem('widget_manually_closed', '1');
      return;
    }

    if (event.key !== "Tab") return;
    const panel = openPanelRef.current;
    if (!panel) return;
    const focusables = (Array.from(
      panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ) as HTMLElement[]).filter((element) => element.offsetParent !== null || element === document.activeElement);

    if (!focusables.length) {
      event.preventDefault();
      panel.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
      return;
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  useEffect(() => {
    const didClose = wasOpenRef.current && !isOpen;
    wasOpenRef.current = isOpen;

    if (!isOpen) {
      if (!didClose) return;

      restoreFocusPendingRef.current = true;
      if (restoreDialogFocus(lastFocusedElementRef.current, launcherButtonRef.current)) {
        restoreFocusPendingRef.current = false;
      }
      return;
    }

    restoreFocusPendingRef.current = false;

    let frameId = 0;
    let attempts = 0;
    const focusOpenPanel = () => {
      const panel = openPanelRef.current;
      if (!panel && attempts < 12) {
        attempts += 1;
        frameId = window.requestAnimationFrame(focusOpenPanel);
        return;
      }
      if (!panel) return;
      const focusableElements = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ) as HTMLElement[];
      const firstFocusable = focusableElements.find((element) => element.offsetParent !== null);
      (firstFocusable ?? panel).focus();
    };
    frameId = window.requestAnimationFrame(focusOpenPanel);

    return () => window.cancelAnimationFrame(frameId);
  }, [isOpen]);

  const handleProactiveClick = useCallback(() => {
    const message = proactiveGreeting.message;
    if (!message) return;
    const activeElement = document.activeElement;
    lastFocusedElementRef.current = activeElement instanceof HTMLElement && activeElement !== document.body
      ? activeElement : launcherButtonRef.current;
    if (message.action) {
      safeLocalStorage.setItem('pending_widget_action', JSON.stringify({ action: message.action, payload: message.payload, text: message.text }));
    }
    setIsOpen(true);
    trackWidgetEvent(message.action ? 'lead_cta_clicked' : 'widget_opened');
  }, [proactiveGreeting.message]);

  const [selectedRubro, setSelectedRubro] = useState<string | null>(() => extractRubroKey(initialRubro) ?? null);
  const [pendingRedirect, setPendingRedirect] = useState<"cart" | "market" | "portal" | null>(null);
  const commerceCartCount = readFirstNumber(
    widgetCommerceCart?.items_count,
    widgetCommerceCart?.total_items,
    widgetCommerceCart?.cart?.items_count,
    widgetCommerceCart?.cart?.total_items,
    Array.isArray(widgetCommerceCart?.items) ? widgetCommerceCart.items.length : null,
    widgetCommerceHistory?.cart?.items_count,
    widgetCommerceHistory?.cart?.total_items,
    widgetCommerceSession?.cart?.items_count,
  );
  const hasPublishedCommercialCatalog = useMemo(() => {
    const catalog = widgetCommerceSession?.catalog;
    const primaryActions = widgetCommerceSession?.frontend_contract?.primary_actions;
    const catalogRequestedByContract =
      Array.isArray(primaryActions) && primaryActions.includes("catalog");
    const catalogEnabled =
      catalogRequestedByContract ||
      readOptionalBoolean(catalog?.enabled, false) ||
      readOptionalBoolean(catalogInfo?.enabled, false);
    const hasCatalogDestination = Boolean(
      readFirstString(
        catalog?.view_url,
        catalog?.url,
        catalog?.endpoint,
        catalogInfo?.view_url,
        catalogInfo?.url,
        catalogCard.viewUrl,
        catalogCard.downloadUrl,
      ),
    );

    return catalogEnabled && hasCatalogDestination;
  }, [catalogCard.downloadUrl, catalogCard.viewUrl, catalogInfo, widgetCommerceSession]);
  const shouldExposeCommerceControls =
    resolvedTipoChat !== "municipio" || hasPublishedCommercialCatalog;
  // The cart is only ever shown next to commerce controls, so a space that
  // exposes none does not spend requests reading one. Reading waits for the
  // organization's profile: until it arrives the kind of space is a default.
  const commerceReadsEnabled = shouldExposeCommerceControls && Boolean(entityInfo);
  const cartCount = useCartCount(commerceReadsEnabled);
  const effectiveCartCount = commerceCartCount > 0 ? commerceCartCount : cartCount;
  const entityDefaultRubro = useMemo(() => {
    if (!entityInfo) return null;

    const info: any = entityInfo;
    const bootstrapPayload =
      info?.chat_bootstrap?.payload ||
      info?.workspace?.chat_bootstrap?.payload ||
      {};
    const bootstrapQuery =
      info?.chat_bootstrap?.query ||
      info?.workspace?.chat_bootstrap?.query ||
      {};
    const rawRubro =
      bootstrapPayload?.rubro_clave ??
      bootstrapPayload?.rubro_key ??
      bootstrapPayload?.rubro_slug ??
      bootstrapPayload?.rubro ??
      bootstrapQuery?.rubro_clave ??
      bootstrapQuery?.rubro_key ??
      bootstrapQuery?.rubro_slug ??
      bootstrapQuery?.rubro ??
      info?.rubro_clave ??
      info?.rubroClave ??
      info?.rubro_nombre ??
      info?.rubroNombre ??
      info?.defaultRubro ??
      info?.rubro_default ??
      info?.rubro;

    const normalized = extractRubroKey(rawRubro);
    return normalized;
  }, [entityInfo]);
  useEffect(() => {
    const handleStorage = () => {
      setA11yPrefs(readAccessibilityPrefs());
    };
    const handleAccessibilityChange = (event: Event) => {
      const detail = (event as CustomEvent<Prefs>).detail;
      setA11yPrefs(detail ?? readAccessibilityPrefs());
    };
    if (typeof window !== "undefined") {
      window.addEventListener("storage", handleStorage);
      window.addEventListener(ACCESSIBILITY_EVENT, handleAccessibilityChange as EventListener);
      return () => {
        window.removeEventListener("storage", handleStorage);
        window.removeEventListener(ACCESSIBILITY_EVENT, handleAccessibilityChange as EventListener);
      };
    }
  }, []);

  const lastOwnerTokenRef = useRef<string | null | undefined>(ownerToken);

  const widgetStore = useWidgetSessionStore();

  useEffect(() => {
    if (widgetStore.status === 'idle') {
      widgetStore.bootstrapWidget({ entityToken: ownerToken || undefined });
    }
  }, [widgetStore, ownerToken]);


  useEffect(() => {
    if (selectedRubro) {
      return;
    }

    const fallbackCandidate = initialRubro ?? entityDefaultRubro;
    const fallbackRubro =
      typeof fallbackCandidate === "string"
        ? fallbackCandidate.trim()
        : fallbackCandidate;

    const normalizedFallback = extractRubroKey(fallbackRubro);
    if (normalizedFallback) {
      setSelectedRubro(normalizedFallback);
    }
  }, [selectedRubro, initialRubro, entityDefaultRubro]);

  useEffect(() => {
    const trimmedInitial =
      typeof initialRubro === "string" ? initialRubro.trim() : null;

    const normalizedInitial = trimmedInitial ? extractRubroKey(trimmedInitial) : null;

    if (normalizedInitial) {
      if (selectedRubro !== normalizedInitial) {
        setSelectedRubro(normalizedInitial);
      }
    } else if (lastOwnerTokenRef.current !== ownerToken) {
      setSelectedRubro(null);
    }

    lastOwnerTokenRef.current = ownerToken;
  }, [ownerToken, initialRubro, selectedRubro]);

  const openUserPanel = useCallback(() => {
    if (user) {
      if (user.rol && user.rol !== 'usuario') {
        window.location.href = '/perfil';
      } else {
        setView('user');
      }
    } else if (entityInfo) {
      setView('info');
    } else {
      setView('login');
    }
  }, [user, entityInfo]);

  const buildMarketCartUrl = useCallback((slug?: string | null, baseUrl?: string | null) => {
    const safeSlug = slug?.trim();
    if (!safeSlug) return null;
    const path = `/${encodeURIComponent(safeSlug)}/productos`;

    try {
      if (baseUrl) {
        return new URL(path, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`).toString();
      }
      if (typeof window !== "undefined" && window.location?.origin) {
        return new URL(path, window.location.origin).toString();
      }
    } catch (error) {
      console.warn('[market] No se pudo componer la URL pública', error);
    }

    return path;
  }, []);

  const openCart = useCallback(
    (target: "cart" | "catalog" | "market" = "cart") => {
      const storedTenant = sanitizeTenantSlug(safeLocalStorage.getItem("tenantSlug"));
      const slug = sanitizeTenantSlug(commerceTenantSlug) ?? activeDemoTenantSlug ?? resolvedTenantSlug ?? storedTenant;

      if (!slug) {
        toast.error("No hay un tenant configurado para el carrito.");
        return;
      }

      if (target === "market" || target === "catalog") {
        const destination =
          readFirstString(
            widgetCommerceSession?.catalog?.view_url,
            widgetCommerceSession?.catalog?.url,
          ) || buildMarketCartUrl(slug, tenant?.public_base_url ?? null);
        if (!destination) {
          toast.error("No pudimos abrir el catálogo público.");
          return;
        }
        window.open(destination, "_blank");
        return;
      }

      const basePath = "/cart";

      const preferredUrl =
        readFirstString(widgetCommerceSession?.cart?.view_url, widgetCommerceSession?.cart?.url) ||
        tenant?.public_cart_url ||
        user?.publicCartUrl ||
        null;

      const authToken = authTokenState ?? safeLocalStorage.getItem("authToken") ?? safeLocalStorage.getItem("chatAuthToken");
      const guestCartAllowed = readOptionalBoolean(
        widgetCommerceSession?.cart?.allow_guest_cart ?? widgetCommerceSession?.session?.can_checkout_as_guest,
        true,
      );
      const requiresAuth = (target === "cart" && !guestCartAllowed) || requireCatalogAuth;
      const hasSession = Boolean(user && (authToken || hasPersistedClerkSession()));

      if (requiresAuth && !hasSession) {
        setPendingRedirect("cart");
        setView("login");
        setIsOpen(true);
        return;
      }

      const destination = preferredUrl
        ? preferredUrl
        : buildTenantNavigationUrl({
            basePath,
            tenantSlug: slug,
            tenant,
            preferredUrl,
            fallbackQueryParam: "tenant_slug",
          });

      window.open(destination, "_blank");
    },
    [
      authTokenState,
      activeDemoTenantSlug,
      buildMarketCartUrl,
      commerceTenantSlug,
      resolvedTenantSlug,
      requireCatalogAuth,
      tenant,
      user,
      widgetCommerceSession?.cart?.allow_guest_cart,
      widgetCommerceSession?.cart?.url,
      widgetCommerceSession?.cart?.view_url,
      widgetCommerceSession?.catalog?.url,
      widgetCommerceSession?.catalog?.view_url,
      widgetCommerceSession?.session?.can_checkout_as_guest,
    ]
  );

  const openPortal = useCallback(() => {
    if (isBackofficeUser) {
      toast.error("El portal es para usuarios finales vinculados por chat o WhatsApp.");
      return;
    }

    const storedTenant = sanitizeTenantSlug(safeLocalStorage.getItem("tenantSlug"));
    const slug = sanitizeTenantSlug(commerceTenantSlug) ?? activeDemoTenantSlug ?? resolvedTenantSlug ?? storedTenant;
    const authToken = authTokenState ?? safeLocalStorage.getItem("authToken") ?? safeLocalStorage.getItem("chatAuthToken");
    const hasSession = Boolean(user && (authToken || hasPersistedClerkSession()));
    const portalUrl = readFirstString(widgetCommerceSession?.portal?.url, widgetCommerceSession?.portal?.view_url);
    const portalHistoryEndpoint = readFirstString(
      widgetCommerceSession?.portal?.history_endpoint,
      widgetCommerceSession?.history?.endpoint,
      widgetCommerceSession?.history?.history_endpoint,
    );
    const primaryActions = widgetCommerceSession?.frontend_contract?.primary_actions;
    const portalRequestedByContract =
      Array.isArray(primaryActions) && primaryActions.includes("portal");
    const portalEnabledFlag = widgetCommerceSession?.portal?.enabled;
    const portalEnabled =
      portalEnabledFlag === undefined || portalEnabledFlag === null
        ? portalRequestedByContract
        : readOptionalBoolean(portalEnabledFlag, false);
    const hasPortalDestination = Boolean(portalUrl || portalHistoryEndpoint || slug);

    if (!slug || !portalEnabled || !hasPortalDestination) {
      toast.error("El portal de usuario no esta disponible para esta sesión.");
      return;
    }

    const requiresAccount =
      readOptionalBoolean(widgetCommerceSession?.portal?.requires_auth, false) ||
      readOptionalBoolean(widgetCommerceSession?.portal?.requires_login, false);

    if (requiresAccount && !hasSession) {
      setPendingRedirect("portal");
      setView("login");
      setIsOpen(true);
      return;
    }

    const destination =
      portalUrl ||
      (typeof window !== "undefined"
        ? new URL(`/portal/${encodeURIComponent(slug)}`, window.location.origin).toString()
        : buildTenantNavigationUrl({
            basePath: "/portal/dashboard",
            tenantSlug: slug,
            tenant,
            fallbackQueryParam: "tenant_slug",
          }));

    window.open(destination, "_blank");
  }, [
    activeDemoTenantSlug,
    authTokenState,
    commerceTenantSlug,
    isBackofficeUser,
    resolvedTenantSlug,
    tenant,
    user,
    widgetCommerceSession?.frontend_contract?.primary_actions,
    widgetCommerceSession?.history?.endpoint,
    widgetCommerceSession?.history?.history_endpoint,
    widgetCommerceSession?.portal?.enabled,
    widgetCommerceSession?.portal?.history_endpoint,
    widgetCommerceSession?.portal?.requires_auth,
    widgetCommerceSession?.portal?.requires_login,
    widgetCommerceSession?.portal?.url,
    widgetCommerceSession?.portal?.view_url,
  ]);

  const handleAuthSuccess = useCallback(() => {
    setAuthTokenState(
      safeLocalStorage.getItem("authToken") || safeLocalStorage.getItem("chatAuthToken") || null,
    );
    if (pendingRedirect === "cart") {
      setPendingRedirect(null);
      openCart();
      return;
    }
    if (pendingRedirect === "market") {
      setPendingRedirect(null);
      openCart("market");
      return;
    }
    if (pendingRedirect === "portal") {
      setPendingRedirect(null);
      openPortal();
      return;
    }
    setView("chat");
  }, [openCart, openPortal, pendingRedirect]);

  const toggleMuted = useCallback(() => {
    setMuted((m) => {
      const nv = !m;
      safeLocalStorage.setItem('chatboc_muted', nv ? '1' : '0');
      return nv;
    });
  }, []);

  const handleRubroSelect = useCallback((value: any) => {
    const normalized = extractRubroKey(value);
    setSelectedRubro(normalized ?? null);
  }, []);

  const handlePlatformSelection = useCallback(async (
    option: any,
    constraints: {
      expectedScopeKey?: string | null;
      expectedTenantSlug?: string | null;
    } = {},
  ) => {
    if (!option || typeof option !== "object") return;
    if (platformSelectionLoadingId) return;
    const optionId = String(option.id || option.sector || option.label || "platform_option");
    const normalizeSectorCandidate = (value: unknown) =>
      String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const sectorCandidate = [
      option.sector,
      option.pillar,
      option.id,
      option.key,
      option.label,
      option.title,
    ].map(normalizeSectorCandidate);
    const sector = option.sector === "comunidades"
      ? "comunidades"
      : sectorCandidate.some((value) => value.includes("educacion") || value.includes("coleg"))
        ? "educacion"
        : sectorCandidate.some((value) => value.includes("gobierno") || value.includes("municip"))
          ? "gobierno"
          : sectorCandidate.some((value) => value.includes("empresa") || value.includes("pyme") || value.includes("comerc"))
            ? "empresas"
            : typeof option.sector === "string"
              ? option.sector
              : undefined;
    const tenantSlug = typeof option.tenant_slug === "string" ? option.tenant_slug : undefined;
    const expectedTenantSlug = normalizeRequestedDemoTenantSlug(
      constraints.expectedTenantSlug,
    );
    const selectionEntityInfo = expectedTenantSlug ? null : entityInfo;
    const optionPayload = isPlainRecord(option.payload) ? option.payload : {};
    const rubro = extractRubroKey(
      readFirstString(
        option.rubro,
        option.slug,
        option.value,
        optionPayload.rubro,
        optionPayload.rubro_slug,
        optionPayload.rubro_key,
      ),
    ) || (typeof tenantSlug === "string" ? tenantSlug : undefined);
    const isRubroSelectorStep =
      selectionEntityInfo?.onboarding?.mode === "demo_rubro_selector" ||
      selectionEntityInfo?.widget_onboarding?.status === "select_rubro" ||
      selectionEntityInfo?.frontend_contract?.next_step === "select_rubro";
    const isPlatformSectorSelector =
      selectionEntityInfo?.onboarding?.mode === "platform_sector_selector" ||
      selectionEntityInfo?.tenant?.tipo === "platform" ||
      selectionEntityInfo?.tenant?.slug === "chatboc-platform";
    if (!platformStartRef.current && !activeDemoTenantSlug) {
      platformStartRef.current = { info: entityInfo, tipo: resolvedTipoChat };
    }
    setPlatformSelectionLoadingId(optionId);
    setPlatformSelectionError(null);
    setWidgetCommerceSession(null);
    setWidgetCommerceHistory(null);
    setWidgetCommerceCart(null);
    clearWidgetRuntimeCacheForTenantSwitch();
    clearDemoRuntimeStorage();
    try {
      const label = readFirstString(option.label, option.title, option.name, option.sector, sector);
      const chatSessionIdForDemo = constraints.expectedScopeKey
        ? null
        : resetChatSessionId();
      const sessionPayload = isPlatformSectorSelector || isRubroSelectorStep
        ? {
            surface: "widget",
            source: isRubroSelectorStep ? "landing_widget_rubro_selector" : "landing_widget_selector",
            sector: isRubroSelectorStep ? "empresas" : sector,
            label,
            ...(rubro && (isRubroSelectorStep || sector === "empresas" || sector === "comunidades") ? { rubro } : {}),
            ...(expectedTenantSlug ? { tenant_slug: expectedTenantSlug } : {}),
            anon_id: getOrCreateAnonId() || null,
            chat_session_id: chatSessionIdForDemo || null,
          }
        : {
            sector,
            tenant_slug: expectedTenantSlug || tenantSlug || null,
            rubro,
          };
      const session = await createDemoSession(sessionPayload, {
        strictSelection: Boolean(expectedTenantSlug) || !isPlatformSectorSelector,
        expectedTenantSlug,
        persistSession: !constraints.expectedScopeKey,
      });
      if (expectedTenantSlug && isRubroSelectionDemoSession(session)) {
        throw new Error('La demo solicitada no devolvió una conversación utilizable.');
      }
      if (
        constraints.expectedScopeKey &&
        publicDemoScopeKeyRef.current !== constraints.expectedScopeKey
      ) {
        return;
      }
      const workspace = session.workspace || {};
      const demoTenantSlug =
        session.tenant?.slug ||
        session.tenant_slug ||
        session.session?.tenant_slug ||
        (!expectedTenantSlug && !isPlatformSectorSelector ? tenantSlug : null) ||
        null;
      const demoChatSessionId =
        session.session?.chat_session_id ||
        session.chat_session_id ||
        workspace.chat_bootstrap?.session?.chat_session_id ||
        null;
      const demoSessionIdForBootstrap =
        session.demo_session_id ||
        session.session?.demo_session_id ||
        workspace.chat_bootstrap?.session?.demo_session_id ||
        null;
      const candidateChatBootstrap =
        workspace.chat_bootstrap || session.chat_bootstrap || null;
      if (
        expectedTenantSlug &&
        !isPublicDemoChatBootstrapReady({
          activeTenantSlug: demoTenantSlug,
          bootstrap: candidateChatBootstrap,
          chatSessionId: demoChatSessionId,
          demoSessionId: demoSessionIdForBootstrap,
          expectedTenantSlug,
        })
      ) {
        throw new Error('La demo no devolvió una sesión firmada y verificable.');
      }
      if (constraints.expectedScopeKey) {
        publicDemoManagedSessionRef.current = true;
      }
      if (constraints.expectedScopeKey && !isRubroSelectionDemoSession(session)) {
        persistDemoRuntimeSession(session);
      }
      if (isRubroSelectionDemoSession(session)) {
        const selector = getSessionRubroSelector(session);
        const rubroOptions = normalizeRubroSelectorOptions(selector);
        const nextInfo = {
          ...(selectionEntityInfo || {}),
          ...workspace,
          tenant: selectionEntityInfo?.tenant || session.tenant || null,
          slug: selectionEntityInfo?.slug || null,
          tenant_slug: null,
          tipo_chat: "pyme",
          chat_bootstrap: null,
          quick_menu: rubroOptions,
          onboarding: {
            ...(selectionEntityInfo?.onboarding || {}),
            ...(session.widget_onboarding || {}),
            mode: "demo_rubro_selector",
            title:
              readFirstString((selector as any)?.title, session.widget_onboarding?.title, selectionEntityInfo?.onboarding?.title) ||
              selectionEntityInfo?.onboarding?.title ||
              null,
            entry_question:
              readFirstString(
                (selector as any)?.entry_question,
                (selector as any)?.question,
                (selector as any)?.label,
                session.widget_onboarding?.entry_question,
                selectionEntityInfo?.onboarding?.entry_question,
              ) || selectionEntityInfo?.onboarding?.entry_question || null,
            quick_menu: rubroOptions,
          },
          widget_onboarding: session.widget_onboarding || null,
          frontend_contract: session.frontend_contract || null,
          rubro_selector: selector,
        };
        setEntityInfo(nextInfo);
        setActiveDemoTenantSlug(null);
        setSelectedRubro(null);
        setResolvedTipoChat("pyme");
        return;
      }
      if (demoChatSessionId) {
        persistChatSessionId(demoChatSessionId);
      }
      const bootstrapPayload = workspace.chat_bootstrap?.payload || {};
      const backendRubro = extractRubroKey(
        bootstrapPayload.rubro_clave ||
          bootstrapPayload.rubro ||
          workspace.rubro_clave ||
          workspace.rubro ||
          rubro,
      );
      const nextTipo =
        bootstrapPayload.tipo_chat === "municipio" ||
        session.tenant?.tipo === "municipio" ||
        sector === "gobierno"
          ? "municipio"
          : "pyme";
      const workspaceActionMenu = readWorkspaceActionMenu(workspace, sector, backendRubro || rubro);
      const primaryDefaultMenu = pickMenuSource(
        workspaceActionMenu,
        workspace.default_menu,
        workspace.chat_bootstrap?.default_menu,
        session.widget_onboarding?.default_menu,
        workspace.quick_menu,
        workspace.quick_replies,
      );
      const primaryQuickMenu = workspaceActionMenu.length
        ? workspaceActionMenu
        : Array.isArray((workspace.default_menu as any)?.items)
          ? (workspace.default_menu as any).items
          : Array.isArray(workspace.quick_menu)
            ? workspace.quick_menu
            : Array.isArray(workspace.quick_replies)
              ? workspace.quick_replies
              : workspaceActionMenu;
      const nextInfo = {
        ...(selectionEntityInfo || {}),
        ...workspace,
        tenant: session.tenant || selectionEntityInfo?.tenant || null,
        slug: demoTenantSlug || selectionEntityInfo?.slug || null,
        tenant_slug: demoTenantSlug,
        nombre_empresa: workspace.title || session.tenant?.nombre || selectionEntityInfo?.nombre_empresa || "Chatboc",
        tipo_chat: nextTipo,
        rubro: backendRubro || rubro || selectionEntityInfo?.rubro || null,
        rubro_clave: backendRubro || rubro || selectionEntityInfo?.rubro_clave || null,
        default_menu: primaryDefaultMenu,
        quick_menu: primaryQuickMenu,
        rubro_context: workspace.rubro_context || null,
        onboarding: {
          ...(selectionEntityInfo?.onboarding || {}),
          mode: "demo_session",
        },
        ui_hints: selectionEntityInfo?.ui_hints || null,
        chat_bootstrap: workspace.chat_bootstrap || session.chat_bootstrap || null,
        widget_onboarding: session.widget_onboarding || null,
        experience_blueprint: workspace.experience_blueprint || selectionEntityInfo?.experience_blueprint || null,
        first_visit: workspace.first_visit || selectionEntityInfo?.first_visit || null,
        sample_conversations: workspace.sample_conversations || selectionEntityInfo?.sample_conversations || [],
        trust_signals: workspace.trust_signals || selectionEntityInfo?.trust_signals || [],
        lead_capture: workspace.lead_capture || selectionEntityInfo?.lead_capture || null,
        media_capabilities: workspace.media_capabilities || selectionEntityInfo?.media_capabilities || null,
        conversion_ctas: workspace.conversion_ctas || selectionEntityInfo?.conversion_ctas || null,
        animation_tokens: workspace.animation_tokens || selectionEntityInfo?.animation_tokens || null,
        empty_states: workspace.empty_states || selectionEntityInfo?.empty_states || null,
        rubro_tools:
          workspace.rubro_tools ||
          workspace.business_tools ||
          workspace.operational_tools ||
          workspace.tools ||
          workspace.toolkit ||
          null,
      };
      setEntityInfo(nextInfo);
      setActiveDemoTenantSlug(demoTenantSlug);
      setSelectedRubro(backendRubro ?? extractRubroKey(rubro) ?? null);
      setResolvedTipoChat(nextTipo);
      setChatPanelResetKey((current) => current + 1);
    } catch (error) {
      setPlatformSelectionError(
        getErrorMessage(error, "No pudimos iniciar esta demo real. Reintentá en unos minutos."),
      );
    } finally {
      setPlatformSelectionLoadingId(null);
    }
  }, [entityInfo, platformSelectionLoadingId, activeDemoTenantSlug, resolvedTipoChat]);

  // The landing can open a demonstration straight in the widget (for example the
  // neighbour's chat of a building): it opens the panel and selects that demo.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onOpenDemo = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (!detail || typeof detail !== "object" || typeof detail.sector !== "string") return;
      setIsOpen(true);
      void handlePlatformSelection({
        id: `${detail.sector}:${detail.rubro || detail.sector}`,
        sector: detail.sector,
        ...(typeof detail.rubro === "string" ? { rubro: detail.rubro } : {}),
        label: typeof detail.label === "string" ? detail.label : detail.sector,
      } as any);
    };
    window.addEventListener("chatboc:open-demo", onOpenDemo);
    return () => window.removeEventListener("chatboc:open-demo", onOpenDemo);
  }, [handlePlatformSelection]);

  const handleChooseAnotherDemo = useCallback(() => {
    const start = platformStartRef.current;
    if (!start) return;
    clearWidgetRuntimeCacheForTenantSwitch();
    clearDemoRuntimeStorage();
    resetChatSessionId();
    setWidgetCommerceSession(null);
    setWidgetCommerceHistory(null);
    setWidgetCommerceCart(null);
    setPlatformSelectionError(null);
    setEntityInfo(start.info);
    setResolvedTipoChat(start.tipo);
    setActiveDemoTenantSlug(null);
    setSelectedRubro(null);
    setChatPanelResetKey((current) => current + 1);
  }, []);

  useEffect(() => {
    const descriptor = publicDemoSurveyBootstrap;
    if (!descriptor) {
      autoDemoBootstrapAttemptRef.current = null;
      return;
    }
    if (
      mode !== "standalone" ||
      isProfileLoading ||
      publicDemoScopeReady ||
      platformSelectionLoadingId ||
      autoDemoBootstrapAttemptRef.current === descriptor.key
    ) {
      return;
    }

    autoDemoBootstrapAttemptRef.current = descriptor.key;
    void handlePlatformSelection({
      id: `public-demo-survey:${descriptor.key}`,
      sector: descriptor.sector,
      tenant_slug: descriptor.tenantSlug,
      rubro: descriptor.rubro,
    }, {
      expectedScopeKey: descriptor.key,
      expectedTenantSlug: descriptor.tenantSlug,
    });
  }, [
    activeDemoTenantSlug,
    chatBootstrap,
    handlePlatformSelection,
    isProfileLoading,
    mode,
    platformSelectionLoadingId,
    publicDemoBootstrapRetryNonce,
    publicDemoScopeReady,
    publicDemoSurveyBootstrap,
  ]);

  const [viewport, setViewport] = useState({
    width: typeof window !== "undefined" ? window.innerWidth : 0,
    height: typeof window !== "undefined" ? window.innerHeight : 0,
  });

  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (mode !== "standalone" || typeof document === "undefined") return;
    const shouldLockPage = isOpen && isMobileView;
    document.documentElement.classList.toggle("chatboc-widget-open", shouldLockPage);
    document.body.classList.toggle("chatboc-widget-open", shouldLockPage);
    return () => {
      document.documentElement.classList.remove("chatboc-widget-open");
      document.body.classList.remove("chatboc-widget-open");
    };
  }, [isOpen, isMobileView, mode]);

  const finalOpenWidth = useMemo(() => {
    const desired = readCssPixelValue(openWidth);
    if (mode === "iframe") {
      return resolveIframeOpenWidth(openWidth, viewport.width);
    }
    if (isMobileView) {
      return "100dvw";
    }
    const max = viewport.width - (initialPosition.right || 0) - 16;
    return desired !== null && viewport.width
      ? `${Math.min(desired, max)}px`
      : openWidth;
  }, [isMobileView, mode, openWidth, viewport.width, initialPosition.right]);

  const finalOpenHeight = useMemo(() => {
    // Determine the desired height
    const desired = readCssPixelValue(openHeight);
    const heightToUse = desired ?? 680;

    if (mode === 'iframe') {
      if (isMobileView) {
        return "100dvh";
      }
      if (desired === null) return openHeight;
      if (viewport.height >= 360) {
        return `${Math.min(heightToUse, viewport.height)}px`;
      }
      return `${heightToUse}px`;
    }

    if (isMobileView) {
      return "100dvh";
    }

    // In Standalone mode (Landing page), use aggressive height
    const max = viewport.height - (initialPosition.bottom || 0) - 16;

    // Ensure it doesn't exceed 90vh (increased from 85vh) to allow more vertical space
    const maxHeightVh = viewport.height * 0.90;
    const effectiveMax = Math.min(max, maxHeightVh);

    // If "chatito chiquito" issue persists, ensure we default to a reasonable minimum if openHeight is invalid
    // If calculating against viewport, make sure we at least respect the requested height if viewport is weirdly small (unless mobile)
    // UPDATE: To solve "chatito chiquito", we prioritize the larger size if space permits.
    const finalHeight = viewport.height ? Math.min(heightToUse, effectiveMax) : heightToUse;

    return `${finalHeight}px`;
  }, [openHeight, viewport.height, initialPosition.bottom, mode, isMobileView]);

  const finalClosedWidth = closedWidth;
  const finalClosedHeight = closedHeight;
  const isTabletView = viewport.width >= 640 && viewport.width < 1024;
  const closedOffsetBottom = isMobileView ? 16 : isTabletView ? 20 : initialPosition.bottom;
  const closedOffsetRight = isMobileView ? 16 : isTabletView ? 20 : initialPosition.right;
  const launcherSize = isMobileView ? "56px" : isTabletView ? "60px" : finalClosedWidth;
  const launcherHeight = isMobileView ? "56px" : isTabletView ? "60px" : finalClosedHeight;
  const avoidsPortalBottomNavigation =
    mode === "standalone" &&
    !isOpen &&
    viewport.width > 0 &&
    viewport.width < MOBILE_PORTAL_NAV_BREAKPOINT_PX &&
    isUserPortalSurfacePath(location.pathname);

  const isStandaloneMobileOpen = mode === "standalone" && isOpen && isMobileView;
  const isMobileViewportTracked = isOpen && isMobileView && (mode === "standalone" || mode === "iframe");
  const mobileVisualViewport = useMobileVisualViewport(isMobileViewportTracked);
  const commonPanelStyles = cn(
    "chat-root bg-card flex flex-col overflow-hidden",
    isStandaloneMobileOpen ? "border-0 shadow-none" : "border shadow-lg",
  );
  const commonButtonStyles = cn(
    "chatboc-toggle-btn rounded-full flex items-center justify-center",
    "transition-transform duration-200 ease-out",
    // The focus mark lives in index.css (.chatboc-agent-launcher:focus-visible): a ring utility here was painted
    // over by the button's own inline shadow, so the keyboard stop had no visible mark.
  );

  const launcherAssetSrc = CHATBOC_WIDGET_STATIC;

  useEffect(() => {
    setLauncherImageSrc(launcherAssetSrc);
  }, [launcherAssetSrc]);



  const sendStateMessageToParent = useCallback(
    (open: boolean) => {
      if (mode === "iframe" && typeof window !== "undefined" && window.parent !== window && widgetId) {
        const dims = open
          ? { width: finalOpenWidth, height: finalOpenHeight }
          : showProactiveBubble
            ? { width: `${IFRAME_GREETING_FRAME.width}px`, height: `${IFRAME_GREETING_FRAME.height}px` }
            : { width: `${IFRAME_LAUNCHER_FRAME}px`, height: `${IFRAME_LAUNCHER_FRAME}px` };

        window.parent.postMessage(
          {
            type: "chatboc-state-change",
            widgetId,
            dimensions: dims,
            isOpen: open,
            ...(open ? {} : { shapes: measureLauncherClipShapes() }),
          },
          "*"
        );
      }
    },
    [mode, widgetId, finalOpenWidth, finalOpenHeight, showProactiveBubble]
  );

  useEffect(() => {
    if (mode === "iframe" && typeof window !== "undefined" && window.parent !== window && widgetId) {
      window.parent.postMessage({ type: "chatboc-ready", widgetId }, "*");
    }
  }, [mode, widgetId]);

  useEffect(() => {
    sendStateMessageToParent(isOpen);
  }, [isOpen, sendStateMessageToParent]);

  // The greeting mounts lazily and slides in: report the closed shapes again once
  // it has settled, so the host page clips to what is really on screen.
  useEffect(() => {
    if (mode !== "iframe" || isOpen || typeof window === "undefined" || window.parent === window) return;
    const timers = [90, 450, 1200].map((ms) => window.setTimeout(() => sendStateMessageToParent(false), ms));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [mode, isOpen, showProactiveBubble, sendStateMessageToParent]);

  useEffect(() => {
    if (isOpen) {
      sendStateMessageToParent(true);
    }
  }, [viewport, isOpen, sendStateMessageToParent]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data as unknown;

      // Ignore extension/background noise (e.g. MetaMask inpage bridge chatter)
      if (data && typeof data === 'object') {
        const target = String((data as Record<string, unknown>).target || '');
        if (target === 'inpage' || target === 'contentscript' || target.startsWith('metamask-')) {
          return;
        }
      }

      // In iframe mode only accept messages from parent window.
      if (mode === 'iframe' && window.parent !== window && event.source !== window.parent) {
        return;
      }

      if (!data) return;

      // Only process known message shapes; ignore unknown payloads early.
      const isObjectPayload = typeof data === 'object';
      const type = isObjectPayload ? (data as Record<string, unknown>).type : data;
      if (
        type !== 'OPEN_CHAT' &&
        type !== 'OPEN_CHAT_WITH_CONTEXT' &&
        type !== 'TOGGLE_CHAT' &&
        type !== 'SET_VIEW' &&
        data !== 'OPEN_CHAT'
      ) {
        return;
      }

      // Allow generic OPEN_CHAT even if widgetId doesn't match perfectly if it's a global signal
      if (data === "OPEN_CHAT" || (isObjectPayload && (data as Record<string, unknown>).type === "OPEN_CHAT")) {
          setIsOpen(true);
          return;
      }

      if (isObjectPayload && (data as Record<string, unknown>).type === "OPEN_CHAT_WITH_CONTEXT") {
          const payload = data as Record<string, unknown>;
          const tenantSlug = payload.tenantSlug;
          const tipoChat = payload.tipoChat;
          const context = payload.context;
          console.log("ChatWidget: Received context override", payload);

          if (typeof tenantSlug === 'string' && tenantSlug.trim()) {
              setContextOverride((prev: any) => ({ ...prev, tenantSlug: tenantSlug.trim() }));
          } else if (Object.prototype.hasOwnProperty.call(payload, 'tenantSlug')) {
              setContextOverride((prev: any) => {
                if (!prev?.tenantSlug) return prev;
                const { tenantSlug: _tenantSlug, ...rest } = prev;
                return Object.keys(rest).length ? rest : null;
              });
          }
          if (tipoChat === 'municipio' || tipoChat === 'pyme') {
              setResolvedTipoChat(tipoChat);
          }
          if (context && typeof context === 'object') {
              try {
                  safeLocalStorage.setItem('chatboc_public_chat_context', JSON.stringify({
                      ...(context as Record<string, unknown>),
                      tenantSlug: typeof tenantSlug === 'string' ? tenantSlug.trim() : undefined,
                      tipoChat: tipoChat === 'municipio' || tipoChat === 'pyme' ? tipoChat : undefined,
                      updatedAt: new Date().toISOString(),
                  }));
              } catch (storageError) {
                  console.warn('ChatWidget: No se pudo persistir el contexto público del chat', storageError);
              }
          }

          setIsOpen(true);
          return;
      }

      if (!isObjectPayload) return;

      const payload = data as Record<string, unknown>;

      if (payload.widgetId !== widgetId) return;

      if (payload.type === "TOGGLE_CHAT") {
        setIsOpen(Boolean(payload.isOpen));
      } else if (payload.type === "SET_VIEW") {
        const v = payload.view;
        if (typeof v === "string" && ['chat', 'register', 'login', 'user', 'info'].includes(v)) {
          setView(v as any);
        }
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [widgetId, mode]);


  useEffect(() => {
    if (entityInfo?.default_open && !isOpen && !safeLocalStorage.getItem('widget_manually_closed')) {
        setIsOpen(true);
    }
  }, [entityInfo, isOpen]);

  useEffect(() => {
    let isActive = true;
    if (isPublicDemoSurveyRoute) {
      setProfileError(null);
      setProfileLoading(false);
      return () => {
        isActive = false;
      };
    }

    async function fetchEntityProfile() {
      if (resolvedTenantSlug) {
        setProfileLoading(true);
        setProfileError(null);
        try {
          if (resolvedTenantSlug) {
             try {
                const rawPublicConfig = await tenantService.getPublicWidgetConfig(resolvedTenantSlug);
                if (!isActive) return;
                const publicConfigBase =
                  rawPublicConfig && typeof rawPublicConfig === 'object'
                    ? (rawPublicConfig as Record<string, any>)
                    : {};
                const publicConfig: Record<string, any> = {
                  ...publicConfigBase,
                  cta_messages: Array.isArray((rawPublicConfig as any)?.cta_messages) ? (rawPublicConfig as any).cta_messages : [],
                  theme: (rawPublicConfig as any)?.theme && typeof (rawPublicConfig as any).theme === 'object' ? (rawPublicConfig as any).theme : {},
                  features: (rawPublicConfig as any)?.features && typeof (rawPublicConfig as any).features === 'object' ? (rawPublicConfig as any).features : {},
                };
                const inferredTipoChat = (() => {
                    if (publicConfig.tipo_chat === 'municipio' || publicConfig.tipo_chat === 'pyme') return publicConfig.tipo_chat;
                    if (publicConfig.type === 'municipio' || publicConfig.type === 'pyme') return publicConfig.type;
                    if (publicConfig.tipo === 'municipio' || publicConfig.tipo === 'pyme') return publicConfig.tipo;
                    if (typeof publicConfig.es_publico === 'boolean') return publicConfig.es_publico ? 'municipio' : 'pyme';
                    const rubroCandidate = publicConfig.rubro || publicConfig.rubro_publico || publicConfig.public_rubro;
                    if (rubroCandidate) return esRubroPublico(rubroCandidate) ? 'municipio' : 'pyme';
                    return tipoChat || 'pyme';
                })();

                const experienceBlueprint =
                  publicConfig.experience_blueprint ||
                  publicConfig.builder_config?.experience_blueprint ||
                  publicConfig.widget?.experience_blueprint ||
                  publicConfig.widget?.builder_config?.experience_blueprint ||
                  null;
                const publicConfigActionMenu = mergeActionMenus(
                  readWorkspaceActionMenu(publicConfig, inferredTipoChat, publicConfig.rubro || publicConfig.rubro_slug),
                  readWorkspaceActionMenu(publicConfig.builder_config, inferredTipoChat, publicConfig.rubro || publicConfig.rubro_slug),
                  readWorkspaceActionMenu(publicConfig.widget, inferredTipoChat, publicConfig.rubro || publicConfig.rubro_slug),
                  readWorkspaceActionMenu(publicConfig.widget?.builder_config, inferredTipoChat, publicConfig.rubro || publicConfig.rubro_slug),
                  publicConfig.onboarding?.quick_menu,
                  publicConfig.builder_config?.quick_menu,
                  publicConfig.widget?.quick_menu,
                  publicConfig.widget?.builder_config?.quick_menu,
                );
                const info = {
                    ...publicConfig,
                    // Priority Merge: Props > Backend Config
                    nombre_empresa: (isEmbedded ? welcomeTitle : '') || publicConfig.tenant_name || publicConfig.name || publicConfig.nombre,
                    logo_url: headerLogoUrl || customLauncherLogoUrl || publicConfig.logo_url || publicConfig.avatar_url,
                    cta_messages: resolveCtaMessages(publicConfig.cta_messages, ctaMessage),
                    theme_config: publicConfig.theme_config || {},
                    default_open: (typeof defaultOpen === 'boolean') ? defaultOpen : publicConfig.default_open,
                    slug: resolvedTenantSlug,
                    tipo_chat: inferredTipoChat,
                    quick_menu: publicConfigActionMenu,
                    education:
                      publicConfig.education ||
                      publicConfig.builder_config?.education ||
                      publicConfig.widget?.education ||
                      publicConfig.widget?.builder_config?.education ||
                      null,
                    experience_blueprint: experienceBlueprint,
                    first_visit:
                      publicConfig.first_visit ||
                      publicConfig.builder_config?.first_visit ||
                      publicConfig.widget?.first_visit ||
                      publicConfig.widget?.builder_config?.first_visit ||
                      experienceBlueprint?.first_visit ||
                      null,
                    sample_conversations:
                      publicConfig.sample_conversations ||
                      publicConfig.builder_config?.sample_conversations ||
                      publicConfig.widget?.sample_conversations ||
                      publicConfig.widget?.builder_config?.sample_conversations ||
                      publicConfig.chat_seed?.sample_conversations ||
                      publicConfig.widget?.chat_seed?.sample_conversations ||
                      experienceBlueprint?.sample_conversations ||
                      [],
                    trust_signals:
                      publicConfig.trust_signals ||
                      publicConfig.builder_config?.trust_signals ||
                      publicConfig.widget?.trust_signals ||
                      publicConfig.widget?.builder_config?.trust_signals ||
                      experienceBlueprint?.trust_signals ||
                      [],
                    lead_capture:
                      publicConfig.lead_capture ||
                      publicConfig.builder_config?.lead_capture ||
                      publicConfig.widget?.lead_capture ||
                      publicConfig.widget?.builder_config?.lead_capture ||
                      experienceBlueprint?.lead_capture ||
                      null,
                    media_capabilities:
                      publicConfig.media_capabilities ||
                      publicConfig.builder_config?.media_capabilities ||
                      publicConfig.widget?.media_capabilities ||
                      publicConfig.widget?.builder_config?.media_capabilities ||
                      experienceBlueprint?.media_capabilities ||
                      null,
                    conversion_ctas:
                      publicConfig.conversion_ctas ||
                      publicConfig.builder_config?.conversion_ctas ||
                      publicConfig.widget?.conversion_ctas ||
                      publicConfig.widget?.builder_config?.conversion_ctas ||
                      experienceBlueprint?.conversion_ctas ||
                      null,
                    animation_tokens:
                      publicConfig.animation_tokens ||
                      publicConfig.builder_config?.animation_tokens ||
                      publicConfig.widget?.animation_tokens ||
                      publicConfig.widget?.builder_config?.animation_tokens ||
                      experienceBlueprint?.animation_tokens ||
                      null,
                    empty_states:
                      publicConfig.empty_states ||
                      publicConfig.builder_config?.empty_states ||
                      publicConfig.widget?.empty_states ||
                      publicConfig.widget?.builder_config?.empty_states ||
                      experienceBlueprint?.empty_states ||
                      null,
                };

                if (!ownerToken && !publicConfig.widget_token && !publicConfig.entity_token) {
                  console.warn("ChatWidget: widget-config sin token explícito; se usará tenant_slug como contexto público.");
                }

                setEntityInfo(info);
                setWidgetUx(resolveWidgetUxConfig(publicConfig, inferredTipoChat));
                if (info.tipo_chat) {
                    setResolvedTipoChat(info.tipo_chat === 'municipio' ? 'municipio' : 'pyme');
                }
             } catch (err) {
                if (!isActive) return;
                console.warn("Failed to fetch public widget config; trying ownerToken profile if available", err);

                  // If the public config is unavailable, keep the widget in a degraded no-content state.
                  const is500 = (err as any)?.status === 500 || (err as any)?.statusCode === 500;

                  if (is500 || !ownerToken) {
                     applyWidgetFallbackProfile();
                  } else if (ownerToken) {
                    const data = await apiFetch<any>("/perfil", {
                      entityToken: ownerToken,
                      isWidgetRequest: true,
                    });
                    if (!isActive) return;
                    if (data && typeof data.esPublico === "boolean") {
                      setResolvedTipoChat(data.esPublico ? "municipio" : "pyme");
                    } else if (data && data.tipo_chat) {
                      setResolvedTipoChat(data.tipo_chat === "municipio" ? "municipio" : "pyme");
                    }
                    setEntityInfo(data);
                  } else {
                      applyWidgetFallbackProfile();
                  }
             }
          } else if (ownerToken) {
             const data = await apiFetch<any>("/perfil", {
              entityToken: ownerToken,
              isWidgetRequest: true,
            });
            if (!isActive) return;
            if (data && typeof data.esPublico === "boolean") {
              setResolvedTipoChat(data.esPublico ? "municipio" : "pyme");
            } else if (data && data.tipo_chat) {
              setResolvedTipoChat(data.tipo_chat === "municipio" ? "municipio" : "pyme");
            }
            setEntityInfo(data);
          }
        } catch (e) {
          if (!isActive) return;
          console.error("ChatWidget: Error al obtener el perfil de la entidad:", e);
          applyWidgetFallbackProfile();
        } finally {
          if (isActive) setProfileLoading(false);
        }
        return;
      }

      if (!ownerToken) {
        const rawPlatformConfig = await tenantService.getPlatformWidgetConfig().catch((error) => {
          console.warn("ChatWidget: no se pudo cargar widget-config plataforma.", error);
          return null;
        });
        if (!isActive) return;
        const publicConfig: any = normalizePlatformWidgetConfig(rawPlatformConfig);
        if (!publicConfig) {
          applyWidgetFallbackProfile();
          setProfileLoading(false);
          return;
        }
        const platformTenant = publicConfig.tenant || {};
        const platformActionMenu = mergeActionMenus(
          readWorkspaceActionMenu(publicConfig, "pyme", publicConfig.rubro || publicConfig.rubro_slug),
          readWorkspaceActionMenu(publicConfig.builder_config, "pyme", publicConfig.rubro || publicConfig.rubro_slug),
          readWorkspaceActionMenu(publicConfig.widget, "pyme", publicConfig.rubro || publicConfig.rubro_slug),
          readWorkspaceActionMenu(publicConfig.widget?.builder_config, "pyme", publicConfig.rubro || publicConfig.rubro_slug),
          publicConfig.onboarding?.quick_menu,
        );
        setEntityInfo({
          ...publicConfig,
          nombre_empresa: welcomeTitle || publicConfig.tenant_name || platformTenant.nombre || publicConfig.name || publicConfig.nombre || "Chatboc",
          logo_url: headerLogoUrl || customLauncherLogoUrl || publicConfig.logo_url || publicConfig.avatar_url || getChatbocBotAvatar(isDarkMode),
          cta_messages: resolveCtaMessages(publicConfig.cta_messages, ctaMessage),
          theme_config: publicConfig.theme_config || {},
          default_open: (typeof defaultOpen === 'boolean') ? defaultOpen : publicConfig.default_open,
          slug: platformTenant.slug || publicConfig.slug || "chatboc-platform",
          tipo_chat: "pyme",
          quick_menu: platformActionMenu,
          onboarding: publicConfig.onboarding || null,
          ui_hints: publicConfig.ui_hints || null,
          realtime: publicConfig.realtime || publicConfig.widget?.realtime || null,
          support_channels: publicConfig.support_channels || publicConfig.widget?.support_channels || null,
          media_capabilities: publicConfig.media_capabilities || publicConfig.builder_config?.media_capabilities || publicConfig.widget?.media_capabilities || null,
          conversion_ctas: publicConfig.conversion_ctas || publicConfig.builder_config?.conversion_ctas || publicConfig.widget?.conversion_ctas || null,
          animation_tokens: publicConfig.animation_tokens || publicConfig.builder_config?.animation_tokens || publicConfig.widget?.animation_tokens || null,
          empty_states: publicConfig.empty_states || publicConfig.builder_config?.empty_states || publicConfig.widget?.empty_states || null,
        });
        setWidgetUx(resolveWidgetUxConfig(publicConfig, "pyme"));
        setResolvedTipoChat("pyme");
        setProfileLoading(false);
        return;
        console.log("ChatWidget: No hay ownerToken, se asume configuración por defecto.");
        setProfileLoading(false);
        return;
      }

      setProfileLoading(true);
      setProfileError(null);
      console.log("ChatWidget: Intentando obtener perfil con token:", ownerToken);

      try {
        const data = await apiFetch<any>("/perfil", {
          entityToken: ownerToken,
          isWidgetRequest: true,
        });
        if (!isActive) return;
        console.log("ChatWidget: Perfil recibido:", data);
        if (data && typeof data.esPublico === "boolean") {
          setResolvedTipoChat(data.esPublico ? "municipio" : "pyme");
        } else if (data && data.tipo_chat) {
          setResolvedTipoChat(data.tipo_chat === "municipio" ? "municipio" : "pyme");
        }
        setEntityInfo(data);
      } catch (e) {
        if (!isActive) return;
        console.error("ChatWidget: Error al obtener el perfil de la entidad:", e);
        applyWidgetFallbackProfile();
      } finally {
        if (isActive) setProfileLoading(false);
      }
    }
    fetchEntityProfile();
    return () => {
      isActive = false;
    };
  }, [isPublicDemoSurveyRoute, ownerToken, resolvedTenantSlug]);

  useEffect(() => {
    let isActive = true;
    const loadCatalogInfo = async () => {
      const isDemoSession = entityInfo?.onboarding?.mode === "demo_session";
      const isPlatformTenant = chatTenantSlug === "chatboc-platform";
      if (!chatTenantSlug || isDemoSession || isPlatformTenant) {
        setCatalogInfo(null);
        return;
      }
      try {
        const catalog = await apiClient.publicGetCatalog(chatTenantSlug);
        if (isActive) {
          setCatalogInfo(catalog);
        }
      } catch (error) {
        console.warn("Failed to load catalog info", error);
        if (isActive) {
          setCatalogInfo(null);
        }
      }
    };
    loadCatalogInfo();
    return () => {
      isActive = false;
    };
  }, [chatTenantSlug, entityInfo?.onboarding?.mode]);

  useEffect(() => {
    let isActive = true;
    const tenantSlug = sanitizeTenantSlug(chatTenantSlug);
    const widgetToken = resolveWidgetTokenForTenant(resolvedOwnerToken, tenantSlug);
    const isPlatformTenant = tenantSlug === "chatboc-platform";
    const isDemoSession = entityInfo?.onboarding?.mode === "demo_session";

    // tenantSlug is public routing context, never authorization for commerce/session data.
    if (isDemoSession || !widgetToken) {
      setWidgetCommerceSession(null);
      setWidgetCommerceHistory(null);
      setWidgetCommerceCart(null);
      return;
    }

    const request = {
      tenantSlug: tenantSlug && !isPlatformTenant ? tenantSlug : null,
      widgetToken,
      chatSessionId: getOrCreateChatSessionId(),
      anonId: getOrCreateAnonId(),
    };

    const loadCommerceSession = (activeRequest: typeof request): Promise<void> =>
      getWidgetCommerceSession(activeRequest)
      .then((session) => {
        if (!isActive) return;
        if (!responseMatchesTenant(session, tenantSlug)) {
          if (activeRequest.widgetToken) clearCachedWidgetToken();
          setWidgetCommerceSession(null);
          setWidgetCommerceHistory(null);
          setWidgetCommerceCart(null);
          return;
        }
        if (session?.session?.chat_session_id) {
          persistChatSessionId(session.session.chat_session_id);
        }
        setWidgetCommerceSession(session);
      });

    loadCommerceSession(request)
      .catch(() => {
        if (!isActive) return;
        setWidgetCommerceSession(null);
        setWidgetCommerceHistory(null);
        setWidgetCommerceCart(null);
      });

    return () => {
      isActive = false;
    };
  }, [chatTenantSlug, entityInfo?.onboarding?.mode, resolvedOwnerToken]);

  useEffect(() => {
    let isActive = true;
    const isDemoSession = entityInfo?.onboarding?.mode === "demo_session";
    if (isDemoSession) {
      setWidgetCommerceHistory(null);
      return () => {
        isActive = false;
      };
    }
    const historyEndpoint = readFirstString(
      widgetCommerceSession?.portal?.history_endpoint,
      widgetCommerceSession?.history?.history_endpoint,
      widgetCommerceSession?.history?.endpoint,
    );
    const tenantSlug = sanitizeTenantSlug(commerceTenantSlug);
    const widgetToken = resolveWidgetTokenForTenant(resolvedOwnerToken, tenantSlug);

    // History is user-scoped: do not downgrade a missing/invalid token to an anonymous request.
    if (isDemoSession || !widgetToken) {
      setWidgetCommerceHistory(null);
      return;
    }

    const historyRequest = {
      tenantSlug,
      widgetToken,
      chatSessionId: getOrCreateChatSessionId(),
      anonId: getOrCreateAnonId(),
      widgetSessionToken: widgetCommerceSession?.session?.widget_session_token || null,
    };
    const loadTenantHistory = (activeRequest: typeof historyRequest): Promise<void> =>
      getWidgetTenantHistory(historyEndpoint || null, activeRequest)
      .then((history) => {
        if (isActive) {
          if (!responseMatchesTenant(history, tenantSlug)) {
            if (activeRequest.widgetToken) clearCachedWidgetToken();
            setWidgetCommerceHistory(null);
            return;
          }
          if (history?.session?.chat_session_id) {
            persistChatSessionId(history.session.chat_session_id);
          }
          setWidgetCommerceHistory(history);
        }
      });

    loadTenantHistory(historyRequest)
      .catch(() => {
        if (isActive) setWidgetCommerceHistory(null);
      });

    return () => {
      isActive = false;
    };
  }, [
    commerceTenantSlug,
    resolvedOwnerToken,
    widgetCommerceSession?.history?.endpoint,
    widgetCommerceSession?.history?.history_endpoint,
    widgetCommerceSession?.portal?.history_endpoint,
    widgetCommerceSession?.session?.widget_session_token,
    entityInfo?.onboarding?.mode,
  ]);

  useEffect(() => {
    let isActive = true;
    const isDemoSession = entityInfo?.onboarding?.mode === "demo_session";
    if (isDemoSession || !commerceReadsEnabled) {
      // Without commerce controls nothing on screen would use this snapshot.
      setWidgetCommerceCart(null);
      return () => {
        isActive = false;
      };
    }
    const cartEndpoint = readFirstString(
      widgetCommerceSession?.cart?.summary_endpoint,
      widgetCommerceSession?.cart?.items_endpoint,
      widgetCommerceSession?.cart?.legacy_endpoint,
      widgetCommerceSession?.cart?.endpoint,
    );
    const tenantSlug = sanitizeTenantSlug(commerceTenantSlug);
    const widgetToken = resolveWidgetTokenForTenant(resolvedOwnerToken, tenantSlug);

    if (!cartEndpoint && !tenantSlug && !widgetToken) {
      setWidgetCommerceCart(null);
      return;
    }

    const cartRequest = {
      tenantSlug,
      widgetToken,
      chatSessionId: getOrCreateChatSessionId(),
      anonId: getOrCreateAnonId(),
      widgetSessionToken: widgetCommerceSession?.session?.widget_session_token || null,
    };
    const loadCartSnapshot = (activeRequest: typeof cartRequest, retried = false): Promise<void> =>
      getWidgetCartSnapshot(cartEndpoint || null, activeRequest)
      .then((cart) => {
        if (isActive) {
          if (!responseMatchesTenant(cart, tenantSlug)) {
            if (!retried && activeRequest.widgetToken) {
              clearCachedWidgetToken();
              return loadCartSnapshot({ ...activeRequest, widgetToken: null }, true);
            }
            setWidgetCommerceCart(null);
            return;
          }
          if (cart?.session?.chat_session_id) {
            persistChatSessionId(cart.session.chat_session_id);
          }
          setWidgetCommerceCart(cart);
        }
      });

    loadCartSnapshot(cartRequest)
      .catch(() => {
        if (isActive) setWidgetCommerceCart(null);
      });

    return () => {
      isActive = false;
    };
  }, [
    commerceTenantSlug,
    resolvedOwnerToken,
    widgetCommerceSession?.cart?.endpoint,
    widgetCommerceSession?.cart?.items_endpoint,
    widgetCommerceSession?.cart?.legacy_endpoint,
    widgetCommerceSession?.cart?.summary_endpoint,
    widgetCommerceSession?.session?.widget_session_token,
    entityInfo?.onboarding?.mode,
    commerceReadsEnabled,
  ]);

  useEffect(() => {
    if (!isProfileLoading) return;
    const timeout = setTimeout(() => {
      if (isProfileLoading) {
        applyWidgetFallbackProfile();
        setProfileLoading(false);
      }
    }, 10000);
    return () => clearTimeout(timeout);
  }, [isProfileLoading, applyWidgetFallbackProfile]);

  const containerStyle: React.CSSProperties = useMemo(() => {
    if (mode === "standalone") {
      if (isOpen && isMobileView) {
        return {
          ...resolveMobileOpenViewportStyle(
            mobileVisualViewport.metrics,
            STANDALONE_MOBILE_OPEN_VIEWPORT,
          ),
          zIndex: 999999,
          transition: reduceMotion ? "none" : "opacity 0.18s ease",
          transform: "none",
          borderRadius: 0,
        };
      }

      const shouldHideClosedLauncher = isMobileView && !isOpen && hideClosedLauncherForHeroPreview;
      const baseStyle: React.CSSProperties = {
        right: isMobileView
          ? `calc(env(safe-area-inset-right) + ${closedOffsetRight}px)`
          : `${closedOffsetRight}px`,
        bottom: resolveStandaloneLauncherBottom({
          pathname: location.pathname,
          viewportWidth: viewport.width,
          isMobileView,
          closedOffsetBottom,
        }),
        width: isOpen ? finalOpenWidth : launcherSize,
        height: isOpen ? finalOpenHeight : launcherHeight,
        zIndex: 999999,
        opacity: shouldHideClosedLauncher ? 0 : 1,
        pointerEvents: shouldHideClosedLauncher ? "none" : undefined,
        transition: reduceMotion ? 'none' : 'width 0.3s ease, height 0.3s ease, bottom 0.3s ease, right 0.3s ease, opacity 0.18s ease, transform 0.18s ease',
        // FORCE NONE ON MOBILE TO PREVENT BACKEND INJECTION ISSUES
        transform: isMobileView
          ? shouldHideClosedLauncher
            ? "translateY(10px) scale(0.92)"
            : "none"
          : undefined
      };

      // Specifically override if backend sends scale via other means, though 'style' prop usually wins over external CSS classes unless !important
      // But if backend injects inline style via JS, we need to ensure this React render wins.

      return baseStyle;
    }
    if (mode === "preview") {
      return {
        width: '100%',
        height: '100%',
        position: 'absolute',
        top: 0,
        left: 0,
        overflow: 'hidden',
        zIndex: 10
      };
    }
    if (mode === "iframe") {
      if (isOpen && isMobileView) {
        const iframeMobileFallback: React.CSSProperties = {
          position: "relative",
          width: "100%",
          height: "100dvh",
          minWidth: 0,
          minHeight: 0,
          maxWidth: "min(100%, 100dvw)",
          maxHeight: "100dvh",
          overflow: "hidden",
          transition: reduceMotion ? "none" : "opacity 0.18s ease",
        };
        const resolved = resolveMobileOpenViewportStyle(
          mobileVisualViewport.metrics,
          iframeMobileFallback,
        );
        return mobileVisualViewport.isKeyboardOpen
          ? { ...resolved, position: "fixed", minHeight: 0, zIndex: 999999 }
          : resolved;
      }
      // Open: fill the frame. The host page script decides the frame size with the
      // real viewport; sizes computed in here can be stale (the frame was the bubble).
      if (!isOpen) {
        return {
          position: "relative",
          width: "100%",
          height: "100dvh",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "flex-end",
          padding: `${(IFRAME_LAUNCHER_FRAME - IFRAME_LAUNCHER_SIZE) / 2}px`,
          boxSizing: "border-box",
          overflow: "visible",
          background: "transparent",
        };
      }
      const width = "100%";
      const height = "100dvh";
      return {
        position: "relative",
        width,
        height,
        minWidth: 0,
        minHeight: 0,
        maxWidth: "min(100%, 100dvw)",
        maxHeight: "100dvh",
        overflow: "hidden",
        transition: reduceMotion ? "none" : "width 0.24s ease, height 0.24s ease, opacity 0.18s ease",
      };
    }
    return {};
  }, [mode, isOpen, finalOpenWidth, finalOpenHeight, launcherSize, launcherHeight, isMobileView, mobileVisualViewport.metrics, mobileVisualViewport.isKeyboardOpen, closedOffsetBottom, closedOffsetRight, hideClosedLauncherForHeroPreview, location.pathname, viewport.width, reduceMotion]);

  const panelAnimation = reduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0 },
      }
    : {
        initial: { opacity: 0, scale: 0.95, y: 20, originY: 1 },
        animate: { opacity: 1, scale: 1, y: 0, originY: 1 },
        exit: { opacity: 0, scale: 0.95, y: 20, originY: 1 },
        transition: { type: "spring", stiffness: 350, damping: 30 },
      };

  const motionScale = reduceMotion
    ? 1
    : widgetUx.motionLevel === 'pro'
      ? 1
      : widgetUx.motionLevel === 'minimal'
        ? 0.5
        : 0.75;
  const enableHeavyEffects = widgetUx.motionLevel !== 'low' && !isMobileView && !reduceMotion;

  // Marca blanca: en el widget de una organización el nombre de respaldo es
  // genérico; «Chatboc» queda para las superficies de la plataforma.
  const brandFallbackTitle = isPublicPlatformSurface ? "Chatboc" : "Asistente virtual";
  const headerBrandColors = useMemo(() => (
    isPublicPlatformSurface
      ? null
      // One brand color with a subtle deeper tone of the same hue (a white «end»
      // asks for that tone). The accent is a text color, never the header start.
      : { start: primaryColor || widgetUx.gradientStart, end: "#ffffff" }
  ), [isPublicPlatformSurface, primaryColor, widgetUx.gradientStart]);

  // Published organization identity: mascot, header mesh and typography.
  // Without it (or on the platform surface) the widget keeps the Chatboc look.
  const brandIdentity = useMemo(
    () => (isPublicPlatformSurface ? null : readPublicBrandIdentity(entityInfo?.brand_identity)),
    [entityInfo?.brand_identity, isPublicPlatformSurface],
  );
  const brandHeaderBackground = useMemo(
    // A multicolor mesh from the logo turns muddy behind white text: the header
    // keeps the single brand color. The mascot still carries the logo palette.
    () => null as string | null,
    [],
  );
  const usesBrandBot = brandIdentity?.avatarStyle === "brand_bot";
  const renderBrandAvatar = useCallback<RenderBrandAvatar>(
    (state, size, still) => (brandIdentity && usesBrandBot ? (
      <BrandBotAvatar
        palette={brandIdentity.palette}
        gradientStops={brandIdentity.gradientStops}
        faceColor={brandIdentity.textColor}
        state={state}
        size={size}
        reducedMotion={reduceMotion}
        still={still}
      />
    ) : null),
    [brandIdentity, usesBrandBot, reduceMotion],
  );

  const launcherPalette = useMemo(() => {
    const primary = primaryColor || widgetUx.gradientEnd || "hsl(var(--primary))";
    const accent = accentColor || widgetUx.gradientStart || "hsl(var(--secondary))";
    return { primary, accent };
  }, [primaryColor, accentColor, widgetUx.gradientEnd, widgetUx.gradientStart]);

  const presetVisualProfile = useMemo(() => {
    const preset = (widgetUx.preset || '').toLowerCase();
    if (preset.includes('civic')) {
      return {
        closedShadowDark: "0 16px 40px rgba(15,23,42,0.55), 0 0 0 2px rgba(148,163,184,0.35)",
        closedShadowLight: "0 14px 34px rgba(15,23,42,0.22), 0 0 0 2px rgba(203,213,225,0.75)",
        panelGradient: 'linear-gradient(155deg, color-mix(in oklab, white 88%, transparent), color-mix(in oklab, #dbeafe 24%, transparent))',
      };
    }
    if (preset.includes('commerce') || preset.includes('neon')) {
      return {
        closedShadowDark: "0 18px 42px rgba(91,33,182,0.6), 0 0 0 2px rgba(244,114,182,0.28)",
        closedShadowLight: "0 16px 36px rgba(168,85,247,0.28), 0 0 0 2px rgba(244,114,182,0.35)",
        panelGradient: 'linear-gradient(155deg, color-mix(in oklab, white 86%, transparent), color-mix(in oklab, #fae8ff 26%, transparent))',
      };
    }
    return {
      closedShadowDark: "0 16px 44px rgba(15,23,42,0.65), 0 0 0 2px rgba(255,255,255,0.12)",
      closedShadowLight: "0 14px 34px rgba(15,23,42,0.26), 0 0 0 2px rgba(255,255,255,0.6)",
      panelGradient: 'linear-gradient(155deg, color-mix(in oklab, white 84%, transparent), color-mix(in oklab, hsl(var(--card)) 90%, transparent))',
    };
  }, [widgetUx.preset]);

  const buttonAnimation = reduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0 },
      }
    : {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.18 * motionScale, ease: "easeOut" },
      };

  useEffect(() => {
    if (mode === 'iframe' && typeof window !== 'undefined') {
      const dimensions = isOpen
        ? { width: finalOpenWidth, height: finalOpenHeight }
        : { width: launcherSize, height: launcherHeight };
      window.parent.postMessage({
        type: 'CHATBOC_RESIZE',
        widgetId,
        dimensions,
        isOpen: isOpen
      }, '*');
    }
  }, [finalOpenHeight, finalOpenWidth, isOpen, launcherHeight, launcherSize, mode, widgetId]);

  // MOVED: duplicateInstance check is now at the end to prevent Hook Violation
  if (duplicateInstance) {
    return null;
  }

  // On a phone the embedded reader fills the column, and a second assistant
  // floating over it covers the edge of its options. While closed, the launcher
  // steps aside there. On a wider screen there is room for both, and the
  // launcher with its mascot stays. An open conversation is never taken away, and an
  // organization that forces its greeting keeps the launcher that carries it.
  if (
    mode === "standalone" && isMobileView && embeddedInstitutionalReader && !isOpen &&
    entityInfo?.force_proactive !== true
  ) {
    return null;
  }

  if (mode === "standalone" || mode === "iframe" || mode === "preview") {
    return (
      <MotionConfig reducedMotion={reduceMotion ? "always" : "never"}>
      <div
        ref={widgetContainerRef}
        data-testid="chat-widget"
        data-mode={mode}
        data-default-open={defaultOpen}
        data-widget-id={widgetId}
        data-owner-token={ownerToken}
        data-tipo-chat={tipoChat}
        data-initial-rubro={initialRubro}
        data-widget-preset={widgetUx.preset}
        data-motion-level={widgetUx.motionLevel}
        data-glassmorphism={String(widgetUx.glassmorphism)}
        data-logo-ring={String(widgetUx.logoRing)}
        data-gradient-start={widgetUx.gradientStart}
        data-gradient-end={widgetUx.gradientEnd}
        data-typing-animation={reduceMotion ? "none" : widgetUx.typingAnimation}
        data-bubble-animation={reduceMotion ? "none" : widgetUx.bubbleAnimation}
        data-launcher-animation={widgetUx.launcherAnimation}
        data-message-enter-animation={reduceMotion ? "none" : widgetUx.messageEnterAnimation}
        data-logo-badge-style={widgetUx.logoBadgeStyle}
        data-cursor-trail={String(widgetUx.cursorTrail)}
        data-ambient-particles={String(widgetUx.ambientParticles)}
        data-support-live-chat={String(Boolean(supportChannels?.live_chat?.realtime && realtimeConfig.socketEnabled))}
        data-support-whatsapp={String(
          Boolean(supportChannels?.whatsapp?.enabled && supportChannels?.whatsapp?.realtime_bridge),
        )}
        data-realtime-model={realtimeConfig.model || ''}
        data-realtime-fallback-model={realtimeConfig.fallbackModel || ''}
        data-realtime-voice={realtimeConfig.voice || ''}
        data-realtime-transport={realtimeConfig.transport || ''}
        data-realtime-profile={realtimeConfig.profile || ''}
        data-realtime-voice-enabled={String(Boolean(realtimeConfig.voiceEnabled))}
        data-realtime-video-enabled={String(Boolean(realtimeConfig.videoEnabled))}
        data-realtime-live-video-analysis={String(Boolean(realtimeConfig.liveVideoAnalysis))}
        data-avatar-enabled={String(Boolean(realtimeConfig.avatarEnabled))}
        data-avatar-contract-version={realtimeConfig.avatarContractVersion || ''}
        data-avatar-type={realtimeConfig.avatarType || 'robot'}
        data-avatar-persona={realtimeConfig.avatarPersona || ''}
        data-avatar-display-name={realtimeConfig.avatarDisplayName || ''}
        data-avatar-state-source={realtimeConfig.avatarStateSource || ''}
        data-realtime-voice-label={realtimeConfig.voiceLabel || ''}
        data-realtime-video-label={realtimeConfig.videoLabel || ''}
        data-avoids-portal-bottom-nav={String(avoidsPortalBottomNavigation)}
        data-mobile-keyboard-open={String(mobileVisualViewport.isKeyboardOpen)}
        data-launcher-hidden={String(mode === "standalone" && isMobileView && !isOpen && hideClosedLauncherForHeroPreview)}
        className={cn(
          "chatboc-container flex flex-col",
          mode === "standalone"
            ? "fixed z-[999999] items-end justify-end"
            : "w-full h-full"
        )}
        style={containerStyle}
        onMouseMove={(event) => {
          if (!widgetUx.cursorTrail || !enableHeavyEffects) return;
          const rect = widgetContainerRef.current?.getBoundingClientRect();
          if (!rect) return;
          setCursorTrailPoint({ x: event.clientX - rect.left, y: event.clientY - rect.top });
        }}
      >
        {widgetUx.cursorTrail && enableHeavyEffects && cursorTrailPoint ? (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute z-10 h-20 w-20 rounded-full"
            style={{
              left: cursorTrailPoint.x - 40,
              top: cursorTrailPoint.y - 40,
              background: `radial-gradient(circle, ${launcherPalette.accent}40 0%, transparent 70%)`,
              filter: 'blur(8px)',
            }}
            animate={{ opacity: [0.25, 0.45, 0.25] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          />
        ) : null}

        {widgetUx.ambientParticles && enableHeavyEffects ? (
          <div className="pointer-events-none absolute inset-0 overflow-hidden z-[1]">
            {[0, 1, 2, 3].map((particle) => (
              <motion.span
                key={`ambient-${particle}`}
                className="absolute h-2 w-2 rounded-full bg-primary/35"
                style={{ left: `${18 + particle * 19}%`, top: `${22 + (particle % 2) * 28}%` }}
                animate={{ y: [-4, 8, -4], opacity: [0.15, 0.5, 0.15] }}
                transition={{ duration: 3 + particle * 0.7, repeat: Infinity, ease: 'easeInOut' }}
              />
            ))}
          </div>
        ) : null}

        {isOpen && a11yPrefs.dyslexia && <ReadingRuler />}
        {isProfileLoading && isOpen ? (
          <div
            ref={openPanelRef}
            id={`${widgetId}-panel`}
            role="dialog"
            aria-modal="true"
            aria-label={loadingAssistantLabel}
            aria-busy="true"
            tabIndex={-1}
            onKeyDown={handleOpenPanelKeyDown}
            className={cn(
              "h-full min-h-0 w-full overflow-hidden rounded-[inherit] bg-card text-card-foreground",
              isStandaloneMobileOpen ? "border-0 shadow-none" : "border border-border/60 shadow-xl",
            )}
          >
            {isOpen ? (
              <div className="flex h-full min-h-0 flex-col">
                <ChatHeader
                  onClose={toggleChat}
                  showProfile={false}
                  logoUrl={headerLogoUrl || customLauncherLogoUrl || getChatbocBotAvatar(isDarkMode)}
                  title={headerTitle}
                  fallbackTitle={brandFallbackTitle}
                  brandColors={headerBrandColors}
                  subtitle={headerSubtitle}
                  compactActions={isMobileView}
                  isLoading={isHeaderIdentityLoading}
                />
                <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
                  <div className="h-8 w-8 rounded-full border-4 border-primary border-t-transparent motion-safe:animate-spin"></div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{loadingAssistantLabel}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Preparando mensajes, menú y accesibilidad.</p>
                  </div>
                </div>
                <div className="h-20 shrink-0 border-t border-border/60 bg-card/95 p-3">
                  <div className="h-11 rounded-[22px] border border-border/70 bg-background" />
                </div>
              </div>
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-full">
                <div className="h-6 w-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              </div>
            )}
          </div>
        ) : profileError && isOpen ? (
          <div
            ref={openPanelRef}
            id={`${widgetId}-panel`}
            role="dialog"
            aria-modal="true"
            aria-label="No pudimos abrir el asistente"
            tabIndex={-1}
            onKeyDown={handleOpenPanelKeyDown}
            className="flex h-full w-full flex-col overflow-hidden rounded-[inherit] bg-card"
          >
            <ChatHeader
              onClose={toggleChat}
              showProfile={false}
              logoUrl={headerLogoUrl || customLauncherLogoUrl || getChatbocBotAvatar(isDarkMode)}
              title={headerTitle}
              fallbackTitle={brandFallbackTitle}
              brandColors={headerBrandColors}
              subtitle={headerSubtitle}
              compactActions={isMobileView}
            />
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center" role="alert">
              <p className="font-semibold text-foreground">No pudimos abrir el asistente</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">{profileError}</p>
            </div>
          </div>
        ) : (
          <SafeAnimatePresence mode="wait" initial={false}>
            {isOpen ? (
            <motion.div
              ref={openPanelRef}
              key="chatboc-panel-open"
              className={cn(commonPanelStyles, "w-full h-full", !isStandaloneMobileOpen && "shadow-xl")}
              role="dialog"
              aria-modal="true"
              // White label: assistive technology hears the organization's assistant (the
              // visible header title); the platform name is only the fallback.
              aria-label={(typeof headerTitle === "string" && headerTitle.trim()) || (isPublicPlatformSurface ? "Chatboc asistente virtual" : "Asistente virtual")}
              id={`${widgetId}-panel`}
              tabIndex={-1}
              onKeyDown={handleOpenPanelKeyDown}
              style={{
                  borderRadius: isMobileView
                    ? "0"
                    : (borderRadius !== undefined ? `${borderRadius}px` : "16px"),
                  // Embedded on another site the panel is always solid and legible.
                  background: chatBackground || (widgetUx.glassmorphism && mode !== "iframe"
                    ? presetVisualProfile.panelGradient
                    : "hsl(var(--card))"),
                  backdropFilter: widgetUx.glassmorphism && mode !== "iframe" ? 'blur(10px) saturate(120%)' : undefined,
              }}
              {...panelAnimation}
            >
              {(view === "register" || view === "login" || view === "user" || view === "info") && (
                <Suspense
                  fallback={
                    <div className="w-full h-14 flex items-center justify-center border-b border-border/40">
                      <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                  }
                >
                  <ChatHeader
                    onClose={toggleChat}
                    onBack={() => setView("chat")}
                    showProfile={false}
                    muted={muted}
                    onToggleSound={toggleMuted}
                    onCart={shouldExposeCommerceControls ? openCart : undefined}
                    cartCount={shouldExposeCommerceControls ? effectiveCartCount : 0}
                    logoUrl={headerLogoUrl || customLauncherLogoUrl || entityInfo?.logo_url || getChatbocBotAvatar(isDarkMode)}
                    title={headerTitle}
                    fallbackTitle={brandFallbackTitle}
                    brandColors={headerBrandColors}
                    subtitle={headerSubtitle}
                    logoAnimation={logoAnimation}
                    onA11yChange={setA11yPrefs}
                    accessibilityHints={effectiveUiHints?.accessibility ?? null}
                    supportChannels={supportChannels}
                  />
                </Suspense>
              )}
              {view === "register" || view === "login" || view === "user" || view === "info" ? (
                <Suspense
                  fallback={
                    <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-card rounded-2xl px-6 text-center">
                      <div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                      <p className="text-sm font-semibold text-foreground">Cargando panel</p>
                    </div>
                  }
                >
                  {view === "register" ? <ChatUserRegisterPanel onSuccess={handleAuthSuccess} onShowLogin={() => setView("login")} entityToken={resolvedOwnerToken ?? undefined} />
                    : view === "login" ? <ChatUserLoginPanel onSuccess={handleAuthSuccess} onShowRegister={() => setView("register")} entityToken={resolvedOwnerToken ?? undefined} />
                    : view === "user" ? <ChatUserPanel onClose={() => setView("chat")} />
                    : <EntityInfoPanel info={entityInfo} onClose={() => setView("chat")} />}
                </Suspense>
              ) : (
                <Suspense
                  fallback={
                    <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-card rounded-2xl px-6 text-center">
                      <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                      <p className="text-sm font-semibold text-foreground">Cargando conversación</p>
                    </div>
                  }
                >
                  {(isPublicDemoSurveyRoute && !publicDemoScopeReady) || isRetiringPublicDemoSession ? (
                    <div
                      className="flex h-full w-full flex-col items-center justify-center gap-4 rounded-2xl bg-card px-7 text-center"
                      role={!isRetiringPublicDemoSession && (platformSelectionError || !publicDemoSurveyBootstrap) ? "alert" : "status"}
                      aria-live="polite"
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
                        <span className="text-xl" aria-hidden="true">✓</span>
                      </div>
                      <div className="max-w-sm space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
                          Sesión protegida
                        </p>
                        <h3 className="text-base font-semibold text-foreground">
                          {isRetiringPublicDemoSession
                            ? "Actualizando el contexto del chat"
                            : !publicDemoSurveyBootstrap
                            ? "El enlace de la demo está incompleto"
                            : platformSelectionError
                              ? "No pudimos validar la demo"
                              : "Preparando la conversación segura"}
                        </h3>
                        <p className="text-sm leading-6 text-muted-foreground">
                          {isRetiringPublicDemoSession
                            ? "Estamos cerrando la sesión de demostración antes de continuar."
                            : !publicDemoSurveyBootstrap
                            ? "Abrí nuevamente la demo desde su enlace oficial para identificar la organización."
                            : platformSelectionError
                              ? platformSelectionError
                              : "Estamos vinculando el chat, los archivos y las respuestas con la organización correcta."}
                        </p>
                      </div>
                      {!isRetiringPublicDemoSession && publicDemoSurveyBootstrap && platformSelectionError ? (
                        <button
                          type="button"
                          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                          onClick={() => {
                            autoDemoBootstrapAttemptRef.current = null;
                            setPlatformSelectionError(null);
                            setPublicDemoBootstrapRetryNonce((value) => value + 1);
                          }}
                        >
                          Reintentar conexión
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    <ChatPanel
                    key={`chat-panel-${chatPanelResetKey}`}
                    mode={mode === "preview" ? "standalone" : mode}
                    widgetId={widgetId}
                    entityToken={resolvedOwnerToken ?? undefined}
                    quickMenu={entityInfo?.quick_menu}
                    defaultMenu={
                      entityInfo?.default_menu ||
                      entityInfo?.widget_onboarding?.default_menu ||
                      chatBootstrap?.default_menu ||
                      null
                    }
                    onboarding={entityInfo?.onboarding ?? null}
                    uiHints={effectiveUiHints}
                    commerceSession={shouldExposeCommerceControls ? widgetCommerceSession : null}
                    commerceHistory={shouldExposeCommerceControls ? widgetCommerceHistory : null}
                    chatBootstrap={chatBootstrap}
                    rubroTools={
                      entityInfo?.rubro_tools ||
                      entityInfo?.business_tools ||
                      entityInfo?.operational_tools ||
                      entityInfo?.tools ||
                      entityInfo?.toolkit ||
                      null
                    }
                    onOpenCatalog={shouldExposeCommerceControls ? () => openCart("catalog") : undefined}
                    onOpenPortal={openPortal}
                    onPlatformSelection={handlePlatformSelection}
                    onChooseAnotherDemo={activeDemoTenantSlug && platformStartRef.current ? handleChooseAnotherDemo : undefined}
                    platformSelectionLoadingId={platformSelectionLoadingId}
                    platformSelectionError={platformSelectionError}
                    leadCapture={entityInfo?.lead_capture ?? entityInfo?.experience_blueprint?.lead_capture ?? null}
                    mediaCapabilities={entityInfo?.media_capabilities ?? entityInfo?.experience_blueprint?.media_capabilities ?? null}
                    conversionCtas={entityInfo?.conversion_ctas ?? entityInfo?.experience_blueprint?.conversion_ctas ?? null}
                    animationTokens={entityInfo?.animation_tokens ?? null}
                    emptyStates={entityInfo?.empty_states ?? entityInfo?.experience_blueprint?.empty_states ?? undefined}
                    experienceBlueprint={entityInfo?.experience_blueprint ?? {
                      first_visit: entityInfo?.first_visit ?? null,
                      sample_conversations: entityInfo?.sample_conversations ?? [],
                      trust_signals: entityInfo?.trust_signals ?? [],
                      lead_capture: entityInfo?.lead_capture ?? null,
                      media_capabilities: entityInfo?.media_capabilities ?? null,
                      conversion_ctas: entityInfo?.conversion_ctas ?? null,
                      animation_tokens: entityInfo?.animation_tokens ?? null,
                      empty_states: entityInfo?.empty_states ?? undefined,
                    }}
                    tenantSlug={chatTenantSlug}
                    openWidth={finalOpenWidth}
                    openHeight={finalOpenHeight}
                    onClose={toggleChat}
                    tipoChat={resolvedTipoChat}
                    onRequireAuth={() => setView("register")}
                    onShowLogin={() => setView("login")}
                    onShowRegister={() => setView("register")}
                    onOpenUserPanel={openUserPanel}
                    muted={muted}
                    onToggleSound={toggleMuted}
                    onCart={shouldExposeCommerceControls ? openCart : undefined}
                    cartCount={shouldExposeCommerceControls ? effectiveCartCount : 0}
                    selectedRubro={selectedRubro ?? entityDefaultRubro}
                    onRubroSelect={handleRubroSelect}
                    catalogCard={shouldExposeCommerceControls ? catalogCard : undefined}
                    headerLogoUrl={headerLogoUrl || customLauncherLogoUrl || entityInfo?.logo_url || getChatbocBotAvatar(isDarkMode)}
                    welcomeTitle={headerTitle}
                    welcomeSubtitle={headerSubtitle}
                    fallbackTitle={brandFallbackTitle}
                    brandColors={headerBrandColors}
                    brandHeaderBackground={brandHeaderBackground}
                    renderBrandAvatar={usesBrandBot ? renderBrandAvatar : null}
                    bubbleStyle={brandIdentity?.bubbleStyle}
                    logoAnimation={logoAnimation}
                    typingAnimation={widgetUx.typingAnimation}
                    bubbleAnimation={widgetUx.bubbleAnimation}
                    messageEnterAnimation={widgetUx.messageEnterAnimation}
                    logoBadgeStyle={widgetUx.logoBadgeStyle}
                    supportChannels={supportChannels}
                    realtimeConfig={realtimeConfig}
                    realtimeVoice={realtimeVoice}
                    onA11yChange={setA11yPrefs}
                    a11yPrefs={a11yPrefs}
                    />
                  )}
                </Suspense>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="chatboc-panel-closed"
              className="relative w-full h-full"
              style={mode === "iframe" ? { width: IFRAME_LAUNCHER_SIZE, height: IFRAME_LAUNCHER_SIZE, flex: "none" } : undefined}
            >
              <Suspense fallback={null}>
                  <ProactiveBubble
                    message={proactiveGreeting.message?.text || ""}
                    onClick={handleProactiveClick}
                    onDismiss={dismissProactiveGreeting}
                    onInteractionChange={proactiveGreeting.setInteracting}
                    visible={showProactiveBubble}
                  />
              </Suspense>
              {showCatalogCta && !showProactiveBubble && !proactiveGreeting.externalEditorFocused && (
                <motion.button
                  type="button"
                  className="absolute right-0 text-sm bg-background border rounded-lg shadow-lg px-3 py-2 dark:bg-slate-800 dark:border-slate-700"
                  style={{ bottom: "calc(100% + 8px)" }}
                  initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.95 }}
                  animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.95 }}
                  transition={{ duration: reduceMotion ? 0 : 0.3 }}
                  onClick={() => {
                    if (catalogLinks?.view_url) {
                      window.open(catalogLinks.view_url, "_blank");
                    }
                  }}
                >
                  {catalogCtaLabel}
                </motion.button>
              )}
              <motion.button
                ref={registerLauncherButton}
                key="chatboc-toggle-btn"
                className={cn(
                  commonButtonStyles,
                  "chatboc-agent-launcher group relative w-full h-full overflow-hidden border border-white/35",
                  mode === "iframe" && !reduceMotion && "chatboc-launcher-alive",
                )}
                style={{
                  borderRadius: "50%",
                  boxShadow: mode === "iframe"
                    ? "0 6px 16px rgba(15, 23, 42, 0.22), 0 0 0 1px rgba(255,255,255,0.9)"
                    : isDarkMode
                      ? "0 18px 42px rgba(2, 6, 23, 0.62), 0 0 0 1px rgba(125,176,255,0.24)"
                      : "0 16px 34px rgba(15, 43, 110, 0.26), 0 0 0 1px rgba(255,255,255,0.76)",
                }}
                {...buttonAnimation}
                whileHover={{ scale: 1 }}
                whileTap={{ scale: 1 }}
                onClick={toggleChat}
                data-launcher-mode={mode}
                aria-busy={isHeaderIdentityLoading || undefined}
                aria-label={isHeaderIdentityLoading ? "Abrir el asistente" : `Abrir el asistente ${headerTitle || brandFallbackTitle}`}
                aria-controls={`${widgetId}-panel`}
                aria-expanded="false"
                aria-haspopup="dialog"
                title={isHeaderIdentityLoading ? "Abrir el asistente" : `Abrir ${headerTitle || brandFallbackTitle}`}
              >
                {usesBrandBot && brandIdentity ? (
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-white/95 dark:bg-slate-900/90">
                    <BrandBotAvatar
                      palette={brandIdentity.palette}
                      gradientStops={brandIdentity.gradientStops}
                      faceColor={brandIdentity.textColor}
                      state="idle"
                      size="78%"
                      reducedMotion={reduceMotion}
                    />
                  </span>
                ) : <img
                  src={launcherImageSrc}
                  alt=""
                  aria-hidden="true"
                  loading="eager"
                  decoding="async"
                  className="h-full w-full object-contain drop-shadow-[0_8px_18px_rgba(0,35,110,0.28)]"
                  onError={() =>
                    setLauncherImageSrc(
                      launcherImageSrc === CHATBOC_WIDGET_STATIC
                          ? CHATBOC_WIDGET_PNG_FALLBACK
                          : launcherImageSrc === CHATBOC_WIDGET_PNG_FALLBACK
                            ? CHATBOC_WIDGET_FALLBACK
                          : customLauncherLogoUrl || entityInfo?.logo_url || getChatbocBotAvatar(isDarkMode),
                    )
                  }
                />}
                {mode === "iframe" ? (
                  <span aria-hidden="true" className="chatboc-launcher-online pointer-events-none absolute bottom-[6%] right-[6%] h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
                ) : null}
                {mode !== "iframe" && !isMobileView && !isOpen && !isHeaderIdentityLoading ? (
                  <span className="pointer-events-none absolute -top-10 right-0 whitespace-nowrap rounded-lg border border-border/70 bg-background/95 px-3 py-1.5 text-[11px] font-semibold text-foreground opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                    {headerTitle || brandFallbackTitle} · Asistente digital
                  </span>
                ) : null}
              </motion.button>
            </motion.div>
            )}
          </SafeAnimatePresence>
        )}
      </div>
      </MotionConfig>
    );
  }

  return null;
};

export default ChatWidgetInner;
