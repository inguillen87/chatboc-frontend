import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useVocabulario } from './vocabulario';
import { ImagePlus, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { mensaje, panel } from './comunidadesApi';

interface Boton { id: string; titulo: string }
interface Burbuja { de: 'vecino' | 'asistente'; texto: string; botones?: Boton[] }
interface Respuesta { mensajes: { texto: string; botones: Boton[] }[]; estado: Record<string, unknown>; derivar: boolean }

/**
 * The neighbour's conversation, tried from the panel: the same engine that answers on
 * WhatsApp, in simulation. Nothing is written or sent from here.
 */
export default function VistaVecino({ comunidadId, unidad, onCerrar }: {
  comunidadId: number; unidad: { id: number; codigo: string } | null; onCerrar: () => void;
}) {
  const voc = useVocabulario();
  const [burbujas, setBurbujas] = useState<Burbuja[]>([]);
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const estado = useRef<Record<string, unknown>>({});
  const final = useRef<HTMLDivElement>(null);

  const enviar = useCallback(async (entrada: string, visible?: string, foto = false) => {
    if (!unidad) return;
    setOcupado(true);
    if (visible) setBurbujas((previas) => [...previas, { de: 'vecino', texto: visible }]);
    try {
      const data = await panel<{ respuesta: Respuesta }>(`/api/v1/comunidades/${comunidadId}/unidades/${unidad.id}/conversacion`,
        { method: 'POST', body: { entrada, estado: estado.current, ...(foto ? { foto: true } : {}) } });
      estado.current = data.respuesta.estado;
      const nuevas: Burbuja[] = data.respuesta.mensajes.map((item) => ({ de: 'asistente', texto: item.texto, botones: item.botones }));
      if (data.respuesta.derivar) nuevas.push({ de: 'asistente', texto: 'En este punto la conversación pasa a la bandeja de la administración.' });
      setBurbujas((previas) => [...previas, ...nuevas]);
    } catch (error) { setBurbujas((previas) => [...previas, { de: 'asistente', texto: mensaje(error) }]); }
    finally { setOcupado(false); }
  }, [comunidadId, unidad]);

  useEffect(() => { if (unidad) { estado.current = {}; setBurbujas([]); setTexto(''); void enviar('hola', 'Hola'); } }, [unidad, enviar]);
  useEffect(() => { final.current?.scrollIntoView({ block: 'end' }); }, [burbujas]);

  const ultima = burbujas.length - 1;
  return <Sheet open={unidad !== null} onOpenChange={(open) => { if (!open) onCerrar(); }}>
    <SheetContent className="flex w-full flex-col sm:max-w-md">
      <SheetHeader>
        <SheetTitle>{voc.Unidad} {unidad?.codigo}: probá la conversación</SheetTitle>
        <SheetDescription>Escribí o tocá las opciones como lo haría el vecino. Es una simulación: no se registra ni se envía nada.</SheetDescription>
      </SheetHeader>
      <div className="mt-4 flex-1 space-y-3 overflow-y-auto rounded-xl bg-muted/40 p-4" role="log" aria-live="polite" aria-label="Conversación de prueba">
        {burbujas.map((item, index) => <div key={index} className={item.de === 'vecino' ? 'ml-auto max-w-[85%]' : 'max-w-[92%]'}>
          <p className={`whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm shadow-sm ${item.de === 'vecino'
            ? 'rounded-tr-sm bg-primary text-primary-foreground' : 'rounded-tl-sm border border-border bg-card'}`}>
            <span className="sr-only">{item.de === 'vecino' ? 'Vecino: ' : 'Asistente: '}</span>{item.texto}</p>
          {item.botones && item.botones.length > 0 && <div className="mt-1 grid gap-1">{item.botones.map((boton) =>
            <button key={boton.id} type="button" disabled={ocupado || index !== ultima} onClick={() => void enviar(boton.id, boton.titulo)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-center text-sm font-medium text-primary enabled:hover:border-primary disabled:opacity-60">
              {boton.titulo}</button>)}</div>}
        </div>)}
        {ocupado && <p className="text-xs text-muted-foreground">Escribiendo…</p>}
        <div ref={final} />
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); const valor = texto.trim(); if (valor) { setTexto(''); void enviar(valor, valor); } }}>
        <Button type="button" size="icon" variant="secondary" disabled={ocupado} aria-label="Simular que el vecino manda una foto"
          onClick={() => void enviar('', '📷 Foto', true)}><ImagePlus className="h-4 w-4" aria-hidden="true" /></Button>
        <Input aria-label="Mensaje del vecino" value={texto} maxLength={500} placeholder="¿Cuánto debo?" onChange={(event) => setTexto(event.target.value)} />
        <Button type="submit" size="icon" disabled={ocupado || !texto.trim()} aria-label="Enviar"><Send className="h-4 w-4" aria-hidden="true" /></Button>
      </form>
    </SheetContent>
  </Sheet>;
}
