import type { Grid } from './types.ts';
export function renderGrid(ctx: CanvasRenderingContext2D, grid: Grid, positions?: Float32Array, transparent = false, underlay?: CanvasImageSource, heat?: Float32Array) {
  ctx.clearRect(0, 0, grid.width, grid.height);
  if (!transparent) { ctx.fillStyle = grid.background; ctx.fillRect(0, 0, grid.width, grid.height); }
  if (!transparent && underlay && grid.underlay) {
    ctx.save(); ctx.globalAlpha = grid.underlay.opacity;
    ctx.drawImage(underlay, 0, 0, grid.width, grid.height); ctx.restore();
  }
  ctx.font = `${grid.cellH}px monospace`; ctx.textBaseline = 'top';
  for (let i = 0; i < grid.glyphs.length; i++) {
    const glyph = grid.glyphs[i]; if (glyph.char === ' ') continue;
    ctx.fillStyle = glyph.color;
    ctx.fillText(heat && heat[i] < 0.12 ? '.' : heat && heat[i] < 0.35 ? ':' : glyph.char, positions ? positions[i * 4] : glyph.x, positions ? positions[i * 4 + 1] : glyph.y, grid.cellW);
  }
}
