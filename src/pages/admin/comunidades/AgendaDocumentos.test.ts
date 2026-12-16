import { describe, expect, it } from 'vitest';
import { diaCorto } from './AgendaDocumentos';

describe('agenda', () => {
  it('muestra el día grande y el mes corto', () => {
    expect(diaCorto('2026-12-16').dia).toBe(16);
    expect(diaCorto('2026-12-16').mes.toLowerCase()).toContain('dic');
  });
});
