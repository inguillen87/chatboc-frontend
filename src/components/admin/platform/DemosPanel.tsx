import React, { useCallback, useEffect, useId, useState } from 'react';
import { Archive, Building2, Check, Copy, Eye, Landmark, MessageCircle, MousePointerClick, PhoneCall, Plus, RefreshCw, School, Store, type LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DEMOS, enlaceDemo, type RutaDemo } from '@/demoLinks';
import { buscarCiudades, type Ciudad } from '@/pages/gobiernos/demoCiudad';
import AvisosDispositivo from './AvisosDispositivo';
import { MARCA_AUTOR } from '@/pages/demos/SeguimientoDemo';
import { ApiError, apiFetch } from '@/utils/api';

type Sector = 'municipios' | 'comunidades' | 'comercios' | 'colegios';
export interface ContactoDemo { id: number; nombre: string; telefono: string; sector: Sector; demo: string | null; creado: string }
export interface UsoDemo { dias: number; sectores: { sector: Sector; aperturas: number; pruebas: number; contactos: number }[] }
export interface EnlaceDemo { id: number; codigo: string; sector: Sector; datos: Record<string, string>; cliente: string | null; creado: string; aperturas: number; pruebas: number; contactos: number; ultima_apertura: string | null }

const SECTORES: Record<Sector, { titulo: string; icono: LucideIcon; pregunta: string; ejemplo: string; opcion?: { clave: string; texto: string; valores: [string, string][] } }> = {
  municipios: { titulo: 'Municipio', icono: Landmark, pregunta: 'Localidad', ejemplo: 'Junín' },
  comunidades: { titulo: 'Consorcio', icono: Building2, pregunta: 'Edificio o barrio', ejemplo: 'Edificio Mirador', opcion: { clave: 'tipo', texto: 'Tipo', valores: [['consorcio', 'Edificio'], ['barrio_cerrado', 'Barrio cerrado'], ['complejo', 'Complejo'], ['club', 'Club']] } },
  comercios: { titulo: 'Comercio', icono: Store, pregunta: 'Nombre del comercio', ejemplo: 'Pizzería La Esquina', opcion: { clave: 'rubro', texto: 'Rubro', valores: [['comida', 'Comida'], ['almacen', 'Almacén o kiosco'], ['ropa', 'Ropa'], ['ferreteria', 'Ferretería']] } },
  colegios: { titulo: 'Colegio', icono: School, pregunta: 'Nombre del colegio', ejemplo: 'Escuela del Sol', opcion: { clave: 'nivel', texto: 'Nivel', valores: [['primaria', 'Primaria'], ['jardin', 'Jardín'], ['secundaria', 'Secundaria'], ['instituto', 'Instituto']] } },
};
const pedir = <T,>(ruta: string, body?: unknown) => apiFetch<T>(`/api/admin/demo-enlaces${ruta}`, { omitTenant: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false, singleAttempt: true, cache: 'no-store', ...(body === undefined ? {} : { method: 'POST' as const, body }) });
const rutaDe = (sector: Sector) => `/${sector}/probar` as RutaDemo;
export const urlDe = (e: Pick<EnlaceDemo, 'sector' | 'datos' | 'codigo'>) => enlaceDemo(rutaDe(e.sector), { ...e.datos, d: e.codigo });
const nombreDe = (e: Pick<EnlaceDemo, 'sector' | 'datos'>) => e.datos[DEMOS[rutaDe(e.sector)].clave] ?? '';

/** Ten digits is an Argentine mobile without its prefix; anything longer already has a country code. */
export const whatsappDe = (telefono: string) => telefono.length === 10 ? `549${telefono}` : telefono;

