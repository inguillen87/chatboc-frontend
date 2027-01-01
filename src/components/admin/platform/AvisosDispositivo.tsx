import React, { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/utils/api';

const opciones = { omitTenant: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false, singleAttempt: true, cache: 'no-store' } as const;
const pedir = <T,>(ruta: string, body?: unknown) => apiFetch<T>(`/api/admin/push${ruta}`, { ...opciones, ...(body === undefined ? {} : { method: 'POST' as const, body }) });
const bytes = (clave: string) => Uint8Array.from(atob(clave.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const texto = (buffer: ArrayBuffer | null | undefined) => buffer ? btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';
/** The worker is what receives the notice: without one (or while it installs) there is nothing to switch on. */
const trabajador = () => Promise.race([navigator.serviceWorker.ready, new Promise<null>((listo) => setTimeout(() => listo(null), 4000))]);

/** «Avisame en este dispositivo»: the phone rings when someone asks to be called, even with Chatboc closed. */
export default function AvisosDispositivo() {
  const soportado = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const [activo, setActivo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    if (!soportado) return;
    void (async () => {
      try {
        const registro = await trabajador(), actual = await registro?.pushManager.getSubscription();
        if (!actual) return;
        const { clave } = await pedir<{ clave: string }>('');
        // Subscribed with another key (the server's secret changed): this device has to subscribe again.
        if (texto(actual.options.applicationServerKey) !== clave) { await actual.unsubscribe(); return; }
        await pedir('', { endpoint: actual.endpoint }); setActivo(true);
      } catch { /* shown as off; the button retries */ }
    })();
  }, [soportado]);

  const activar = async () => {
    setOcupado(true); setMensaje('');
    try {
      if (await Notification.requestPermission() !== 'granted') { setMensaje('Las notificaciones están bloqueadas para Chatboc en este navegador. Permitilas desde el candado de la barra de direcciones.'); return; }
      const registro = await trabajador();
      if (!registro) { setMensaje('La app todavía se está preparando en este dispositivo. Recargá la página y probá otra vez.'); return; }
      const { clave } = await pedir<{ clave: string }>('');
      const suscripcion = await registro.pushManager.getSubscription() ?? await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(clave) });
      await pedir('', { endpoint: suscripcion.endpoint });
      setActivo(true); setMensaje('Listo. Este dispositivo te avisa cuando alguien pide que lo llamen.');
    } catch { setMensaje('No se pudieron activar los avisos acá. En iPhone, primero agregá Chatboc a la pantalla de inicio.'); }
    finally { setOcupado(false); }
  };
  const desactivar = async () => {
    setOcupado(true); setMensaje('');
    try {
      const actual = await (await trabajador())?.pushManager.getSubscription();
      if (actual) { await pedir('/baja', { endpoint: actual.endpoint }); await actual.unsubscribe(); }
      setActivo(false); setMensaje('Avisos desactivados en este dispositivo.');
    } catch { setMensaje('No se pudo desactivar. Volvé a intentarlo.'); } finally { setOcupado(false); }
  };
  const probar = async () => {
    setOcupado(true); setMensaje('');
    try { const r = await pedir<{ entregados: number }>('/probar', {}); setMensaje(r.entregados ? 'Aviso de prueba enviado. Tiene que aparecer en unos segundos.' : 'No se pudo entregar el aviso de prueba. Desactivá y volvé a activar.'); }
    catch { setMensaje('No se pudo enviar la prueba. Esperá un minuto y probá de nuevo.'); } finally { setOcupado(false); }
  };

  if (!soportado) return <p className="rounded-xl border border-border p-4 text-sm">Este navegador no puede recibir avisos. En el celular, abrí Chatboc con Chrome o agregalo a la pantalla de inicio.</p>;
  return <section aria-label="Avisos en este dispositivo" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
    <div className="flex min-w-0 items-center gap-3">{activo ? <BellRing className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" /> : <Bell className="h-6 w-6 shrink-0" aria-hidden="true" />}
      <div className="min-w-0"><p className="font-semibold">{activo ? 'Este dispositivo te avisa' : 'Que te avise el celular'}</p><p className="text-sm text-muted-foreground">Cuando alguien pide que lo llamen, aunque tengas Chatboc cerrado.</p></div></div>
    <div className="flex flex-wrap gap-2">{activo ? <>
      <Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => void probar()}>Mandar una prueba</Button>
      <Button type="button" variant="ghost" className="min-h-11" disabled={ocupado} onClick={() => void desactivar()}><BellOff className="mr-2 h-4 w-4" aria-hidden="true" />Desactivar</Button></>
      : <Button type="button" className="min-h-11" disabled={ocupado} onClick={() => void activar()}><Bell className="mr-2 h-4 w-4" aria-hidden="true" />{ocupado ? 'Activando…' : 'Activar avisos acá'}</Button>}</div>
    <p role="status" className="w-full text-sm font-medium empty:hidden">{mensaje}</p></section>;
}
