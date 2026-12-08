export type Settings = { density: number; brightness: number; contrast: number; charset: 'standard' | 'binary'; invert: boolean; color: boolean; foreground: string; background: string; strength: number; radius: number };
export type Glyph = { char: string; color: string; x: number; y: number };
export type Grid = { cols: number; rows: number; width: number; height: number; cellW: number; cellH: number; glyphs: Glyph[]; background: string };
export const defaults: Settings = { density: 130, brightness: 0, contrast: 15, charset: 'standard', invert: false, color: false, foreground: '#ffffff', background: '#000000', strength: 65, radius: 100 };
