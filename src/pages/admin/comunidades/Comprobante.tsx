import React, { useRef, useState } from 'react';
import { Loader2, Paperclip, FileCheck2 } from 'lucide-react';
import { mensaje, panel } from './comunidadesApi';

/** Where a receipt lives: a plain https link, a file kept privately, or nothing yet. */
export const tipoComprobante = (url: string | null | undefined, guardado = false): 'enlace' | 'archivo' | 'ninguno' =>
  url?.startsWith('https://') ? 'enlace' : guardado || url?.startsWith('r2-private://') ? 'archivo' : 'ninguno';

const ERRORES: Record<string, string> = {
  comprobante_archivo_invalido: 'Subí una foto o un PDF de hasta 8 MB.',
  comprobante_ya_cargado: 'Este gasto ya tiene su comprobante y el mes está emitido: no se puede cambiar.',
  comprobante_no_disponible: 'No pudimos guardar el archivo. Probá de nuevo en un momento.',
};

/**
 * «Ver comprobante» or «Adjuntar comprobante» for one expense or invoice. A private file opens
 * through a link that lives two minutes; nothing private ever sits in the page.
 */
export default function Comprobante({ url, guardado = false, ruta, puedeAdjuntar, alCambiar, etiqueta }: {
  url: string | null | undefined; guardado?: boolean; ruta: string; puedeAdjuntar: boolean; alCambiar: () => void; etiqueta: string;
}) {
  const archivo = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tipo = tipoComprobante(url, guardado);

  const abrir = async () => {
    // Open the tab first: a browser blocks a window opened after waiting for the network.
    const ventana = window.open('', '_blank');
    if (ventana) ventana.opener = null;
    setOcupado(true); setError(null);
    try {
      const { url: enlace } = await panel<{ url: string }>(ruta);
      if (ventana) ventana.location.href = enlace; else window.location.assign(enlace);
    } catch (e) { ventana?.close(); setError(mensaje(e)); } finally { setOcupado(false); }
  };
  const subir = async (file: File | undefined) => {
    if (!file) return;
    setOcupado(true); setError(null);
    try {
      const datos = new FormData(); datos.append('archivo', file);
      await panel(ruta, { method: 'POST', body: datos });
      alCambiar();
    } catch (e) {
      const code = (e as { body?: { reason_code?: string } })?.body?.reason_code ?? '';
      setError(ERRORES[code] ?? mensaje(e));
    } finally { setOcupado(false); if (archivo.current) archivo.current.value = ''; }
  };

  return <span className="mt-1 flex flex-wrap items-center gap-2 text-xs">
    {tipo === 'enlace' && <a className="inline-flex min-h-9 items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-800 sm:min-h-7 sm:px-2.5 dark:text-emerald-300"
      href={url!} target="_blank" rel="noopener noreferrer"><FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />Ver comprobante</a>}
    {tipo === 'archivo' && <button type="button" onClick={() => void abrir()} disabled={ocupado}
      className="inline-flex min-h-9 items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-800 sm:min-h-7 sm:px-2.5 dark:text-emerald-300">
      {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />}
      Ver comprobante</button>}
    {tipo === 'ninguno' && puedeAdjuntar && <>
      <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden"
        aria-label={`Comprobante de ${etiqueta}`} onChange={(event) => void subir(event.target.files?.[0])} />
      <button type="button" onClick={() => archivo.current?.click()} disabled={ocupado}
        className="inline-flex min-h-9 items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 font-semibold text-amber-800 sm:min-h-7 sm:px-2.5 dark:text-amber-300">
        {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />}
        Adjuntar comprobante</button></>}
    {tipo === 'ninguno' && !puedeAdjuntar && <span className="text-muted-foreground">Sin comprobante</span>}
    {error && <span role="alert" className="w-full text-destructive">{error}</span>}
  </span>;
}
