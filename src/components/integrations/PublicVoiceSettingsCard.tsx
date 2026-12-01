import { useEffect, useState } from 'react';
import { apiFetch } from '@/utils/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Settings = { contract_version: string; enabled: boolean; max_sessions_per_day: number;
  trial_expires_at: number | null; staffed_now: boolean; attention_hours: string;
  provider_configured: boolean; ui: Record<string, string> };

/** After-hours voice assistant switch. Owners/superadmins only; the server sends the copy. */
export default function PublicVoiceSettingsCard({ tenantSlug }: { tenantSlug: string }) {
  const url = `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/realtime/voice/public-settings`;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [daily, setDaily] = useState('15');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => apiFetch<Settings>(url, { tenantSlug, persistTenantSlug: false, singleAttempt: true,
      suppressPanel401Redirect: true, preserveAuthOn401: true }))
      .then(value => {
        if (!active || value?.contract_version !== 'admin.public_realtime_voice.v1') return;
        setSettings(value); setDaily(String(value.max_sessions_per_day));
      }, () => { /* Not an owner: nothing to show. */ });
    return () => { active = false; };
  }, [url, tenantSlug]);

  if (!settings) return null;
  const ui = settings.ui;
  const save = async (enabled: boolean) => {
    setSaving(true); setFailed(false);
    try {
      const value = await apiFetch<Settings>(url, { method: 'PUT', tenantSlug, persistTenantSlug: false,
        body: { enabled, max_sessions_per_day: Number(daily) } });
      setSettings(value);
    } catch { setFailed(true); } finally { setSaving(false); }
  };
  const until = settings.enabled && settings.trial_expires_at
    ? new Date(settings.trial_expires_at * 1000).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : null;

  return (
    <section aria-labelledby="public-voice-settings" className="space-y-3 rounded-lg border p-4">
      <h3 id="public-voice-settings" className="font-semibold">{ui.title}</h3>
      <p className="text-sm text-muted-foreground">{ui.description}</p>
      <p className="text-sm" role="status">{settings.staffed_now ? ui.staffed : ui.closed}
        {settings.attention_hours ? ` (${settings.attention_hours})` : ''}</p>
      <label className="flex items-center gap-3 text-sm">
        <span>{ui.daily}</span>
        <Input type="number" min={1} max={60} value={daily} onChange={event => setDaily(event.target.value)} className="w-24" />
      </label>
      <p className="text-xs text-muted-foreground">{ui.cost}</p>
      <div className="flex flex-wrap items-center gap-3">
        {settings.enabled
          ? <Button type="button" variant="outline" disabled={saving} onClick={() => { void save(false); }}>{ui.disable}</Button>
          : <Button type="button" disabled={saving || !settings.provider_configured} onClick={() => { void save(true); }}>{ui.enable}</Button>}
        {until ? <span className="text-sm">Activo hasta el {until}</span> : null}
        {failed ? <span role="alert" className="text-sm text-destructive">No se pudo guardar.</span> : null}
      </div>
    </section>
  );
}
