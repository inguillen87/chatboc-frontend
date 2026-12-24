import { useEffect, useState } from 'react';
import { apiFetch } from '@/utils/api';

/** Set in the browser of whoever creates the links, so their own visits do not count as the client's. */
export const MARCA_AUTOR = 'chatboc_demo_autor';
const CODIGO = /^[a-z2-9]{8}$/;
const guardado = (almacen: () => Storage, clave: string) => { try { return almacen().getItem(clave); } catch { return null; } };

/**
 * A link made from the platform carries «d=código»: opening it, trying the demo and tapping WhatsApp each add
 * one to a counter. No person, device or place is sent, and the page says that it counts.
 */
export default function SeguimientoDemo() {
  const [codigo] = useState(() => { const d = new URLSearchParams(window.location.search).get('d') ?? ''; return CODIGO.test(d) ? d : null; });
  useEffect(() => {
    if (!codigo || guardado(() => window.localStorage, MARCA_AUTOR)) return undefined;
    const contar = (accion: 'abrir' | 'probar' | 'contacto') => {
      const clave = `chatboc_demo_${codigo}_${accion}`;
      if (guardado(() => window.sessionStorage, clave)) return;
      try { window.sessionStorage.setItem(clave, '1'); } catch { /* counted once per load instead of once per visit */ }
      apiFetch(`/api/public/demo-enlaces/${codigo}/${accion}`, { method: 'POST', body: {}, skipAuth: true, omitCredentials: true, omitTenant: true, omitEntityToken: true,
        omitChatSessionId: true, isWidgetRequest: false, persistTenantSlug: false, singleAttempt: true }).catch(() => undefined);
    };
    contar('abrir');
    const tocar = (event: MouseEvent) => {
      const destino = event.target instanceof Element ? event.target : null;
      if (destino?.closest('[data-demo-telefono] button')) contar('probar');
      if (destino?.closest('a[href^="https://wa.me/"]')) contar('contacto');
    };
    document.addEventListener('click', tocar);
    return () => document.removeEventListener('click', tocar);
  }, [codigo]);
  return codigo ? <p className="bg-[#0B1B3A] px-4 py-3 text-center text-sm text-slate-200">Este enlace cuenta cuántas veces se abre y se prueba. No registra quién sos.</p> : null;
}
