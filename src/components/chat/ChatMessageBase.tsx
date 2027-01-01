// src/components/chat/ChatMessageBase.tsx
import React, { useState, useMemo, useEffect, useRef } from "react";
import { Boton, Message, SendPayload, StructuredContentItem } from "@/types/chat";
import ChatButtons from "./ChatButtons";
import InstitutionalChatMessage from './InstitutionalChatMessage';
import CategorizedButtons from "./CategorizedButtons";
import AudioPlayer from "./AudioPlayer";
import { motion, useReducedMotionConfig } from "framer-motion";
import ChatbocLogoAnimated from "./ChatbocLogoAnimated";
import { ChatStreamRenderer, PolicyBanner } from './stream';
import sanitizeMessageHtml from "@/utils/sanitizeMessageHtml";
import { simplify } from "@/lib/simplify";
import { readAccessibilityPrefs } from "./AccessibilityToggle";
import AttachmentPreview from "./AttachmentPreview";
import {
  AttachmentInfo,
  deriveAttachmentInfo,
  deriveAttachmentInfoFromPayload,
} from "@/utils/attachment";
import MessageBubble from "./MessageBubble";
import type { RenderBrandAvatar } from "./BrandBotAvatar";
import EventCard from './EventCard';
import SocialLinks from './SocialLinks';
import { useTenant } from "@/context/TenantContext";
import { buildTenantAwareUrl } from "@/utils/tenantUrls";
import openExternalLink from "@/utils/openExternalLink";

