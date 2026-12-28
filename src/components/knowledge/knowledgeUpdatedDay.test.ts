import { describe, expect, it } from 'vitest';
import { isKnowledgeNode, knowledgeUpdatedDay } from './institutionalAssistantContract';

describe('the day an answer last changed', () => {
  it('is written in words, as a person reads a date', () => {
    expect(knowledgeUpdatedDay('2026-12-28')).toBe('28 de diciembre de 2026');
    expect(knowledgeUpdatedDay('2026-01-05')).toBe('5 de enero de 2026');
  });

  it('shows nothing for anything that is not a real plain date', () => {
    for (const value of [undefined, null, '', '28/12/2026', '2026-12-28T03:11:00Z', '2026-13-01', '2026-02-31', 20261228])
      expect(knowledgeUpdatedDay(value)).toBe('');
  });

  it('an answer with or without its date is still a valid answer', () => {
    const node = { id: 'validity', title: 'Vigencia', text: 'Texto.', actions: [], links: [],
      sources: [{ id: 'a', title: 'Fuente', sha256: 'a'.repeat(64), page_count: 1, pages: [1], url: null }] };
    expect(isKnowledgeNode(node)).toBe(true);
    expect(isKnowledgeNode({ ...node, updated_at: '2026-12-28', updated_by: 'correction' })).toBe(true);
  });
});
