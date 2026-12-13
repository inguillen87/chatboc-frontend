import React, { useEffect, useState } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { mensaje, panel } from './comunidadesApi';

interface Mensaje { tipo: string; texto: string; botones: { id: string; titulo: string }[] }

/** The conversation a unit would get, drawn as the chat it will arrive in. Nothing is sent from here. */
export default function VistaVecino({ comunidadId, unidad, onCerrar }: {
  comunidadId: number; unidad: { id: number; codigo: string } | null; onCerrar: () => void;
}) {
  const [mensajes, setMensajes] = useState<Mensaje[] | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(() => {
    if (!unidad) return;
    setMensajes(null); setFallo(null);
    panel<{ vista: { mensajes: Mensaje[] } }>(`/api/v1/comunidades/${comunidadId}/unidades/${unidad.id}/vecino`)
      .then((data) => setMensajes(data.vista.mensajes)).catch((error) => setFallo(mensaje(error)));
  }, [comunidadId, unidad]);

  return <Sheet open={unidad !== null} onOpenChange={(open) => { if (!open) onCerrar(); }}>
    <SheetContent className="flex w-full flex-col sm:max-w-md">
      <SheetHeader>
        <SheetTitle>Unidad {unidad?.codigo}: lo que recibe el vecino</SheetTitle>
        <SheetDescription>Así responde el asistente cuando esta unidad escribe. Es una vista previa: desde acá no se envía nada.</SheetDescription>
      </SheetHeader>
      <div className="mt-4 flex-1 space-y-3 overflow-y-auto rounded-xl bg-muted/40 p-4" role="log" aria-label="Conversación de ejemplo">
        {fallo && <p role="alert" className="text-sm">{fallo}</p>}
        {!fallo && mensajes === null && <p className="text-sm text-muted-foreground">Preparando la conversación…</p>}
        {mensajes?.map((item, index) => <div key={`${item.tipo}-${index}`} className="max-w-[92%]">
          <p className="whitespace-pre-line rounded-2xl rounded-tl-sm border border-border bg-card px-4 py-3 text-sm shadow-sm">{item.texto}</p>
          {item.botones.length > 0 && <ul className="mt-1 grid gap-1" aria-label="Respuestas rápidas">
            {item.botones.map((boton) => <li key={boton.id} className="rounded-xl border border-border bg-card px-4 py-2 text-center text-sm font-medium text-primary">{boton.titulo}</li>)}
          </ul>}
        </div>)}
      </div>
    </SheetContent>
  </Sheet>;
}
