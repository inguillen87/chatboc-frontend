import { expect, it } from 'vitest';
import { filtrosDeVista } from './vistaBandeja';

it.each([
  [{ assigned: 'none' }, { agent: 'unassigned' }],
  [{ category: 'Bacheo', assigned: 'none' }, { area: 'Bacheo', agent: 'unassigned' }],
  [{ unread: true }, { unread: 'unread' }], [{ sla: 'risk' }, { sla: 'risk' }], [{ agent_id: 12 }, { agent: '12' }],
  [{ agent: 'ana', assigned: 'none' }, { agent: 'ana' }], [{ canal: 'web', estado: 'nuevo', prioridad: 'alta' }, { channel: 'web', status: 'nuevo', priority: 'alta' }],
  [{ assigned: 'someone', otra: 1 }, {}], [undefined, {}], [null, {}],
])('translates %j to the filters of the tray', (query, filtros) => expect(filtrosDeVista(query)).toEqual(filtros));
