import React, { useEffect, useId, useState } from 'react';
import { Check, PhoneCall } from 'lucide-react';
import { ApiError, apiFetch } from '@/utils/api';
import { DEMOS, textoDemo, type RutaDemo } from '@/demoLinks';
import OtrasDemos from './OtrasDemos';

/** Set in the browser of whoever creates the links, so their own visits do not count as the client's. */
export const MARCA_AUTOR = 'chatboc_demo_autor';
const CODIGO = /^[a-z2-9]{8}$/;
const guardado = (almacen: () => Storage, clave: string) => { try { return almacen().getItem(clave); } catch { return null; } };
const publico = { skipAuth: true, omitCredentials: true, omitTenant: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false, persistTenantSlug: false, singleAttempt: true } as const;
const ERRORES: Record<string, string> = {
  demo_contacto_nombre: 'Escribí tu nombre.', demo_contacto_telefono: 'Escribí tu WhatsApp completo, con el código de área.',
  demo_contacto_lleno: 'Ahora no podemos tomar más pedidos. Escribinos por WhatsApp con el botón de arriba.',
};

/**
 * Under every demo: «que me llamen», and the counting. Each demo adds one to its total of the day when it is
 * opened, tried or leads to a contact; a link made from the platform («d=código») also adds to its own counters.
 * No person, device or place is sent. The only personal data is what someone types here to be called.
 */
export default function SeguimientoDemo() {
  const id = useId();
  const [sector] = useState(() => window.location.pathname.split('/')[1]);
  const [codigo] = useState(() => { const d = new URLSearchParams(window.location.search).get('d') ?? ''; return CODIGO.test(d) ? d : null; });
  const [datos, setDatos] = useState({ nombre: '', telefono: '', web: '' });
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'hecho'>('listo');
  const [error, setError] = useState('');
  const contar = React.useCallback((accion: 'abrir' | 'probar' | 'contacto') => {
    if (guardado(() => window.localStorage, MARCA_AUTOR)) return;
    const clave = `chatboc_demo_${sector}_${codigo ?? ''}_${accion}`;
    if (guardado(() => window.sessionStorage, clave)) return;
    try { window.sessionStorage.setItem(clave, '1'); } catch { /* counted once per load instead of once per visit */ }
    const sumar = (ruta: string) => apiFetch(ruta, { method: 'POST', body: {}, ...publico }).catch(() => undefined);
    if (accion !== 'contacto' || !codigo) void sumar(`/api/public/demo-uso/${sector}/${accion}`);
    if (codigo) void sumar(`/api/public/demo-enlaces/${codigo}/${accion}`);
  }, [sector, codigo]);
  useEffect(() => {
    contar('abrir');
    const tocar = (event: MouseEvent) => {
      const destino = event.target instanceof Element ? event.target : null;
      if (destino?.closest('[data-demo-telefono] button')) contar('probar');
      if (destino?.closest('main a[href^="https://wa.me/"]')) contar('contacto');
    };
    document.addEventListener('click', tocar);
    return () => document.removeEventListener('click', tocar);
  }, [contar]);

  const pedir = async (event: React.FormEvent) => {
    event.preventDefault(); setEstado('enviando'); setError('');
    const query = new URLSearchParams(window.location.search), demo = textoDemo(query.get(DEMOS[`/${sector}/probar` as RutaDemo]?.clave ?? 'nombre'));
    try {
      await apiFetch('/api/public/demo-contactos', { method: 'POST', body: { nombre: datos.nombre, telefono: datos.telefono, sector, ...(demo ? { demo } : {}), ...(datos.web ? { web: datos.web } : {}) }, ...publico });
      setEstado('hecho'); if (codigo) contar('contacto');
    } catch (fallo) {
      const motivo = fallo instanceof ApiError ? (fallo.body as { reason_code?: string } | null)?.reason_code : undefined;
      setError((motivo && ERRORES[motivo]) || 'No pudimos guardar tu pedido. Probá de nuevo o escribinos por WhatsApp.'); setEstado('listo');
    }
  };
  const campo = 'mt-1 h-12 w-full rounded-xl border-2 border-slate-400 bg-white px-3 text-base text-[#0B1B3A] placeholder:text-slate-500 focus-visible:border-sky-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300';

  return <aside aria-labelledby={`${id}-titulo`} className="bg-[#0B1B3A] px-4 py-10 text-white sm:px-6"><div className="mx-auto max-w-3xl">
    <h2 id={`${id}-titulo`} className="flex items-center gap-2 text-2xl font-black"><PhoneCall className="h-6 w-6 shrink-0" aria-hidden="true" />¿Preferís que te llamemos?</h2>
    {estado === 'hecho' ? <p role="status" className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-300 p-4 text-lg font-bold text-emerald-950"><Check className="h-6 w-6 shrink-0" aria-hidden="true" />¡Listo! Te escribimos por WhatsApp.</p>
      : <form onSubmit={(e) => void pedir(e)} className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <div><label htmlFor={`${id}-nombre`} className="font-semibold">Tu nombre</label><input id={`${id}-nombre`} required minLength={2} maxLength={80} autoComplete="name" className={campo} value={datos.nombre} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} /></div>
        <div><label htmlFor={`${id}-telefono`} className="font-semibold">Tu WhatsApp</label><input id={`${id}-telefono`} required type="tel" inputMode="tel" maxLength={24} autoComplete="tel" placeholder="261 555 0101" className={campo} value={datos.telefono} onChange={(e) => setDatos({ ...datos, telefono: e.target.value })} /></div>
        {/* People never see this field; a robot that fills every field gives itself away. */}
        <input type="text" name="web" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={datos.web} onChange={(e) => setDatos({ ...datos, web: e.target.value })} />
        <button type="submit" disabled={estado === 'enviando'} className="min-h-12 rounded-xl bg-[#FFB547] px-6 text-lg font-black text-[#0B1B3A] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-sky-300">{estado === 'enviando' ? 'Enviando…' : 'Que me llamen'}</button>
        {error && <p role="alert" className="font-bold text-amber-200 sm:col-span-3">{error}</p>}
        <p className="text-sm text-slate-300 sm:col-span-3">Usamos tu nombre y tu número solo para contactarte por esta demo. Después los borramos.</p></form>}
    {codigo && <p className="mt-6 text-sm text-slate-300">Este enlace cuenta cuántas veces se abre y se prueba. No registra quién sos.</p>}
    <OtrasDemos actual={`/${sector}/probar`} />
  </div></aside>;
}
