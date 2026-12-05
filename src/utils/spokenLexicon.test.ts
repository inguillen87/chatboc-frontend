import { describe, expect, it } from 'vitest';
import { spokenText } from './spokenLexicon';

describe('spoken lexicon', () => {
  it('reads local words as people say them and drops pictograms', () => {
    expect(spokenText('🪪 El CUD se tramita en la UATID de Tolhuin.')).toBe('El Cud se tramita en la Uatid de Tolhuín.');
  });
  it('changes whole words only', () => {
    expect(spokenText('CUDA y UATIDES, tolhuinense, CUD-1')).toBe('CUDA y UATIDES, tolhuinense, CUD-1');
  });
});
