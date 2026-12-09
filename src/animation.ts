import type { Grid, Settings } from './types.ts';
export function createPositions(grid: Grid) {
  const result = new Float32Array(grid.glyphs.length * 4);
  grid.glyphs.forEach((g, i) => { result[i * 4] = g.x; result[i * 4 + 1] = g.y; }); return result;
}
export function step(grid: Grid, positions: Float32Array, pointer: { x: number; y: number } | null, radius: number, strength: number, delta: number, preset: Settings['motion'] = 'scatter', time = 0) {
  const dt = Math.min(2, Math.max(0.1, delta / 16.667));
  let moving = false;
  grid.glyphs.forEach((g, i) => {
    if (g.char === ' ') return;
    const j = i * 4; let ax = (g.x - positions[j]) * 0.035, ay = (g.y - positions[j + 1]) * 0.035;
    if (pointer) {
      const dx = positions[j] + grid.cellW / 2 - pointer.x, dy = positions[j + 1] + grid.cellH / 2 - pointer.y;
      const dist = Math.hypot(dx, dy);
      if (dist < radius) { const envelope = 1 - dist / radius; const force = envelope * strength * 0.13 * (preset === 'attract' ? -0.55 : preset === 'ripple' ? Math.sin(dist / radius * Math.PI * 3 - time / 180) : 1); ax += (dist > 0.01 ? dx / dist : 1) * force; ay += (dist > 0.01 ? dy / dist : 0) * force; }
    }
    positions[j + 2] = (positions[j + 2] + ax * dt) * Math.pow(0.82, dt);
    positions[j + 3] = (positions[j + 3] + ay * dt) * Math.pow(0.82, dt);
    positions[j] += positions[j + 2] * dt; positions[j + 1] += positions[j + 3] * dt;
    if (Math.abs(g.x - positions[j]) + Math.abs(g.y - positions[j + 1]) + Math.abs(positions[j + 2]) + Math.abs(positions[j + 3]) > 0.1) moving = true;
    else { positions[j] = g.x; positions[j + 1] = g.y; positions[j + 2] = positions[j + 3] = 0; }
  });
  return moving;
}
