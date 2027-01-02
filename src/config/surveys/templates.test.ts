import { describe, expect, it } from 'vitest';

import { ALL_SURVEY_TEMPLATES, buildDraftFromTemplate } from './templates';

describe('plantillas de encuestas', () => {
  it('never leaves the mark of the template or a past year in a survey', () => {
    for (const plantilla of ALL_SURVEY_TEMPLATES) {
      for (const municipality of [undefined, '  ', 'Ciudad Ejemplo']) {
        const borrador = JSON.stringify({ ...buildDraftFromTemplate(plantilla, { municipality }), slug: '', inicio_at: '', fin_at: '' });
        expect(borrador, plantilla.slug).not.toContain('{{');
        expect(borrador, plantilla.slug).not.toMatch(/\b202[0-6]\b/);
      }
    }
  });
});
