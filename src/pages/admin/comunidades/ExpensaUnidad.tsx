import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { mensaje, panel } from './comunidadesApi';
import { dinero, explicar, periodoTexto, type Comparacion } from './ComunidadExpensas';

interface Expensa {
  administracion: string | null; comunidad: string; direccion: string | null; moneda: string; periodo: string; vencimiento: string | null;
  unidad: string; titular: string | null; coeficiente: string; total_comunidad: string; comparacion: Comparacion | null;
  gastos: { id: number; concepto: string; rubro_texto: string; proveedor: string | null; importe: string }[];
  expensa_del_mes: string; interes: string; multas?: string; multas_detalle?: { fecha: string; motivo: string; importe: string }[];
  saldo_anterior: string; total_a_pagar: string; saldo: string;
}
const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * One unit's statement for an issued period, laid out to be read on screen and printed
 * or saved as PDF from the browser. Only this sheet prints: the panel around it is hidden.
 */
export default function ExpensaUnidad({ comunidadId, objetivo, onCerrar }: {
  comunidadId: number; objetivo: { liquidacionId: number; unidadId: number } | null; onCerrar: () => void;
}) {
  const [expensa, setExpensa] = useState<Expensa | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(() => {
    if (!objetivo) return;
    setExpensa(null); setFallo(null);
    panel<{ expensa: Expensa }>(`/api/v1/comunidades/${comunidadId}/expensas/liquidaciones/${objetivo.liquidacionId}/unidades/${objetivo.unidadId}`)
      .then((data) => setExpensa(data.expensa)).catch((error) => setFallo(mensaje(error)));
  }, [comunidadId, objetivo]);
  const m = expensa?.moneda ?? 'ARS';
  const saldoAnterior = Number(expensa?.saldo_anterior ?? 0);

  return <Dialog open={objetivo !== null} onOpenChange={(open) => { if (!open) onCerrar(); }}>
    <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto print:max-h-none print:overflow-visible">
      <style>{`@media print { body * { visibility: hidden !important; } #expensa-imprimible, #expensa-imprimible * { visibility: visible !important; }
        #expensa-imprimible { position: absolute; inset: 0; padding: 24px; background: #fff; color: #111; } .no-imprimir { display: none !important; } }`}</style>
      <div id="expensa-imprimible">
        <DialogTitle className="text-xl">{expensa ? `Expensas de ${periodoTexto(expensa.periodo).toLowerCase()}` : 'Expensa'}</DialogTitle>
        <DialogDescription className="sr-only">Detalle de la expensa de una unidad, listo para imprimir.</DialogDescription>
        {fallo && <p role="alert" className="mt-3 text-sm">{fallo}</p>}
        {!fallo && !expensa && <p className="mt-3 text-sm text-muted-foreground">Preparando la expensa…</p>}
        {expensa && <>
          <p className="mt-1 text-sm text-muted-foreground print:text-neutral-600">
            {expensa.comunidad}{expensa.direccion ? ` · ${expensa.direccion}` : ''}{expensa.administracion ? ` · ${expensa.administracion}` : ''}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-border p-4 text-sm print:border-neutral-300">
            <div><p className="text-muted-foreground print:text-neutral-600">Unidad</p><p className="font-semibold">{expensa.unidad}{expensa.titular ? ` · ${expensa.titular}` : ''}</p></div>
            <div><p className="text-muted-foreground print:text-neutral-600">Coeficiente</p><p className="font-semibold tabular-nums">{Number(expensa.coeficiente).toLocaleString('es-AR', { maximumFractionDigits: 6 })} %</p></div>
          </div>

          <div className="mt-4 rounded-lg border border-border p-4 print:border-neutral-300">
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between gap-3"><dt>Expensa del mes</dt><dd className="tabular-nums">{dinero(expensa.expensa_del_mes, m)}</dd></div>
              {(expensa.multas_detalle ?? []).map((multa, index) => (
                <div key={`${multa.fecha}-${index}`} className="flex justify-between gap-3"><dt>Multa: {multa.motivo}</dt><dd className="tabular-nums">{dinero(multa.importe, m)}</dd></div>
              ))}
              {Number(expensa.interes) > 0 && <div className="flex justify-between gap-3"><dt>Interés por pago fuera de término</dt><dd className="tabular-nums">{dinero(expensa.interes, m)}</dd></div>}
              {saldoAnterior !== 0 && <div className="flex justify-between gap-3"><dt>{saldoAnterior > 0 ? 'Saldo pendiente de meses anteriores' : 'Pagos recibidos y saldo anterior'}</dt><dd className="tabular-nums">{dinero(expensa.saldo_anterior, m)}</dd></div>}
              <div className="flex justify-between gap-3 border-t border-border pt-2 text-base font-semibold print:border-neutral-300"><dt>Total a pagar</dt><dd className="tabular-nums">{dinero(expensa.total_a_pagar, m)}</dd></div>
            </dl>
            {expensa.vencimiento && <p className="mt-2 text-sm text-muted-foreground print:text-neutral-600">Vence el {fechaLarga(expensa.vencimiento)}.</p>}
            {Number(expensa.saldo) < 0 && <p className="mt-2 text-sm">Tenés {dinero(String(-Number(expensa.saldo)), m)} a favor para el próximo mes.</p>}
          </div>

          <h3 className="mt-5 font-semibold">En qué se gastó</h3>
          <p className="text-sm text-muted-foreground print:text-neutral-600">
            El edificio gastó {dinero(expensa.total_comunidad, m)} este mes.{expensa.comparacion ? ` ${explicar(expensa.comparacion, m)}` : ''}
          </p>
          <table className="mt-2 w-full text-sm">
            <thead className="text-left"><tr className="border-b border-border print:border-neutral-300">
              <th scope="col" className="py-2 font-semibold">Gasto</th><th scope="col" className="py-2 font-semibold">Rubro</th><th scope="col" className="py-2 text-right font-semibold">Importe</th></tr></thead>
            <tbody>{expensa.gastos.map((gasto) => <tr key={gasto.id} className="border-b border-border/60 print:border-neutral-200">
              <td className="py-1.5">{gasto.concepto}{gasto.proveedor ? ` (${gasto.proveedor})` : ''}</td><td className="py-1.5">{gasto.rubro_texto}</td>
              <td className="py-1.5 text-right tabular-nums">{dinero(gasto.importe, m)}</td></tr>)}</tbody>
          </table>
          <p className="mt-4 text-xs text-muted-foreground print:text-neutral-600">
            Tu parte se calcula aplicando el coeficiente de la unidad al total de gastos. Este resumen es informativo.
          </p>
        </>}
      </div>
      {expensa && <Button className="no-imprimir mt-2 w-full sm:w-auto" onClick={() => window.print()}>
        <Printer className="mr-2 h-4 w-4" aria-hidden="true" />Imprimir o guardar como PDF</Button>}
    </DialogContent>
  </Dialog>;
}
