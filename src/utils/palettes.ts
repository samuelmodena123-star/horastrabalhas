/** Cores definidas em index.css por [data-palette]; `swatch` é só a amostra do seletor. */
export const PALETTES = [
  { id: 'amarelo', label: 'Amarelo MA', swatch: 'hsl(47 100% 51%)' },
  { id: 'azul', label: 'Azul', swatch: 'hsl(205 90% 38%)' },
  { id: 'verde', label: 'Verde', swatch: 'hsl(152 70% 28%)' },
  { id: 'roxo', label: 'Roxo', swatch: 'hsl(265 60% 50%)' },
  { id: 'rosa', label: 'Rosa', swatch: 'hsl(330 70% 42%)' },
  { id: 'grafite', label: 'Grafite', swatch: 'hsl(0 0% 25%)' },
] as const;

export type PaletteId = typeof PALETTES[number]['id'];
export const DEFAULT_PALETTE: PaletteId = 'amarelo';
export const PALETTE_STORAGE_KEY = 'ponto-palette';

export function parsePalette(value: unknown): PaletteId {
  return PALETTES.find(p => p.id === value)?.id ?? DEFAULT_PALETTE;
}
