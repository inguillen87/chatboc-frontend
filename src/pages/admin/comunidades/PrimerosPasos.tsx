import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Building2, Check, FileSpreadsheet, Home, LayoutDashboard, Megaphone, Plus, Receipt, Send, Trash2, Trees, Trophy, Upload, Users, Wand2, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensaje, panel } from './comunidadesApi';
import { vocabularioDe } from './vocabulario';
import { ROLES, parsePersonas, type PersonaEntrada } from './personasTexto';
import { filasDeArchivo, leerPlanilla, partesIguales, unidadesDeEdificio, unidadesNumeradas, type Lectura, type UnidadNueva } from './primerosPasos';
import type { Area } from './areas';

const TIPOS: { clave: string; titulo: string; detalle: string; ejemplo: string; icono: LucideIcon; color: string }[] = [
  { clave: 'consorcio', titulo: 'Edificio', detalle: 'Consorcio con departamentos', ejemplo: 'Edificio Mirador', icono: Building2, color: 'bg-sky-500/15 text-sky-800 dark:text-sky-300' },
  { clave: 'barrio_cerrado', titulo: 'Barrio cerrado', detalle: 'Country o barrio con lotes', ejemplo: 'Barrio Los Álamos', icono: Trees, color: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' },
  { clave: 'complejo', titulo: 'Complejo', detalle: 'Dúplex o casas', ejemplo: 'Complejo Las Acacias', icono: Home, color: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' },
  { clave: 'club', titulo: 'Club', detalle: 'Club o asociación con socios', ejemplo: 'Club Social del Parque', icono: Trophy, color: 'bg-violet-500/15 text-violet-800 dark:text-violet-300' },
];
const PASOS = ['Comunidad', 'Unidades', 'Personas', 'Listo'];
const PREFIJO: Record<string, string> = { barrio_cerrado: 'Lote', complejo: 'Dúplex', club: 'Socio' };
const cantidad = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-AR')} ${n === 1 ? uno : varios}`;

/**
 * The first community in four short screens. Each step is saved when it is done, so leaving halfway loses nothing,
 * and the administration can bring the spreadsheet it already has instead of typing.
 */
export default function PrimerosPasos({ existente, onCancelar, onCambio, onTerminar }: {
  existente?: { id: number; nombre: string; tipo: string } | null; onCancelar: () => void; onCambio: () => void | Promise<void>;
  onTerminar: (id: number, area: Area) => void;
}) {
  const id = useId();
  const titulo = useRef<HTMLHeadingElement>(null);
  const [comunidad, setComunidad] = useState(existente ?? null);
  const [paso, setPaso] = useState(existente ? 1 : 0);
  const [datos, setDatos] = useState({ tipo: 'consorcio', nombre: '', direccion: '', localidad: '' });
  const [modo, setModo] = useState<'armar' | 'planilla'>('armar');
  const [edificio, setEdificio] = useState({ pisos: '', porPiso: '', nombres: 'letras' as 'letras' | 'numeros', plantaBaja: false, cocheras: '' });
  const [total, setTotal] = useState('');
  const [quitadas, setQuitadas] = useState<string[]>([]);
  const [iguales, setIguales] = useState(false);
  const [filas, setFilas] = useState<unknown[][] | null>(null);
  const [archivo, setArchivo] = useState('');
  const [prefijar, setPrefijar] = useState(false);
  const [codigos, setCodigos] = useState<string[]>([]);
  const [personas, setPersonas] = useState<PersonaEntrada[]>([]);
  const [persona, setPersona] = useState({ unidad: '', nombre: '', rol: 'propietario', telefono: '' });
  const [guardadas, setGuardadas] = useState({ unidades: 0, personas: 0 });
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const primera = useRef(true);
  // A new screen starts at its title, also for whoever listens to it.
  useEffect(() => { if (primera.current) { primera.current = false; return; } titulo.current?.focus(); }, [paso]);

  const tipo = comunidad?.tipo ?? datos.tipo, voz = vocabularioDe(tipo);
  const lectura = useMemo<Lectura | null>(() => filas ? leerPlanilla(filas, prefijar) : null, [filas, prefijar]);
  const armadas = useMemo<UnidadNueva[]>(() => {
    const lista = tipo === 'consorcio' ? unidadesDeEdificio({ pisos: Number(edificio.pisos), porPiso: Number(edificio.porPiso), nombres: edificio.nombres, plantaBaja: edificio.plantaBaja, cocheras: Number(edificio.cocheras) })
      : unidadesNumeradas(PREFIJO[tipo] ?? 'Unidad', Number(total));
    return lista.filter((unidad) => !quitadas.includes(unidad.codigo));
  }, [tipo, edificio, total, quitadas]);
  const unidades = modo === 'planilla' ? lectura?.unidades ?? [] : armadas;

  const guardar = async (accion: () => Promise<void>) => {
    setOcupado(true); setError(null);
    try { await accion(); } catch (fallo) { setError(mensaje(fallo)); } finally { setOcupado(false); }
  };
  const crear = (event: React.FormEvent) => {
    event.preventDefault();
    void guardar(async () => {
      const body: Record<string, string> = { nombre: datos.nombre.trim(), tipo: datos.tipo };
      if (datos.direccion.trim()) body.direccion = datos.direccion.trim();
      if (datos.localidad.trim()) body.localidad = datos.localidad.trim();
      const r = await panel<{ comunidad: { id: number } }>('/api/v1/comunidades', { method: 'POST', body });
      setComunidad({ id: r.comunidad.id, nombre: body.nombre, tipo: datos.tipo }); setPaso(1); void onCambio();
    });
  };
  const guardarUnidades = () => guardar(async () => {
    const lista = iguales ? partesIguales(unidades) : unidades;
    await panel(`/api/v1/comunidades/${comunidad!.id}/unidades`, { method: 'POST', body: { unidades: lista } });
    setCodigos(lista.map((unidad) => unidad.codigo)); setGuardadas((antes) => ({ ...antes, unidades: lista.length }));
    if (modo === 'planilla') setPersonas(lectura?.personas ?? []);
    setPersona((antes) => ({ ...antes, unidad: lista[0]?.codigo ?? '' }));
    setPaso(2); void onCambio();
  });
  const guardarPersonas = () => guardar(async () => {
    if (personas.length) await panel(`/api/v1/comunidades/${comunidad!.id}/personas`, { method: 'POST', body: { personas } });
    setGuardadas((antes) => ({ ...antes, personas: personas.length })); setPaso(3); void onCambio();
  });
  const elegirArchivo = (elegido: File | undefined) => {
    if (!elegido) return;
    void (async () => {
      setError(null); setArchivo(elegido.name); setFilas(null);
      try { setFilas(await filasDeArchivo(elegido)); } catch { setError('No pudimos leer ese archivo. Probá guardarlo como Excel (.xlsx) o CSV.'); }
    })();
  };
  const sumarPersona = (event: React.FormEvent) => {
    event.preventDefault();
    const { personas: leida, errores } = parsePersonas([persona.unidad, persona.nombre.trim(), persona.rol, persona.telefono.trim()].join('\t'));
    if (errores.length) { setError(errores[0].replace(/^Línea 1: (.)/, (_, letra: string) => letra.toUpperCase())); return; }
    if (personas.some((otra) => otra.unidad === leida[0].unidad && otra.rol === leida[0].rol && otra.nombre.toLowerCase() === leida[0].nombre.toLowerCase())) { setError('Esa persona ya está en la lista.'); return; }
    setError(null); setPersonas([...personas, leida[0]]);
    const siguiente = codigos[codigos.indexOf(persona.unidad) + 1];
    setPersona({ unidad: siguiente ?? persona.unidad, nombre: '', rol: 'propietario', telefono: '' });
    document.getElementById(`${id}-persona`)?.focus();
  };

  const campo = 'mt-1 h-12 text-base';
  const opcion = (activa: boolean) => `min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${activa
    ? 'border-sky-700 bg-sky-700 text-white' : 'border-border bg-background hover:bg-muted'}`;

  return <section aria-labelledby={`${id}-titulo`} className="mb-6 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
    <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Pasos">{PASOS.map((nombre, i) => <li key={nombre} aria-current={i === paso ? 'step' : undefined}>
      <span className={`block h-2 rounded-full transition-colors motion-reduce:transition-none ${i <= paso ? 'bg-sky-600 dark:bg-sky-400' : 'bg-muted'}`} />
      <span className={`mt-2 flex items-center gap-1 text-xs sm:text-sm ${i === paso ? 'font-semibold' : 'text-muted-foreground'}`}>
        {i < paso && <><Check className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" /><span className="sr-only">Hecho: </span></>}{nombre}</span></li>)}</ol>
    <h2 id={`${id}-titulo`} ref={titulo} tabIndex={-1} className="text-2xl font-bold outline-none">
      {['¿Qué administrás?', tipo === 'consorcio' ? `¿Cómo es ${comunidad?.nombre ?? 'el edificio'}?` : `¿Cuántos ${voz.unidades} tiene ${comunidad?.nombre ?? ''}?`,
        `¿Quiénes son los ${voz.vecinos}?`, `${comunidad?.nombre ?? 'La comunidad'} ya está en marcha`][paso]}</h2>

    {paso === 0 && <form onSubmit={crear} className="mt-5 grid gap-5">
      <fieldset><legend className="sr-only">Tipo de comunidad</legend>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{TIPOS.map(({ clave, titulo: nombre, detalle, icono: Icono, color }) => <label key={clave}
          className={`relative cursor-pointer rounded-2xl border-2 p-4 transition focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring ${datos.tipo === clave ? 'border-sky-600 bg-sky-500/10 dark:border-sky-400' : 'border-border hover:bg-muted/50'}`}>
          <input type="radio" name={`${id}-tipo`} className="sr-only" checked={datos.tipo === clave} onChange={() => setDatos({ ...datos, tipo: clave })} />
          <span className={`grid h-12 w-12 place-items-center rounded-xl ${color}`}><Icono className="h-6 w-6" aria-hidden="true" /></span>
          <span className="mt-3 block font-semibold">{nombre}</span><span className="block text-sm text-muted-foreground">{detalle}</span>
          {datos.tipo === clave && <Check className="absolute right-3 top-3 h-5 w-5 text-sky-700 dark:text-sky-300" aria-hidden="true" />}
        </label>)}</div></fieldset>
      <div><Label htmlFor={`${id}-nombre`} className="text-base">Nombre</Label>
        <Input id={`${id}-nombre`} required maxLength={200} className={campo} value={datos.nombre} placeholder={TIPOS.find((t) => t.clave === datos.tipo)?.ejemplo}
          onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} /></div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div><Label htmlFor={`${id}-direccion`} className="text-base">Dirección (opcional)</Label>
          <Input id={`${id}-direccion`} maxLength={300} className={campo} value={datos.direccion} onChange={(e) => setDatos({ ...datos, direccion: e.target.value })} /></div>
        <div><Label htmlFor={`${id}-localidad`} className="text-base">Localidad (opcional)</Label>
          <Input id={`${id}-localidad`} maxLength={120} className={campo} value={datos.localidad} onChange={(e) => setDatos({ ...datos, localidad: e.target.value })} /></div></div>
      <div className="flex flex-wrap gap-3"><Button type="submit" size="lg" disabled={ocupado}>{ocupado ? 'Creando…' : 'Crear y seguir'}</Button>
        <Button type="button" size="lg" variant="ghost" onClick={onCancelar}>Cancelar</Button></div>
    </form>}

    {paso === 1 && <div className="mt-5 grid gap-5">
      <div role="group" aria-label="Cómo cargarlas" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={modo === 'armar'} className={opcion(modo === 'armar')} onClick={() => setModo('armar')}><Wand2 className="mr-2 inline h-4 w-4" aria-hidden="true" />Armarlas solas</button>
        <button type="button" aria-pressed={modo === 'planilla'} className={opcion(modo === 'planilla')} onClick={() => setModo('planilla')}><FileSpreadsheet className="mr-2 inline h-4 w-4" aria-hidden="true" />Traer mi Excel</button></div>
      {modo === 'armar' ? tipo === 'consorcio' ? <>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {([['pisos', 'Pisos', 60], ['porPiso', 'Departamentos por piso', 60], ['cocheras', 'Cocheras (opcional)', 300]] as const).map(([clave, texto, max]) => <div key={clave} className="flex flex-col justify-end">
            <Label htmlFor={`${id}-${clave}`} className="text-base">{texto}</Label>
            <Input id={`${id}-${clave}`} type="number" inputMode="numeric" min={0} max={max} className={campo} value={edificio[clave]} onChange={(e) => { setQuitadas([]); setEdificio({ ...edificio, [clave]: e.target.value }); }} /></div>)}</div>
        <div className="flex flex-wrap items-center gap-2"><div role="group" aria-label="Cómo se llaman" className="flex gap-2">
          <button type="button" aria-pressed={edificio.nombres === 'letras'} className={opcion(edificio.nombres === 'letras')} onClick={() => { setQuitadas([]); setEdificio({ ...edificio, nombres: 'letras' }); }}>1º A, 1º B</button>
          <button type="button" aria-pressed={edificio.nombres === 'numeros'} className={opcion(edificio.nombres === 'numeros')} onClick={() => { setQuitadas([]); setEdificio({ ...edificio, nombres: 'numeros' }); }}>101, 102</button></div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 px-2 text-base"><input type="checkbox" className="h-5 w-5" checked={edificio.plantaBaja} onChange={(e) => setEdificio({ ...edificio, plantaBaja: e.target.checked })} />También hay en planta baja</label></div>
      </> : <div className="max-w-xs"><Label htmlFor={`${id}-total`} className="text-base">Cantidad de {voz.unidades}</Label>
        <Input id={`${id}-total`} type="number" inputMode="numeric" min={0} max={1000} className={campo} value={total} onChange={(e) => { setQuitadas([]); setTotal(e.target.value); }} /></div>
      : <div className="grid gap-3">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-sky-600/60 bg-sky-500/5 p-6 text-center focus-within:outline focus-within:outline-2 focus-within:outline-ring"
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); elegirArchivo(e.dataTransfer.files[0]); }}>
          <Upload className="h-8 w-8 text-sky-700 dark:text-sky-300" aria-hidden="true" /><span className="text-lg font-semibold">{archivo || 'Elegí tu Excel o CSV'}</span>
          <span className="text-sm text-muted-foreground">Leemos unidad, piso, coeficiente, propietario, inquilino, teléfono y email, en cualquier orden.</span>
          <input type="file" className="sr-only" accept=".xlsx,.xls,.ods,.csv" onChange={(e) => { elegirArchivo(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {filas && !lectura && <p role="alert" className="rounded-xl bg-amber-500/15 p-3">No encontramos los títulos de las columnas. La planilla necesita una fila con «Unidad» y, por ejemplo, «Propietario» o «Coeficiente».</p>}
        {lectura && <p role="status" className="text-base font-semibold">Encontramos {cantidad(lectura.unidades.length, 'unidad', 'unidades')} y {cantidad(lectura.personas.length, 'persona', 'personas')}.</p>}
        {lectura && (lectura.sinCodigoDePais > 0 || prefijar) && <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border p-3"><input type="checkbox" className="h-6 w-6 shrink-0" checked={prefijar} onChange={(e) => setPrefijar(e.target.checked)} />
          Los teléfonos de 10 números son celulares de Argentina: agregarles 54 9</label>}
        {!!lectura?.avisos.length && <details className="rounded-xl bg-amber-500/15 p-3"><summary className="cursor-pointer py-2.5 font-semibold">{cantidad(lectura.avisos.length, 'fila para revisar', 'filas para revisar')}</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{lectura.avisos.slice(0, 50).map((aviso, i) => <li key={i}>{aviso}</li>)}</ul></details>}
      </div>}
      {unidades.length > 0 && <div>
        <p className="mb-2 font-semibold" aria-live="polite">{cantidad(unidades.length, voz.unidad, voz.unidades)}{modo === 'armar' && <span className="font-normal text-muted-foreground">. Tocá la que no exista para quitarla.</span>}</p>
        <ul className="flex max-h-56 flex-wrap gap-2 overflow-y-auto p-1">{unidades.map((unidad) => <li key={unidad.codigo}>{modo === 'armar'
          ? <button type="button" aria-label={`Quitar ${unidad.codigo}`} onClick={() => setQuitadas([...quitadas, unidad.codigo])} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-background px-3 text-sm hover:border-destructive focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{unidad.codigo}<X className="h-3.5 w-3.5 opacity-60" aria-hidden="true" /></button>
          : <span className="inline-flex min-h-9 items-center rounded-lg border border-border bg-background px-3 text-sm">{unidad.codigo}</span>}</li>)}</ul>
        {quitadas.length > 0 && modo === 'armar' && <button type="button" className="mt-2 min-h-11 text-sm font-semibold underline" onClick={() => setQuitadas([])}>Volver a poner {cantidad(quitadas.length, 'quitada', 'quitadas')}</button>}
        {!unidades.some((unidad) => unidad.coeficiente) && <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={iguales} onChange={(e) => setIguales(e.target.checked)} />
          <span><b>Todos pagan lo mismo</b><span className="block text-sm text-muted-foreground">Repartimos el 100 % en partes iguales. Si el reglamento fija otros coeficientes, dejalo sin marcar y cargalos después.</span></span></label>}
      </div>}
      <div className="flex flex-wrap gap-3"><Button size="lg" disabled={ocupado || !unidades.length} onClick={() => void guardarUnidades()}>{ocupado ? 'Guardando…' : 'Guardar y seguir'}</Button>
        <Button size="lg" variant="ghost" onClick={() => onTerminar(comunidad!.id, 'resumen')}>Seguir después</Button></div>
    </div>}

    {paso === 2 && <div className="mt-2 grid gap-5">
      <p className="text-muted-foreground">Con el teléfono, el asistente reconoce a cada uno cuando escribe por WhatsApp.</p>
      <form onSubmit={sumarPersona} className="grid items-end gap-3 rounded-2xl border border-border p-4 sm:grid-cols-2 lg:grid-cols-[9rem_1fr_10rem_13rem_auto]">
        <div><Label htmlFor={`${id}-unidad`}>{voz.Unidad}</Label><select id={`${id}-unidad`} className="mt-1 h-12 w-full rounded-md border border-input bg-background px-3" value={persona.unidad} onChange={(e) => setPersona({ ...persona, unidad: e.target.value })}>
          {codigos.map((codigo) => <option key={codigo}>{codigo}</option>)}</select></div>
        <div><Label htmlFor={`${id}-persona`}>Nombre y apellido</Label><Input id={`${id}-persona`} required maxLength={200} className={campo} value={persona.nombre} onChange={(e) => setPersona({ ...persona, nombre: e.target.value })} /></div>
        <div><Label htmlFor={`${id}-rol`}>Es</Label><select id={`${id}-rol`} className="mt-1 h-12 w-full rounded-md border border-input bg-background px-3" value={persona.rol} onChange={(e) => setPersona({ ...persona, rol: e.target.value })}>
          {['propietario', 'inquilino', 'conviviente'].map((rol) => <option key={rol} value={rol}>{ROLES[rol]}</option>)}</select></div>
        <div><Label htmlFor={`${id}-telefono`}>Celular (opcional)</Label><Input id={`${id}-telefono`} type="tel" inputMode="tel" className={campo} placeholder="54 9 11 5555 0101" value={persona.telefono} onChange={(e) => setPersona({ ...persona, telefono: e.target.value })} /></div>
        <Button type="submit" size="lg" variant="secondary"><Plus className="mr-1 h-4 w-4" aria-hidden="true" />Sumar</Button></form>
      {personas.length > 0 && <div><p className="mb-2 font-semibold" aria-live="polite">{cantidad(personas.length, 'persona', 'personas')} para guardar</p>
        <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border">{personas.map((otra, i) => <li key={`${otra.unidad}-${otra.nombre}-${otra.rol}`} className="flex items-center justify-between gap-3 px-4 py-2">
          <span className="min-w-0 break-words"><b>{otra.unidad}</b> {otra.nombre} <span className="text-sm text-muted-foreground">({ROLES[otra.rol]}{otra.telefono ? '' : ', sin celular'})</span></span>
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-muted" aria-label={`Quitar a ${otra.nombre}`} onClick={() => setPersonas(personas.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden="true" /></button></li>)}</ul></div>}
      <div className="flex flex-wrap gap-3"><Button size="lg" disabled={ocupado} onClick={() => void guardarPersonas()}>{ocupado ? 'Guardando…' : personas.length ? 'Guardar y terminar' : 'Los cargo después'}</Button></div>
    </div>}

    {paso === 3 && <div className="mt-4 grid gap-5">
      <dl className="grid grid-cols-2 gap-3 sm:max-w-md">{([[guardadas.unidades, voz.Unidades, Building2], [guardadas.personas, 'Personas', Users]] as [number, string, LucideIcon][]).map(([valor, texto, Icono]) =>
        <div key={texto} className="rounded-2xl bg-emerald-500/15 p-4"><dt className="flex items-center gap-2 text-sm font-semibold"><Icono className="h-4 w-4" aria-hidden="true" />{texto}</dt><dd className="text-4xl font-bold tabular-nums">{valor}</dd></div>)}</dl>
      <p className="text-lg font-semibold">¿Con qué seguimos?</p>
      <div className="grid gap-3 sm:grid-cols-2">{([['expensas', `Cargar los gastos del mes`, `Para calcular las ${voz.expensas}`, Receipt], ['atencion', 'Publicar un aviso', 'Lo ven todos los vecinos en su portal', Megaphone],
        ['vecinos', 'Invitar a los vecinos', 'Cada uno entra a su portal con un enlace', Send], ['resumen', 'Ver el resumen', 'Todo lo de esta comunidad en una pantalla', LayoutDashboard]] as [Area, string, string, LucideIcon][]).map(([area, texto, detalle, Icono]) =>
        <button key={area} type="button" onClick={() => onTerminar(comunidad!.id, area)} className="flex min-h-20 items-center gap-4 rounded-2xl border border-border bg-background p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transform-none">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-800 dark:text-sky-300"><Icono className="h-6 w-6" aria-hidden="true" /></span>
          <span><b className="block">{texto}</b><span className="text-sm text-muted-foreground">{detalle}</span></span></button>)}</div>
    </div>}
    {error && <p role="alert" className="mt-4 rounded-xl border border-destructive/50 bg-destructive/10 p-3 font-medium">{error}</p>}
  </section>;
}
