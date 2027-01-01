import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Hourglass, Send, Users, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { mensaje, panel } from './comunidadesApi';

interface Envio { id: number; plantilla: string; titulo: string; persona: string; comunidad: string; estado: string; motivo: string | null; creado: string | null; enviado: string | null }
interface Regla { evento: string; plantilla: string; titulo: string; a: 'unidad' | 'comunidad' }
interface Cola { resumen: { pendiente: number; enviado: number; fallido: number; vencido: number }; sin_numero: string[]; reglas: Regla[]; envios: Envio[] }

const CUANDO: Record<string, string> = {
  pago_registrado: 'Al registrar un pago',
  encomienda_recibida: 'Cuando la portería recibe un paquete',
  visita_ingreso: 'Cuando la entrada marca el ingreso de una visita',
  aviso_publicado: 'Al publicar un aviso de la administración',
};
const MOTIVO: Record<string, string> = {
  sin_numero: 'La comunidad todavía no tiene su número de WhatsApp.',
  sin_permiso_meta: 'Falta el permiso de Meta para enviar desde ese número.',
  plantilla_no_aprobada: 'Meta todavía no aprobó esta plantilla.',
  sin_telefono: 'La persona ya no tiene teléfono cargado.',
  sin_confirmar: 'Meta no confirmó la entrega. No se reintenta solo, para no enviarlo dos veces.',
  paso_un_dia: 'Pasó más de un día sin poder enviarlo.',
};
const ESTADO: Record<string, { texto: string; color: string }> = {
  pendiente: { texto: 'En espera', color: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' },
  enviado: { texto: 'Enviado', color: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' },
  fallido: { texto: 'No salió', color: 'bg-rose-500/15 text-rose-800 dark:text-rose-300' },
  vencido: { texto: 'Venció', color: 'bg-slate-500/15 text-slate-800 dark:text-slate-300' },
};
const hora = (iso: string | null) => iso ? new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
const motivo = (clave: string | null) => clave ? (MOTIVO[clave] ?? 'Meta rechazó el envío.') : null;

/**
 * Avisos automáticos: what the platform tells neighbours by itself when something happens, what
 * is waiting and why. Nothing leaves until the community has its own number and Meta approved
 * the template; until then the screen says exactly what is missing.
 */
export default function AvisosAutomaticos() {
  const [cola, setCola] = useState<Cola | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const cargar = useCallback(() => panel<Cola>('/api/v1/comunidades/whatsapp/envios').then(setCola).catch((error) => setEstado(mensaje(error))), []);
  useEffect(() => { void cargar(); }, [cargar]);

  const enviar = async () => {
    setEnviando(true); setEstado(null);
    try {
      const hecho = await panel<{ enviados: number; fallidos: number; en_espera: number }>('/api/v1/comunidades/whatsapp/envios/despachar', { method: 'POST', body: {} });
      await cargar();
      setEstado(`Enviados: ${hecho.enviados}. No salieron: ${hecho.fallidos}. Siguen en espera: ${hecho.en_espera}.`);
    } catch (error) { setEstado(mensaje(error)); } finally { setEnviando(false); }
  };

  if (!cola) return <p className="text-sm text-muted-foreground">{estado ?? 'Cargando avisos…'}</p>;
  const { resumen } = cola;
  const tiles = [
    { icono: Hourglass, valor: resumen.pendiente, texto: 'en espera', color: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' },
    { icono: CheckCircle2, valor: resumen.enviado, texto: resumen.enviado === 1 ? 'enviado' : 'enviados', color: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' },
    { icono: AlertTriangle, valor: resumen.fallido, texto: resumen.fallido === 1 ? 'no salió' : 'no salieron', color: 'bg-rose-500/15 text-rose-800 dark:text-rose-300' },
    { icono: Clock, valor: resumen.vencido, texto: resumen.vencido === 1 ? 'venció' : 'vencieron', color: 'bg-slate-500/15 text-slate-800 dark:text-slate-300' },
  ];

  return <div className="space-y-5">
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map(({ icono: Icono, valor, texto, color }) => <li key={texto} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
        <span className={`rounded-xl p-2.5 ${color}`}><Icono className="h-6 w-6" aria-hidden="true" /></span>
        <p><span className="block text-3xl font-bold leading-none">{valor}</span><span className="text-sm text-muted-foreground">{texto}</span></p>
      </li>)}
    </ul>
    {estado && <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">{estado}</p>}
    {cola.sin_numero.length > 0 && <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
      <span>Hay avisos en espera porque {cola.sin_numero.length === 1 ? 'esta comunidad no tiene' : 'estas comunidades no tienen'} número propio: <strong>{cola.sin_numero.join(', ')}</strong>.
        Asignalo en «Números por comunidad». Un aviso que espera más de un día vence y no se envía.</span>
    </p>}

    <section aria-labelledby="avisos-reglas" className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <h2 id="avisos-reglas" className="text-lg font-semibold">Qué se avisa solo</h2>
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {cola.reglas.map((regla) => <li key={regla.evento} className="flex items-start gap-3 rounded-xl border border-border bg-background p-4">
          <span className="rounded-lg bg-emerald-500/15 p-2 text-emerald-800 dark:text-emerald-300">{regla.a === 'unidad' ? <Home className="h-5 w-5" aria-hidden="true" /> : <Users className="h-5 w-5" aria-hidden="true" />}</span>
          <p className="text-sm"><span className="block font-semibold">{regla.titulo}</span>
            <span className="text-muted-foreground">{CUANDO[regla.evento] ?? regla.evento}. Le llega a {regla.a === 'unidad' ? 'quienes viven en esa unidad' : 'toda la comunidad'}.</span></p>
        </li>)}
      </ul>
    </section>

    <section aria-labelledby="avisos-ultimos" className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="avisos-ultimos" className="text-lg font-semibold">Últimos avisos</h2>
        <Button onClick={() => void enviar()} disabled={enviando || resumen.pendiente === 0} className="h-11 gap-2">
          <Send className="h-4 w-4" aria-hidden="true" />{enviando ? 'Enviando…' : 'Enviar los que esperan'}
        </Button>
      </div>
      {cola.envios.length === 0
        ? <p className="mt-3 text-sm text-muted-foreground">Todavía no hay avisos. Aparecen acá apenas se registra un pago, llega un paquete, ingresa una visita o se publica un aviso.</p>
        : <ul className="mt-3 divide-y divide-border">
            {cola.envios.map((envio) => <li key={envio.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3">
              <p className="min-w-0 text-sm"><span className="block font-semibold">{envio.titulo} · {envio.persona}</span>
                <span className="text-muted-foreground">{envio.comunidad} · {hora(envio.creado)}</span>
                {motivo(envio.motivo) && <span className="block text-muted-foreground">{motivo(envio.motivo)}</span>}</p>
              <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${(ESTADO[envio.estado] ?? ESTADO.pendiente).color}`}>{(ESTADO[envio.estado] ?? { texto: envio.estado }).texto}</span>
            </li>)}
          </ul>}
    </section>
  </div>;
}
