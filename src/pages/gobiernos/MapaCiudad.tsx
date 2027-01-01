import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ESTADOS, TIPOS, elegirPuntos, esCalle, type Ciudad, type EstadoReclamo, type Punto, type Reclamo, type TipoReclamo } from './demoCiudad';

const COLOR: Record<EstadoReclamo, string> = { nuevo: '#b91c1c', en_camino: '#b45309', resuelto: '#047857' };
const SIGNO: Record<TipoReclamo, string> = { luz: '💡', bache: '🚧', basura: '🗑️', arbol: '🌳' };
const LUGARES = 24;

/** The visitor's real town. The same claims are listed beside it, so the map is never the only way in. */
export default function MapaCiudad({ ciudad, reclamos, elegido, onElegir, quieto, oscuro }: {
  ciudad: Ciudad; reclamos: Reclamo[]; elegido: number | null; onElegir: (id: number) => void; quieto: boolean; oscuro: boolean;
}) {
  const caja = useRef<HTMLDivElement>(null), mapa = useRef<maplibregl.Map | null>(null);
  const marcas = useRef(new Map<number, maplibregl.Marker>());
  const elegir = useRef(onElegir); elegir.current = onElegir;
  const [puntos, setPuntos] = useState<Punto[] | null>(null);
  const [fallo, setFallo] = useState(false);
  // On a phone the map starts behind another tab: it is drawn when it first has room, because the claims are placed on the streets in view.
  const [conLugar, setConLugar] = useState(false);
  useEffect(() => {
    if (conLugar || !caja.current) return undefined;
    if (typeof ResizeObserver === 'undefined') { setConLugar(true); return undefined; }
    const mirar = new ResizeObserver(([entrada]) => { if (entrada.contentRect.width > 0) setConLugar(true); });
    mirar.observe(caja.current);
    return () => mirar.disconnect();
  }, [conLugar]);

  useEffect(() => {
    if (!caja.current || !conLugar) return undefined;
    let vivo = true, listo = false;
    const actuales = marcas.current;
    try {
      const centro: Punto = [ciudad.lng, ciudad.lat];
      const m = new maplibregl.Map({ container: caja.current, style: `https://basemaps.cartocdn.com/gl/${oscuro ? 'dark-matter' : 'voyager'}-gl-style/style.json`,
        center: centro, zoom: 13.6, attributionControl: { compact: true }, cooperativeGestures: true,
        locale: { 'CooperativeGesturesHandler.WindowsHelpText': 'Usá Ctrl y la rueda para acercar el mapa', 'CooperativeGesturesHandler.MacHelpText': 'Usá ⌘ y la rueda para acercar el mapa',
          'CooperativeGesturesHandler.MobileHelpText': 'Usá dos dedos para mover el mapa', 'NavigationControl.ZoomIn': 'Acercar', 'NavigationControl.ZoomOut': 'Alejar', 'Map.Title': `Mapa de ${ciudad.nombre}` } });
      mapa.current = m;
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      m.once('idle', () => {
        if (!vivo) return;
        listo = true;
        const capas = (nombres: RegExp, tipo: string) => m.getStyle().layers.filter((capa) => capa.type === tipo && nombres.test(String((capa as { 'source-layer'?: string })['source-layer'] ?? ''))).map((capa) => capa.id);
        const calles = capas(/^(transportation|roads)$/, 'line'), agua = capas(/^(water|ocean)$/, 'fill');
        const esquinas: Punto[] = [];
        for (const calle of calles.length ? m.queryRenderedFeatures({ layers: calles }) : []) {
          if (!esCalle(calle.properties)) continue;
          const lineas = calle.geometry.type === 'LineString' ? [calle.geometry.coordinates] : calle.geometry.type === 'MultiLineString' ? calle.geometry.coordinates : [];
          for (const linea of lineas) if (linea.length) esquinas.push(linea[Math.floor(linea.length / 2)] as Punto);
        }
        setPuntos(elegirPuntos(centro, esquinas, LUGARES, (p) => !agua.length || !m.queryRenderedFeatures(m.project(p), { layers: agua }).length));
      });
      m.on('error', () => { if (vivo && !listo) setFallo(true); });
    } catch { setFallo(true); }
    return () => { vivo = false; actuales.forEach((marca) => marca.remove()); actuales.clear(); mapa.current?.remove(); mapa.current = null; setPuntos(null); };
  }, [ciudad, oscuro, conLugar]);

  useEffect(() => {
    const m = mapa.current;
    if (!m || !puntos) return;
    for (const reclamo of reclamos) {
      let marca = marcas.current.get(reclamo.id);
      if (!marca) {
        const boton = document.createElement('button'); boton.type = 'button';
        boton.className = 'grid h-11 w-11 place-items-center rounded-full border-4 bg-white text-xl shadow-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-sky-600';
        boton.addEventListener('click', () => elegir.current(reclamo.id));
        const signo = document.createElement('span'); signo.textContent = SIGNO[reclamo.tipo]; signo.setAttribute('aria-hidden', 'true'); boton.append(signo);
        marca = new maplibregl.Marker({ element: boton }).setLngLat(puntos[(reclamo.id - 1) % puntos.length]).addTo(m);
        marcas.current.set(reclamo.id, marca);
        if (!quieto) signo.animate([{ transform: 'translateY(-40px) scale(1.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, easing: 'cubic-bezier(.2,1.4,.4,1)' });
      }
      const boton = marca.getElement();
      boton.style.borderColor = COLOR[reclamo.estado]; boton.style.zIndex = elegido === reclamo.id ? '2' : '1';
      boton.style.boxShadow = elegido === reclamo.id ? `0 0 0 6px ${COLOR[reclamo.estado]}66` : '';
      boton.setAttribute('aria-label', `Reclamo ${reclamo.id}: ${TIPOS[reclamo.tipo].titulo}, ${ESTADOS[reclamo.estado].toLowerCase()}`);
      boton.setAttribute('aria-pressed', String(elegido === reclamo.id));
    }
  }, [reclamos, puntos, elegido, quieto]);

  useEffect(() => {
    const lugar = elegido && puntos ? puntos[(elegido - 1) % puntos.length] : null;
    if (lugar) mapa.current?.easeTo({ center: lugar, duration: quieto ? 0 : 700 });
  }, [elegido, puntos, quieto]);

  return fallo ? <p className="grid h-40 place-items-center rounded-3xl bg-white p-6 text-center dark:bg-slate-900">No pudimos cargar el mapa. Abajo tenés la lista completa.</p>
    : <div className="relative"><div ref={caja} className="h-[40dvh] min-h-64 overflow-hidden rounded-3xl bg-slate-200 shadow-sm dark:bg-slate-800 lg:h-72" />
      <p role="status" className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center">{!puntos && <span className="inline-flex items-center gap-2 rounded-full bg-[#0B1B3A] px-5 py-3 font-bold text-white shadow-lg"><Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />Cargando el mapa de {ciudad.nombre}</span>}</p></div>;
}
