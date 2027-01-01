import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/utils/api';
import { panelReadOptions } from '@/utils/panelReadOptions';
import { metaCredentialApiBase } from '@/features/metaCredentials/metaCredentialApi';

interface MetaSender {
  sender_id: number;
  tenant_id: number;
  tenant_name: string | null;
  display_name: string | null;
  phone_number: string | null;
  status: string | null;
  admission: 'canary' | 'open';
}

interface ComunidadesState { rubro: boolean; esquema: boolean; database: string | null }

const REASONS: Record<string, string> = {
  meta_operation_authentication_required: 'La sesión de Super Admin no alcanza para esta operación. Volvé a iniciar sesión.',
  meta_operation_platform_admin_required: 'Solo un Super Admin de la plataforma puede hacer esto.',
  meta_operation_clerk_session_required: 'Hace falta una sesión iniciada con Clerk.',
  meta_operation_csrf_origin_required: 'Abrí el panel desde chatboc.ar para hacer esta operación.',
};

async function call(path: string, method: 'GET' | 'POST', body?: Record<string, unknown>): Promise<Record<string, unknown>> {
  let base: string;
  // Outside chatboc.ar there is no address to ask: say it in words instead of showing the internal code.
  try { base = metaCredentialApiBase(); } catch { throw new Error(REASONS.meta_operation_csrf_origin_required); }
  const response = await apiFetch(path, {
    ...panelReadOptions(), method, ...(body ? { body } : {}), baseUrlOverride: base,
    singleAttempt: true, allowStartupRecovery: false, cache: 'no-store', responseType: 'response',
    suppressPanel401Redirect: true, sendAnonId: false,
  }) as Response;
  let data: Record<string, unknown> = {};
  try { data = await response.json(); } catch { /* fixed message below */ }
  if (!response.ok || data.ok !== true) {
    const code = typeof data.reason_code === 'string' ? data.reason_code : '';
    throw new Error(REASONS[code] || 'No se pudo completar la operación. Probá de nuevo en un momento.');
  }
  return data;
}

/**
 * Platform switches that used to need a server-side change: enabling the
 * communities line and opening a WhatsApp number to every contact.
 */
export function PlatformActivationsCard() {
  const [comunidades, setComunidades] = useState<ComunidadesState | null>(null);
  const [senders, setSenders] = useState<MetaSender[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [rubro, esquema, list] = await Promise.all([
        call('/api/internal/comunidades/rubro/estado', 'POST'), call('/api/internal/comunidades/esquema/estado', 'POST'),
        call('/api/internal/meta-senders/estado', 'POST'),
      ]);
      const database = esquema.database as { host?: unknown; name?: unknown } | undefined;
      setComunidades({
        rubro: rubro.ready === true, esquema: esquema.ready === true,
        database: database && typeof database.host === 'string' && typeof database.name === 'string'
          ? `${database.name} en ${database.host}` : null,
      });
      setSenders(Array.isArray(list.senders) ? list.senders as MetaSender[] : []);
    } catch (error) {
      setMessage((error as Error).message);
      setFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const run = async (key: string, work: () => Promise<unknown>, done: string) => {
    setBusy(key); setMessage(null);
    try { await work(); setMessage(done); await load(); }
    catch (error) { setMessage((error as Error).message); }
    finally { setBusy(null); setConfirming(null); }
  };

  const enableComunidades = () => run('comunidades', async () => {
    await call('/api/internal/comunidades/rubro', 'POST');
    await call('/api/internal/comunidades/esquema', 'POST');
  }, 'La línea Comunidades quedó habilitada.');

  const switchSender = (sender: MetaSender, mode: 'canary' | 'open') => run(`sender-${sender.sender_id}`,
    () => call(`/api/internal/meta-senders/${sender.sender_id}/admission`, 'POST', { tenant_id: sender.tenant_id, mode }),
    mode === 'open' ? 'El número ahora atiende a cualquier contacto.' : 'El número volvió a modo de prueba.');

  const ready = comunidades?.rubro && comunidades?.esquema;

  return <section className="platform-panel" aria-labelledby="platform-activations-title">
    <div className="platform-panel-heading"><div>
      <h2 id="platform-activations-title">Activaciones de plataforma</h2>
      <p>Habilitar la línea Comunidades y decidir qué números de WhatsApp atienden a cualquier contacto.</p>
    </div></div>
    <div className="platform-panel-body space-y-6">
      {message && <p role="status" className="text-sm">{message}</p>}

      <div>
        <h3 className="text-sm font-semibold">Comunidades (consorcios, barrios cerrados y clubes)</h3>
        {comunidades === null ? <p className="mt-1 text-sm text-muted-foreground">{failed ? 'Estado no disponible.' : 'Consultando estado…'}</p> : <>
          <p className="mt-1 text-sm text-muted-foreground">
            Rubro: {comunidades.rubro ? 'creado' : 'pendiente'}. Tablas del módulo: {comunidades.esquema ? 'creadas' : 'pendientes'}.
          </p>
          {comunidades.database && !comunidades.esquema && <p className="mt-1 text-sm text-muted-foreground">
            Base conectada: {comunidades.database}. Las tablas se crean ahí con el rol dueño.
          </p>}
          {!ready && <Button className="mt-3" disabled={busy !== null} onClick={enableComunidades}>
            {busy === 'comunidades' ? 'Habilitando…' : 'Habilitar Comunidades'}
          </Button>}
        </>}
      </div>

      <div>
        <h3 className="text-sm font-semibold">Números de WhatsApp conectados por Meta</h3>
        {senders === null ? <p className="mt-1 text-sm text-muted-foreground">{failed ? 'Lista no disponible.' : 'Consultando números…'}</p>
          : !senders.length ? <p className="mt-1 text-sm text-muted-foreground">No hay números conectados.</p>
          : <ul className="mt-2 space-y-3">{senders.map((sender) => {
            const name = sender.display_name || sender.phone_number || `Número ${sender.sender_id}`;
            const open = sender.admission === 'open';
            return <li key={sender.sender_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
              <div className="text-sm">
                <strong>{name}</strong>
                <span className="block text-muted-foreground">
                  {sender.tenant_name || `Organización ${sender.tenant_id}`} · {open ? 'Abierto: atiende a cualquier contacto' : 'En prueba: solo contactos autorizados'}
                </span>
              </div>
              {open ? <Button variant="secondary" disabled={busy !== null} onClick={() => switchSender(sender, 'canary')}>
                Volver a prueba
              </Button> : confirming === sender.sender_id ? <span className="flex flex-wrap items-center gap-2 text-sm">
                Va a responder a cualquier persona que le escriba.
                <Button disabled={busy !== null} onClick={() => switchSender(sender, 'open')}>Abrir número</Button>
                <Button variant="secondary" disabled={busy !== null} onClick={() => setConfirming(null)}>Cancelar</Button>
              </span> : <Button variant="secondary" disabled={busy !== null} onClick={() => setConfirming(sender.sender_id)}>
                Abrir a todos los contactos
              </Button>}
            </li>;
          })}</ul>}
      </div>
    </div>
  </section>;
}
