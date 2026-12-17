import { useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, Link2, Phone, QrCode, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import CartelWhatsapp from './CartelWhatsapp';
import { mensaje, panel } from './comunidadesApi';

interface Numero { id: number; telefono: string | null; nombre: string | null; estado: string; calidad: string | null; conectado: boolean;
  comunidad_id: number | null; comunidad: string | null; tipo: string | null; vecinos: number | null }
interface SinNumero { id: number; nombre: string; tipo: string; vecinos: number }
interface Vista { numeros: Numero[]; sin_numero: SinNumero[]; resumen: { numeros: number; con_comunidad: number; comunidades: number; sin_numero: number } }

const TODA = 'toda';

/**
 * One WhatsApp number per community. An administration with hundreds of buildings sees here which
 * line belongs to which building, and ties each number to its community with one choice.
 */
export default function NumerosWhatsapp() {
  const [vista, setVista] = useState<Vista | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [cartel, setCartel] = useState<Numero | null>(null);
  const cargar = useCallback(() => panel<Vista>('/api/v1/comunidades/whatsapp/numeros').then(setVista).catch((error) => setEstado(mensaje(error))), []);
  useEffect(() => { void cargar(); }, [cargar]);

  const asignar = async (numero: Numero, valor: string) => {
    setOcupado(numero.id); setEstado(null);
    try {
      await panel(`/api/v1/comunidades/whatsapp/numeros/${numero.id}`, { method: 'POST', body: { comunidad_id: valor === TODA ? null : Number(valor) } });
      await cargar();
      const destino = valor === TODA ? 'toda la administración' : (vista?.sin_numero.find((c) => String(c.id) === valor)?.nombre ?? 'la comunidad elegida');
      setEstado(`Listo: ${numero.telefono ?? 'el número'} ahora responde por ${destino}.`);
    } catch (error) { setEstado(mensaje(error)); } finally { setOcupado(null); }
  };

  if (!vista) return <p className="text-sm text-muted-foreground">{estado ?? 'Cargando números…'}</p>;
  const { resumen } = vista;
  const tiles = [
    { icono: Phone, valor: resumen.numeros, texto: resumen.numeros === 1 ? 'número conectado' : 'números conectados', color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
    { icono: Link2, valor: resumen.con_comunidad, texto: 'con su comunidad', color: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
    { icono: Building2, valor: resumen.sin_numero, texto: resumen.sin_numero === 1 ? 'comunidad sin número propio' : 'comunidades sin número propio', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  ];

  return <div className="space-y-5">
    <ul className="grid gap-3 sm:grid-cols-3">
      {tiles.map(({ icono: Icono, valor, texto, color }) => <li key={texto} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
        <span className={`rounded-xl p-2.5 ${color}`}><Icono className="h-6 w-6" aria-hidden="true" /></span>
        <p><span className="block text-3xl font-bold leading-none">{valor}</span><span className="text-sm text-muted-foreground">{texto}</span></p>
      </li>)}
    </ul>
    {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">{estado}</p>}

    {vista.numeros.length === 0
      ? <div className="rounded-2xl border border-dashed border-border bg-card p-6">
          <h2 className="text-lg font-semibold">Todavía no hay números conectados</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Cada edificio, barrio o club puede tener su propio número de WhatsApp. Los vecinos escriben a ese número,
            se registran ahí y la administración ve cada conversación identificada con su comunidad.</p>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {[['Conectá un número', 'Desde Canales, con la cuenta de Meta de la administración.'], ['Elegí su comunidad', 'Acá mismo, un número para cada una.'], ['Compartilo con los vecinos', 'Al escribir, quedan asociados a su unidad.']].map(([titulo, texto], i) =>
              <li key={titulo} className="rounded-xl border border-border bg-background p-4">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">{i + 1}</span>
                <p className="mt-2 font-semibold">{titulo}</p><p className="text-sm text-muted-foreground">{texto}</p>
              </li>)}
          </ol>
        </div>
      : <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {vista.numeros.map((numero) => <li key={numero.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold tabular-nums">{numero.telefono ?? 'Número sin cargar'}</p>
                {numero.nombre && <p className="text-sm text-muted-foreground">{numero.nombre}</p>}
              </div>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${numero.conectado ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                {numero.conectado && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}{numero.conectado ? 'Conectado' : 'Falta conectar'}</span>
            </div>
            <label className="grid gap-1 text-sm font-medium">
              Responde por
              <select className="h-11 rounded-lg border border-border bg-background px-3 text-base" disabled={ocupado === numero.id}
                value={numero.comunidad_id === null ? TODA : String(numero.comunidad_id)} onChange={(event) => void asignar(numero, event.target.value)}>
                <option value={TODA}>Toda la administración</option>
                {numero.comunidad_id !== null && <option value={String(numero.comunidad_id)}>{numero.comunidad}</option>}
                {vista.sin_numero.map((c) => <option key={c.id} value={String(c.id)}>{c.nombre}</option>)}
              </select>
            </label>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" aria-hidden="true" />
              {numero.comunidad_id === null ? 'Atiende a los vecinos de todas las comunidades.'
                : `${numero.vecinos ?? 0} ${numero.vecinos === 1 ? 'vecino puede' : 'vecinos pueden'} escribirle con su número ya registrado.`}
            </p>
            {numero.comunidad_id !== null && numero.telefono && <Button variant="secondary" className="self-start" onClick={() => setCartel(numero)}>
              <QrCode className="mr-2 h-4 w-4" aria-hidden="true" />Cartel con QR para los vecinos</Button>}
          </li>)}
        </ul>}

    {cartel && cartel.telefono && cartel.comunidad && <CartelWhatsapp comunidad={cartel.comunidad} telefono={cartel.telefono} alCerrar={() => setCartel(null)} />}
    {vista.sin_numero.length > 0 && <div className="rounded-2xl border border-border bg-card p-5">
      <h2 className="font-semibold">Comunidades sin número propio</h2>
      <p className="mt-1 text-sm text-muted-foreground">Las atiende el número de toda la administración, si hay uno. Con número propio, el vecino no tiene que decir de qué comunidad es.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {vista.sin_numero.map((c) => <li key={c.id} className="rounded-full border border-border bg-background px-3 py-1 text-sm">{c.nombre}
          <span className="text-muted-foreground"> · {c.vecinos} {c.vecinos === 1 ? 'vecino' : 'vecinos'}</span></li>)}
      </ul>
    </div>}
  </div>;
}
