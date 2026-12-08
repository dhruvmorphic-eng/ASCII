export type Mask = { data: Uint8Array; width: number; height: number };
/** Drops stray specks: keeps only the connected regions the user clicked (or the largest one). */
export function keepClicked(mask: Mask, points: [number, number][]): Mask {
  const { width: w, height: h, data } = mask, label = new Int32Array(w * h), stack = new Int32Array(w * h);
  const sizes = [0]; let next = 0;
  for (let i = 0; i < w * h; i++) {
    if (!data[i] || label[i]) continue;
    next++; let top = 0, size = 0; stack[top++] = i; label[i] = next;
    while (top) { const p = stack[--top]; size++; const x = p % w;
      if (x > 0 && data[p - 1] && !label[p - 1]) { label[p - 1] = next; stack[top++] = p - 1; }
      if (x < w - 1 && data[p + 1] && !label[p + 1]) { label[p + 1] = next; stack[top++] = p + 1; }
      if (p >= w && data[p - w] && !label[p - w]) { label[p - w] = next; stack[top++] = p - w; }
      if (p < w * h - w && data[p + w] && !label[p + w]) { label[p + w] = next; stack[top++] = p + w; } }
    sizes.push(size);
  }
  const keep = new Set(points.map(([x, y]) => label[Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))]).filter(Boolean));
  if (!keep.size && next) { let largest = 1; for (let i = 2; i < sizes.length; i++) if (sizes[i] > sizes[largest]) largest = i; keep.add(largest); }
  const out = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) out[i] = keep.has(label[i]) ? 1 : 0;
  return { data: out, width: w, height: h };
}

/** The source with everything outside the mask made transparent, cropped to the subject's outline. */
export function cutout(source: HTMLCanvasElement, mask: Mask) {
  const { width: w, height: h } = mask; let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask.data[y * w + x]) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  if (maxX < 0) throw new Error('Nothing selected. Click on the subject first.');
  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04);
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad); maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
  const out = document.createElement('canvas'); out.width = maxX - minX + 1; out.height = maxY - minY + 1;
  const ctx = out.getContext('2d')!; ctx.drawImage(source, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) if (!mask.data[(y + minY) * w + x + minX]) img.data[(y * out.width + x) * 4 + 3] = 0;
  ctx.putImageData(img, 0, 0); return out;
}
