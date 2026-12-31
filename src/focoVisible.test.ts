import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const leer = (archivo: string) => readFileSync(resolve(process.cwd(), archivo), 'utf8');
const css = leer('src/index.css').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every rule whose selector mentions :focus-visible, with its declarations. */
const reglasDeFoco = [...css.matchAll(/([^{}]*:focus-visible[^{}]*)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), cuerpo: m[2] }));

describe('el foco del teclado se ve', () => {
  it('uses a solid ring by default: at 72 % it fell below 3:1 on the dark sections of the public pages', () => {
    const base = reglasDeFoco.find((r) => r.selector === ':focus-visible');
    expect(base, 'regla global :focus-visible').toBeTruthy();
    expect(base!.cuerpo).toMatch(/outline:\s*3px solid hsl\(var\(--ring\)\);/);
  });

  it('never draws a focus outline in a translucent colour', () => {
    const translucidas = reglasDeFoco
      .filter((r) => /outline(-color)?\s*:[^;]*(\/\s*0?\.\d+\s*\)|rgba\([^)]*,\s*0?\.\d+\s*\))/.test(r.cuerpo))
      .map((r) => r.selector);
    expect(translucidas).toEqual([]);
  });

  it('gives the assistant launcher its own two-tone mark, outside on a page and inside the embedded frame', () => {
    const lanzador = reglasDeFoco.filter((r) => r.selector.includes('.chatboc-agent-launcher'));
    expect(lanzador.some((r) => /box-shadow:[^;]*#ffffff[^;]*hsl\(var\(--ring\)\)\s*!important/.test(r.cuerpo))).toBe(true);
    expect(lanzador.some((r) => r.selector.includes('[data-launcher-mode="iframe"]') && /outline-offset:\s*-4px/.test(r.cuerpo))).toBe(true);
    // the ring utility the inline shadow used to paint over must not come back
    const widget = leer('src/components/chat/ChatWidgetInner.tsx');
    const estilos = widget.slice(widget.indexOf('const commonButtonStyles'), widget.indexOf('const commonButtonStyles') + 600);
    expect(estilos).not.toMatch(/focus-visible:outline-none/);
    expect(widget).toMatch(/data-launcher-mode=\{mode\}/);
  });

  it('never uses a translucent ring as the focus mark of a component (ring-primary/40 is 1.8:1 on white)', () => {
    const fuentes = Object.entries(import.meta.glob('/src/**/*.tsx', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>)
      .filter(([ruta]) => !ruta.includes('.test.'));
    expect(fuentes.length).toBeGreaterThan(500);
    const translucidos = fuentes.flatMap(([ruta, texto]) =>
      [...texto.matchAll(/focus(?:-visible)?:(?:ring|outline)-[a-zA-Z0-9#[\]()_-]+\/\d+/g)].map((m) => `${ruta.replace('/src/', '')}: ${m[0]}`));
    expect(translucidos).toEqual([]);
  });

  it('does not take the outline away without putting another mark in its place', () => {
    // Reviewed one by one: headings that only receive focus from code, floating panels, and fields whose
    // wrapper paints the mark (focus-within). A new file here means a keyboard stop nobody can see.
    const revisados = new Set([
      'components/ui/command.tsx', 'components/ui/hover-card.tsx', 'components/ui/popover.tsx', 'components/ui/chart.tsx',
      'components/ui/MiniChatWidgetPreview.tsx', 'components/demo/WhatsappChatSimulator.tsx', 'pages/InternalUsers.tsx',
      'pages/admin/comunidades/Atajos.tsx', 'pages/admin/comunidades/PrimerosPasos.tsx', 'pages/colegios/DemoColegio.tsx',
      'pages/comercios/DemoComercio.tsx', 'pages/comunidades/DemoPropia.tsx', 'pages/gobiernos/DemoCiudad.tsx',
    ]);
    const fuentes = Object.entries(import.meta.glob('/src/**/*.tsx', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>)
      .filter(([ruta]) => !ruta.includes('.test.'));
    const sinMarca = new Set<string>();
    for (const [ruta, texto] of fuentes) {
      for (const m of texto.matchAll(/(["'`])((?:(?!\1)[^\\\n]){10,900})\1/g)) {
        const clases = m[2];
        if (!/(?<![\w-])(?:focus(?:-visible)?:)?outline-none(?![\w-])/.test(clases)) continue;
        if (/focus(?:-visible|-within)?:(?:ring|border|bg|shadow|outline-(?!none)|underline|text-|scale|brightness)|peer-focus|group-focus|focus-within:/.test(clases)) continue;
        sinMarca.add(ruta.replace('/src/', ''));
      }
    }
    expect([...sinMarca].filter((ruta) => !revisados.has(ruta))).toEqual([]);
  });

  it('keeps a folded guide out of reach of the keyboard and lets it step aside', () => {
    expect(css).toMatch(/\.chatboc-scroll-guide--compact \.chatboc-scroll-guide__bubble \{[^}]*visibility:\s*hidden;/);
    expect(css).toMatch(/\.chatboc-scroll-guide--aside \{[^}]*visibility:\s*hidden;/);
  });
});
