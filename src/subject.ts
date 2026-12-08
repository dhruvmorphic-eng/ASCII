// Click-to-select subject cutout with SlimSAM (Apache-2.0), run entirely in the browser.
// The image never leaves the device; the ~21 MB model is fetched once from Hugging Face and cached.
type T = typeof import('@huggingface/transformers');
type Model = { get_image_embeddings(i: unknown): Promise<Record<string, unknown>>; (i: unknown): Promise<{ pred_masks: unknown; iou_scores: { data: ArrayLike<number> } }> };
type Processor = { (img: unknown): Promise<{ original_sizes: number[][]; reshaped_input_sizes: number[][] }>; post_process_masks(...a: unknown[]): Promise<{ data: Uint8Array; dims: number[] }[]> };
const MODEL = 'Xenova/slimsam-77-uniform';
let loading: Promise<{ t: T; model: Model; processor: Processor }> | null = null;

async function webgpu() { try { return !!(await (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu?.requestAdapter()); } catch { return false; } }

function load(onProgress: (fraction: number) => void) {
  loading ??= (async () => {
    const t = await import('@huggingface/transformers');
    t.env.allowLocalModels = false;
    const files = new Map<string, [number, number]>();
    const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status !== 'progress' || !p.file || !p.total) return;
      files.set(p.file, [p.loaded || 0, p.total]); let l = 0, n = 0; for (const [a, b] of files.values()) { l += a; n += b; } onProgress(l / n);
    };
    const gpu = await webgpu();
    const [model, processor] = await Promise.all([
      t.SamModel.from_pretrained(MODEL, { device: gpu ? 'webgpu' : 'wasm', dtype: gpu ? 'fp16' : 'q8', progress_callback }),
      t.AutoProcessor.from_pretrained(MODEL, { progress_callback }),
    ]);
    return { t, model: model as unknown as Model, processor: processor as unknown as Processor };
  })().catch(e => { loading = null; throw e; });
  return loading;
}

export type Mask = { data: Uint8Array; width: number; height: number };
export type Session = { width: number; height: number; segment(points: [number, number][]): Promise<Mask | null> };

/** Downloads the model if needed and analyses the image once; each segment() call is then fast. */
export async function startSession(source: HTMLCanvasElement, onProgress: (fraction: number) => void = () => {}): Promise<Session> {
  const { t, model, processor } = await load(onProgress);
  const image = t.RawImage.fromCanvas(source);
  const inputs = await processor(image);
  const embeddings = await model.get_image_embeddings(inputs);
  const [rh, rw] = inputs.reshaped_input_sizes[0], width = source.width, height = source.height;
  return {
    width, height,
    async segment(points) {
      if (!points.length) return null;
      const input_points = new t.Tensor('float32', points.flatMap(([x, y]) => [x / width * rw, y / height * rh]), [1, 1, points.length, 2]);
      const input_labels = new t.Tensor('int64', points.map(() => 1n), [1, 1, points.length]);
      const out = await model({ ...embeddings, input_points, input_labels });
      const [masks] = await processor.post_process_masks(out.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes);
      const scores = Array.from(out.iou_scores.data), best = scores.indexOf(Math.max(...scores));
      const [, , H, W] = masks.dims;
      return keepClicked({ data: masks.data.slice(best * W * H, (best + 1) * W * H), width: W, height: H }, points);
    },
  };
}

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
  if (!keep.size && next) keep.add(sizes.indexOf(Math.max(...sizes.slice(1))));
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
