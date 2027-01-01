/** Filters of the case tray, by the names it uses in the address bar. */
export type FiltrosBandeja = Partial<Record<'channel' | 'status' | 'area' | 'agent' | 'priority' | 'sla' | 'unread', string>>;

/**
 * What the service recommends looking at, in the words of the tray. The service says «assigned: none» or
 * «category»; the tray filters by «agent: unassigned» and «area». One translation, so the home and the tray agree.
 */
export function filtrosDeVista(query?: Record<string, unknown> | null): FiltrosBandeja {
  if (!query) return {};
  const leer = (...claves: string[]) => claves.map((clave) => query[clave]).find((valor) => valor !== undefined && valor !== null && valor !== '');
  const filtros: FiltrosBandeja = {};
  const poner = (clave: keyof FiltrosBandeja, valor: unknown) => { if (valor !== undefined) filtros[clave] = String(valor); };
  const asignado = leer('assigned', 'responsable');
  const sinNadie = asignado !== undefined && ['none', 'unassigned', 'sin_responsable'].includes(String(asignado).trim().toLowerCase());
  poner('channel', leer('channel', 'canal'));
  poner('status', leer('status', 'estado'));
  poner('area', leer('area', 'category', 'categoria'));
  poner('agent', leer('agent', 'assignee', 'assigned_agent', 'agent_id') ?? (sinNadie ? 'unassigned' : undefined));
  poner('priority', leer('priority', 'prioridad'));
  poner('sla', leer('sla', 'sla_status'));
  const lectura = leer('unread', 'no_leidos');
  poner('unread', lectura === true || lectura === 'true' ? 'unread' : lectura);
  return filtros;
}
