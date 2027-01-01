import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { apiFetch, getErrorMessage } from "@/utils/api";
import { safeLocalStorage } from "@/utils/safeLocalStorage";
import { buildTenantNavigationUrl } from "@/utils/tenantPaths";
import {
  ExternalLink,
  Image as ImageIcon,
  ListChecks,
  Mail,
  Phone,
  ShoppingCart,
  Sparkles,
  Store,
  Ticket,
  UploadCloud,
  User,
} from "lucide-react";
import IdentityAvatar from "@/components/identity/IdentityAvatar";
import { resolveConsentedAvatar } from "@/utils/avatarConsent";
import { uploadProfileAvatar } from "@/services/profileAvatarService";

interface TicketSummary {
  id: number;
  nro_ticket: number;
  estado: string;
  asunto?: string;
}

interface Props {
  onClose: () => void;
}

interface QuickActionConfig {
  label: string;
  path?: string;
  url?: string;
}

const ChatUserPanel: React.FC<Props> = ({ onClose }) => {
  const consentId = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarSource, setAvatarSource] = useState("");
  const [avatarConsent, setAvatarConsent] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const tenantSlug = safeLocalStorage.getItem("tenantSlug");
  const tenantInfo = useMemo(() => {
    const stored = safeLocalStorage.getItem("tenant");
    if (!stored) return null;
    try {
      return JSON.parse(stored);
    } catch (err) {
      console.warn("[ChatUserPanel] No se pudo parsear tenant", err);
      return null;
    }
  }, []);

  const trackLeadEvent = useCallback(
    async (eventName: string, payload: Record<string, unknown>) => {
      const tenantId = Number(tenantInfo?.id || safeLocalStorage.getItem('tenantId') || 0);
      if (!tenantId) return;

      try {
        await apiFetch('/analytics/event', {
          method: 'POST',
          body: {
            tenant_id: tenantId,
            event_name: eventName,
            payload,
            channel: 'web_widget',
            session_id: `sess_${Date.now()}`,
          },
          isWidgetRequest: true,
        });
      } catch (eventError) {
        console.warn('[ChatUserPanel] tracking failed', eventError);
      }
    },
    [tenantInfo?.id],
  );

  const goTo = (path: string) => {
    const url = buildTenantNavigationUrl({ basePath: path, tenantSlug, tenant: tenantInfo });
    trackLeadEvent('widget_quick_action_click', { path, has_contact_data: Boolean(email || phone) });
    window.open(url, "_blank", "noreferrer");
  };

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await apiFetch<any>("/api/me", { isWidgetRequest: true });
        setName(data.name || "");
        setEmail(data.email || "");
        setPhone(
          data.telefono ||
            data.phone ||
            data.whatsapp ||
            data.celular ||
            data?.contacto?.telefono ||
            "",
        );
        const profileAvatarUrl = data.avatar_url || data.picture || "";
        const profileAvatar = resolveConsentedAvatar(data, {
          avatarUrl: profileAvatarUrl,
          source: data.avatar_source,
          consented: data.avatar_consent ?? data.profile_picture_consent,
        });
        setAvatarUrl(profileAvatar.avatarUrl || "");
        setAvatarSource(profileAvatar.source || "");
        setAvatarConsent(profileAvatar.consented);
        setMarketingOptIn(Boolean(data.acepta_marketing));
      } catch (e) {
        /* ignore */
      }
    };
    const fetchTickets = async () => {
      try {
        let url = "/tickets/mis";
        const params: string[] = [];
        if (statusFilter) params.push(`estado=${encodeURIComponent(statusFilter)}`);
        if (categoryFilter) params.push(`categoria=${encodeURIComponent(categoryFilter)}`);
        if (params.length) url += `?${params.join("&")}`;
        const data = await apiFetch<TicketSummary[]>(url, { sendEntityToken: true, isWidgetRequest: true });
        if (Array.isArray(data)) setTickets(data);
      } catch (e) {
        /* ignore */
      }
    };
    fetchProfile();
    fetchTickets();
  }, [statusFilter, categoryFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const consentedAvatarUrl = avatarConsent ? avatarUrl.trim() : "";
      await apiFetch("/api/me", {
        method: "PUT",
        body: {
          name,
          email,
          telefono: phone,
          whatsapp: phone,
          celular: phone,
          avatar_url: consentedAvatarUrl,
          avatar_source: consentedAvatarUrl ? avatarSource || "profile_url" : undefined,
          avatar_consent: Boolean(consentedAvatarUrl),
          profile_picture_consent: Boolean(consentedAvatarUrl),
          acepta_marketing: marketingOptIn,
        },
        isWidgetRequest: true,
      });
      const stored = safeLocalStorage.getItem("user");
      if (stored) {
        try {
          const obj = JSON.parse(stored);
          obj.name = name;
          obj.email = email;
          obj.telefono = phone;
          obj.whatsapp = phone;
          obj.celular = phone;
          obj.avatar_url = consentedAvatarUrl;
          obj.picture = consentedAvatarUrl;
          obj.avatar_source = consentedAvatarUrl ? avatarSource || "profile_url" : undefined;
          obj.avatar_consent = Boolean(consentedAvatarUrl);
          obj.acepta_marketing = marketingOptIn;
          safeLocalStorage.setItem("user", JSON.stringify(obj));
        } catch {}
      }
      trackLeadEvent("widget_lead_profile_updated", {
        has_email: Boolean(email),
        has_phone: Boolean(phone),
        has_avatar: Boolean(consentedAvatarUrl),
        avatar_source: consentedAvatarUrl ? avatarSource || "profile_url" : undefined,
        avatar_consent: Boolean(consentedAvatarUrl),
        marketing_opt_in: marketingOptIn,
      });
      onClose();
    } catch (e) {
      setError(getErrorMessage(e, "No se pudo guardar"));
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Usá una imagen JPG, PNG o WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("La imagen no puede superar 5 MB.");
      return;
    }

    setAvatarUploading(true);
    setError("");
    try {
      const uploaded = await uploadProfileAvatar(file, { isWidgetRequest: true });
      setAvatarUrl(uploaded.avatarUrl);
      setAvatarSource(uploaded.avatarSource || "profile_upload");
      setAvatarConsent(Boolean(uploaded.avatarConsent && uploaded.avatarUrl));
      trackLeadEvent("widget_profile_avatar_uploaded", {
        mimetype: file.type,
        size: file.size,
        avatar_source: uploaded.avatarSource || "profile_upload",
      });
    } catch (e) {
      setError(getErrorMessage(e, "No se pudo subir la imagen."));
    } finally {
      setAvatarUploading(false);
    }
  };

  const backendQuickActions = useMemo(() => {
    const rawActions = tenantInfo?.interaction?.quick_actions || tenantInfo?.quick_actions || [];
    if (!Array.isArray(rawActions)) return [] as QuickActionConfig[];

    return rawActions
      .map((action: any) => {
        const label = typeof action?.label === 'string' ? action.label.trim() : '';
        const path = typeof action?.path === 'string' ? action.path.trim() : undefined;
        const url = typeof action?.url === 'string' ? action.url.trim() : undefined;
        if (!label || (!path && !url)) return null;
        return { label, path, url };
      })
      .filter((action: QuickActionConfig | null): action is QuickActionConfig => Boolean(action));
  }, [tenantInfo]);

  const quickActions = backendQuickActions.length > 0
    ? backendQuickActions.map((action) => ({ ...action, icon: Sparkles }))
    : [
        { label: "Explorar catálogo", icon: Store, path: "/catalogo" },
        { label: "Mi carrito", icon: ShoppingCart, path: "/cart" },
        { label: "Mis pedidos", icon: ListChecks, path: "/orders" },
        { label: "Mis tickets", icon: Ticket, path: "/tickets/mis" },
      ];

  return (
    <div className="p-4 flex flex-col gap-4 w-full max-w-md mx-auto animate-fade-in overflow-y-auto">
      <Card className="bg-gradient-to-r from-primary/10 via-background to-background border-primary/20">
        <CardHeader className="flex flex-row items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Hola, {name || "invitado"}
            </CardTitle>
            <CardDescription>
              Gestioná tus datos y entrá directo a las secciones clave sin salir del chat.
            </CardDescription>
          </div>
          <Sparkles className="h-6 w-6 text-primary" />
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-2">
          {quickActions.map((action) => (
            <Button
              key={action.label}
              variant="secondary"
              className="w-full justify-start gap-2"
              type="button"
              onClick={() => {
                if (action.url) {
                  trackLeadEvent('widget_quick_action_click', { url: action.url, has_contact_data: Boolean(email || phone) });
                  window.open(action.url, "_blank", "noreferrer");
                  return;
                }
                if (action.path) goTo(action.path);
              }}
            >
              <action.icon className="h-4 w-4" />
              {action.label}
              <ExternalLink className="h-3 w-3 ml-auto opacity-60" />
            </Button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Mis datos</CardTitle>
          <CardDescription>Actualizá tu perfil para reconocerte en reclamos, pedidos, encuestas y conversaciones.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-3" autoComplete="off" spellCheck={false}>
            <div className="grid grid-cols-[auto,1fr] items-center gap-3 rounded-lg border p-3 bg-muted/40">
              <IdentityAvatar
                name={name || email || "Usuario"}
                avatarUrl={avatarConsent ? avatarUrl : ""}
                source={avatarConsent && avatarUrl ? avatarSource || "imagen consentida" : "iniciales"}
                consented={avatarConsent}
                size="lg"
              />
              <div className="min-w-0">
                <Label className="text-xs font-medium text-muted-foreground" htmlFor="profile-avatar-url">
                  Imagen de perfil
                </Label>
                <div className="mt-1 grid grid-cols-[auto,1fr] items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-muted-foreground" />
                  <Input
                    id="profile-avatar-url"
                    type="text"
                    inputMode="url"
                    placeholder="https://..."
                    value={avatarUrl}
                    onChange={e => {
                      setAvatarUrl(e.target.value);
                      setAvatarSource(e.target.value.trim() ? "profile_url" : "");
                      if (!e.target.value.trim()) setAvatarConsent(false);
                    }}
                    disabled={saving || avatarUploading}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={saving || avatarUploading}
                    asChild
                  >
                    <label htmlFor="profile-avatar-upload">
                      <UploadCloud className="h-4 w-4" />
                      {avatarUploading ? "Subiendo..." : "Subir imagen"}
                    </label>
                  </Button>
                  <Input
                    id="profile-avatar-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={handleAvatarFileChange}
                    disabled={saving || avatarUploading}
                  />
                  {avatarSource ? (
                    <Badge variant="secondary" className="text-[10px]">
                      {avatarSource === "profile_upload" ? "Upload consentido" : avatarSource}
                    </Badge>
                  ) : null}
                  <Badge variant="outline" className="text-[10px]">
                    {avatarConsent && avatarUrl ? "Imagen real autorizada" : "Fallback seguro"}
                  </Badge>
                </div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  No tomamos fotos de WhatsApp ni usamos scraping. La imagen real solo sale de un archivo subido,
                  una URL autorizada o inicio de sesión social cuando esté disponible.
                </p>
                <div className="mt-2 flex items-center justify-between gap-3 rounded-md bg-background/70 px-3 py-2">
                  <p className="text-xs text-muted-foreground">
                    Autorizo usar esta imagen en reclamos, pedidos, encuestas y conversaciones.
                  </p>
                  <Switch
                    checked={avatarConsent}
                    onCheckedChange={(v) => setAvatarConsent(Boolean(v))}
                    disabled={saving || avatarUploading || !avatarUrl.trim()}
                    aria-label="Autorizar imagen de perfil"
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-[auto,1fr] items-center gap-2 rounded-lg border p-3 bg-muted/40">
              <User className="h-4 w-4 text-muted-foreground" />
              <Input aria-label="Nombre y apellido"
                type="text"
                placeholder="Nombre y apellido"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                disabled={saving}
              />
            </div>
            <div className="grid grid-cols-[auto,1fr] items-center gap-2 rounded-lg border p-3 bg-muted/40">
              <Mail className="h-4 w-4 text-muted-foreground" />
              <Input aria-label="Correo electrónico"
                type="email"
                placeholder="Correo electrónico"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                disabled={saving}
              />
            </div>
            <div className="grid grid-cols-[auto,1fr] items-center gap-2 rounded-lg border p-3 bg-muted/40">
              <Phone className="h-4 w-4 text-muted-foreground" />
              <Input aria-label="Teléfono (opcional)"
                type="tel"
                placeholder="Teléfono (opcional)"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3 bg-muted/40">
              <div>
                <p id={`${consentId}-label`} className="text-sm font-medium">Permitir comunicaciones</p>
                <p id={`${consentId}-hint`} className="text-xs text-muted-foreground">Avisos de estado, recordatorios y novedades importantes.</p>
              </div>
              <Switch
                checked={marketingOptIn}
                onCheckedChange={(v) => setMarketingOptIn(Boolean(v))}
                aria-labelledby={`${consentId}-label`}
                aria-describedby={`${consentId}-hint`}
              />
            </div>
            {error && <div className="text-destructive text-sm px-2">{error}</div>}
            <Button type="submit" className="w-full mt-1" disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Ticket className="h-4 w-4" /> Mis tickets
          </CardTitle>
          <CardDescription>Seguimiento rápido de tus gestiones recientes.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Input aria-label="Estado"
              placeholder="Estado"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
            />
            <Input aria-label="Categoría"
              placeholder="Categoría"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
            />
          </div>
          {tickets.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aún no tenés tickets abiertos.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {tickets.map(t => (
                <li key={t.id} className="border rounded-lg p-3 flex items-center justify-between gap-3 bg-muted/40">
                  <div className="space-y-0.5">
                    <p className="font-medium">{t.asunto || "Ticket"} #{t.nro_ticket}</p>
                    <p className="text-xs text-muted-foreground capitalize">Estado: {t.estado}</p>
                  </div>
                  <Badge variant="outline" className="capitalize">{t.estado}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ChatUserPanel;
