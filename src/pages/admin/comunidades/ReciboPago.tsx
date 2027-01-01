import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { dinero } from './ComunidadExpensas';
import { mensaje, panel } from './comunidadesApi';

export interface Recibo {
  numero: string; administracion: string; comunidad: string; domicilio: string | null; unidad: string; titulares: string[];
  importe: string; importe_letras: string; moneda: string; fecha: string; medio: string; referencia: string | null;
  estado: string; saldo_despues: string;
}

const MEDIOS: Record<string, string> = {
  transferencia: 'transferencia', efectivo: 'efectivo', debito: 'débito', tarjeta: 'tarjeta', cheque: 'cheque', otro: 'otro medio',
};
const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });

/** What the balance after the payment means, in words the neighbour understands. */
export const saldoTexto = (saldo: string, moneda: string) => {
  const valor = Number(saldo);
  if (Math.abs(valor) < 0.005) return 'La unidad queda al día.';
  return valor > 0 ? `Saldo pendiente de la unidad: ${dinero(saldo, moneda)}.` : `Saldo a favor de la unidad: ${dinero(String(-valor), moneda)}.`;
};

/** A payment receipt laid out to print or save as PDF. Only the receipt prints. */
export default function ReciboPago({ comunidadId, pagoId, onCerrar }: { comunidadId: number; pagoId: number | null; onCerrar: () => void }) {
  const [recibo, setRecibo] = useState<Recibo | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(() => {
    if (pagoId === null) return;
    setRecibo(null); setFallo(null);
    panel<{ recibo: Recibo }>(`/api/v1/comunidades/${comunidadId}/expensas/pagos/${pagoId}/recibo`)
      .then((data) => setRecibo(data.recibo)).catch((error) => setFallo(mensaje(error)));
  }, [comunidadId, pagoId]);
  const anulado = recibo?.estado === 'anulado';

  return <Dialog open={pagoId !== null} onOpenChange={(open) => { if (!open) onCerrar(); }}>
    <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto print:max-h-none print:overflow-visible">
      <style>{`@media print { body * { visibility: hidden !important; } #recibo-imprimible, #recibo-imprimible * { visibility: visible !important; }
        #recibo-imprimible { position: absolute; inset: 0; padding: 32px; background: #fff; color: #111; } .no-imprimir { display: none !important; } }`}</style>
      <DialogTitle className="sr-only">Recibo de pago</DialogTitle>
      <DialogDescription className="sr-only">Recibo de un pago de expensas, listo para imprimir.</DialogDescription>
      {fallo && <p role="alert" className="text-sm">{fallo}</p>}
      {!recibo && !fallo && <p className="text-sm text-muted-foreground">Preparando el recibo…</p>}
      {recibo && <div id="recibo-imprimible" className="relative">
        {anulado && <p aria-label="Recibo anulado" className="pointer-events-none absolute inset-x-0 top-24 -rotate-12 text-center text-5xl font-black tracking-widest text-red-600/25 dark:text-red-300">ANULADO</p>}
        <div className="flex items-start justify-between gap-4 border-b-2 border-foreground pb-3 pr-8 print:border-neutral-900 print:pr-0">
          <div><p className="text-lg font-bold">{recibo.administracion}</p>
            <p className="text-sm text-muted-foreground print:text-neutral-600">{recibo.comunidad}{recibo.domicilio ? ` · ${recibo.domicilio}` : ''}</p></div>
          <div className="shrink-0 text-right"><p className="text-xs uppercase text-muted-foreground print:text-neutral-600">Recibo</p>
            <p className="whitespace-nowrap font-mono text-sm font-semibold">{recibo.numero}</p></div>
        </div>
        <p className="mt-5 text-sm leading-7">
          Recibimos de <span className="font-semibold">{recibo.titulares.length ? recibo.titulares.join(' y ') : `la unidad ${recibo.unidad}`}</span>
          {recibo.titulares.length ? <>, unidad <span className="font-semibold">{recibo.unidad}</span>,</> : ''} la suma de{' '}
          <span className="font-semibold">{recibo.importe_letras.charAt(0).toLowerCase() + recibo.importe_letras.slice(1)}</span>{' '}
          en concepto de expensas, abonada por {MEDIOS[recibo.medio] ?? recibo.medio} el {fechaLarga(recibo.fecha)}
          {recibo.referencia ? ` (referencia ${recibo.referencia})` : ''}.
        </p>
        <div className="mt-5 flex items-center justify-between rounded-lg bg-emerald-500/10 px-4 py-3 print:border print:border-neutral-300 print:bg-transparent">
          <span className="text-sm font-medium">Importe</span>
          <span className="text-2xl font-bold tabular-nums">{dinero(recibo.importe, recibo.moneda)}</span>
        </div>
        <p className="mt-3 text-sm text-muted-foreground print:text-neutral-700">{saldoTexto(recibo.saldo_despues, recibo.moneda)}</p>
        <div className="mt-12 grid grid-cols-2 gap-8 text-xs text-muted-foreground print:text-neutral-600">
          <p className="border-t border-border pt-1 print:border-neutral-400">Firma y aclaración</p>
          <p className="border-t border-border pt-1 text-right print:border-neutral-400">Emitido el {new Date().toLocaleDateString('es-AR')}</p>
        </div>
      </div>}
      {recibo && <Button className="no-imprimir mt-2 w-full sm:w-auto" onClick={() => window.print()}>
        <Printer className="mr-2 h-4 w-4" aria-hidden="true" />Imprimir o guardar como PDF</Button>}
    </DialogContent>
  </Dialog>;
}
