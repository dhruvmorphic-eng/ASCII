import type { Grid, Settings } from './types.ts';
export function createPositions(grid: Grid) {
  const result = new Float32Array(grid.glyphs.length * 4);
  grid.glyphs.forEach((g, i) => { result[i * 4] = g.x; result[i * 4 + 1] = g.y; }); return result;
}
export type WakeState = { heat: Float32Array; previous: { x: number; y: number } | null; ring: { x: number; y: number; time: number } | null; trail: number };
export function step(grid: Grid, positions: Float32Array, pointer: { x: number; y: number } | null, radius: number, strength: number, delta: number, preset: Settings['motion'] = 'scatter', time = 0, wake?: WakeState) {
  const dt = Math.min(2, Math.max(0.1, delta / 16.667));
  let moving = false;
  grid.glyphs.forEach((g, i) => {
    if (g.char === ' ') return;
    const j = i * 4; let ax = (g.x - positions[j]) * 0.035, ay = (g.y - positions[j + 1]) * 0.035;
    if (preset === 'wake' && wake) {
      const x = g.x + grid.cellW / 2, y = g.y + grid.cellH / 2;
      let heat = Math.max(0, wake.heat[i] - Math.min(delta, 64) / (Math.max(0.2, wake.trail) * 1000));
      if (pointer) {
        const previous = wake.previous || pointer;
        const sx = pointer.x - previous.x, sy = pointer.y - previous.y;
        const t = Math.max(0, Math.min(1, ((x - previous.x) * sx + (y - previous.y) * sy) / (sx * sx + sy * sy || 1)));
        const distance = Math.hypot(x - previous.x - sx * t, y - previous.y - sy * t);
        heat = Math.max(heat, Math.max(0, 1 - distance / radius));
        const pull = Math.max(0, 1 - Math.hypot(x - pointer.x, y - pointer.y) / radius);
        ax += (pointer.x - x) * pull * strength * 0.0005;
        ay += (pointer.y - y) * pull * strength * 0.0005;
      }
      if (wake.ring) {
        const age = Math.max(0, time - wake.ring.time);
        const dx = x - wake.ring.x, dy = y - wake.ring.y, distance = Math.hypot(dx, dy);
        const band = Math.max(0, 1 - Math.abs(distance - age * 0.6) / 32) * Math.max(0, 1 - age / 1400);
        heat = Math.max(heat, band);
        ax += dx / (distance || 1) * band * strength * 0.08;
        ay += dy / (distance || 1) * band * strength * 0.08;
      }
      wake.heat[i] = heat;
      if (heat > 0) moving = true;
    } else if (pointer) {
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
  if (wake && preset === 'wake') {
    wake.previous = pointer ? { ...pointer } : null;
    if (wake.ring && time - wake.ring.time >= 1400) wake.ring = null;
    if (wake.ring) moving = true;
  }
  return moving;
}
