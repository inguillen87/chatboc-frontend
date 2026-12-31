import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { CHATBOC_AGENT_AVATAR } from '@/utils/brandAssets';
import { ENLACE_GUARDADO } from '@/pages/VecinoPortalPage';
import { idiomaInicial, traducir } from './idioma';
import ContenidoPrincipal from '@/components/layout/ContenidoPrincipal';

/** chatboc.ar/vecino: opens the last portal link kept on this phone, or explains how to get one. */
export default function VecinoInicio() {
  const [destino, setDestino] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    try { setDestino(window.localStorage.getItem(ENLACE_GUARDADO)); } catch { setDestino(null); }
  }, []);
  if (destino === undefined) return null;
  if (destino && /^[\w.-]{10,300}$/.test(destino)) return <Navigate to={`/vecino/${destino}`} replace />;
  const idioma = idiomaInicial();
  return <ContenidoPrincipal className="mx-auto max-w-md px-6 py-16 text-center">
    <img src={CHATBOC_AGENT_AVATAR} alt="" className="mx-auto h-32 w-32" />
    <h1 className="mt-4 text-xl font-bold">{traducir(idioma, 'irAMiPortal')}</h1>
    <p className="mt-2 text-muted-foreground">{traducir(idioma, 'sinEnlace')}</p>
  </ContenidoPrincipal>;
}
