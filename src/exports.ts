import type { Grid, Settings } from './types.ts';
import { renderGrid } from './rendering.ts';
import { createPositions, step } from './animation.ts';
import { mountPlayer } from './player.ts';
export function textOutput(grid: Grid) { return Array.from({ length: grid.rows }, (_, row) => grid.glyphs.slice(row * grid.cols, (row + 1) * grid.cols).map(g => g.char).join('')).join('\n'); }
function download(blob: Blob, name: string) { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
export function htmlOutput(grid: Grid, settings: Settings) {
  const data = JSON.stringify(grid).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ASCII artwork</title><style>*{box-sizing:border-box}body{margin:0;background:${grid.background};color:#777;font:13px monospace;display:flex;min-height:100vh;align-items:center;justify-content:center;flex-direction:column;padding:24px}canvas{display:block;max-width:100%;width:min(100%,${grid.width}px,calc(80vh * ${grid.width / grid.height}));aspect-ratio:${grid.width}/${grid.height};touch-action:none}button{font:inherit;background:#222;color:#eee;border:1px solid #555;border-radius:8px;padding:10px 16px;margin:20px;cursor:pointer}p{color:#777;text-align:center}</style><canvas aria-label="Interactive ASCII artwork"></canvas><p>Move your cursor or drag to interact with the characters.</p><button id="motion" type="button"></button><script>
const grid=${data};
const draw=${renderGrid.toString()};
const create=${createPositions.toString()};
const advance=${step.toString()};
const mount=${mountPlayer.toString()};
const canvas=document.querySelector('canvas'),button=document.querySelector('button');
let enabled=!matchMedia('(prefers-reduced-motion: reduce)').matches,cleanup;
function start(){if(cleanup)cleanup();canvas.style.touchAction=enabled?'none':'auto';cleanup=mount(canvas,grid,{interactive:enabled,radius:${settings.radius},strength:${settings.strength},motion:${JSON.stringify(settings.motion)},trail:${settings.trail}},draw,create,advance);button.textContent=enabled?'Pause interaction':'Enable interaction';}
button.addEventListener('click',()=>{enabled=!enabled;start()});start();
</script></html>`;
}
export async function exportArtwork(format: 'png' | 'txt' | 'html', grid: Grid, settings: Settings, filename: string) {
  const name = filename.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80) || 'image';
  if (format === 'txt') download(new Blob([textOutput(grid)], { type: 'text/plain;charset=utf-8' }), `${name}-ascii.txt`);
  else if (format === 'html') download(new Blob([htmlOutput(grid, settings)], { type: 'text/html;charset=utf-8' }), `${name}-interactive.html`);
  else { const canvas = document.createElement('canvas'); const scale = Math.min(2, 8192 / Math.max(grid.width, grid.height)); canvas.width = Math.max(1, Math.round(grid.width * scale)); canvas.height = Math.max(1, Math.round(grid.height * scale)); const ctx = canvas.getContext('2d')!; ctx.scale(canvas.width / grid.width, canvas.height / grid.height); let underlay: HTMLImageElement | undefined; if (grid.underlay && !settings.transparentPng) { underlay = new Image(); underlay.src = grid.underlay.dataUrl; await underlay.decode(); } renderGrid(ctx, grid, undefined, settings.transparentPng, underlay); const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png')); if (!blob) throw new Error('Export failed. Try a lower character density.'); download(blob, `${name}-ascii${settings.transparentPng ? '-transparent' : ''}.png`); }
}
