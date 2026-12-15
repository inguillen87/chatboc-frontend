import { describe, expect, it } from 'vitest';
import { lecturaTexto } from './LecturasAviso';

describe('lectura de avisos', () => {
  it('lo dice en palabras', () => {
    expect(lecturaTexto(0, 13, 'unidades')).toBe('Todavía nadie lo vio por el chat');
    expect(lecturaTexto(7, 13, 'unidades')).toBe('Lo vieron 7 de 13 unidades');
    expect(lecturaTexto(10, 10, 'lotes')).toBe('Lo vieron todos los lotes');
    expect(lecturaTexto(13, 13, 'unidades')).toBe('Lo vieron todas las unidades');
    expect(lecturaTexto(0, 0, 'socios')).toBe('Sin unidades cargadas');
  });
});
