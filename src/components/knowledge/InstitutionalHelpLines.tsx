import { useEffect, useRef } from 'react';
import { PhoneCall, X } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint } from './institutionalAssistantContract';
import { parseHelpLines, type HelpLine } from './KnowledgeHelpLines';

const ASKS = new Set(['ayuda', 'emergencia', 'emergencias', 'urgencia', 'urgencias', 'necesito ayuda', 'telefonos utiles', 'telefonos de ayuda',
  'telefonos de emergencia', 'numeros de emergencia', 'numeros utiles', 'lineas de ayuda', 'linea de ayuda']);

/** True when a short message is, whole, a request for help phones. The same rule the server applies on WhatsApp. */
export function asksForHelpLines(question: string): boolean {
  if (question.length > 40) return false;
  return ASKS.has(question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim());
}

/** The phones this organization loaded, or an empty list when it loaded none or they cannot be read. Never throws. */
export async function readHelpLines(tenantSlug: string): Promise<HelpLine[]> {
  try {
    return parseHelpLines(await apiFetch(knowledgeEndpoint(tenantSlug, 'public').replace(/\/institutional-assistant$/, '/help-lines'),
      { tenantSlug, singleAttempt: true, omitEntityToken: true, omitChatSessionId: true }));
  } catch { return []; }
}

/** The answer to «ayuda» in the reader: each phone is a link that dials it. Takes the focus so a screen reader hears it. */
export default function InstitutionalHelpLines({ lines, onClose }: { lines: HelpLine[]; onClose: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, [lines]);
  return <section aria-labelledby="telefonos-de-ayuda" className="institutional-assistant__notice" data-testid="help-lines-answer">
    <h3 id="telefonos-de-ayuda" ref={title} tabIndex={-1} style={{ display: 'flex', alignItems: 'center', gap: '.5em', margin: 0 }}><PhoneCall size={18} aria-hidden="true" />Teléfonos de ayuda</h3>
    <ul style={{ listStyle: 'none', padding: 0, margin: '.75em 0', display: 'grid', gap: '.5em' }}>{lines.map((line) => <li key={line.phone}>
      <a href={`tel:${line.phone.replace(/[^0-9+]/g, '')}`} style={{ display: 'inline-flex', minHeight: 44, alignItems: 'center', fontWeight: 700, textDecoration: 'underline' }}>{line.phone}</a>
      <span>: {line.name}{line.note ? ` (${line.note})` : ''}.</span></li>)}</ul>
    <p style={{ margin: 0 }}>Si alguien está en peligro ahora, llamá ya.</p>
    <button type="button" onClick={onClose} style={{ marginTop: '.75em', minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: '.4em' }}><X size={16} aria-hidden="true" />Cerrar y seguir consultando</button>
  </section>;
}
