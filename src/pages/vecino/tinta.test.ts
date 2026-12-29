import { describe, expect, it } from 'vitest';
import { fondoDeMarca, luminancia, tintaSobre } from './tinta';

const contraste = (fondo: number, tinta: 'blanca' | 'oscura') => (tinta === 'blanca' ? 1.05 / (fondo + 0.05) : (fondo + 0.05) / 0.0515);

describe('the ink over an administration\'s colour', () => {
  it('stays white on dark colours and turns dark on light ones', () => {
    expect(tintaSobre('#0B1B3A')).toBe('blanca');   // navy
    expect(tintaSobre('#1D4ED8')).toBe('blanca');   // blue
    expect(tintaSobre('#FFD400')).toBe('oscura');   // yellow
    expect(tintaSobre('#25D366')).toBe('oscura');   // light green
    expect(tintaSobre('#F75318')).toBe('oscura');   // orange: white reads at 3.4:1
    expect(tintaSobre('#FFFFFF')).toBe('oscura');
  });

  it('always reads above 4.5:1, whatever the colour', () => {
    for (let n = 0; n <= 0xffffff; n += 0x030507) {
      const color = `#${n.toString(16).padStart(6, '0')}`;
      const fondo = luminancia(color)!;
      expect(contraste(fondo, tintaSobre(color)), color).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('falls back to white without a colour, and never trusts a malformed one', () => {
    expect(tintaSobre(null)).toBe('blanca');
    expect(tintaSobre('amarillo')).toBe('blanca');
    expect(luminancia('#FFF')).toBeNull();
    expect(fondoDeMarca('#FFD400')).toContain('#fff');
    expect(fondoDeMarca('#0B1B3A')).toContain('#000');
  });
});
