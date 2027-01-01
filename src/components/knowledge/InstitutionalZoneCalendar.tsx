import { useEffect, useRef, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint } from './institutionalAssistantContract';

import {H3} from './niveles';
export type ZoneLine = { service: string; when: string };
export type Zone = { name: string; lines: ZoneLine[] };

/** What a person may ask about, and the words in a line's service that belong to it (none: every line). The server's table. */
const TOPICS: Record<string, string[]> = {
  recoleccion: ['recolec', 'residu', 'basura'], basura: ['recolec', 'residu', 'basura'], residuos: ['recolec', 'residu', 'basura'],
  poda: ['poda'], cortes: ['corte'], corte: ['corte'], 'mi cuadra': [], 'mi zona': [], 'mi barrio': [], 'que pasa en mi cuadra': [],
};
const ASK = new RegExp(`^(${Object.keys(TOPICS).sort((a, b) => b.length - a.length).join('|')})(?: (?:en|de|del|para))?(?: (?:el|la|los|las))?(?: (?:zona|barrio))?(?: (.+))?$`);
export const plain = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const text = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= limit;

/** Accept only a calendar in the shape the reader and the panel know how to show. */
export function parseZoneCalendar(value: unknown): Zone[] {
  const zones = (value as { zones?: unknown } | null)?.zones;
  if (!Array.isArray(zones) || zones.length > 40 || !zones.every((zone) => zone && text((zone as Zone).name, 40) && Array.isArray((zone as Zone).lines)
    && (zone as Zone).lines.length > 0 && (zone as Zone).lines.length <= 8
    && (zone as Zone).lines.every((line) => line && text(line.service, 40) && text(line.when, 120)))) throw new Error('zone_calendar_invalid');
  return zones.map((zone: Zone) => ({ name: zone.name, lines: zone.lines.map((line) => ({ service: line.service, when: line.when })) }));
}

/** The topic a short message asks about, when the whole message is that question. Cheap: no request is made for anything else. */
export function zoneQuestion(question: string): { topic: string; rest: string | null } | null {
  if (question.length > 80) return null;
  const match = ASK.exec(plain(question));
  return match ? { topic: match[1], rest: match[2] ?? null } : null;
}

/** The lines of a zone that belong to the topic; every line when none does. */
export function zoneLines(zone: Zone, topic: string): ZoneLine[] {
  const wanted = TOPICS[topic] ?? [];
  const found = zone.lines.filter((line) => wanted.some((word) => plain(line.service).includes(word)));
  return found.length ? found : zone.lines;
}

/** What to show for a question: one zone, the choice of zone, or nothing (the question follows its usual path). */
export function zoneAnswer(zones: Zone[], question: string): { topic: string; zone: Zone | null } | null {
  const asked = zones.length ? zoneQuestion(question) : null;
  if (!asked) return null;
  if (!asked.rest) return { topic: asked.topic, zone: null };
  const rest = asked.rest;
  const zone = zones.find((candidate) => plain(candidate.name) === rest)
    ?? zones.find((candidate) => rest.split(' ').includes(plain(candidate.name)) || plain(candidate.name).split(' ').includes(rest));
  return zone ? { topic: asked.topic, zone } : null;
}

/** The zones this organization loaded, or an empty list when it loaded none or they cannot be read. Never throws. */
export async function readZoneCalendar(tenantSlug: string): Promise<Zone[]> {
  try {
    return parseZoneCalendar(await apiFetch(knowledgeEndpoint(tenantSlug, 'public').replace(/\/institutional-assistant$/, '/zone-calendar'),
      { tenantSlug, singleAttempt: true, omitEntityToken: true, omitChatSessionId: true }));
  } catch { return []; }
}

/**
 * The answer to «recolección Centro» in the reader. Without a zone in the question it offers the zones as buttons,
 * so nobody has to type a name exactly. The title takes the focus so a screen reader hears the answer.
 */
export default function InstitutionalZoneCalendar({ zones, topic, zone, onClose }: { zones: Zone[]; topic: string; zone: Zone | null; onClose: () => void }) {
  const [chosen, setChosen] = useState<Zone | null>(zone);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { setChosen(zone); }, [zone, zones, topic]);
  useEffect(() => { title.current?.focus(); }, [chosen, zones, topic]);
  return <section aria-labelledby="que-pasa-en-mi-zona" className="institutional-assistant__notice institutional-assistant__local" data-testid="zone-calendar-answer">
    <H3 id="que-pasa-en-mi-zona" ref={title} tabIndex={-1} style={{ display: 'flex', alignItems: 'center', gap: '.5em', margin: 0 }}>
      <CalendarDays size={18} aria-hidden="true" />{chosen ? `Zona ${chosen.name}` : '¿De qué zona?'}</H3>
    {chosen ? <ul style={{ listStyle: 'none', padding: 0, margin: '.75em 0', display: 'grid', gap: '.4em' }}>
      {zoneLines(chosen, topic).map((line) => <li key={line.service}><strong>{line.service}:</strong> {line.when}.</li>)}</ul>
      : <ul className="institutional-assistant__local-choices" style={{ listStyle: 'none', padding: 0, margin: '.75em 0', display: 'flex', flexWrap: 'wrap', gap: '.5em' }}>
        {zones.map((candidate) => <li key={candidate.name}><button type="button" onClick={() => setChosen(candidate)}>{candidate.name}</button></li>)}</ul>}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5em' }}>
      {chosen && zones.length > 1 ? <button type="button" onClick={() => setChosen(null)}>Ver otra zona</button> : null}
      <button type="button" onClick={onClose}><X size={16} aria-hidden="true" />Cerrar y seguir consultando</button>
    </div>
  </section>;
}
