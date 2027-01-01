import { useEffect, useState } from 'react';
import { apiFetch } from '@/utils/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Benefit = { id?: string; label: string; description?: string | null; points_cost: number };
type Rules = { welcome_points?: number; encuesta?: number };
type Payload = { redemptions: Benefit[]; rules: Rules };

const MAX_BENEFITS = 10;

/** Points people earn on WhatsApp and the benefits they can redeem. Organization admins only. */
export default function RewardsBenefitsPanel({ tenantSlug }: { tenantSlug: string }) {
  const url = `/api/rewards/redemptions?tenant=${encodeURIComponent(tenantSlug)}`;
  const [benefits, setBenefits] = useState<Benefit[]>([]);
  const [welcome, setWelcome] = useState('100');
  const [survey, setSurvey] = useState('50');
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<Payload>(url, { tenantSlug, persistTenantSlug: false })
      .then(data => {
        if (!active) return;
        setBenefits(data.redemptions ?? []);
        if (typeof data.rules?.welcome_points === 'number') setWelcome(String(data.rules.welcome_points));
        if (typeof data.rules?.encuesta === 'number') setSurvey(String(data.rules.encuesta));
        setLoaded(true);
      })
      .catch(() => { if (active) setMessage({ kind: 'error', text: 'No pudimos leer los beneficios.' }); });
    return () => { active = false; };
  }, [url, tenantSlug]);

  const update = (index: number, patch: Partial<Benefit>) =>
    setBenefits(items => items.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const save = async () => {
    setSaving(true); setMessage(null);
    try {
      const data = await apiFetch<Payload>(url, {
        method: 'PUT', tenantSlug, persistTenantSlug: false,
        body: {
          redemptions: benefits.map(b => ({ ...b, points_cost: Number(b.points_cost) })),
          rules: { welcome_points: Number(welcome), encuesta: Number(survey) },
        },
      });
      setBenefits(data.redemptions ?? []);
      setMessage({ kind: 'ok', text: 'Guardado. Ya se ven en WhatsApp.' });
    } catch (error) {
      const text = error instanceof Error && error.message ? error.message : 'No se pudo guardar. Revisá los datos.';
      setMessage({ kind: 'error', text });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="rewards-title" className="space-y-4 rounded-lg border p-4">
      <div>
        <h3 id="rewards-title" className="font-semibold">Puntos y beneficios</h3>
        <p className="text-sm text-muted-foreground">
          Las personas suman puntos al saludar por primera vez y al participar en encuestas, y los canjean por estos beneficios desde WhatsApp.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">
          <span>Puntos de bienvenida</span>
          <Input type="number" min={0} max={100000} value={welcome} onChange={e => setWelcome(e.target.value)} disabled={!loaded} />
          <span className="block text-xs font-normal text-muted-foreground">Una sola vez por número. En 0 no se regalan.</span>
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Puntos por responder una encuesta</span>
          <Input type="number" min={0} max={100000} value={survey} onChange={e => setSurvey(e.target.value)} disabled={!loaded} />
          <span className="block text-xs font-normal text-muted-foreground">Una vez por encuesta.</span>
        </label>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Beneficios para canjear</p>
        {benefits.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todavía no cargaste beneficios. Mientras tanto WhatsApp muestra beneficios de demostración.
          </p>
        ) : null}
        <ol className="space-y-2">
          {benefits.map((benefit, index) => (
            <li key={benefit.id ?? `new-${index}`} className="grid gap-2 rounded-md border p-2 sm:grid-cols-[2fr_3fr_1fr_auto]">
              <Input aria-label={`Nombre del beneficio ${index + 1}`} placeholder="Nombre (ej.: Entrada al cine)" maxLength={60}
                value={benefit.label} onChange={e => update(index, { label: e.target.value })} />
              <Input aria-label={`Descripción del beneficio ${index + 1}`} placeholder="Qué recibe la persona" maxLength={140}
                value={benefit.description ?? ''} onChange={e => update(index, { description: e.target.value })} />
              <Input aria-label={`Puntos del beneficio ${index + 1}`} type="number" min={1} max={100000}
                value={String(benefit.points_cost)} onChange={e => update(index, { points_cost: Number(e.target.value) })} />
              <Button type="button" variant="ghost" onClick={() => setBenefits(items => items.filter((_, i) => i !== index))}>
                Quitar
              </Button>
            </li>
          ))}
        </ol>
        <Button type="button" variant="outline" disabled={!loaded || benefits.length >= MAX_BENEFITS}
          onClick={() => setBenefits(items => [...items, { label: '', description: '', points_cost: 100 }])}>
          Agregar beneficio
        </Button>
      </div>

      <div className="flex items-center gap-3">
        <Button type="button" onClick={save} disabled={!loaded || saving}>{saving ? 'Guardando…' : 'Guardar puntos y beneficios'}</Button>
        {message ? (
          <p role={message.kind === 'error' ? 'alert' : 'status'}
            className={message.kind === 'error' ? 'text-sm text-destructive' : 'text-sm text-emerald-600 dark:text-emerald-300'}>
            {message.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}
