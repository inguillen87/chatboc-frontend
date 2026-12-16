import React, { useState } from 'react';
import { Check, Link2, MessageCircle } from 'lucide-react';
import { mensaje, panel } from './comunidadesApi';

/** What the administration sends a neighbour with their personal portal link. */
export const textoInvitacion = (nombre: string, url: string) =>
  `¡Hola ${nombre.split(' ')[0]}! Este es tu portal de vecino: ahí ves tu cuenta, en qué se gastó, las obras, votaciones y el mercado vecinal. Es personal, no lo compartas: ${url}`;

/** «Portal»: copies a neighbour's personal link, or opens WhatsApp with it ready to send. */
export default function EnlacePortal({ comunidadId, persona }: { comunidadId: number; persona: { id: number; nombre: string; telefono: string | null } }) {
  const [url, setUrl] = useState<string | null>(null);
  const [estado, setEstado] = useState<'copiado' | 'error' | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!persona.telefono) return null;

  const pedir = async () => {
    if (url) return url;
    const { url: nuevo } = await panel<{ url: string }>(`/api/v1/comunidades/${comunidadId}/personas/${persona.id}/portal`);
    setUrl(nuevo); return nuevo;
  };
  const copiar = async () => {
    setError(null);
    try {
      const enlace = await pedir();
      await navigator.clipboard.writeText(enlace);
      setEstado('copiado'); window.setTimeout(() => setEstado(null), 2500);
    } catch (e) { setEstado('error'); setError(mensaje(e)); }
  };
  const enviar = async () => {
    // Open first: a browser blocks a window opened after waiting for the network.
    const ventana = window.open('', '_blank');
    if (ventana) ventana.opener = null;
    try {
      const enlace = await pedir();
      const destino = `https://wa.me/${persona.telefono!.replace(/\D/g, '')}?text=${encodeURIComponent(textoInvitacion(persona.nombre, enlace))}`;
      if (ventana) ventana.location.href = destino; else window.location.assign(destino);
    } catch (e) { ventana?.close(); setError(mensaje(e)); }
  };

  return <span className="mt-1 inline-flex flex-wrap items-center gap-1.5">
    <button type="button" onClick={() => void copiar()} aria-label={`Copiar el enlace del portal de ${persona.nombre}`}
      className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
      {estado === 'copiado' ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Link2 className="h-3.5 w-3.5" aria-hidden="true" />}
      {estado === 'copiado' ? 'Copiado' : 'Portal'}</button>
    <button type="button" onClick={() => void enviar()} aria-label={`Mandarle a ${persona.nombre} su portal por WhatsApp`}
      className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />Enviar</button>
    {error && <span role="alert" className="w-full text-xs text-destructive">{error}</span>}
  </span>;
}
