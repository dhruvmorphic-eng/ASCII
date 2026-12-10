import type { Grid, Settings } from './types.ts';
import { renderGrid } from './rendering.ts';
import { createPositions, step } from './animation.ts';
// All dependencies are explicit so this exact player can also run in an offline export.
export function mountPlayer(canvas: HTMLCanvasElement, grid: Grid, options: { interactive: boolean; radius: number; strength: number; motion?: Settings['motion']; trail?: number }, draw: typeof renderGrid, create: typeof createPositions, advance: typeof step, preparedUnderlay?: CanvasImageSource) {
  const ctx = canvas.getContext('2d')!;
  const positions = create(grid);
  const wakeState = { heat: new Float32Array(grid.glyphs.length), previous: null, ring: null, trail: options.trail ?? 1.2 } as import('./animation.ts').WakeState;
  let underlay = preparedUnderlay;
  let pointer: { x: number; y: number } | null = null;
  let frame = 0, last = 0, visible = true, disposed = false;
  function paint() { ctx.setTransform(canvas.width / grid.width, 0, 0, canvas.height / grid.height, 0, 0); draw(ctx, grid, options.interactive ? positions : undefined, false, underlay, options.interactive && options.motion === 'wake' ? wakeState.heat : undefined); }
  function tick(time: number) {
    frame = 0; if (disposed || !visible || document.hidden) return;
    const moving = advance(grid, positions, pointer, options.radius, options.strength, last ? time - last : 16.667, options.motion, time, wakeState); last = time; paint();
    if (options.interactive && (moving || pointer)) frame = requestAnimationFrame(tick); else last = 0;
  }
  function wake() { if (!disposed && visible && !document.hidden && options.interactive && !frame) { last = 0; frame = requestAnimationFrame(tick); } }
  function resize() {
    const rect = canvas.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr)); canvas.height = Math.max(1, Math.round(rect.height * dpr)); paint(); wake();
  }
  function move(event: PointerEvent) {
    if (!options.interactive || (event.pointerType === 'touch' && event.buttons === 0)) return;
    const rect = canvas.getBoundingClientRect(); pointer = { x: (event.clientX - rect.left) / rect.width * grid.width, y: (event.clientY - rect.top) / rect.height * grid.height }; wake();
  }
  function down(event: PointerEvent) { if (options.interactive) { canvas.setPointerCapture(event.pointerId); move(event); if (options.motion === 'wake' && pointer) wakeState.ring = { ...pointer, time: performance.now() }; } }
  function leave() { pointer = null; wakeState.previous = null; wake(); }
  function visibility() { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; pointer = null; wakeState.previous = null; } else wake(); }
  const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(canvas);
  const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; if (visible) wake(); else { cancelAnimationFrame(frame); frame = 0; pointer = null; wakeState.previous = null; } }); observer.observe(canvas);
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointerleave', leave); canvas.addEventListener('pointerup', leave); canvas.addEventListener('pointercancel', leave); document.addEventListener('visibilitychange', visibility);
  if (grid.underlay && !underlay) {
    const image = new Image();
    image.onload = () => { if (!disposed) { underlay = image; paint(); } };
    image.src = grid.underlay.dataUrl;
  }
  resize();
  return () => { disposed = true; cancelAnimationFrame(frame); resizeObserver.disconnect(); observer.disconnect(); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointerleave', leave); canvas.removeEventListener('pointerup', leave); canvas.removeEventListener('pointercancel', leave); document.removeEventListener('visibilitychange', visibility); };
}
