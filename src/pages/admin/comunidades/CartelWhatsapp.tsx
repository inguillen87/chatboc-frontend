import { useEffect, useState } from 'react';
import { Copy, Printer, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** The link a neighbour opens to write to their community's own WhatsApp number. */
export const enlaceWhatsapp = (telefono: string) => `https://wa.me/${telefono.replace(/\D/g, '')}?text=${encodeURIComponent('Hola')}`;

/** A QR as an SVG path: one square per dark module, crisp at any print size. */
function Qr({ texto, lado = 260 }: { texto: string; lado?: number }) {
  const [trazo, setTrazo] = useState<{ d: string; n: number } | null>(null);
  useEffect(() => {
    let vivo = true;
    void import('@/vendor/qrcode-generator').then(({ default: qrcode }) => {
      const qr = qrcode(0, 'M'); qr.addData(texto); qr.make();
      const n = qr.getModuleCount();
      let d = '';
      for (let fila = 0; fila < n; fila += 1) for (let col = 0; col < n; col += 1) if (qr.isDark(fila, col)) d += `M${col} ${fila}h1v1h-1z`;
      if (vivo) setTrazo({ d, n });
    });
    return () => { vivo = false; };
  }, [texto]);
  if (!trazo) return <div style={{ width: lado, height: lado }} className="rounded-xl bg-white" aria-hidden="true" />;
  return <svg role="img" aria-label="Código QR para escribir por WhatsApp" width={lado} height={lado} viewBox={`-2 -2 ${trazo.n + 4} ${trazo.n + 4}`}
    shapeRendering="crispEdges" className="rounded-xl bg-white"><path d={trazo.d} fill="#000" /></svg>;
}

/**
 * The poster for the lobby: the community's name, the QR that opens its own WhatsApp number and
 * the three steps. Neighbours scan it, say their unit and stay registered on that number.
 */
export default function CartelWhatsapp({ comunidad, telefono, administracion, alCerrar }: { comunidad: string; telefono: string; administracion?: string; alCerrar: () => void }) {
  const enlace = enlaceWhatsapp(telefono);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    const tecla = (event: KeyboardEvent) => { if (event.key === 'Escape') alCerrar(); };
    document.documentElement.classList.add('imprime-cartel');
    window.addEventListener('keydown', tecla);
    return () => { document.documentElement.classList.remove('imprime-cartel'); window.removeEventListener('keydown', tecla); };
  }, [alCerrar]);
  const copiar = async () => { try { await navigator.clipboard.writeText(enlace); setCopiado(true); } catch { setCopiado(false); } };

  return <div role="dialog" aria-modal="true" aria-labelledby="cartel-titulo" className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:items-center">
    <div className="w-full max-w-xl rounded-3xl bg-card p-4 shadow-2xl sm:p-6">
      <div className="cartel-no-imprime mb-4 flex items-center justify-between gap-3">
        <h2 id="cartel-titulo" className="text-lg font-semibold">Cartel para los vecinos</h2>
        <button type="button" onClick={alCerrar} aria-label="Cerrar" className="rounded-full p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="h-5 w-5" aria-hidden="true" /></button>
      </div>
      <div className="cartel-whatsapp overflow-hidden rounded-2xl border border-border bg-white text-slate-900">
        <div className="bg-gradient-to-br from-emerald-600 to-teal-600 px-6 py-6 text-center text-white">
          <p className="text-sm font-semibold uppercase tracking-wide opacity-90">{administracion ?? 'Tu administración'}</p>
          <p className="mt-1 text-3xl font-extrabold leading-tight">{comunidad}</p>
          <p className="mt-2 text-lg font-medium">Ahora por WhatsApp</p>
        </div>
        <div className="flex flex-col items-center gap-4 px-6 py-6">
          <Qr texto={enlace} />
          <p className="text-2xl font-bold tabular-nums">{telefono}</p>
          <ol className="grid w-full gap-2 text-left text-base">
            {['Escaneá el código con la cámara.', 'Decí en qué unidad vivís.', 'Listo: expensas, reclamos, reservas y visitas, desde tu WhatsApp.'].map((paso, i) =>
              <li key={paso} className="flex items-start gap-3"><span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">{i + 1}</span><span>{paso}</span></li>)}
          </ol>
        </div>
      </div>
      <div className="cartel-no-imprime mt-4 flex flex-wrap gap-2">
        <Button onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" aria-hidden="true" />Imprimir el cartel</Button>
        <Button variant="outline" onClick={() => void copiar()}><Copy className="mr-2 h-4 w-4" aria-hidden="true" />{copiado ? 'Enlace copiado' : 'Copiar el enlace'}</Button>
      </div>
      <p className="cartel-no-imprime mt-2 break-all text-xs text-muted-foreground" role="status">{enlace}</p>
    </div>
  </div>;
}
