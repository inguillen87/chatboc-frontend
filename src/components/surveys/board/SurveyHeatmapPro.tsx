import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

import type { SurveyHeatmapPoint } from '@/types/encuestas';
import { cn } from '@/lib/utils';

const DARK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const SOURCE = 'survey-points';

export interface HeatmapOption {
  label: string;
  color: string;
}

const featureCollection = (points: SurveyHeatmapPoint[]) => ({
  type: 'FeatureCollection' as const,
  features: points
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .map((p) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
      properties: { categoria: String(p.categoria ?? '').trim().toLowerCase(), weight: Number(p.respuestas ?? p.weight ?? 1) || 1 },
    })),
});

/**
 * A professional heat map: dark vector basemap, continuous density that turns into colored
 * dots as you zoom in, and a filter to see where each option is strongest.
 */
export function SurveyHeatmapPro({
  points,
  options,
  className,
}: {
  points: SurveyHeatmapPoint[];
  options: HeatmapOption[];
  className?: string;
}) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const framed = useRef(false);
  const [failed, setFailed] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const data = useMemo(() => featureCollection(points), [points]);
  const colorMatch = useMemo(() => {
    const pairs = options.flatMap((option) => [option.label.trim().toLowerCase(), option.color]);
    return pairs.length ? (['match', ['get', 'categoria'], ...pairs, '#94a3b8'] as unknown) : '#38bdf8';
  }, [options]);

  useEffect(() => {
    if (!container.current || map.current) return;
    let instance: MapLibreMap;
    try {
      instance = new maplibregl.Map({
        container: container.current,
        style: DARK_STYLE,
        center: [-68.85, -32.89],
        zoom: 11,
        attributionControl: { compact: true },
        cooperativeGestures: true,
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = instance;
    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    instance.on('error', () => undefined);
    instance.on('load', () => {
      instance.addSource(SOURCE, { type: 'geojson', data: featureCollection([]) });
      instance.addLayer({
        id: 'survey-heat',
        type: 'heatmap',
        source: SOURCE,
        maxzoom: 16,
        paint: {
          'heatmap-weight': ['interpolate', ['linear'], ['get', 'weight'], 0, 0, 1, 0.45, 5, 1],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 9, 0.9, 12, 1.25, 15, 2],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 9, 14, 12, 22, 14, 34, 16, 48],
          'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.9, 16, 0.15],
          'heatmap-color': [
            'interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(15,23,42,0)',
            0.15, 'rgba(37,99,235,0.55)',
            0.35, 'rgba(6,182,212,0.75)',
            0.55, 'rgba(250,204,21,0.85)',
            0.75, 'rgba(249,115,22,0.92)',
            1, 'rgba(239,68,68,1)',
          ],
        },
      });
      instance.addLayer({
        id: 'survey-dots',
        type: 'circle',
        source: SOURCE,
        minzoom: 12.5,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12.5, 2.5, 16, 7],
          'circle-color': '#38bdf8',
          'circle-stroke-color': 'rgba(15,23,42,0.9)',
          'circle-stroke-width': 1,
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 13.5, 0.95],
        },
      });
      setReady(true);
    });
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    (instance.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(data);
    instance.setPaintProperty('survey-dots', 'circle-color', colorMatch as never);
    const coords = data.features.map((f) => f.geometry.coordinates);
    // Frame the city once; later live updates keep the view the presenter chose.
    if (coords.length && !framed.current) {
      framed.current = true;
      const bounds = coords.reduce(
        (acc, [lng, lat]) => acc.extend([lng, lat]),
        new maplibregl.LngLatBounds(coords[0] as [number, number], coords[0] as [number, number]),
      );
      instance.fitBounds(bounds, { padding: 48, maxZoom: 13.5, duration: 900 });
    }
  }, [ready, data, colorMatch]);

  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    const filter = focus ? (['==', ['get', 'categoria'], focus.trim().toLowerCase()] as never) : null;
    instance.setFilter('survey-heat', filter);
    instance.setFilter('survey-dots', filter);
  }, [ready, focus]);

  const total = data.features.length;
  return (
    <div className={cn('relative overflow-hidden rounded-2xl border border-white/10 bg-[#0e1626]', className)}>
      <div ref={container} className="h-full min-h-[380px] w-full" role="img"
        aria-label={`Mapa de calor con ${total} respuestas ubicadas`} />
      {failed ? (
        <p className="absolute inset-0 grid place-items-center text-sm text-slate-300">
          Este navegador no puede mostrar mapas vectoriales.
        </p>
      ) : null}
      <div className="pointer-events-none absolute left-3 right-14 top-3 flex flex-wrap gap-1.5">
        {[{ label: 'Todas', color: '#e2e8f0' }, ...options].map((option) => {
          const value = option.label === 'Todas' ? null : option.label;
          const active = focus === value;
          return (
            <button
              key={option.label}
              type="button"
              onClick={() => setFocus(value)}
              aria-pressed={active}
              className={cn(
                'pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium backdrop-blur transition-colors',
                active ? 'border-white/60 bg-white/20 text-white' : 'border-white/15 bg-slate-950/55 text-slate-200 hover:bg-slate-900/80',
              )}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: option.color }} />
              {option.label}
            </button>
          );
        })}
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-white/10 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-300 backdrop-blur">
        <p className="mb-1 font-medium text-slate-100">Concentración de respuestas</p>
        <div className="h-1.5 w-40 rounded-full" style={{
          background: 'linear-gradient(90deg, rgba(37,99,235,.6), rgba(6,182,212,.8), rgba(250,204,21,.9), rgba(249,115,22,.95), rgb(239,68,68))',
        }} />
        <div className="mt-0.5 flex justify-between"><span>Baja</span><span>Alta</span></div>
      </div>
      <p className="pointer-events-none absolute bottom-3 right-3 rounded-md bg-slate-950/70 px-2 py-1 text-[11px] text-slate-300">
        {total} respuestas ubicadas · acercá para ver cada una
      </p>
    </div>
  );
}

export default SurveyHeatmapPro;
