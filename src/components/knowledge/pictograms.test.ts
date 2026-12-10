import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { pictogramFor, PICTOGRAM_CREDIT } from './pictograms';

describe('pictograms', () => {
  it('maps the emoji the content uses to a bundled Mulberry file, ignoring the variation selector', () => {
    for (const emoji of ['🪪', '💳', '💼', '🔌', '🥫', '🤝', '🏛️', '🗓️', '♿']) {
      const path = pictogramFor(emoji);
      expect(path, emoji).toMatch(/^\/pictograms\/mulberry\/[\w]+\.svg$/);
      expect(existsSync(`public${path}`), path!).toBe(true);
    }
    expect(pictogramFor('⚖️')).toBeNull();
    expect(pictogramFor(null)).toBeNull();
  });

  it('keeps the licence and the credit with the files', () => {
    expect(readFileSync('public/pictograms/mulberry/LICENSE.txt', 'utf8')).toContain('Attribution-Share Alike');
    expect(PICTOGRAM_CREDIT.text).toContain('CC BY-SA 4.0');
  });
});
