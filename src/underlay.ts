// Encode only when the image or softness changes, never on each animation frame.
const cache = new WeakMap<HTMLCanvasElement, Map<boolean, { canvas: HTMLCanvasElement; dataUrl: string }>>();
export function prepareUnderlay(source: HTMLCanvasElement, soften: boolean) {
  let variants = cache.get(source);
  if (!variants) { variants = new Map(); cache.set(source, variants); }
  const existing = variants.get(soften); if (existing) return existing;
  const scale = Math.min(1, 1600 / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale)); canvas.height = Math.max(1, Math.round(source.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (soften) {
    // A small intermediate image softens detail without per-frame filters or a library.
    const small = document.createElement('canvas'); small.width = Math.max(1, Math.round(canvas.width / 12)); small.height = Math.max(1, Math.round(canvas.height / 12));
    small.getContext('2d')!.drawImage(source, 0, 0, small.width, small.height);
    ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  } else ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const result = { canvas, dataUrl: canvas.toDataURL('image/png') }; variants.set(soften, result); return result;
}