import { useUser } from "@/hooks/useUser";
import { User as UserIcon, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import InteractiveMenu from "./InteractiveMenu";
import CatalogShareCard from "./CatalogShareCard";
import ConfirmationCard from "./ConfirmationCard";
import { extractSmartHint } from "@/utils/smartHints";
import ProductCard from "@/components/product/ProductCard";
import { trackFrontendEvent } from '@/utils/frontendTelemetry';
import IdentityAvatar from "@/components/identity/IdentityAvatar";
import { resolveConsentedAvatar } from "@/utils/avatarConsent";

function normalizeAttachments(msg: any): AttachmentInfo[] {
  const results: AttachmentInfo[] = [];
  const pushAttachment = (raw: any, fallbackName = 'archivo_adj') => {
    const info = deriveAttachmentInfoFromPayload(raw, fallbackName);
    if (!info) return;

    const isDuplicate = results.some((item) => item.url === info.url);
    if (!isDuplicate) {
      results.push(info);
    }
  };

  if (msg?.attachmentInfo && msg.attachmentInfo.url && msg.attachmentInfo.name) {
    pushAttachment(msg.attachmentInfo, msg.attachmentInfo.name);
  }

  const attachmentsList = msg?.attachments || msg?.adjuntos || msg?.archivos_adjuntos;

  if (Array.isArray(attachmentsList) && attachmentsList.length > 0) {
    attachmentsList.forEach((att: any, index: number) => pushAttachment(att, `archivo_${index + 1}`));
  }
  return results;
}

const LINK_LABEL_MAX_LENGTH = 48;
const FALLBACK_URL_BASE = "https://chatboc.local";
const URL_TEXT_REGEX = /((?:https?:\/\/|www\.)[^\s<>"]+)/gi;

const createDomParser = () => {
  if (typeof window !== "undefined" && typeof window.DOMParser !== "undefined") {
    return new window.DOMParser();
  }
  if (typeof DOMParser !== "undefined") {
    return new DOMParser();
  }
  return null;
};

const normaliseUrlForKey = (url: string) => {
  try {
    const parsed = new URL(url, url.startsWith("http") ? undefined : FALLBACK_URL_BASE);
    return parsed.href.replace(/\/+$/, "").toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
};

const stableSerialize = (value: unknown): string => {
  const cache = new WeakSet<object>();

  const normalise = (input: unknown): unknown => {
    if (input === null) return null;
    if (typeof input === "bigint") return input.toString();
    if (typeof input !== "object") return input;

    if (cache.has(input as object)) {
      return "[Circular]";
    }

    cache.add(input as object);

    if (Array.isArray(input)) {
      const arr = input.map((item) => normalise(item));
      cache.delete(input as object);
      return arr;
    }

    if (input instanceof Date) {
      cache.delete(input as object);
      return input.toISOString();
    }

    if (typeof (input as { toJSON?: () => unknown }).toJSON === "function") {
      try {
        const jsonValue = (input as { toJSON: () => unknown }).toJSON();
        cache.delete(input as object);
        return normalise(jsonValue);
      } catch {
        cache.delete(input as object);
        return "[Invalid toJSON]";
      }
    }

    const sortedKeys = Object.keys(input as Record<string, unknown>).sort();
    const normalisedEntries: Record<string, unknown> = {};

    sortedKeys.forEach((key) => {
      normalisedEntries[key] = normalise((input as Record<string, unknown>)[key]);
    });

    cache.delete(input as object);

    return normalisedEntries;
  };

  try {
    return JSON.stringify(normalise(value));
  } catch {
    return String(value);
  }
};

const normalizeUrlFromText = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;
  const cleaned = trimmed.replace(/[),.]+$/, "");

  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  if (/^www\./i.test(cleaned)) return `https://${cleaned}`;

  return cleaned;
};

const autoLinkifyHtml = (html: string): string => {
  if (!html) return html;

  URL_TEXT_REGEX.lastIndex = 0;

  const parser = createDomParser();
  if (!parser) {
    return html.replace(URL_TEXT_REGEX, (match) => {
      const normalized = normalizeUrlFromText(match);
      return `<a href="${normalized}">${match}</a>`;
    });
  }

  try {
    const doc = parser.parseFromString(`<div>${html}</div>`, "text/html");
    const container = doc.body.firstElementChild as HTMLElement | null;
    if (!container) return html;

    const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const nodesToProcess: Text[] = [];

    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      URL_TEXT_REGEX.lastIndex = 0;
      if (node?.nodeValue && URL_TEXT_REGEX.test(node.nodeValue)) {
        nodesToProcess.push(node);
      }
    }

    nodesToProcess.forEach((textNode) => {
      const original = textNode.nodeValue || "";
      const fragment = doc.createDocumentFragment();
      let lastIndex = 0;

      URL_TEXT_REGEX.lastIndex = 0;
      original.replace(URL_TEXT_REGEX, (match, _group, offset) => {
        if (offset > lastIndex) {
          fragment.appendChild(doc.createTextNode(original.slice(lastIndex, offset)));
        }

        const anchor = doc.createElement("a");
        const normalized = normalizeUrlFromText(match);
        anchor.setAttribute("href", normalized);
        anchor.setAttribute("target", "_blank");
        anchor.setAttribute("rel", "noopener noreferrer");
        anchor.textContent = match;
        fragment.appendChild(anchor);

        lastIndex = offset + match.length;
        return match;
      });

      if (lastIndex < original.length) {
        fragment.appendChild(doc.createTextNode(original.slice(lastIndex)));
      }

      textNode.replaceWith(fragment);
    });

    return container.innerHTML;
  } catch {
    return html;
  }
};

const describeUrl = (href?: string | null) => {
  if (!href) return { hostname: "", path: "" };
  try {
    const parsed = new URL(href, href.startsWith("http") ? undefined : FALLBACK_URL_BASE);
    const hostname = parsed.hostname.replace(/^www\./i, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return { hostname, path };
  } catch {
    return { hostname: href, path: "" };
  }
};

const buttonKey = (button: Boton): string => {
  const keyParts: string[] = [];

  if (typeof button.action === "string" && button.action.trim()) {
    keyParts.push(`action:${button.action.trim().toLowerCase()}`);
  }

  if (typeof button.action_id === "string" && button.action_id.trim()) {
    keyParts.push(`action_id:${button.action_id.trim().toLowerCase()}`);
  }

  if (typeof button.accion_interna === "string" && button.accion_interna.trim()) {
    keyParts.push(`internal:${button.accion_interna.trim().toLowerCase()}`);
  }

  if (typeof button.url === "string" && button.url.trim()) {
    keyParts.push(`url:${normaliseUrlForKey(button.url)}`);
  }

  if (typeof button.texto === "string" && button.texto.trim()) {
    keyParts.push(`text:${button.texto.trim().toLowerCase()}`);
  }

  if (typeof button.payload !== "undefined") {
    keyParts.push(`payload:${stableSerialize(button.payload)}`);
  }

  if (!keyParts.length) {
    return Math.random().toString(36);
  }

  return keyParts.join("|");
};

const formatLinkLabel = (rawText: string | null | undefined, href: string): string => {
  const normalizedHref = href?.trim?.() ?? "";
  const cleanedText = rawText?.replace(/\s+/g, " ")?.trim() ?? "";

  const textLooksLikeUrl = cleanedText.length > 0 &&
    cleanedText.replace(/\/?$/, "").toLowerCase() === normalizedHref.replace(/\/?$/, "").toLowerCase();

  let candidate = cleanedText || normalizedHref;

  if (!cleanedText || cleanedText.length > LINK_LABEL_MAX_LENGTH || textLooksLikeUrl) {
    try {
      const url = new URL(normalizedHref, normalizedHref.startsWith("http") ? undefined : FALLBACK_URL_BASE);
      const hostname = url.hostname.replace(/^www\./i, "");
      const firstSegment = url.pathname.split("/").filter(Boolean)[0];
      candidate = firstSegment ? `${hostname} / ${firstSegment}` : hostname || normalizedHref;
    } catch {
      candidate = cleanedText || normalizedHref;
    }
  }

  if (candidate.length > LINK_LABEL_MAX_LENGTH) {
    return `${candidate.slice(0, LINK_LABEL_MAX_LENGTH - 3)}…`;
  }

  return candidate;
};

const extractLinkButtons = (
  html: string
): { cleanedHtml: string; linkButtons: Boton[] } => {
  if (!html) {
    return { cleanedHtml: "", linkButtons: [] };
  }

  const parser = createDomParser();
  if (!parser) {
    return { cleanedHtml: html, linkButtons: [] };
  }

  try {
    const doc = parser.parseFromString(`<div>${html}</div>`, "text/html");
    const container = doc.body.firstElementChild as HTMLElement | null;
    if (!container) {
      return { cleanedHtml: html, linkButtons: [] };
    }

    const anchors = Array.from(container.querySelectorAll("a"));
    const derivedButtons: Boton[] = [];

    anchors.forEach((anchor) => {
      const href = anchor.getAttribute("href");
      if (!href) {
        return;
      }
      const label = formatLinkLabel(anchor.textContent, href);
      derivedButtons.push({ texto: label, url: href });
      const replacement = doc.createElement("span");
      replacement.textContent = label;
      replacement.className = "chat-link-placeholder";
      anchor.replaceWith(replacement);
    });

    return {
      cleanedHtml: container.innerHTML,
      linkButtons: derivedButtons,
    };
  } catch {
    return { cleanedHtml: html, linkButtons: [] };
  }
};

// Framer's existing VisualElement can retain its mount-time motion policy.
// Explicit rendering also keeps an in-progress transform still without remounting content.
const stationaryTransform = () => "none";

// --- Avatares (reutilizados de ChatMessagePyme/Municipio) ---
const AvatarBot: React.FC<{ isTyping: boolean; logoUrl?: string; logoAnimation?: string; reducedMotion: boolean }> = ({
  isTyping,
  logoUrl,
  logoAnimation,
  reducedMotion,
}) => (
  <motion.div
    initial={reducedMotion ? false : { scale: 0.8, opacity: 0 }}
    animate={{ scale: 1, opacity: 1 }}
    transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 20, delay: 0.1 }}
    transformTemplate={reducedMotion ? stationaryTransform : undefined}
    className="flex-shrink-0 w-8 h-8 flex items-center justify-center bg-muted rounded-full shadow"
  >
    {logoUrl ? (
      <img
        src={logoUrl}
        alt="Bot"
        className="w-6 h-6 rounded-full"
        style={{ animation: reducedMotion ? "none" : logoAnimation || undefined }}
      />
    ) : (
      <ChatbocLogoAnimated
        size={24}
        smiling={isTyping && !reducedMotion}
        movingEyes={isTyping && !reducedMotion}
        blinking={!reducedMotion}
        pulsing={!reducedMotion}
      />
    )}
  </motion.div>
);

