import { useEffect, useState } from 'react';
import { apiFetch } from '@/utils/api';
import { Switch } from '@/components/ui/switch';

type Status = { enabled: boolean; required_fields: string[] };

const FIELD_LABELS: Record<string, string> = {
  categoria: 'categoría', descripcion: 'descripción', ubicacion: 'ubicación', telefono: 'teléfono',
};

/** One switch: neighbours register claims from WhatsApp (Meta). Organization admins only. */
export default function WhatsappMetaClaimsSwitch({ tenantSlug }: { tenantSlug: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/whatsapp-meta-claims`;

  useEffect(() => {
    let active = true;
    // A read from the panel goes with the panel's own session only: the public chat token and the chat session stay out.
    apiFetch<Status>(url, { tenantSlug, persistTenantSlug: false, omitEntityToken: true, omitChatSessionId: true })
      .then(data => { if (active) setStatus(data); })
      .catch(() => { if (active) setError('No pudimos leer esta opción.'); });
    return () => { active = false; };
  }, [url]);

  const toggle = async (enabled: boolean) => {
    setSaving(true); setError(null);
    try {
      setStatus(await apiFetch<Status>(url, { method: "PUT", body: { enabled }, tenantSlug, persistTenantSlug: false }));
    } catch {
      setError('No se pudo guardar. Probá de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
      <div className="space-y-1">
        <p className="font-medium">Reclamos por WhatsApp</p>
        <p className="text-sm text-muted-foreground">
          {status?.enabled
            ? `Los vecinos registran reclamos desde el chat. Se piden: ${status.required_fields.map(field => FIELD_LABELS[field] ?? field).join(', ')}.`
            : 'Activalo para que los vecinos registren reclamos completos desde el chat de WhatsApp.'}
        </p>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
      <Switch
        aria-label="Reclamos por WhatsApp"
        checked={Boolean(status?.enabled)}
        disabled={!status || saving}
        onCheckedChange={toggle}
      />
    </div>
  );
}
