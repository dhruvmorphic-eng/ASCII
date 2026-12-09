import type { Grid, Settings } from './types.ts';
export const charsets = { standard: ' .,:;irsXA253hMHGS#9B&@', binary: ' 01' };
/** Accepts "#abc", "abc", "#aabbcc" or "aabbcc" (any case); returns "#aabbcc", or null if it isn't a hex color. */
export function parseHex(input: string) {
  const hex = input.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) return '#' + hex.split('').map(c => c + c).join('');
  if (/^[0-9a-f]{6}$/.test(hex)) return '#' + hex;
  return null;
}
export function dimensions(width: number, height: number, density: number) {
  let cols = Math.max(8, Math.min(220, Math.round(density)));
  let rows = Math.max(1, Math.round(cols * height / width * 0.5));
  if (cols * rows > 24000) { const scale = Math.sqrt(24000 / (cols * rows)); cols = Math.max(1, Math.floor(cols * scale)); rows = Math.max(1, Math.floor(rows * scale)); }
  if (rows > 1000) { cols = Math.max(1, Math.round(cols * 1000 / rows)); rows = 1000; }
  return { cols, rows };
}
export function customRamp(text: string) {
  const printable = text.replace(/[^\x21-\x7e]/g, '').slice(0, 32);
  return printable ? ' ' + printable : charsets.standard;
}
export function characterFor(r: number, g: number, b: number, settings: Settings, characters?: string) {
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  let value = Math.min(1, Math.max(0, (luminance - 0.5) * (1 + settings.contrast / 100) + 0.5 + settings.brightness / 100));
  if (settings.invert) value = 1 - value;
  const chars = characters ?? (settings.charset === 'custom' ? customRamp(settings.customCharacters) : charsets[settings.charset]);
  return chars[Math.round(value * (chars.length - 1))];
}
// Reuse the sampled pixels when only tone, character set, or ink changes.
const sampleCache = new WeakMap<object, { cols: number; rows: number; pixels: Uint8ClampedArray }>();
export function convert(source: CanvasImageSource, width: number, height: number, settings: Settings): Grid {
  const { cols, rows } = dimensions(width, height, settings.density);
  let sample = sampleCache.get(source as object);
  if (!sample || sample.cols !== cols || sample.rows !== rows) {
    const canvas = document.createElement('canvas'); canvas.width = cols; canvas.height = rows;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, cols, rows);
    sample = { cols, rows, pixels: ctx.getImageData(0, 0, cols, rows).data };
    sampleCache.set(source as object, sample);
  }
  const pixels = sample.pixels;
  const cellW = 8, cellH = 16;
  const ramp = settings.charset === 'custom' ? customRamp(settings.customCharacters) : charsets[settings.charset];
  // Composite onto black for tone; mostly transparent cells (e.g. a removed background) stay empty even when inverted.
  const glyphs = Array.from({ length: cols * rows }, (_, i) => {
    const a = pixels[i * 4 + 3] / 255, r = Math.round(pixels[i * 4] * a), g = Math.round(pixels[i * 4 + 1] * a), b = Math.round(pixels[i * 4 + 2] * a);
    return { char: a < 0.5 ? ' ' : characterFor(r, g, b, settings, ramp), color: settings.color ? `rgb(${r},${g},${b})` : settings.foreground, x: (i % cols) * cellW, y: Math.floor(i / cols) * cellH };
  });
  return { cols, rows, width: cols * cellW, height: rows * cellH, cellW, cellH, glyphs, background: settings.background };
}
export async function decodeFile(file: File) {
  if (file.size > 40 * 1024 * 1024) throw new Error('That image is over 40 MB. Try a smaller copy.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url; await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Empty image');
    const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    // Snapshot animated formats once; conversion never advances their frames.
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, width: image.naturalWidth, height: image.naturalHeight, name: file.name };
  } catch { throw new Error('We couldn’t read that image. Try JPEG, PNG, WebP, AVIF, GIF, or a self-contained SVG.'); }
  finally { URL.revokeObjectURL(url); }
}
