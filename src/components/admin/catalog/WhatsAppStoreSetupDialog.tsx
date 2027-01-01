import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, ExternalLink, Loader2, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, apiFetch } from '@/utils/api';

type Step = { key: 'catalog' | 'whatsapp' | 'payments' | 'store'; done: boolean; detail: string; optional?: boolean };
type Setup = {
  steps: Step[];
  can_publish: boolean;
  published: boolean;
  paused: boolean;
  outdated: boolean;
  test_url: string | null;
};

const TITLES: Record<Step['key'], string> = {
  catalog: 'Tu catálogo',
  whatsapp: 'Tu número de WhatsApp',
  payments: 'Cobros con Mercado Pago',
  store: 'La tienda en tu WhatsApp',
};

const ERRORS: Record<string, string> = {
  catalog_without_offers: 'Primero cargá al menos una opción en el catálogo.',
  whatsapp_not_connected: 'Primero conectá el número de WhatsApp de tu organización.',
  whatsapp_credential_unavailable: 'La conexión de WhatsApp venció. Volvé a conectarla desde Integraciones.',
  meta_flow_json_rejected: 'WhatsApp rechazó la tienda. Revisá que los nombres no sean demasiado largos.',
};

/** The organization pastes its own Mercado Pago access token; it is saved and checked right away. */
function MercadoPagoConnect({ tenantSlug, onConnected }: { tenantSlug: string; onConnected: () => void }) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const base = `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/integrations/mercadopago`;

  const connect = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token.trim()) return;
    setBusy(true);
    setProblem(null);
    try {
      await apiFetch(base, { method: 'POST', body: { access_token: token.trim() } });
      setToken('');
      await apiFetch(`${base}/test`, { method: 'POST', body: {} });
      toast.success('Mercado Pago conectado. Ya podés cobrar en el chat.');
      onConnected();
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      setProblem(
        status === 502
          ? 'Mercado Pago no aceptó esa credencial. Copiá el Access Token de producción completo y probá de nuevo.'
          : status === 402 || status === 403
            ? 'Tu plan no incluye cobros online.'
            : 'No pudimos conectar Mercado Pago. Probá de nuevo.',
      );
      onConnected();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={connect} className="mt-2 space-y-2">
      <Label htmlFor="mp-access-token" className="text-xs">
        Access Token de producción de tu cuenta de Mercado Pago
      </Label>
      <Input
        id="mp-access-token"
        type="password"
        autoComplete="off"
        spellCheck={false}
        placeholder="APP_USR-…"
        value={token}
        onChange={(event) => setToken(event.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        Lo encontrás en Mercado Pago Developers → Tus integraciones → tu aplicación → Credenciales de producción. Los
        pagos llegan directo a tu cuenta.{' '}
        <a
          href="https://www.mercadopago.com.ar/developers/panel/app"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary"
        >
          Abrir Mercado Pago Developers
        </a>
      </p>
      {problem ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {problem}
        </p>
      ) : null}
      <Button type="submit" size="sm" disabled={busy || !token.trim()}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Conectar y probar'}
      </Button>
    </form>
  );
}

/** Set up the store on the organization's own WhatsApp, step by step. */
export default function WhatsAppStoreSetupDialog({ tenantSlug }: { tenantSlug: string }) {
  const [open, setOpen] = useState(false);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const base = `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/whatsapp-store`;

  const load = useCallback(() => {
    apiFetch<Setup>(base)
      .then(setSetup)
      .catch(() => setSetup(null));
  }, [base]);

  useEffect(() => {
    if (open && tenantSlug) load();
  }, [open, tenantSlug, load]);

  const publish = async () => {
    setBusy(true);
    try {
      setSetup(await apiFetch<Setup>(`${base}/publish`, { method: 'POST', body: { confirm: true } }));
      setConfirming(false);
      toast.success('Tu tienda ya está en WhatsApp.');
    } catch (error) {
      const reason = error instanceof ApiError ? (error.body as { error?: string } | null)?.error : undefined;
      toast.error((reason && ERRORS[reason]) || 'No pudimos publicar la tienda. Probá de nuevo en unos minutos.');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (enabled: boolean) => {
    setBusy(true);
    try {
      setSetup(await apiFetch<Setup>(base, { method: 'PATCH', body: { enabled } }));
    } catch {
      toast.error('No pudimos cambiar la tienda. Probá de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const nextStep = setup?.steps.find((step) => !step.done && !step.optional)?.key;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={!tenantSlug}>
          <MessageCircle className="mr-2 h-4 w-4" /> Tienda en WhatsApp
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Tu tienda en WhatsApp</DialogTitle>
          <DialogDescription>
            Tus clientes o vecinos escriben TIENDA, eligen, piden y reciben su código o su link de pago, sin salir del
            chat.
          </DialogDescription>
        </DialogHeader>

        {setup === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Revisando tu configuración…
          </p>
        ) : (
          <div className="space-y-4">
            <ol className="space-y-3" aria-label="Pasos">
              {setup.steps.map((step) => {
                const current = step.key === nextStep;
                return (
                  <li
                    key={step.key}
                    className={`flex gap-3 rounded-lg border p-3 ${current ? 'border-primary/60 bg-primary/5' : ''}`}
                  >
                    {step.done ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-300" aria-label="Listo" />
                    ) : (
                      <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-label="Pendiente" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {TITLES[step.key]}
                        {step.optional ? <span className="ml-1 text-xs font-normal text-muted-foreground">(opcional)</span> : null}
                      </p>
                      <p className="text-sm text-muted-foreground">{step.detail}</p>
                      {!step.done && step.key === 'catalog' ? (
                        <p className="mt-1 text-xs text-muted-foreground">Usá «Plantillas» o «Importar» en esta página.</p>
                      ) : null}
                      {!step.done && step.key === 'payments' ? (
                        <MercadoPagoConnect tenantSlug={tenantSlug} onConnected={load} />
                      ) : null}
                      {!step.done && step.key === 'whatsapp' ? (
                        <Link
                          to={`/integracion?tenant=${encodeURIComponent(tenantSlug)}&channel=whatsapp`}
                          className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary"
                        >
                          Ir a Integraciones <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>

            {confirming ? (
              <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
                <p>
                  Vamos a crear y publicar la tienda en tu cuenta de WhatsApp con tu catálogo de hoy. Una tienda
                  publicada no se puede editar: cuando cambies el catálogo, publicás una versión nueva y reemplaza a esta.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
                    Cancelar
                  </Button>
                  <Button onClick={() => void publish()} disabled={busy}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Publicar en WhatsApp'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-end gap-2">
                {setup.published && setup.test_url ? (
                  <Button asChild variant="outline">
                    <a href={setup.test_url} target="_blank" rel="noreferrer">
                      Probar en WhatsApp
                    </a>
                  </Button>
                ) : null}
                {setup.published ? (
                  <Button variant="ghost" onClick={() => void toggle(false)} disabled={busy}>
                    Pausar tienda
                  </Button>
                ) : null}
                {setup.paused ? (
                  <Button variant="outline" onClick={() => void toggle(true)} disabled={busy}>
                    Reactivar tienda
                  </Button>
                ) : null}
                <Button onClick={() => setConfirming(true)} disabled={!setup.can_publish || busy}>
                  {setup.published ? (setup.outdated ? 'Publicar versión nueva' : 'Volver a publicar') : 'Publicar tienda'}
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
