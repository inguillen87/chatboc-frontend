import { describe, expect, it } from 'vitest';

/**
 * A switch, a selector or a field without a name is announced as just «interruptor» or «editar texto»: whoever
 * listens to the screen cannot know what is being changed (WCAG 1.3.1 and 4.1.2). Each one carries its own name,
 * an id its label points at, or sits inside the label that names it.
 */
const CONTROL = /<(Input|input|Textarea|textarea|select|Switch|SelectTrigger)\b/g;
const CON_NOMBRE = /aria-label|aria-labelledby|\bid=|\{\.\.\.|\btype="hidden"|\bhidden\b|type=\{?"(checkbox|radio|file|submit|button)|aria-hidden/;
const ENVOLTORIOS = ['label', 'Campo', 'FormControl', 'Field', 'Dato'];

const etiquetaCompleta = (texto: string, desde: number) => {
  let llaves = 0;
  let i = desde;
  for (; i < texto.length; i += 1) {
    if (texto[i] === '{') llaves += 1;
    else if (texto[i] === '}') llaves -= 1;
    else if (texto[i] === '>' && llaves === 0 && texto[i - 1] !== '=') break;
  }
  return texto.slice(desde, i);
};

describe('los controles tienen nombre', () => {
  it('names every switch, selector and field of the platform', () => {
    const fuentes = Object.entries(import.meta.glob('/src/**/*.tsx', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>)
      .filter(([ruta]) => !ruta.includes('.test.') && !ruta.startsWith('/src/components/ui/'));
    expect(fuentes.length).toBeGreaterThan(500);
    const sinNombre = fuentes.flatMap(([ruta, texto]) => [...texto.matchAll(CONTROL)].flatMap((m) => {
      if (CON_NOMBRE.test(etiquetaCompleta(texto, m.index!))) return [];
      const antes = texto.slice(Math.max(0, m.index! - 2000), m.index);
      const abre = Math.max(...ENVOLTORIOS.map((e) => antes.lastIndexOf(`<${e}`)));
      const cierra = Math.max(...ENVOLTORIOS.map((e) => antes.lastIndexOf(`</${e}>`)));
      return abre > cierra ? [] : [`${ruta}:${texto.slice(0, m.index).split('\n').length} <${m[1]}>`];
    }));
    expect(sinNombre).toEqual([]);
  });
});
