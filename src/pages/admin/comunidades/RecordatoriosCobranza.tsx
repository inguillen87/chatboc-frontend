import { useState } from 'react';
import { panel, mensaje } from './comunidadesApi';
import { dinero } from './ComunidadExpensas';

interface Recordatorio {
  unidad_id: number; unidad: string; titular: string | null; telefono: string | null;
  saldo: string; vencido: string; estado: 'vencido' | 'por_vencer'; mensaje: string;
}

/** A WhatsApp link that opens the administrator's own chat with the reminder already written. */
export const enlaceWhatsapp = (telefono: string, texto: string) =>
  `https://wa.me/${telefono.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;

/** Who owes, each with a message ready to send. Loaded only when opened, so the tab stays short. */
export default function RecordatoriosCobranza({ comunidadId, moneda }: { comunidadId: number; moneda: string }) {
  const [lista, setLista] = useState<Recordatorio[] | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<number | null>(null);

  const cargar = async () => {
    if (lista) return;
    try { setLista((await panel<{ recordatorios: Recordatorio[] }>(`/api/v1/comunidades/${comunidadId}/expensas/recordatorios`)).recordatorios); }
    catch (error) { setEstado(mensaje(error)); }
  };
  const copiar = async (item: Recordatorio) => {
    try { await navigator.clipboard.writeText(item.mensaje); setCopiado(item.unidad_id); } catch { setEstado('No se pudo copiar. Seleccioná el texto y copialo a mano.'); }
  };

  return <details className="mt-5 rounded-lg border border-border" onToggle={(event) => { if ((event.target as HTMLDetailsElement).open) void cargar(); }}>
    <summary className="cursor-pointer select-none p-4 font-semibold">Recordar a quienes deben</summary>
    <div className="border-t border-border p-4 text-sm">
      {estado && <p role="status" className="mb-3 text-muted-foreground">{estado}</p>}
      {lista === null ? (!estado && <p className="text-muted-foreground">Cargando…</p>)
        : !lista.length ? <p className="text-muted-foreground">Nadie debe: todas las unidades están al día.</p>
        : <>
          <p className="mb-3 text-muted-foreground">Cada mensaje está listo. «Abrir en WhatsApp» lo deja escrito en tu WhatsApp para que lo envíes vos.</p>
          <ul className="divide-y divide-border">{lista.map((item) => <li key={item.unidad_id} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium">Unidad {item.unidad}{item.titular ? ` · ${item.titular}` : ''}</span>
              <span className={item.estado === 'vencido' ? 'font-semibold text-destructive tabular-nums' : 'tabular-nums'}>
                {dinero(item.estado === 'vencido' ? item.vencido : item.saldo, moneda)} {item.estado === 'vencido' ? 'vencido' : 'por vencer'}</span>
            </div>
            <p className="mt-1 text-muted-foreground">{item.mensaje}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <button type="button" className="inline-flex min-h-9 items-center underline sm:min-h-7" onClick={() => void copiar(item)}
                aria-label={`Copiar el mensaje para la unidad ${item.unidad}`}>{copiado === item.unidad_id ? 'Copiado' : 'Copiar mensaje'}</button>
              {item.telefono
                ? <a className="inline-flex min-h-9 items-center underline sm:min-h-7" href={enlaceWhatsapp(item.telefono, item.mensaje)} target="_blank" rel="noopener noreferrer"
                    aria-label={`Abrir en WhatsApp el mensaje para la unidad ${item.unidad}`}>Abrir en WhatsApp</a>
                : <span className="text-muted-foreground">Sin teléfono cargado</span>}
            </div>
          </li>)}</ul>
        </>}
    </div>
  </details>;
}
