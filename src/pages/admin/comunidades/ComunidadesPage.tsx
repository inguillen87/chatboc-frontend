import AvisoListaComunidades from './AvisoListaComunidades';
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlarmClock, BarChart3, Building2, CalendarCheck, ChevronLeft, Plus, Smartphone, Vote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { mensaje, organizacion, panel } from './comunidadesApi';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ComunidadExpensas from './ComunidadExpensas';
import ComunidadResumen from './ComunidadResumen';
import { AREAS } from './areas';
import EquipoYHistorial from './EquipoYHistorial';
import ComunidadFacturas from './ComunidadFacturas';
import PersonalComunidad from './PersonalComunidad';
import ComunidadVida from './ComunidadVida';
import ComunidadTransparencia from './ComunidadTransparencia';
import MensajesWhatsapp from './MensajesWhatsapp';
import ComunidadesShell from './ComunidadesShell';
import { dinero } from './ComunidadExpensas';
import VistaVecino from './VistaVecino';
import ComunidadOperacion from './ComunidadOperacion';
import TableroComunidades, { type Tablero } from './TableroComunidades';
import { VocabularioContext, vocabularioDe } from './vocabulario';
import PedidosDeAlta from './PedidosDeAlta';
import AnaliticaAdministracion from './AnaliticaAdministracion';
import ParticipacionComunidades from './ParticipacionComunidades';
import UsoPortal from './UsoPortal';
import Vencimientos, { VencimientosTablero } from './Vencimientos';
import Prioridades from './Prioridades';
import { Buscador, MasUsados, nombreArea, registrarUso, type Destino } from './Atajos';
import type { Area } from './areas';
import { useUser } from '@/hooks/useUser';
import { parseUnidades } from './unidadesTexto';
import { parsePersonas, ROLES } from './personasTexto';
import EnlacePortal from './EnlacePortal';
import InvitarPortal from './InvitarPortal';
import CierreDelMes from './CierreDelMes';
import PrimerosPasos from './PrimerosPasos';
import SeccionesInicio from './SeccionesInicio';
import RegistrosComunidad from './RegistrosComunidad';
import { movimientoReducidoAhora } from '@/hooks/movimientoDelSitio';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';

interface Comunidad {
  id: number; tipo: string; nombre: string; direccion: string | null; localidad: string | null;
  moneda: string; unidades: number; coeficiente_total: string; personas?: number;
}
interface Organizacion { nombre: string; slug: string; linea_comunidades: boolean }
interface Persona { id: number; nombre: string; rol: string; telefono: string | null; email: string | null }
interface Unidad { id: number; codigo: string; tipo: string; piso: string | null; coeficiente: string | null; personas?: Persona[] }
interface Detalle extends Omit<Comunidad, 'unidades' | 'coeficiente_total' | 'personas'> {
  unidades: Unidad[]; personas_comunidad?: Persona[]; personas_total?: number; unidades_sin_personas?: number;
}

const TIPOS: Record<string, { label: string; unidad: string }> = {
  consorcio: { label: 'Consorcio o edificio', unidad: 'departamentos' },
  barrio_cerrado: { label: 'Barrio cerrado o country', unidad: 'lotes' },
  complejo: { label: 'Complejo de dúplex o casas', unidad: 'dúplex' },
  club: { label: 'Club o asociación', unidad: 'socios' },
};

const porcentaje = (value: string | null) => value === null ? 'Sin definir'
  : `${Number(value).toLocaleString('es-AR', { maximumFractionDigits: 6 })} %`;

type Pestana = 'resumen' | 'expensas' | 'cobranza' | 'facturas' | 'atencion' | 'vida' | 'consejo' | 'vecinos';

const EJEMPLO = 'administracion-aurora-demo';
const TONO: Record<string, string> = { consorcio: 'border-l-sky-500', barrio_cerrado: 'border-l-emerald-500', complejo: 'border-l-amber-500', club: 'border-l-violet-500' };

