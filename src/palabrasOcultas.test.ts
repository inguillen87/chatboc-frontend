// @vitest-environment node
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { describe, expect, it } from 'vitest';
import config from '../tailwind.config';

/**
 * Words kept only for a screen reader are out of the flow, but by default they stay at the column where they were
 * written. Far to the right inside a wide table or a row of chips that scrolls sideways, they widen the whole
 * page: on a phone the screen slides sideways (it happened in the ledger of Comunidades, 671 px on a 390 px
 * screen). The Tailwind setup pins them to the left edge. This compiles the real setup and reads the result.
 */
describe('hidden words never widen the page', () => {
  it('pins sr-only to the left edge, in every variant, and leaves a visible skip link alone', async () => {
    const usado = '<a class="sr-only max-lg:sr-only focus:not-sr-only focus:left-4">';
    const { css } = await postcss([tailwindcss({ ...config, content: [{ raw: usado, extension: 'html' }] })])
      .process('@tailwind utilities;', { from: undefined });
    expect(css).toMatch(/\.sr-only\s*\{[^}]*position:\s*absolute/);
    expect(css).toMatch(/\.sr-only\s*\{[^}]*left:\s*0/);
    expect(css).toMatch(/\.max-lg\\:sr-only\s*\{[^}]*left:\s*0/);
    // A link that shows itself on focus says where: nothing here forces it back to the edge.
    expect(css).toMatch(/\.focus\\:left-4:focus\s*\{[^}]*left:\s*1rem/);
    expect(css).not.toMatch(/not-sr-only[^{]*\{[^}]*left:/);
  });
});
