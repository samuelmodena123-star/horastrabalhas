import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PALETTE, PALETTES, parsePalette } from './palettes';

const css = readFileSync('src/index.css', 'utf8');
const block = (selector: string) => css.split(selector + ' {')[1]?.split('}')[0] ?? '';
const luminance = (hsl: string) => {
  const [h, s, l] = hsl.split(' ').map(parseFloat);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const value = (source: string, name: string) => source.match(new RegExp(`--${name}: ([^;]+);`))?.[1] ?? '';

describe('paletas', () => {
  it('usa a cor da marca quando a escolha salva é inválida', () => {
    expect(parsePalette(undefined)).toBe(DEFAULT_PALETTE);
    expect(parsePalette('inexistente')).toBe(DEFAULT_PALETTE);
    expect(parsePalette('azul')).toBe('azul');
  });
  it.each(PALETTES.map(p => p.id))('%s tem contraste legível nos temas claro e escuro', id => {
    for (const [source, card] of [[block(`[data-palette="${id}"]`), '0 0% 100%'], [block(`[data-palette="${id}"] .dark`), '0 0% 10%']]) {
      expect(contrast(value(source, 'primary'), value(source, 'primary-foreground'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(value(source, 'primary-text'), card)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