export default function ComunidadesPage() {
  const formId = useId();
  const { loading: sesionCargando, hasVerifiedSession } = useUser();
  const [comunidades, setComunidades] = useState<Comunidad[] | null>(null);
  const [detalle, setDetalle] = useState<Detalle | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [org, setOrg] = useState<Organizacion | null>(null);
  const [tablero, setTablero] = useState<Tablero | null>(null);
  const [pestana, setPestana] = useState<Pestana>('resumen');
  const pestanas = useRef<HTMLDivElement>(null);
  // On a phone the row of tabs slides: bring the chosen one into view, because a quick action can choose a tab that is off screen.
  useEffect(() => {
    const lista = pestanas.current, elegida = lista?.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
    if (!lista || !elegida || lista.scrollWidth <= lista.clientWidth) return;
    lista.scrollTo({ left: Math.max(0, elegida.offsetLeft - (lista.clientWidth - elegida.offsetWidth) / 2), behavior: 'auto' });
  }, [pestana, detalle?.id]);
  const [vecino, setVecino] = useState<{ id: number; codigo: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [unidadesVistas, setUnidadesVistas] = useState(10);
  useEffect(() => { setUnidadesVistas(10); }, [detalle?.id]);
  const [creando, setCreando] = useState(false);
  const [mensajes, setMensajes] = useState(false);
  const [equipo, setEquipo] = useState(false);
  const [guiada, setGuiada] = useState<{ id: number; nombre: string; tipo: string } | null>(null);
  // Platform support works on a named organization (?tenant_slug=); only then the example can be copied.
  const soporte = typeof window !== 'undefined' && !!new URLSearchParams(window.location.search).get('tenant_slug')
    && new URLSearchParams(window.location.search).get('tenant_slug') !== EJEMPLO;
  const copiarEjemplo = async () => {
    setOcupado(true); setAviso(null);
    try {
      const r = await panel<{ copiadas: { nombre: string }[] }>('/api/v1/comunidades/copiar', { method: 'POST', body: { origen: EJEMPLO } });
      await cargar();
      setAviso(`Listo: ${r.copiadas.map((c) => c.nombre).join(', ') || 'ya estaban copiadas'}.`);
    } catch (error) { setAviso(mensaje(error)); } finally { setOcupado(false); }
  };
  const [texto, setTexto] = useState('');
  const [erroresTexto, setErroresTexto] = useState<string[]>([]);
  const [textoPersonas, setTextoPersonas] = useState('');
  const [erroresPersonas, setErroresPersonas] = useState<string[]>([]);

  const cargar = useCallback(async () => {
    // The first read can race the session bootstrap: one quiet retry before telling the person.
    for (let intento = 0; intento < 2; intento += 1) {
      try {
        const data = await panel<{ comunidades: Comunidad[]; organizacion?: Organizacion }>('/api/v1/comunidades');
        if (!Array.isArray(data?.comunidades)) throw new Error('unexpected');
        setComunidades(data.comunidades); setOrg(data.organizacion ?? null); setAviso(null);
        // The board is an extra: the list stays usable if it cannot be read.
        panel<{ tablero: Tablero }>('/api/v1/comunidades/tablero').then((extra) => setTablero(extra.tablero)).catch(() => setTablero(null));
        return;
      } catch (error) {
        if (intento === 1) { setComunidades(null); setFallo(mensaje(error)); return; }
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
    }
  }, []);

  useEffect(() => { if (!sesionCargando && hasVerifiedSession) { setFallo(null); void cargar(); } }, [cargar, sesionCargando, hasVerifiedSession]);

  const abrir = async (id: number, area?: Area) => {
    setAviso(null); if (area) setPestana(area); else if (detalle?.id !== id) setPestana('resumen');
    try {
      const data = await panel<{ comunidad: Detalle }>(`/api/v1/comunidades/${id}`);
      setDetalle(data.comunidad); setTexto(''); setErroresTexto([]); setTextoPersonas(''); setErroresPersonas([]);
    } catch (error) { setAviso(mensaje(error)); }
  };

  const guardarUnidades = async () => {
    if (!detalle) return;
    const { unidades, errores } = parseUnidades(texto);
    setErroresTexto(errores);
    if (errores.length || !unidades.length) return;
    setOcupado(true); setAviso(null);
    try {
      const data = await panel<{ creadas: number; actualizadas: number }>(
        `/api/v1/comunidades/${detalle.id}/unidades`, { method: 'POST', body: { unidades } });
      await abrir(detalle.id); await cargar();
      setAviso(`Listo: ${data.creadas} unidades nuevas y ${data.actualizadas} actualizadas.`);
    } catch (error) { setAviso(mensaje(error)); } finally { setOcupado(false); }
  };

  const guardarPersonas = async () => {
    if (!detalle) return;
    const { personas, errores } = parsePersonas(textoPersonas);
    setErroresPersonas(errores);
    if (errores.length || !personas.length) return;
    setOcupado(true); setAviso(null);
    try {
      const data = await panel<{ creadas: number; actualizadas: number }>(
        `/api/v1/comunidades/${detalle.id}/personas`, { method: 'POST', body: { personas } });
      await abrir(detalle.id); await cargar();
      setAviso(`Listo: ${data.creadas} personas nuevas y ${data.actualizadas} actualizadas.`);
    } catch (error) { setAviso(mensaje(error)); } finally { setOcupado(false); }
  };

  const darDeBaja = async (persona: Persona) => {
    if (!detalle) return;
    setOcupado(true); setAviso(null);
    try {
      await panel(`/api/v1/comunidades/${detalle.id}/personas/${persona.id}/baja`, { method: 'POST', body: {} });
      await abrir(detalle.id); await cargar();
      setAviso(`${persona.nombre} ya no figura en esta comunidad.`);
    } catch (error) { setAviso(mensaje(error)); } finally { setOcupado(false); }
  };

  const incorporar = async () => {
    setOcupado(true); setAviso(null);
    try {
      const data = await panel<{ organizacion: Organizacion }>('/api/v1/comunidades/organizacion/linea', { method: 'POST', body: {} });
      setOrg(data.organizacion); setAviso('La organización ahora es del tipo Comunidades.');
    } catch (error) { setAviso(mensaje(error)); } finally { setOcupado(false); }
  };

  const fila = detalle ? tablero?.comunidades.find((item) => item.id === detalle.id) : undefined;
  const total = detalle ? detalle.unidades.reduce((sum, unidad) => sum + Number(unidad.coeficiente ?? 0), 0) : 0;

  const saludo = (() => { const hora = new Date().getHours(); return hora < 13 ? 'Buen día' : hora < 20 ? 'Buenas tardes' : 'Buenas noches'; })();
  const filaDe = (id: number) => tablero?.comunidades.find((item) => item.id === id) as
    ({ reclamos_abiertos: number; avisos_vigentes: number; saldo_a_cobrar?: string; moneda?: string } | undefined);

  const irA = (id: number, area?: Area) => {
    setEquipo(false); setMensajes(false); setCreando(false); void abrir(id, area);
    window.scrollTo({ top: 0, behavior: movimientoReducidoAhora() ? 'auto' : 'smooth' });
  };
  const destinos: Destino[] = [
    { clave: 'inicio', titulo: 'Inicio', detalle: 'Números de todas tus comunidades', ir: () => { setEquipo(false); setMensajes(false); setDetalle(null); setCreando(false); void cargar(); } },
    { clave: 'mensajes', titulo: 'Mensajes de WhatsApp', detalle: 'Conversaciones con los vecinos', ir: () => { setEquipo(false); setMensajes(true); setDetalle(null); } },
    { clave: 'equipo', titulo: 'Equipo', detalle: 'Quién trabaja en cada comunidad', ir: () => { setMensajes(false); setEquipo(true); setDetalle(null); } },
    ...(comunidades ?? []).flatMap((c) => (['resumen', 'cobranza', 'expensas', 'atencion', 'facturas', 'vida', 'consejo', 'vecinos'] as Area[])
      .map((area) => ({ clave: `c:${c.id}:${area}`, titulo: area === 'resumen' ? c.nombre : nombreArea(area),
        detalle: area === 'resumen' ? 'Resumen de la comunidad' : c.nombre, area, ir: () => irA(c.id, area) }))),
  ];

  return <ComunidadesShell organizacion={org?.nombre ?? null} buscador={comunidades?.length ? <Buscador destinos={destinos} /> : null} activa={mensajes || equipo ? null : detalle?.id ?? null} herramientas={!organizacion()}
    mensajes={mensajes} onMensajes={() => { setEquipo(false); setMensajes(true); setDetalle(null); setCreando(false); setAviso(null); }}
    equipo={equipo} onEquipo={() => { setMensajes(false); setEquipo(true); setDetalle(null); setCreando(false); setAviso(null); }}
    comunidades={(comunidades ?? []).map((item) => ({ id: item.id, nombre: item.nombre, tipo: item.tipo, reclamos: filaDe(item.id)?.reclamos_abiertos }))}
    onInicio={() => { setEquipo(false); setMensajes(false); setDetalle(null); setCreando(false); setAviso(null); void cargar(); }}
    onAbrir={(id) => { setEquipo(false); setMensajes(false); abrir(id); }}
    onNueva={() => { setEquipo(false); setMensajes(false); setDetalle(null); setGuiada(null); setCreando(true); setAviso(null); }}>
    {equipo ? <EquipoYHistorial /> : mensajes ? <MensajesWhatsapp /> : <>
    {!detalle && <header className="mb-5">
      <h1 className="text-2xl font-semibold text-foreground">{saludo}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {comunidades?.length ? 'Esto es lo que pasa hoy en tus comunidades.' : fallo || !comunidades ? '' : 'Empecemos por cargar tu primera comunidad.'}
      </p>
      {org && !org.linea_comunidades && organizacion() && <p className="mt-2 text-sm">
        Esta organización todavía no es del tipo Comunidades.{' '}
        <button type="button" className="font-semibold underline" disabled={ocupado} onClick={incorporar}>Pasarla a Comunidades</button>
      </p>}
    </header>}

    {aviso && <p role="status" className="mb-4 rounded-md border border-border bg-card p-3 text-sm">{aviso}</p>}

    {creando && !detalle && <PrimerosPasos key={guiada?.id ?? 'nueva'} existente={guiada} onCambio={cargar}
      onCancelar={() => setCreando(false)} onTerminar={(id, area) => { setCreando(false); setGuiada(null); void abrir(id, area); }} />}

    {!detalle && !creando && (fallo ? <AvisoListaComunidades fallo={fallo} onReintentar={() => { setFallo(null); void cargar(); }} />
      : comunidades === null ? <p className="text-sm text-muted-foreground">Cargando comunidades…</p>
      : !comunidades.length ? (<div className="rounded-2xl border border-dashed border-border p-8 text-center">
        <Building2 className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <p className="mt-3 font-medium">Todavía no cargaste ninguna comunidad</p>
        <p className="mt-1 text-sm text-muted-foreground">Son tres pasos cortos. Si ya tenés una planilla con unidades y vecinos, la leemos por vos.</p>
        <Button size="lg" className="mt-4" onClick={() => { setGuiada(null); setCreando(true); }}><Plus className="mr-2 h-5 w-5" aria-hidden="true" />Cargar mi primera comunidad</Button>
        {soporte && <div className="mx-auto mt-5 max-w-md rounded-lg bg-muted/50 p-4 text-left text-sm">
          <p className="font-medium">Soporte de plataforma</p>
          <p className="mt-1 text-muted-foreground">Copiá a esta organización el edificio, el barrio y el club de ejemplo para que la administración los recorra antes de cargar los suyos.</p>
          <Button className="mt-3" disabled={ocupado} onClick={() => void copiarEjemplo()}>Copiar comunidades de ejemplo</Button>
        </div>}
      </div>) : <><Prioridades onAbrir={irA} primera={comunidades[0]?.id} /><MasUsados destinos={destinos} /><PedidosDeAlta onCambio={() => void cargar()} />{tablero && <TableroComunidades tablero={tablero} onAbrir={abrir} />}
      <h2 className="mb-3 mt-8 text-lg font-semibold">Tus comunidades</h2>
      <ul className="grid gap-3 sm:grid-cols-2">{comunidades.map((comunidad) => <li key={comunidad.id}>
        <button type="button" onClick={() => abrir(comunidad.id)}
          className={`w-full rounded-2xl border border-border border-l-4 ${TONO[comunidad.tipo] ?? 'border-l-sky-500'} bg-card p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none motion-reduce:hover:translate-y-0`}>
          <span className="block text-base font-semibold">{comunidad.nombre}</span>
          <span className="mt-1 block text-sm text-muted-foreground">
            {TIPOS[comunidad.tipo]?.label ?? comunidad.tipo}{comunidad.localidad ? ` · ${comunidad.localidad}` : ''}
          </span>
          <span className="mt-3 block text-sm text-muted-foreground">
            {comunidad.unidades} {vocabularioDe(comunidad.tipo)[comunidad.unidades === 1 ? 'unidad' : 'unidades']}
            {typeof comunidad.personas === 'number' ? ` · ${comunidad.personas} ${comunidad.personas === 1 ? 'persona' : 'personas'}` : ''}
          </span>
          <span className="mt-3 flex flex-wrap gap-2 text-xs">
            {(() => { const fila = filaDe(comunidad.id); return <>
              <span className="rounded-full border border-border px-2 py-1">{fila?.reclamos_abiertos ? `${fila.reclamos_abiertos} ${fila.reclamos_abiertos === 1 ? 'reclamo abierto' : 'reclamos abiertos'}` : 'Sin reclamos abiertos'}</span>
              {fila?.saldo_a_cobrar && Number(fila.saldo_a_cobrar) > 0 && <span className="rounded-full border border-border px-2 py-1">A cobrar {dinero(fila.saldo_a_cobrar, fila.moneda ?? comunidad.moneda)}</span>}
              {Math.abs(Number(comunidad.coeficiente_total) - 100) > 0.000001 && <span className="rounded-full border border-border px-2 py-1">Coeficientes: {porcentaje(comunidad.coeficiente_total)}</span>}
            </>; })()}
          </span>
        </button></li>)}</ul>
      <SeccionesInicio secciones={[
        { id: 'cierre', titulo: 'Cierre del mes', icono: CalendarCheck, tono: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300', contenido: <CierreDelMes onAbrir={irA} /> },
        { id: 'numeros', titulo: 'Morosidad', icono: BarChart3, tono: 'bg-sky-500/15 text-sky-800 dark:text-sky-300', contenido: <AnaliticaAdministracion onAbrir={irA} /> },
        { id: 'vencimientos', titulo: 'Vencimientos', icono: AlarmClock, tono: 'bg-rose-500/15 text-rose-800 dark:text-rose-300', contenido: <VencimientosTablero onAbrir={irA} /> },
        { id: 'participacion', titulo: 'Participación', icono: Vote, tono: 'bg-violet-500/15 text-violet-800 dark:text-violet-300', contenido: <ParticipacionComunidades onAbrir={irA} /> },
        { id: 'portal', titulo: 'Uso del portal', icono: Smartphone, tono: 'bg-amber-500/15 text-amber-800 dark:text-amber-300', contenido: <UsoPortal /> },
      ]} /></>)}

    {detalle && <VocabularioContext.Provider value={vocabularioDe(detalle.tipo)}><section aria-labelledby={`${formId}-detalle`}>
      <h1 id={`${formId}-detalle`} className="text-2xl font-semibold">{detalle.nombre}</h1>
      <p className="text-sm text-muted-foreground">
        {TIPOS[detalle.tipo]?.label ?? detalle.tipo}{detalle.direccion ? ` · ${detalle.direccion}` : ''}{detalle.localidad ? ` · ${detalle.localidad}` : ''}
      </p>

      {!detalle.unidades.length && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-600/40 bg-sky-500/10 p-4">
        <p className="font-semibold">Falta cargar {vocabularioDe(detalle.tipo).unidades}. Lo armamos solo o lo traés de tu Excel.</p>
        <Button size="lg" onClick={() => { setGuiada({ id: detalle.id, nombre: detalle.nombre, tipo: detalle.tipo }); setDetalle(null); setCreando(true); }}>Seguir la carga guiada</Button>
      </div>}

      <Tabs value={pestana} onValueChange={(value) => { setPestana(value as Pestana); registrarUso(`c:${detalle.id}:${value}`); }} className="mt-5">
        {/* On a phone the row slides and the cut tab says there is more; with a mouse nothing says so, so there every tab stays in sight. */}
        <TabsList ref={pestanas} className="-mx-1 flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl bg-muted/40 p-1.5 [scrollbar-width:none] md:flex-wrap md:overflow-visible">
          {([['resumen', 'Resumen'], ['expensas', `${vocabularioDe(detalle.tipo).Expensas} del mes`], ['cobranza', 'Cobranza'],
             ['atencion', 'Reclamos y avisos'], ['vida', 'Vida en común'], ['facturas', 'Proveedores y personal'],
             ['vecinos', `${vocabularioDe(detalle.tipo).Unidades} y ${vocabularioDe(detalle.tipo).vecinos}`], ['consejo', 'Consejo']] as [Pestana, string][])
            .map(([valor, texto]) => { const area = AREAS[valor]; const Icono = area.icono; return (
              <TabsTrigger key={valor} value={valor}
                className={`min-h-11 shrink-0 gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors data-[state=active]:shadow-none md:min-h-10 ${area.activo}`}>
                <Icono className={`h-4 w-4 ${area.texto}`} aria-hidden="true" />{texto}
              </TabsTrigger>); })}
        </TabsList>
        <TabsContent value="resumen" className="mt-4">
          <ComunidadResumen comunidadId={detalle.id} onIr={setPestana} estado={{
            reclamosAbiertos: fila?.reclamos_abiertos ?? 0, avisos: fila?.avisos_vigentes ?? 0, unidades: detalle.unidades.length,
            sinPersonas: detalle.unidades_sin_personas ?? 0, coeficientesCompletos: Math.abs(total - 100) < 0.000001 }} />
          <CierreDelMes key={`cierre-${detalle.id}`} comunidadId={detalle.id} />
          <Vencimientos comunidadId={detalle.id} />
        </TabsContent>
        <TabsContent value="expensas" className="mt-4">
          {detalle.unidades.length ? <ComunidadExpensas vista="liquidacion" comunidadId={detalle.id} nombre={detalle.nombre} onCambio={cargar} />
            : <p className="text-sm text-muted-foreground">Cargá primero las unidades de esta comunidad.</p>}
        </TabsContent>
        <TabsContent value="cobranza" className="mt-4">
          {detalle.unidades.length ? <ComunidadExpensas vista="cobranza" comunidadId={detalle.id} nombre={detalle.nombre} onCambio={cargar}
            onVerVecino={(id, codigo) => setVecino({ id, codigo })} />
            : <p className="text-sm text-muted-foreground">Cargá primero las unidades de esta comunidad.</p>}
        </TabsContent>
        <TabsContent value="atencion" className="mt-0">
          <ComunidadOperacion comunidadId={detalle.id} unidades={detalle.unidades.map((unidad) => unidad.codigo)} onCambio={cargar} />
        </TabsContent>
        <TabsContent value="facturas" className="mt-4">
          <ComunidadFacturas comunidadId={detalle.id} moneda={detalle.moneda} />
          <PersonalComunidad comunidadId={detalle.id} />
        </TabsContent>
        <TabsContent value="vida" className="mt-4">
          <ComunidadVida comunidadId={detalle.id} moneda={detalle.moneda} unidades={detalle.unidades.map((unidad) => unidad.codigo)} />
        </TabsContent>
        <TabsContent value="consejo" className="mt-4">
          <ComunidadTransparencia organizacion={org?.nombre ?? null} comunidadId={detalle.id} unidades={detalle.unidades.map((unidad) => unidad.codigo)} moneda={detalle.moneda} />
        </TabsContent>
        <TabsContent value="vecinos" className="mt-4">
      <details className="rounded-lg border border-border bg-card p-5" open={!detalle.unidades.length}>
        <summary className="cursor-pointer py-2.5 font-semibold">Cargar o actualizar unidades desde una planilla</summary>
        <p className="mt-1 text-sm text-muted-foreground">
          Pegá las filas desde tu planilla o escribí una unidad por línea: código; piso; coeficiente. Si una unidad ya existe, se actualiza.
        </p>
        <Label htmlFor={`${formId}-unidades`} className="mt-3 block text-xs font-medium text-foreground/80">Unidades, una por línea</Label>
        <Textarea id={`${formId}-unidades`} className="mt-1 font-mono text-sm" rows={6} value={texto}
          placeholder={'1º A; 1; 12,5\n1º B; 1; 12,5\nCochera 1'} onChange={(event) => setTexto(event.target.value)} />
        {erroresTexto.length > 0 && <ul role="alert" className="mt-2 list-disc pl-5 text-sm text-destructive">
          {erroresTexto.map((error) => <li key={error}>{error}</li>)}</ul>}
        <Button className="mt-3" disabled={ocupado || !texto.trim()} onClick={guardarUnidades}>
          {ocupado ? 'Guardando…' : 'Guardar unidades'}
        </Button>
      </details>

      {detalle.unidades.length > 0 && <details className="mt-3 rounded-lg border border-border bg-card p-5">
        <summary className="cursor-pointer py-2.5 font-semibold">Cargar personas desde una planilla</summary>
        <p className="mt-1 text-sm text-muted-foreground">
          Una persona por línea: unidad; nombre; rol; teléfono; email. Sin rol, queda como propietario. Para el consejo,
          el encargado o un proveedor, dejá la unidad vacía. El teléfono va con código de país: es el que después reconoce el asistente de WhatsApp.
        </p>
        <Label htmlFor={`${formId}-personas`} className="mt-3 block text-xs font-medium text-foreground/80">Personas, una por línea</Label>
        <Textarea id={`${formId}-personas`} className="mt-1 font-mono text-sm" rows={5} value={textoPersonas}
          placeholder={'1º A; Ana Pérez; propietario; 54 9 11 5555 0101\n1º A; Luis Gómez; inquilino\n; Raúl Díaz; encargado'}
          onChange={(event) => setTextoPersonas(event.target.value)} />
        {erroresPersonas.length > 0 && <ul role="alert" className="mt-2 list-disc pl-5 text-sm text-destructive">
          {erroresPersonas.map((error) => <li key={error}>{error}</li>)}</ul>}
        <Button className="mt-3" disabled={ocupado || !textoPersonas.trim()} onClick={guardarPersonas}>
          {ocupado ? 'Guardando…' : 'Guardar personas'}
        </Button>
      </details>}

      {(detalle.personas_comunidad?.length ?? 0) > 0 && <>
        <h3 className="mt-6 font-semibold">Personas de la comunidad</h3>
        <ul className="mt-2 space-y-1 text-sm">{detalle.personas_comunidad!.map((persona) => <li key={persona.id}>
          {persona.nombre} <span className="text-muted-foreground">({ROLES[persona.rol] ?? persona.rol})</span>{' '}
          <button type="button" className="min-h-9 sm:min-h-7 text-xs underline" disabled={ocupado} onClick={() => darDeBaja(persona)}
            aria-label={`Dar de baja a ${persona.nombre}`}>Dar de baja</button>
        </li>)}</ul>
      </>}

      <InvitarPortal key={detalle.id} comunidadId={detalle.id} comunidad={detalle.nombre} />
      <RegistrosComunidad key={`r-${detalle.id}`} comunidadId={detalle.id} />

      <h3 className="mt-6 font-semibold">{vocabularioDe(detalle.tipo).Unidades} ({detalle.unidades.length})</h3>
      {(detalle.unidades_sin_personas ?? 0) > 0 && detalle.unidades.length > 0 && <p className="mt-1 text-sm text-muted-foreground">
        {detalle.unidades_sin_personas} {detalle.unidades_sin_personas === 1 ? 'unidad todavía no tiene' : 'unidades todavía no tienen'} personas cargadas.
      </p>}
      {!detalle.unidades.length ? <p className="mt-1 text-sm text-muted-foreground">Esta comunidad todavía no tiene unidades.</p>
        : <ZonaDesplazable className="relative mt-2 overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm">
          <thead className="bg-muted/50 text-left"><tr>
            <th scope="col" className="p-3 font-semibold">{vocabularioDe(detalle.tipo).Unidad}</th><th scope="col" className="hidden p-3 font-semibold sm:table-cell">Piso</th>
            <th scope="col" className="p-3 font-semibold">Personas</th>
            <th scope="col" className="hidden p-3 text-right font-semibold sm:table-cell">Coeficiente</th></tr></thead>
          <tbody>{detalle.unidades.slice(0, unidadesVistas).map((unidad) => <tr key={unidad.id} className="border-t border-border">
            <td className="p-3 align-top">{unidad.codigo}{unidad.piso != null && unidad.piso !== '' && <span className="block text-xs text-muted-foreground sm:hidden">Piso {unidad.piso}</span>}
              <span className="block text-xs text-muted-foreground sm:hidden">{porcentaje(unidad.coeficiente)}</span>
              <button type="button" className="min-h-9 sm:min-h-7 mt-1 block text-xs underline" onClick={() => setVecino({ id: unidad.id, codigo: unidad.codigo })}
                aria-label={`Probar la conversación de la unidad ${unidad.codigo}`}>Probar el chat</button></td><td className="hidden p-3 align-top sm:table-cell">{unidad.piso ?? '—'}</td>
            <td className="p-3 align-top">{unidad.personas?.length ? <ul className="space-y-1">{unidad.personas.map((persona) => <li key={persona.id}>
              {persona.nombre} <span className="text-muted-foreground">({ROLES[persona.rol] ?? persona.rol})</span>{' '}
              <button type="button" className="min-h-9 sm:min-h-7 text-xs underline" disabled={ocupado} onClick={() => darDeBaja(persona)}
                aria-label={`Dar de baja a ${persona.nombre} de la unidad ${unidad.codigo}`}>Dar de baja</button>
              <EnlacePortal comunidadId={detalle.id} persona={persona} />
            </li>)}</ul> : <span className="text-muted-foreground">Sin cargar</span>}</td>
            <td className="hidden p-3 text-right align-top tabular-nums sm:table-cell">{porcentaje(unidad.coeficiente)}</td></tr>)}</tbody>
          <tfoot><tr className="border-t border-border bg-muted/30"><td className="p-3 font-semibold sm:hidden">Total</td><td className="hidden p-3 font-semibold sm:table-cell" colSpan={3}>Total</td>
            <td className="p-3 text-right font-semibold tabular-nums">{porcentaje(String(total))}</td></tr></tfoot>
        </table></ZonaDesplazable>}
      {detalle.unidades.length > unidadesVistas && <Button type="button" variant="outline" className="mt-3 min-h-11 w-full" onClick={() => setUnidadesVistas((n) => n + 30)}>
        Ver {Math.min(30, detalle.unidades.length - unidadesVistas)} más <span className="ml-1 font-normal text-muted-foreground">({unidadesVistas} de {detalle.unidades.length})</span></Button>}
      {detalle.unidades.length > 0 && Math.abs(total - 100) > 0.000001 && <p className="mt-2 text-sm text-muted-foreground">
        Los coeficientes suman {porcentaje(String(total))}. Para liquidar expensas tienen que sumar 100 %.
      </p>}
        </TabsContent>
      </Tabs>
      <VistaVecino comunidadId={detalle.id} unidad={vecino} onCerrar={() => setVecino(null)} />
    </section></VocabularioContext.Provider>}
    </>}
  </ComunidadesShell>;
}
