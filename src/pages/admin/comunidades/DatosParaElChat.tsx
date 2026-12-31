import { useEffect, useId, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensaje, panel } from './comunidadesApi';
import Campo from './Campo';

interface Datos { pago: { alias?: string; cbu?: string; titular?: string; banco?: string; otros?: string }; telefonos: { nombre: string; telefono: string }[] }

/** What the chat answers when a neighbour asks how to pay or for a useful phone number. */
export default function DatosParaElChat({ comunidadId }: { comunidadId: number }) {
  const id = useId();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Open at first only when nothing is loaded yet; after that the person decides.
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    setDatos(null);
    panel<{ datos: Datos }>(`/api/v1/comunidades/${comunidadId}/datos`).then((r) => {
      setDatos(r.datos); setAbierto(!r.datos.pago.alias && !r.datos.pago.cbu);
    }).catch((error) => setEstado(mensaje(error)));
  }, [comunidadId]);
  if (!datos) return null;
  const pago = (clave: keyof Datos['pago'], valor: string) => setDatos({ ...datos, pago: { ...datos.pago, [clave]: valor } });
  const guardar = async () => {
    setOcupado(true); setEstado(null);
    try {
      const pagoLimpio = Object.fromEntries(Object.entries(datos.pago).filter(([, v]) => v && String(v).trim()));
      const r = await panel<{ datos: Datos }>(`/api/v1/comunidades/${comunidadId}/datos`, { method: 'POST',
        body: { pago: pagoLimpio, telefonos: datos.telefonos.filter((t) => t.nombre.trim() && t.telefono.trim()) } });
      setDatos(r.datos); setEstado('Guardado. El chat ya responde con estos datos.');
    } catch (error) {
      const code = (error as { body?: { reason_code?: string } })?.body?.reason_code;
      setEstado(code === 'datos_cbu_invalido' ? 'El CBU tiene que tener 22 números.' : code === 'datos_campo_invalido' ? 'Revisá los datos: nombres y teléfonos completos.' : mensaje(error));
    } finally { setOcupado(false); }
  };

  return <details className="mt-5 rounded-lg border border-border" open={abierto}
    onToggle={(event) => setAbierto((event.target as HTMLDetailsElement).open)}>
    <summary className="cursor-pointer select-none p-4 font-semibold">Datos para el chat: cómo pagar y teléfonos útiles</summary>
    <div className="border-t border-border p-4 text-sm">
      <p className="mb-3 text-muted-foreground">Cuando un vecino pregunta «¿cómo pago?» o «¿el teléfono del encargado?», el chat responde con esto.</p>
      {estado && <p role="status" className="mb-3">{estado}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {([['alias', 'Alias', 'MIRADOR.EXPENSAS'], ['cbu', 'CBU', '22 números'], ['titular', 'Titular de la cuenta', 'Consorcio …'], ['banco', 'Banco', '']] as const).map(([clave, label, ph]) =>
          <div key={clave}><Label htmlFor={`${id}-${clave}`}>{label}</Label>
            <Input id={`${id}-${clave}`} placeholder={ph} inputMode={clave === 'cbu' ? 'numeric' : undefined} value={datos.pago[clave] ?? ''} onChange={(e) => pago(clave, e.target.value)} /></div>)}
        <div className="sm:col-span-2"><Label htmlFor={`${id}-otros`}>Otras formas de pago (opcional)</Label>
          <Input id={`${id}-otros`} maxLength={300} placeholder="Por ejemplo: también en la administración de lunes a viernes de 9 a 13" value={datos.pago.otros ?? ''} onChange={(e) => pago('otros', e.target.value)} /></div>
      </div>
      <p className="mt-5 font-semibold">Teléfonos útiles</p>
      <ul className="mt-2 space-y-4 sm:space-y-2">{datos.telefonos.map((t, i) => <li key={i} className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Campo etiqueta="Nombre" detalle={`del teléfono ${i + 1}`} className="col-span-2 min-w-0 sm:col-span-1"><Input placeholder="Ej.: Encargado" value={t.nombre}
          onChange={(e) => setDatos({ ...datos, telefonos: datos.telefonos.map((x, j) => j === i ? { ...x, nombre: e.target.value } : x) })} /></Campo>
        <Campo etiqueta="Número" detalle={`del teléfono ${i + 1}`} className="min-w-0"><Input placeholder="Ej.: 11 5555-0000" inputMode="tel" value={t.telefono}
          onChange={(e) => setDatos({ ...datos, telefonos: datos.telefonos.map((x, j) => j === i ? { ...x, telefono: e.target.value } : x) })} /></Campo>
        <Button type="button" size="icon" variant="ghost" aria-label={`Quitar el teléfono ${i + 1}`}
          onClick={() => setDatos({ ...datos, telefonos: datos.telefonos.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
      </li>)}</ul>
      {datos.telefonos.length < 8 && <Button type="button" size="sm" variant="outline" className="mt-2"
        onClick={() => setDatos({ ...datos, telefonos: [...datos.telefonos, { nombre: '', telefono: '' }] })}><Plus className="mr-1 h-4 w-4" aria-hidden="true" />Agregar teléfono</Button>}
      <p className="mt-2 text-xs text-muted-foreground">En Argentina el chat suma siempre Emergencias 911, Bomberos 100 y Emergencias médicas 107.</p>
      <Button type="button" className="mt-4" disabled={ocupado} onClick={() => void guardar()}>Guardar datos</Button>
    </div>
  </details>;
}
