import { describe, expect, it } from 'vitest';
import { hasAssistantQuery } from './AppAccessibility';

describe('«Ir a la consulta» skip link', () => {
  it('is offered where the page opens with the query box', () => {
    expect(hasAssistantQuery('/t/tierra-del-fuego')).toBe(true);
    expect(hasAssistantQuery('/t/tierra-del-fuego/')).toBe(true);
    expect(hasAssistantQuery('/iframe/asistente/tierra-del-fuego')).toBe(true);
    expect(hasAssistantQuery('/t/tierra-del-fuego/reclamos/nuevo')).toBe(false);
    expect(hasAssistantQuery('/admin/knowledge')).toBe(false);
  });
});
