(function () {
  "use strict";

  const script =
    document.currentScript ||
    Array.from(document.getElementsByTagName("script")).find((s) =>
      s.src && s.src.includes("widget.js")
    );

  const DEFAULT_DOMAIN = "https://chatboc.ar";
  const scriptOrigin = (() => {
    if (!script || !script.src) return DEFAULT_DOMAIN;
    try {
      return new URL(script.src).origin;
    } catch (err) {
      console.warn(
        "[Chatboc] No pudimos leer el origen del script del widget. Usando el dominio por defecto.",
        err,
      );
      return DEFAULT_DOMAIN;
    }
  })();

  const providedDomain = script?.getAttribute("data-domain");

  const chatbocDomain = (() => {
    if (providedDomain) {
      try {
        return new URL(providedDomain).origin;
      } catch (err) {
        console.warn(
          `[Chatboc] data-domain="${providedDomain}" no es una URL válida. Se usará ${DEFAULT_DOMAIN}.`,
          err,
        );
        return DEFAULT_DOMAIN;
      }
    }

    if (scriptOrigin) {
      if (scriptOrigin !== DEFAULT_DOMAIN) {
        console.warn(
          `[Chatboc] data-domain no está definido. Se usará el origen del script (${scriptOrigin}) para mantener coherencia de dominio.`,
        );
      }
      return scriptOrigin;
    }

    return DEFAULT_DOMAIN;
  })();

  // Ensure only one widget container exists
  const existingRoot = document.getElementById('chatboc-widget-root');
  if (existingRoot) existingRoot.remove();

  const randomId = Math.random().toString(36).substring(2, 9);
  const iframeId = `chatboc-iframe-${randomId}`;
  const containerId = 'chatboc-widget-root';

  const ds = script ? script.dataset : {};

  const normalizeLength = (value, fallback) => {
    if (typeof value !== "string") return fallback;
    const trimmed = value.trim();
    if (!trimmed) return fallback;

    // Accept values with CSS units or percentages as-is
    const hasUnit = /[%a-zA-Z)]$/.test(trimmed);
    if (hasUnit) return trimmed;

    // Numeric values are coerced to px
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) return `${numeric}px`;

    return fallback;
  };

  const normalizeColor = (value, fallback) => {
    if (typeof value !== "string") return fallback;
    const trimmed = value.trim();
    return trimmed ? trimmed : fallback;
  };

  const normalizeZIndex = (value, fallback) => {
    const parsed = Number.parseInt(String(value || ""), 10);
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 2147483647
      ? parsed
      : fallback;
  };

  const cfg = {
    host: chatbocDomain,
    iframePath: ds.iframePath || "/iframe",
    endpoint: ds.endpoint || "municipio",
    tenantSlug: ds.tenantSlug || ds.tenant_slug || ds.tenant || "",
    entityToken:
      ds.token ||
      ds.entityToken ||
      ds.entity_token ||
      ds.ownerToken ||
      ds.owner_token ||
      ds.widgetToken ||
      ds.widget_token ||
      // A site that names its organization gets that organization's assistant,
      // never the generic demo (TDF, 9/12).
      ((ds.tenantSlug || ds.tenant_slug || ds.tenant) ? "" : "demo-anon"),
    defaultOpen: ds.defaultOpen === "true",
    width: normalizeLength(ds.width, "480px"),
    height: normalizeLength(ds.height, "750px"),
    closedWidth: normalizeLength(ds.closedWidth, "72px"),
    closedHeight: normalizeLength(ds.closedHeight, "72px"),
    bottom: normalizeLength(ds.bottom, "20px"),
    position: ds.position === "left" ? "left" : "right",
    left: normalizeLength(ds.left || ds.sideOffset, "20px"),
    right: normalizeLength(ds.right, "20px"),
    zIndex: normalizeZIndex(ds.zIndex, 100000),
    // Empty unless the site sets it: the organization's saved colors apply.
    primaryColor: normalizeColor(ds.primaryColor, ""),
    accentColor: normalizeColor(ds.accentColor, ""),
    logoUrl: normalizeColor(ds.logoUrl, ""),
    headerLogoUrl: normalizeColor(ds.headerLogoUrl || ds.logoUrl, ""),
    logoAnimation: normalizeColor(ds.logoAnimation, ""),
    welcomeTitle: normalizeColor(ds.welcomeTitle, ""),
    welcomeSubtitle: normalizeColor(ds.welcomeSubtitle, ""),
    borderRadius: normalizeColor(ds.borderRadius, ""),
    // The organization's site decides the look, not the visitor's OS preference.
    theme: ds.theme === "dark" ? "dark" : "light",
  };

  const qs = new URLSearchParams({
    endpoint: cfg.endpoint,
    entityToken: cfg.entityToken,
    defaultOpen: String(cfg.defaultOpen),
    width: cfg.width,
    height: cfg.height,
    closedWidth: cfg.closedWidth,
    closedHeight: cfg.closedHeight,
    bottom: cfg.bottom,
    right: cfg.right,
    position: cfg.position,
    sideOffset: cfg.position === "left" ? cfg.left : cfg.right,
    zIndex: String(cfg.zIndex),
    widgetId: iframeId,
    hostDomain: window.location.origin,
    primaryColor: cfg.primaryColor,
    accentColor: cfg.accentColor,
    logoUrl: cfg.logoUrl,
    headerLogoUrl: cfg.headerLogoUrl,
    logoAnimation: cfg.logoAnimation,
    welcomeTitle: cfg.welcomeTitle,
    welcomeSubtitle: cfg.welcomeSubtitle,
    borderRadius: cfg.borderRadius,
    theme: cfg.theme,
  });
  // Only send what the site actually set; empty values must not override the
  // organization's saved appearance.
  [...qs.keys()].forEach((key) => { if (qs.get(key) === "") qs.delete(key); });

  if (cfg.tenantSlug) {
    qs.set("tenantSlug", cfg.tenantSlug);
    qs.set("tenant", cfg.tenantSlug);
  }

  const iframeSrc = `${cfg.host}${cfg.iframePath}?${qs.toString()}`;

  const container = document.createElement("div");
  container.id = containerId;
  document.body.appendChild(container);

  const shadow = container.attachShadow({ mode: "open" });

  const iframe = document.createElement("iframe");
  iframe.id = iframeId;
  iframe.title = "Chatboc Widget";
  iframe.src = iframeSrc;
  iframe.style.cssText =
    // color-scheme: normal matches the chat page, so a host page that declares
    // dark color-scheme never makes the browser paint an opaque frame backdrop.
    "width: 100%; height: 100%; border: none; background: transparent; color-scheme: normal;";
  iframe.allow = "microphone; geolocation; clipboard-write; camera";
  // Allow popups to fully open outside of the sandbox so links like WhatsApp URLs work
  iframe.sandbox = [
    "allow-forms",
    "allow-popups",
    "allow-popups-to-escape-sandbox",
    "allow-top-navigation-by-user-activation",
    "allow-modals",
    "allow-scripts",
    "allow-same-origin",
    "allow-downloads",
  ].join(" ");

  const style = document.createElement("style");
  style.textContent = `
    :host {
      position: fixed;
      bottom: ${cfg.bottom};
      right: ${cfg.position === "right" ? cfg.right : "auto"};
      left: ${cfg.position === "left" ? cfg.left : "auto"};
      width: ${cfg.closedWidth};
      height: ${cfg.closedHeight};
      z-index: ${cfg.zIndex};
      border: none;
      background: transparent;
      overflow: visible;
    }
  `;

  shadow.appendChild(style);
  shadow.appendChild(iframe);

  let lastDims = { width: cfg.closedWidth, height: cfg.closedHeight };
  let lastOpen = false;
  let lastShapes = null;

  // Closed: clip the frame to the avatar and greeting shapes the chat measured
  // (offsets from the bottom-right corner). Nothing around them can ever show,
  // whatever paints the frame backdrop on the visitor's browser (forced dark
  // mode, an extension). The soft shadow is drawn here, outside the frame.
  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n * 10) / 10 : NaN;
  }

  function shapePath(shape, width, height) {
    const w = num(shape.w);
    const h = num(shape.h);
    const x = num(width - num(shape.right) - w);
    const y = num(height - num(shape.bottom) - h);
    if ([w, h, x, y].some(isNaN) || w <= 0 || h <= 0) return "";
    if (shape.k === "tri") return `M${x} ${y}L${num(x + w)} ${num(y + h / 2)}L${x} ${num(y + h)}Z`;
    const r = Math.max(0, Math.min(num(shape.r) || 0, w / 2, h / 2));
    const x2 = num(x + w);
    const y2 = num(y + h);
    return `M${num(x + r)} ${y}H${num(x2 - r)}A${r} ${r} 0 0 1 ${x2} ${num(y + r)}V${num(y2 - r)}A${r} ${r} 0 0 1 ${num(x2 - r)} ${y2}H${num(x + r)}A${r} ${r} 0 0 1 ${x} ${num(y2 - r)}V${num(y + r)}A${r} ${r} 0 0 1 ${num(x + r)} ${y}Z`;
  }

  function applyClip(isOpen) {
    const host = shadow.host;
    const shapes = Array.isArray(lastShapes) ? lastShapes.slice(0, 6) : [];
    const width = parseFloat(host.style.width);
    const height = parseFloat(host.style.height);
    const path = isOpen || isNaN(width) || isNaN(height)
      ? ""
      : shapes.map((shape) => shapePath(shape || {}, width, height)).filter(Boolean).join("");
    iframe.style.clipPath = path ? `path('${path}')` : "";
    host.style.filter = path ? "drop-shadow(0 6px 14px rgba(15, 23, 42, 0.22))" : "";
  }

  // Sizes are decided here, with the real page viewport. Inside the frame the
  // chat only sees the frame (the small bubble while closed), so its own
  // "open" size can be tiny or a phone size like 100dvh. Open: configured size
  // bounded to the page, or almost full screen on a phone. Closed: launcher size.
  function px(value) {
    const parsed = parseInt(value, 10);
    return /^\s*\d+(\.\d+)?\s*(px)?\s*$/.test(String(value)) && !isNaN(parsed) ? parsed : NaN;
  }

  function applyDims(dims, isOpen) {
    const host = shadow.host;
    const side = parseInt(cfg.position === "left" ? cfg.left : cfg.right, 10);
    const sideOffset = isNaN(side) ? 20 : side;
    const bottom = parseInt(cfg.bottom, 10);
    const bottomOffset = isNaN(bottom) ? 20 : bottom;
    if (isOpen) {
      if (window.innerWidth < 640) {
        host.style.width = Math.max(280, window.innerWidth - 2 * Math.min(sideOffset, 12)) + "px";
        host.style.height = Math.max(360, window.innerHeight - bottomOffset - 12) + "px";
        return;
      }
      // Desktop: the configured size (data-width / data-height), bounded to the page.
      const width = px(cfg.width) || 460;
      const height = px(cfg.height) || 680;
      host.style.width = Math.min(width, window.innerWidth - sideOffset - 16) + "px";
      host.style.height = Math.min(height, window.innerHeight - bottomOffset - 16) + "px";
      return;
    }
    const closedWidth = px(dims && dims.width);
    const closedHeight = px(dims && dims.height);
    host.style.width = !isNaN(closedWidth) ? Math.min(closedWidth, window.innerWidth - sideOffset) + "px" : cfg.closedWidth;
    host.style.height = !isNaN(closedHeight) ? Math.min(closedHeight, window.innerHeight - bottomOffset) + "px" : cfg.closedHeight;
  }

  window.addEventListener("message", (event) => {
    if (event.source !== iframe.contentWindow || !event.data || event.data.widgetId !== iframeId) {
      return;
    }

    if (event.data.type === "chatboc-state-change") {
      lastDims = event.data.dimensions || lastDims;
      lastOpen = event.data.isOpen === true;
      lastShapes = lastOpen ? null : event.data.shapes || null;
      applyDims(lastDims, lastOpen);
      applyClip(lastOpen);
    }
  });

  window.addEventListener("resize", () => {
    applyDims(lastDims, lastOpen);
    applyClip(lastOpen);
  });

  // Accessibility: the visitor can move the bubble to the other side or hide it when it
  // covers content. The choice comes from the organization's own Chatboc assistant on this
  // page (same Chatboc origin only) and is remembered on this device. Only a side travels.
  const BUBBLE_KEY = "chatboc.bubble";
  function placeBubble(place) {
    if (place !== "left" && place !== "right" && place !== "hidden") return;
    container.style.display = place === "hidden" ? "none" : "";
    if (place !== "hidden") {
      cfg.position = place;
      const offset = place === "left" ? cfg.left : cfg.right;
      container.style.left = place === "left" ? offset : "auto";
      container.style.right = place === "right" ? offset : "auto";
    }
    try { window.localStorage.setItem(BUBBLE_KEY, place); } catch (err) { /* storage blocked */ }
  }
  try {
    const saved = window.localStorage.getItem(BUBBLE_KEY);
    if (saved && saved !== cfg.position) placeBubble(saved);
  } catch (err) { /* storage blocked */ }
  window.addEventListener("message", (event) => {
    if (event.origin !== cfg.host || !event.data || event.data.type !== "chatboc:a11y" || !event.data.state) return;
    placeBubble(event.data.state.bubble);
  });
})();