export function hace(iso: string | null, ahora = Date.now()): string {
  if (!iso) return 'Todavía no lo abrieron';
  const minutos = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 60000));
  if (minutos < 2) return 'Lo abrieron recién';
  if (minutos < 60) return `Lo abrieron hace ${minutos} minutos`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `Lo abrieron hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
  const dias = Math.round(horas / 24);
  return `Lo abrieron hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
}
/** Worth a call: they tapped WhatsApp, or they tried it in the last three days. */
export const paraLlamar = (e: EnlaceDemo, ahora = Date.now()) => e.contactos > 0 || (e.pruebas > 0 && !!e.ultima_apertura && ahora - new Date(e.ultima_apertura).getTime() < 3 * 86400000);

export default function DemosPanel({ onPedidos }: { onPedidos?: (cantidad: number) => void } = {}) {
  const id = useId();
  const quieto = useMovimientoReducido();
  const [enlaces, setEnlaces] = useState<EnlaceDemo[] | null>(null);
  const [contactos, setContactos] = useState<ContactoDemo[]>([]);
  const [uso, setUso] = useState<UsoDemo | null>(null);
  const [error, setError] = useState('');
  const [sector, setSector] = useState<Sector>('municipios');
  const [nombre, setNombre] = useState('');
  const [opcion, setOpcion] = useState('');
  const [cliente, setCliente] = useState('');
  const [ciudades, setCiudades] = useState<Ciudad[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState<number | null>(null);
  const [nuevo, setNuevo] = useState<number | null>(null);
  const datosSector = SECTORES[sector];

  const cargar = useCallback(async () => {
    try { const r = await pedir<{ enlaces: EnlaceDemo[]; contactos?: ContactoDemo[]; uso?: UsoDemo }>(''); if (!Array.isArray(r?.enlaces)) throw new Error('forma');
      setEnlaces(r.enlaces); setContactos(Array.isArray(r.contactos) ? r.contactos : []); onPedidos?.(Array.isArray(r.contactos) ? r.contactos.length : 0); setUso(Array.isArray(r.uso?.sectores) ? r.uso! : null); setError(''); }
    catch { setError('No se pudieron leer los enlaces. Volvé a intentarlo.'); }
  }, [onPedidos]);
  useEffect(() => { try { window.localStorage.setItem(MARCA_AUTOR, '1'); } catch { /* their own visits will count */ } void cargar(); }, [cargar]);

  const guardar = async (datos: Record<string, string>) => {
    const r = await pedir<{ enlace: EnlaceDemo }>('', { sector, datos, ...(cliente.trim() ? { cliente: cliente.trim() } : {}) });
    setEnlaces((antes) => [r.enlace, ...(antes ?? [])]); setNuevo(r.enlace.id); setNombre(''); setCliente(''); setCiudades(null);
  };
  const intentar = async (accion: () => Promise<void>) => {
    setOcupado(true); setError('');
    try { await accion(); } catch (fallo) {
      const motivo = fallo instanceof ApiError ? (fallo.body as { reason_code?: string } | null)?.reason_code : undefined;
      setError(motivo === 'demo_enlace_limite' ? 'Hay 500 enlaces activos. Archivá alguno para crear otro.' : 'No se pudo completar. Volvé a intentarlo.');
    } finally { setOcupado(false); }
  };
  const elegir = (c: Ciudad) => guardar({ ciudad: c.nombre, provincia: c.provincia, ...(c.departamento && c.departamento !== c.nombre ? { departamento: c.departamento } : {}) });
  const crear = (event: React.FormEvent) => {
    event.preventDefault();
    void intentar(async () => {
      if (sector !== 'municipios') return guardar({ nombre: nombre.trim(), [datosSector.opcion!.clave]: opcion || datosSector.opcion!.valores[0][0] });
      const lista = await buscarCiudades(nombre);
      if (lista.length === 1) return elegir(lista[0]);
      setCiudades(lista);
    });
  };
  const copiar = async (e: EnlaceDemo) => { try { await navigator.clipboard.writeText(urlDe(e)); setCopiado(e.id); setTimeout(() => setCopiado(null), 2500); } catch { setError('No se pudo copiar. Usá el botón de WhatsApp.'); } };
  const borrar = (c: ContactoDemo) => intentar(async () => { await apiFetch(`/api/admin/demo-contactos/${c.id}/borrar`, { method: 'POST', body: {}, omitTenant: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false, singleAttempt: true }); setContactos((antes) => { const quedan = antes.filter((x) => x.id !== c.id); onPedidos?.(quedan.length); return quedan; }); });
  const archivar = (e: EnlaceDemo) => intentar(async () => { await pedir(`/${e.id}/archivar`, {}); setEnlaces((antes) => (antes ?? []).filter((x) => x.id !== e.id)); });
  const seleccion = 'mt-1 h-11 w-full rounded-md border border-input bg-background px-3';

  return <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
    {contactos.length > 0 && <section className="platform-panel border-2 border-emerald-600 dark:border-emerald-300 lg:col-span-2" aria-labelledby={`${id}-llamar`}><h2 id={`${id}-llamar`} className="px-4 pt-3">Pidieron que los llamen ({contactos.length})</h2>
      <ul className="max-h-60 divide-y divide-border overflow-y-auto">{contactos.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="min-w-0"><p className="break-words font-semibold">{c.nombre}</p><p className="break-words text-sm">{SECTORES[c.sector]?.titulo ?? c.sector}{c.demo ? `: ${c.demo}` : ''}</p><p className="text-sm text-muted-foreground">{hace(c.creado).replace('Lo abrieron', 'Lo pidió')}. Tel. {c.telefono}</p></div>
        <div className="flex flex-wrap gap-2"><Button asChild className="group min-h-11 bg-emerald-700 text-white hover:bg-emerald-800"><a href={`https://wa.me/${whatsappDe(c.telefono)}?text=${encodeURIComponent(`¡Hola ${c.nombre}! Soy de Chatboc. Vi que probaste la demo${c.demo ? ` de ${c.demo}` : ''} y pediste que te contactemos.`)}`} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${c.nombre} por WhatsApp`}><MessageCircle className="mr-2 h-4 w-4 transition-transform group-hover:-rotate-12 motion-reduce:transform-none" aria-hidden="true" />Escribirle</a></Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => void borrar(c)} aria-label={`Ya contacté a ${c.nombre}: borrar sus datos`}><Check className="mr-2 h-4 w-4" aria-hidden="true" />Listo, borrar sus datos</Button></div></li>)}</ul></section>}
    <div className="grid min-w-0 gap-4">
    <section className="platform-panel" aria-labelledby={`${id}-nuevo`}><div className="px-4 pb-2 pt-3"><h2 id={`${id}-nuevo`}>Demo para un cliente</h2><p className="text-sm text-muted-foreground">Se abre directo con su nombre, sin registrarse.</p></div>
      <form onSubmit={crear} className="grid gap-3 px-4 pb-4">
        <div role="group" aria-label="Qué es" className="grid grid-cols-2 gap-2 sm:grid-cols-4">{(Object.keys(SECTORES) as Sector[]).map((clave) => { const Icono = SECTORES[clave].icono; return <button key={clave} type="button" aria-pressed={sector === clave} onClick={() => { setSector(clave); setOpcion(''); setCiudades(null); }}
          className={`group flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-[border-color,background-color,transform] hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transform-none ${sector === clave ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/60'}`}><Icono className="h-5 w-5 text-primary transition-transform group-hover:scale-110 motion-reduce:transform-none" aria-hidden="true" />{SECTORES[clave].titulo}</button>; })}</div>
        <div className="grid grid-cols-2 items-end gap-3 xl:grid-cols-[1.4fr_1fr_1.2fr_auto]">
          <div className={datosSector.opcion ? '' : 'xl:col-span-2'}><Label htmlFor={`${id}-nombre`}>{datosSector.pregunta}</Label><Input id={`${id}-nombre`} required minLength={sector === 'municipios' ? 3 : 1} maxLength={60} className="mt-1 h-11 bg-background font-normal" value={nombre} placeholder={datosSector.ejemplo} onChange={(e) => { setNombre(e.target.value); setCiudades(null); }} /></div>
          {datosSector.opcion && <div><Label htmlFor={`${id}-opcion`}>{datosSector.opcion.texto}</Label><select id={`${id}-opcion`} className={seleccion} value={opcion || datosSector.opcion.valores[0][0]} onChange={(e) => setOpcion(e.target.value)}>{datosSector.opcion.valores.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}</select></div>}
          <div><Label htmlFor={`${id}-cliente`}>¿Para quién?</Label><Input id={`${id}-cliente`} maxLength={120} placeholder="Solo lo ves vos" className="mt-1 h-11 bg-background font-normal" value={cliente} onChange={(e) => setCliente(e.target.value)} /></div>
          <Button type="submit" className={`group h-11 ${datosSector.opcion ? '' : 'col-span-2 xl:col-span-1'}`} disabled={ocupado}><Plus className="mr-2 h-4 w-4 transition-transform group-hover:rotate-90 motion-reduce:transform-none" aria-hidden="true" />{ocupado ? 'Creando…' : 'Crear enlace'}</Button></div>
        {ciudades && <div role="status"><p className="font-semibold">{ciudades.length ? '¿Cuál es?' : 'No encontramos esa localidad. Probá con el nombre completo.'}</p>
          <div className="mt-2 flex flex-wrap gap-2">{ciudades.map((c) => <Button key={`${c.lat},${c.lng}`} type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => void intentar(() => elegir(c))}>{c.nombre}, {c.departamento && c.departamento !== c.nombre ? `${c.departamento}, ` : ''}{c.provincia}</Button>)}</div></div>}
        {error && <p role="alert" className="font-medium text-destructive">{error}</p>}</form></section>
    <section className="platform-panel" aria-labelledby={`${id}-lista`}><div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5"><div><h2 id={`${id}-lista`}>Enlaces enviados</h2><p className="text-xs text-muted-foreground">Cuentan visitas, no quién las hizo. Las tuyas no suman.</p></div><Button type="button" variant="outline" size="icon" className="group h-11 w-11 shrink-0" aria-label="Actualizar" title="Actualizar" onClick={() => void cargar()}><RefreshCw className="h-4 w-4 transition-transform group-hover:rotate-45 motion-reduce:transform-none" aria-hidden="true" /></Button></div>
      {enlaces === null ? <div className="platform-empty" role="status">{error ? 'Sin datos por ahora.' : 'Cargando enlaces…'}</div> : !enlaces.length ? <div className="p-6 text-center text-sm"><p className="font-medium">Todavía no creaste ninguno.</p><p className="text-muted-foreground">Elegí arriba qué es y escribí su nombre.</p></div>
        : <ul className="max-h-[max(20rem,calc(100dvh-29rem))] divide-y divide-border overflow-y-auto">{enlaces.map((e) => { const Icono = SECTORES[e.sector]?.icono ?? Store, llamar = paraLlamar(e); return <li key={e.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 transition-colors hover:bg-muted/50 ${nuevo === e.id ? 'bg-primary/10' : ''}`}>
          <Icono className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><div className="min-w-0 flex-1 basis-40"><p className="break-words text-sm font-semibold">{nombreDe(e)}{e.datos.provincia ? `, ${e.datos.provincia}` : ''}</p><p className="break-words text-xs text-muted-foreground">{e.cliente ? `Para ${e.cliente}. ` : ''}{hace(e.ultima_apertura)}</p>
            {llamar && <p className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white dark:bg-emerald-300 dark:text-emerald-950"><PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />Buen momento para llamar</p>}</div>
          <dl className="flex gap-3 text-center">{([['Abrió', e.aperturas, Eye], ['Probó', e.pruebas, MousePointerClick], ['Escribió', e.contactos, MessageCircle]] as [string, number, LucideIcon][]).map(([texto, valor, Signo]) => <div key={texto} title={texto} className="flex min-w-10 items-center justify-center gap-1"><dt><Signo className="h-4 w-4 text-muted-foreground" aria-hidden="true" /><span className="sr-only">{texto}</span></dt><dd className="font-bold tabular-nums">{valor}</dd></div>)}</dl>
          <div className="flex gap-1"><Button type="button" variant="ghost" size="icon" className="h-11 w-11" title="Copiar el enlace" onClick={() => void copiar(e)} aria-label={`Copiar el enlace de ${nombreDe(e)}`}>{copiado === e.id ? <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}</Button>
            <Button asChild variant="ghost" size="icon" className="h-11 w-11 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"><a title="Mandarlo por WhatsApp" href={`https://wa.me/?text=${encodeURIComponent(`¡Hola! Te armé una demo para que veas cómo funcionaría ${nombreDe(e)} con Chatboc: ${urlDe(e)}`)}`} target="_blank" rel="noopener noreferrer" aria-label={`Mandar el enlace de ${nombreDe(e)} por WhatsApp`}><MessageCircle className="h-5 w-5" aria-hidden="true" /></a></Button>
            <Button type="button" variant="ghost" size="icon" className="h-11 w-11" title="Archivar" disabled={ocupado} onClick={() => void archivar(e)} aria-label={`Archivar el enlace de ${nombreDe(e)}`}><Archive className="h-4 w-4" aria-hidden="true" /></Button></div></li>; })}</ul>}
      <p role="status" className="sr-only">{copiado !== null ? 'Enlace copiado.' : ''}</p></section>
    </div>
    <div className="grid min-w-0 gap-4"><AvisosDispositivo />
    {uso && <section className="platform-panel" aria-labelledby={`${id}-uso`}><div className="px-4 pt-3"><h2 id={`${id}-uso`}>Cómo rinde cada demo</h2><p className="text-xs text-muted-foreground">Últimos {uso.dias} días, con y sin enlace tuyo. Empezó a contar el 23/12.</p></div>
      <ul className="grid gap-1 p-2">{uso.sectores.map((s) => { const Icono = SECTORES[s.sector]?.icono ?? Store, parte = s.aperturas ? Math.min(100, Math.round(s.pruebas / s.aperturas * 100)) : 0; return <li key={s.sector} className="group rounded-xl p-2.5 transition-colors hover:bg-muted/50">
        <div className="flex items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold"><Icono className="h-5 w-5 text-primary transition-transform group-hover:scale-110 motion-reduce:transform-none" aria-hidden="true" />{SECTORES[s.sector]?.titulo ?? s.sector}</p>
        <dl className="flex gap-4 text-center">{([['Abrieron', s.aperturas], ['Probaron', s.pruebas], ['Contacto', s.contactos]] as [string, number][]).map(([texto, valor]) => <div key={texto} className="flex flex-col-reverse"><dt className="text-xs text-muted-foreground">{texto}</dt><dd className="font-bold leading-tight tabular-nums">{valor}</dd></div>)}</dl></div>
        {s.aperturas ? <span aria-hidden="true" className="mt-1.5 block h-2 overflow-hidden rounded-full bg-muted"><motion.span className="block h-full rounded-full bg-primary" initial={quieto ? false : { width: 0 }} animate={{ width: `${parte}%` }} transition={{ duration: quieto ? 0 : 0.5, ease: 'easeOut' }} /></span> : null}
        <p className="mt-1 text-xs text-muted-foreground">{s.aperturas ? `${parte} % de quienes la abren, la prueban` : 'Todavía sin visitas'}</p></li>; })}</ul></section>}</div>
  </div>;
}