const UserChatAvatar: React.FC<{ publicVisitorName?: string | null; reducedMotion: boolean }> = ({ publicVisitorName, reducedMotion }) => {
  const { user } = useUser();
  const isPublicVisitor = publicVisitorName !== undefined;
  const resolvedAvatar = useMemo(
    () => resolveConsentedAvatar(isPublicVisitor ? null : user as Record<string, unknown> | null | undefined),
    [isPublicVisitor, user],
  );

  return (
    <motion.div
      className="flex-shrink-0 shadow-md"
      initial={reducedMotion ? false : { scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 200, damping: 20 }}
      transformTemplate={reducedMotion ? stationaryTransform : undefined}
    >
      <IdentityAvatar
        name={isPublicVisitor ? publicVisitorName || "Usuario" : user?.name || user?.email || "Usuario"}
        avatarUrl={resolvedAvatar.avatarUrl}
        source={resolvedAvatar.source}
        consented={resolvedAvatar.consented}
        size="md"
        className="border"
        fallbackClassName="bg-secondary text-secondary-foreground"
      />
    </motion.div>
  );
};

// --- Componente para renderizar StructuredContent ---
const StructuredContentDisplay: React.FC<{ items: StructuredContentItem[] }> = ({ items }) => {
  if (!items || items.length === 0) return null;

  return (
    <div className="mt-2 pt-2 border-t border-white/20 space-y-1.5">
      {items.map((item, index) => {
        let valueDisplay: React.ReactNode = item.value;
        const valueClasses: string[] = ["text-sm"];

        if (item.styleHint === 'bold') valueClasses.push("font-bold");
        if (item.styleHint === 'italic') valueClasses.push("italic");
        if (item.styleHint === 'highlight') valueClasses.push("bg-yellow-200 text-yellow-800 px-1 rounded");


        if (item.type === 'price' && typeof item.value === 'number') {
          valueDisplay = item.value.toLocaleString('es-AR', {
            style: 'currency',
            currency: item.currency || 'ARS',
          });
          valueClasses.push("font-semibold text-green-300"); // Ejemplo de estilo para precio
        } else if (item.type === 'quantity' && typeof item.value === 'number') {
          valueDisplay = `${item.value} ${item.unit || ''}`.trim();
          valueClasses.push("font-medium text-blue-300"); // Ejemplo de estilo para cantidad
        } else if (item.type === 'date' && typeof item.value === 'string') {
            try {
                valueDisplay = new Date(item.value).toLocaleDateString('es-AR', {
                    day: '2-digit', month: '2-digit', year: 'numeric'
                });
            } catch (e) { /* usa valor original si la fecha es inválida */ }
        } else if (item.type === 'url' || item.url) {
            valueDisplay = (
                <a
                    href={item.url || (typeof item.value === 'string' ? item.value : '#')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-400 hover:text-blue-300 underline inline-flex items-center gap-1"
                >
                    {typeof item.value === 'string' ? item.value : 'Enlace'} <ExternalLink size={12} />
                </a>
            );
        }

        return (
          <div key={index} className="grid grid-cols-3 gap-1 items-center">
            <span className="text-xs col-span-1 text-white/70">{item.label}:</span>
            <span className={cn("col-span-2", ...valueClasses)}>
              {valueDisplay}
            </span>
          </div>
        );
      })}
    </div>
  );
};


export interface ChatMessageBaseProps {
  message: Message;
  // Undefined keeps the private profile; null identifies an unnamed public visitor.
  publicVisitorName?: string | null;
  isTyping: boolean;
  onButtonClick: (valueToSend: SendPayload) => void;
  onInternalAction?: (action: string) => void;
  tipoChat?: "pyme" | "municipio"; // Puede usarse para alguna lógica residual muy específica
  botLogoUrl?: string;
  /** Organization mascot; when present it replaces the logo avatar, drawn still. */
  botAvatar?: RenderBrandAvatar | null;
  logoAnimation?: string;
  messageEnterAnimation?: string;
  bubbleAnimation?: string;
  logoBadgeStyle?: string;
  maxVisibleQuickReplies?: number;
  collapseExtraQuickReplies?: boolean;
  institutionalInteractive?: boolean;
  onFocusInput?: () => void;
  /**
   * Who is reading. In the chat window it is the person, so what the office writes goes on the left. In the team's
   * inbox it is the other way round: their own replies go on the right, like in any messaging app. `persona` is the
   * name of whoever wrote in.
   */
  equipo?: { persona: string } | null;
}

const ChatMessageBase = React.forwardRef<HTMLDivElement, ChatMessageBaseProps>( (
  {
    message,
    publicVisitorName,
    equipo = null,
    isTyping,
    onButtonClick,
    onInternalAction,
    botLogoUrl,
    botAvatar,
    logoAnimation,
    messageEnterAnimation,
    bubbleAnimation,
    logoBadgeStyle,
    maxVisibleQuickReplies,
    collapseExtraQuickReplies,
    institutionalInteractive = true,
    onFocusInput,
    // tipoChat, // tipoChat podría usarse si hay alguna variación mínima que no dependa del contenido del mensaje
  },
  ref
) => {
  const reducedMotion = Boolean(useReducedMotionConfig() || messageEnterAnimation === "none");
  if (!message) {
    return (
      <motion.div className="text-xs text-destructive italic mt-2 px-3" ref={ref}>
        ❌ Mensaje inválido.
      </motion.div>
    );
  }

  const isBot = message.isBot;
  // The side each message takes: for the team, the office's own messages are the ones on the right.
  const aLaIzquierda = equipo ? !isBot : isBot;

  const safeText = typeof message.text === "string" && message.text !== "NaN" ? message.text : "";
  const { cleanText } = extractSmartHint(safeText);
  const sanitizedHtml = sanitizeMessageHtml(cleanText);
  const linkifiedHtml = useMemo(() => (isBot ? autoLinkifyHtml(sanitizedHtml) : sanitizedHtml), [isBot, sanitizedHtml]);
  const { cleanedHtml, linkButtons } = useMemo(() => {
    if (!isBot) {
      return { cleanedHtml: sanitizedHtml, linkButtons: [] as Boton[] };
    }
    return extractLinkButtons(linkifiedHtml);
  }, [isBot, sanitizedHtml, linkifiedHtml]);

  const { currentSlug } = useTenant();

  const resolveUrl = useMemo(
    () => (url?: string | null) => (url ? buildTenantAwareUrl(url, currentSlug) : undefined),
    [currentSlug],
  );

  const { combinedButtons, derivedLinkButtons } = useMemo(() => {
    const existing = Array.isArray(message.botones) ? message.botones : [];
    if (!linkButtons.length) {
      return {
        combinedButtons: existing,
        derivedLinkButtons: [] as Boton[],
      };
    }

    const seen = new Set<string>();
    const combined: Boton[] = [];
    const derivedOnly: Boton[] = [];

    const register = (button: Boton, isDerived: boolean) => {
      if (!button) return;
      const key = buttonKey(button);
      if (seen.has(key)) return;
      seen.add(key);
      combined.push(button);
      if (isDerived) {
        derivedOnly.push(button);
      }
    };

    existing.forEach((btn) => register(btn, false));
    linkButtons.forEach((btn) => register(btn, true));

    return { combinedButtons: combined, derivedLinkButtons: derivedOnly };
  }, [message.botones, linkButtons]);

  const linkPreviews = useMemo(() => {
    if (!isBot || derivedLinkButtons.length === 0) return [] as Array<Boton & {
      resolvedUrl?: string;
      prettyLabel: string;
      meta: { hostname: string; path: string };
    }>;

    return derivedLinkButtons.map((btn) => {
      const resolvedUrl = resolveUrl(btn.url);
      const prettyLabel = formatLinkLabel(btn.texto, resolvedUrl || btn.url || "");
      const meta = describeUrl(resolvedUrl || btn.url);

      return { ...btn, resolvedUrl, prettyLabel, meta };
    });
  }, [isBot, derivedLinkButtons, resolveUrl]);

  const plainText = useMemo(() => cleanText.replace(/<[^>]+>/g, ""), [cleanText]);
  const simplified = useMemo(() => simplify(plainText), [plainText]);
  const [simple, setSimple] = useState<boolean>(() => {
    return readAccessibilityPrefs().simplified;
  });

  const renderText = simple && !equipo ? (
    <pre className="whitespace-pre-wrap text-left font-sans min-w-0 max-w-full break-words [overflow-wrap:anywhere] text-sm mb-2 chat-message">{simplified}</pre>
  ) : (
    <div
      className="whitespace-pre-wrap text-left min-w-0 max-w-full break-words [overflow-wrap:anywhere] text-sm [&_p]:my-0 mb-2 chat-message"
      dangerouslySetInnerHTML={{ __html: cleanedHtml }}
    />
  );

  const textBlock = cleanedHtml
    ? isBot && !equipo
      ? (
          <>
            {renderText}
            <div className="mt-1 text-[12px] flex gap-2">
              <button
                type="button"
                className="inline-flex min-h-9 sm:min-h-[28px] items-center rounded px-1.5 py-1 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                onClick={() => setSimple((s) => !s)}
                aria-label={simple ? "Ver mensaje completo" : "Ver mensaje simplificado"}
              >
                {simple ? "Ver completo" : "Ver simple"}
              </button>
            </div>
          </>
        )
      : (
          renderText
        )
    : null;

  const listBlock = message.listItems && message.listItems.length > 0 ? (
    <ul className="mt-2 list-disc pl-4 space-y-1">
      {message.listItems.map((item, idx) => (
        <li key={idx}>
          <span
            dangerouslySetInnerHTML={{ __html: sanitizeMessageHtml(item) }}
          />
        </li>
      ))}
    </ul>
  ) : null;

  const textAndListBlock =
    (cleanedHtml || listBlock) ? (
      <>
        {cleanedHtml && textBlock}
        {listBlock}
      </>
    ) : null;

  const handleOpenLink = (url?: string | null) => {
    const resolved = resolveUrl(url || undefined);
    if (resolved) {
      openExternalLink(resolved);
    }
  };

  const normalizedAttachments = normalizeAttachments(message);
  let processedAttachments: AttachmentInfo[] = [];

  if (normalizedAttachments.length > 0) {
    processedAttachments = normalizedAttachments;
  } else if (message.mediaUrl && isBot) {
     processedAttachments.push(deriveAttachmentInfo(message.mediaUrl, message.mediaUrl.split('/').pop() || "archivo_adjunto"));
  }

  // Separate audio from other attachments to use AudioPlayer
  // If multiple audios, maybe we render multiple players? For now, let's pick the first valid audio source.
  const audioAttachment = processedAttachments.find(a => a.type === 'audio');

  const audioSrc = useMemo(() => {
    if (message.audioUrl) {
      return message.audioUrl;
    }
    if (audioAttachment) {
      return audioAttachment.url;
    }
    return null;
  }, [message.audioUrl, audioAttachment]);

  const nonAudioAttachments = processedAttachments.filter(a => a.type !== 'audio');

  const bubbleBaseClass = aLaIzquierda ? "chat-bubble-bot" : "chat-bubble-user";
  let bubbleStyleClass = "";
  if (message.chatBubbleStyle === 'compact') {
    bubbleStyleClass = "py-1.5 px-2.5 text-sm"; // Estilo más compacto
  } else if (message.chatBubbleStyle === 'emphasis') {
    bubbleStyleClass = "border-2 border-yellow-500"; // Estilo con énfasis
  }

  // Determinar si se muestra la sección de adjuntos/mapa o el contenido estructurado
  const showAttachmentOrMap = !!(
    (nonAudioAttachments.length > 0) ||
    message.locationData
  );

  const showStructuredContent = !!(message.structuredContent && message.structuredContent.length > 0);
  const showMenuSections = !!((message.menu_sections && message.menu_sections.length > 0) || message.interactive_list);
  const showPosts = !!(message.posts && message.posts.length > 0);
  const showConfirmationCard = Boolean(message.confirmationCard);
  const showProductCards = !!((message.data?.cart_summary || message.data?.catalogo) && Array.isArray(message.data?.cart_summary || message.data?.catalogo));
  const isCatalogShare =
    message.messageType === 'catalog_share' ||
    message.data?.type === 'catalog_share';

  const catalogSharePayload =
    (isCatalogShare ? (message.data as any) : null) || null;
  const showSocialLinks = message.socialLinks && Object.keys(message.socialLinks).length > 0;
  const dataAny = (message.data || {}) as any;
  const sourceForCommercial = typeof dataAny?.fuente === 'string' ? dataAny.fuente : undefined;
  const commercialCatalogSources = new Set(['catalogo_qdrant_con_promos_v2', 'catalogo_fallback_faq', 'catalogo_fallback_web']);
  const isCommercialCatalogResponse = Boolean(sourceForCommercial && commercialCatalogSources.has(sourceForCommercial));
  const commercialSummary = typeof dataAny?.resumen === 'string' ? dataAny.resumen : (typeof message.text === 'string' ? message.text : '');
  const highlightedProducts = Array.isArray(dataAny?.productos) ? dataAny.productos.slice(0, 3) : [];
  const structuredTelemetrySentRef = useRef(false);
  useEffect(() => {
    if (isCommercialCatalogResponse && !structuredTelemetrySentRef.current) {
      structuredTelemetrySentRef.current = true;
      trackFrontendEvent('catalog_structured_rendered', { source: sourceForCommercial || 'unknown' });
    }
  }, [isCommercialCatalogResponse, sourceForCommercial]);

  const now = new Date();
  const postsToShow = showPosts
    ? message.posts!
        .filter((post) => {
          if (post.tipo_post === 'evento') {
            const end = post.fecha_evento_fin
              ? new Date(post.fecha_evento_fin)
              : post.fecha_evento_inicio
                ? new Date(post.fecha_evento_inicio)
                : null;
            return !end || end >= now;
          }
          return true;
        })
        .sort((a, b) => {
          const aTime = new Date(a.fecha_evento_inicio || a.fecha_evento_fin || 0).getTime();
          const bTime = new Date(b.fecha_evento_inicio || b.fecha_evento_fin || 0).getTime();
          return aTime - bTime;
        })
        .slice(0, 6)
    : [];

  // Display hint puede usarse para aplicar un contenedor especial alrededor del mensaje, o pasar a MessageBubble
  // Por ahora, lo mantendremos simple.

  const isHandover = message.action === 'agent_handover' || message.text?.includes('Derivando a un representante') || !!message.ticket_id;
  const criticalConfirmationData = dataAny?.confirmacion_critica || dataAny?.critical_confirmation || null;

  const normalizedEnter = (messageEnterAnimation || 'fade-up').toLowerCase();
  const enterInitial = normalizedEnter.includes('slide')
    ? { opacity: 0, x: aLaIzquierda ? -16 : 16 }
    : normalizedEnter.includes('zoom')
      ? { opacity: 0, scale: 0.95, y: 8 }
      : { opacity: 0, y: 10 };
  const enterAnimate = normalizedEnter.includes('slide')
    ? { opacity: 1, x: 0 }
    : normalizedEnter.includes('zoom')
      ? { opacity: 1, scale: 1, y: 0 }
      : { opacity: 1, y: 0 };

  const bubbleAnimClass = (() => {
    const normalizedBubble = (bubbleAnimation || 'soft-rise').toLowerCase();
    if (normalizedBubble.includes('glow')) return 'shadow-[0_0_0_1px_hsl(var(--primary)/0.25),0_12px_28px_-16px_hsl(var(--primary)/0.55)]';
    if (normalizedBubble.includes('soft')) return 'shadow-lg';
    return '';
  })();

  const botBadgeClass = logoBadgeStyle === 'rounded-square' ? 'rounded-2xl' : 'rounded-full';

  if(isBot&&message.institutional)return <InstitutionalChatMessage ref={ref} answer={message.institutional} onButtonClick={onButtonClick} onFocusInput={onFocusInput} interactive={institutionalInteractive}/>;

  return (
    <motion.div
      ref={ref}
      className={`flex w-full ${aLaIzquierda ? "justify-start" : "justify-end"} mb-2`}
      initial={reducedMotion ? false : enterInitial}
      animate={enterAnimate}
      transition={{ duration: reducedMotion ? 0 : 0.28, ease: 'easeOut' }}
      transformTemplate={reducedMotion ? stationaryTransform : undefined}
    >
      <div className={`flex max-w-full min-w-0 items-end gap-2 ${aLaIzquierda || equipo ? "" : "flex-row-reverse"}`}>
        {equipo && !isBot ? <IdentityAvatar name={equipo.persona} size="md" className="border" fallbackClassName="bg-secondary text-secondary-foreground" /> : null}
        {isBot && !equipo && (
          <div className={botBadgeClass}>
            {botAvatar ? (
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center" data-testid="chat-message-brand-avatar">
                {botAvatar("idle", 30, true)}
              </div>
            ) : (
              <AvatarBot isTyping={isTyping} logoUrl={botLogoUrl} logoAnimation={logoAnimation} reducedMotion={reducedMotion} />
            )}
          </div>
        )}

        <MessageBubble className={cn(bubbleBaseClass, bubbleStyleClass, bubbleAnimClass, message.isError && "bg-destructive/20 border border-destructive/50", isHandover && "bg-yellow-50 border-yellow-200 dark:bg-yellow-500/10 dark:border-yellow-400/30")}>
          {equipo ? (
            <p className="mb-1 text-xs font-semibold" data-testid="quien-escribe">
              {isBot ? 'Equipo' : equipo.persona}
              {message.timestamp && !Number.isNaN(new Date(message.timestamp).getTime()) ? (
                <span className="font-normal"> {new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(message.timestamp))}</span>
              ) : null}
            </p>
          ) : null}
          {/* Icono de error */}
          {message.isError && (
            <div className="flex items-center gap-2 mb-2 text-destructive">
              <UserIcon size={16} className="text-destructive" />
              <span className="font-semibold">Error</span>
            </div>
          )}

          {isHandover && (
             <div className="flex items-center gap-2 mb-2 text-yellow-800 text-xs font-semibold uppercase tracking-wide dark:text-yellow-200">
                <span className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse"/>
                {message.ticket_id ? `Ticket #${message.ticket_id} Creado` : 'Conectando con un humano...'}
             </div>
          )}

          {/* Prioridad al texto si no hay otros contenidos especiales */}
          {!showAttachmentOrMap && !showStructuredContent && !audioSrc && !showProductCards && !isCatalogShare && !showConfirmationCard && textAndListBlock}

          {/* Mostrar adjunto o mapa (no audio) */}
          {showAttachmentOrMap && (
            <div className="flex flex-col gap-2">
               {nonAudioAttachments.map((att, idx) => (
                  <AttachmentPreview
                    key={`${att.url}-${idx}`}
                    message={message}
                    attachmentInfo={att}
                    // Si hay adjunto pero también texto, el texto puede ser un caption o fallback
                    // Only show caption on first attachment to avoid repetition? Or allow repetition if meaningful?
                    // Typically caption applies to the set. Let's put it on the first one or separate it.
                    // For now, let's put it on the first one if we are in this block.
                    fallbackText={idx === 0 && cleanedHtml && !showStructuredContent && !audioSrc ? cleanedHtml : undefined}
                  />
               ))}

               {/* Fallback for Map if no attachments but location data exists */}
               {(!nonAudioAttachments.length && message.locationData) && (
                 <AttachmentPreview
                    message={message}
                    attachmentInfo={null}
                    fallbackText={cleanedHtml && !showStructuredContent && !audioSrc ? cleanedHtml : undefined}
                 />
               )}
            </div>
          )}

          {/* Mostrar contenido estructurado */}
          {showStructuredContent && (
            <>
              {/* Si hay texto Y contenido estructurado, el texto puede ser una introducción */}
              {textAndListBlock && !showAttachmentOrMap && !audioSrc && textAndListBlock}
              <StructuredContentDisplay items={message.structuredContent!} />
            </>
          )}

          {/* Interactive Menus / Lists */}
          {showMenuSections && (
            <>
                {/* Intro text if present */}
                {textAndListBlock && !showAttachmentOrMap && !audioSrc && !showStructuredContent && textAndListBlock}
	                <InteractiveMenu
	                    sections={message.menu_sections}
	                    config={message.interactive_list}
                      isDemoSelector={((message.data as any)?.fuente || (message.data as any)?.source) === 'demo_selector'}
	                    onSelect={(item) => {
	                        const sourceName = (message.data as any)?.fuente || (message.data as any)?.source;
	                        const isDemoSelector = sourceName === 'demo_selector';
                        onButtonClick({
                            text: item.title,
                            action: isDemoSelector ? item.id : 'interactive_list_reply',
                            action_id: item.id,
                            payload: isDemoSelector ? { demo_key: item.id.split(':')[1] || item.id } : { id: item.id }
                        });
                    }}
                />
            </>
          )}

          {isCatalogShare && (
            <>
              {textAndListBlock}
              <CatalogShareCard
                title={catalogSharePayload?.title ?? catalogSharePayload?.titulo}
                text={catalogSharePayload?.text ?? catalogSharePayload?.mensaje}
                bannerUrl={catalogSharePayload?.banner_url ?? catalogSharePayload?.bannerUrl}
                viewUrl={catalogSharePayload?.view_url ?? catalogSharePayload?.viewUrl}
                downloadUrl={catalogSharePayload?.download_url ?? catalogSharePayload?.downloadUrl}
                viewLabel={catalogSharePayload?.view_label ?? catalogSharePayload?.viewLabel}
                downloadLabel={catalogSharePayload?.download_label ?? catalogSharePayload?.downloadLabel}
              />
            </>
          )}

          {showConfirmationCard && (
            <>
              {textAndListBlock}
              <ConfirmationCard
                card={message.confirmationCard!}
                buttons={message.categorias?.length ? [] : combinedButtons}
                onButtonClick={onButtonClick}
                onInternalAction={onInternalAction}
              />
            </>
          )}

          {/* Audio Player Unificado */}
          {audioSrc && (
            <>
              {/* Si hay texto Y audio, el texto puede ser una introducción/transcripción */}
              {textAndListBlock}
              <AudioPlayer src={audioSrc} />
            </>
          )}

          {/* Product Cards (Catalog/Cart) */}
          {showProductCards && (
            <div className="mt-2 flex flex-col gap-3">
               {textAndListBlock}
               <div className="flex gap-2 overflow-x-auto pb-2 snap-x">
                  {((message.data?.cart_summary || message.data?.catalogo) as any[]).map((prod: any, i: number) => (
                      <div key={i} className="min-w-[200px] max-w-[240px] snap-center">
                          <ProductCard
                             product={prod}
                             onAddToCart={(p, opts) => onButtonClick({
                                 text: `Agregar ${p.nombre}`,
                                 action: 'add_to_cart',
                                 payload: { productId: p.id, quantity: opts.quantity }
                             })}
                          />
                      </div>
                  ))}
               </div>
            </div>
          )}

          {/* Render Event/News Posts */}
          {postsToShow.length > 0 && (
            <div className="flex flex-col gap-3 mt-2">
              {postsToShow.map((post) => (
                <EventCard key={post.id} post={post} />
              ))}
            </div>
          )}

          {linkPreviews.length > 0 && (
            <div className="mt-3 space-y-2">
              {linkPreviews.map((preview) => (
                <button
                  key={`${buttonKey(preview)}-preview`}
                  onClick={() => handleOpenLink(preview.resolvedUrl || preview.url)}
                  className="w-full text-left rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 transition-all px-3 py-2 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold text-white">
                    <span className="line-clamp-1">{preview.prettyLabel}</span>
                    <ExternalLink size={14} className="shrink-0 text-blue-100" />
                  </div>
                  {(preview.meta.hostname || preview.meta.path) && (
                    <p className="mt-1 text-xs text-white/70 break-all">
                      {preview.meta.hostname}
                      {preview.meta.path && ` · ${preview.meta.path}`}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}


          {isCommercialCatalogResponse && (
            <div className="mt-2 space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
              <p className="text-sm">{commercialSummary}</p>
              {highlightedProducts.length > 0 ? (
                <div className="space-y-2">
                  {highlightedProducts.map((prod: any, idx: number) => (
                    <div key={`featured-${idx}`} className="rounded border bg-background p-2 text-xs">
                      <p className="font-semibold">{prod?.nombre || prod?.name || `Producto ${idx + 1}`}</p>
                      {prod?.precio ? <p className="text-muted-foreground">{prod.precio}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )}


          {criticalConfirmationData ? (
            <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200">
              {criticalConfirmationData?.resumen || criticalConfirmationData?.summary ? (
                <p className="text-xs">
                  {criticalConfirmationData?.resumen || criticalConfirmationData?.summary}
                </p>
              ) : null}
            </div>
          ) : null}

          {showSocialLinks && <SocialLinks links={message.socialLinks!} />}

          {/* Botones (categorized or flat) */}
          {isBot && message.categorias && message.categorias.length > 0 ? (
            <>
              <CategorizedButtons
                categorias={message.categorias}
                onButtonClick={onButtonClick}
                onInternalAction={onInternalAction}
              />
              {derivedLinkButtons.length > 0 && (
                <ChatButtons
                  botones={derivedLinkButtons}
                  onButtonClick={onButtonClick}
                  onInternalAction={onInternalAction}
                  maxVisible={maxVisibleQuickReplies}
                  collapseExtra={collapseExtraQuickReplies}
                />
              )}
            </>
          ) : isBot && combinedButtons.length > 0 && !showConfirmationCard ? (
            <ChatButtons
              botones={combinedButtons}
              onButtonClick={onButtonClick}
              onInternalAction={onInternalAction}
              isDemoSelector={message.data?.fuente === "demo_selector" || message.data?.demo_selector_mode === "segment_categories" || message.data?.demo_selector_mode === "segment_rubros"}
              maxVisible={maxVisibleQuickReplies}
              collapseExtra={collapseExtraQuickReplies}
            />
          ) : null}
        </MessageBubble>

        {!isBot && !equipo && <UserChatAvatar publicVisitorName={publicVisitorName} reducedMotion={reducedMotion} />}
      </div>
    </motion.div>
  );
});

ChatMessageBase.displayName = "ChatMessageBase";
export default ChatMessageBase;
