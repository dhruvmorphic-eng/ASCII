// Click-to-select subject cutout with SlimSAM (Apache-2.0), run entirely in the browser.
// Runs in a dedicated worker; downloads are cached by Transformers.js.
import { keepClicked, type Mask } from './mask.ts';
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
      files.set(p.file, [p.loaded || 0, p.total]); let l = 0, n = 0; for (const [a, b] of files.values()) { l += a; n += b; } onProgress(Math.min(.99, l / n));
    };
    const gpu = await webgpu();
    // An adapter can exist while fp16 or the model's operators are unsupported.
    // Retry with WASM instead of leaving the user with a broken tool.
    const model = await (async () => {
      if (gpu) { try { return await t.SamModel.from_pretrained(MODEL, { device: 'webgpu', dtype: 'fp16', progress_callback }); } catch { /* retry on CPU */ } }
      return t.SamModel.from_pretrained(MODEL, { device: 'wasm', dtype: 'q8', progress_callback });
    })();
    const processor = await t.AutoProcessor.from_pretrained(MODEL, { progress_callback });
    return { t, model: model as unknown as Model, processor: processor as unknown as Processor };
  })().catch(e => { loading = null; throw e; });
  return loading;
}

export type Session = { width: number; height: number; segment(points: [number, number][]): Promise<Mask | null> };

/** Downloads the model if needed and analyses the image once; each segment() call is then fast. */
export async function startSession(source: ImageData, onProgress: (fraction: number) => void = () => {}): Promise<Session> {
  const { t, model, processor } = await load(onProgress);
  onProgress(1);
  const image = new t.RawImage(source.data, source.width, source.height, 4);
  const inputs = await processor(image);
  const embeddings = await model.get_image_embeddings(inputs);
  disposeTensors(inputs);
  const [rh, rw] = inputs.reshaped_input_sizes[0], width = source.width, height = source.height;
  return {
    width, height,
    async segment(points) {
      if (!points.length) return null;
      const input_points = new t.Tensor('float32', points.flatMap(([x, y]) => [x / width * rw, y / height * rh]), [1, 1, points.length, 2]);
      const input_labels = new t.Tensor('int64', points.map(() => 1n), [1, 1, points.length]);
      let out: Awaited<ReturnType<Model>> | undefined;
      try {
      out = await model({ ...embeddings, input_points, input_labels });
      const [masks] = await processor.post_process_masks(out.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes);
      const scores = Array.from(out.iou_scores.data), best = scores.indexOf(Math.max(...scores));
      const [, , H, W] = masks.dims;
      return keepClicked({ data: masks.data.slice(best * W * H, (best + 1) * W * H), width: W, height: H }, points);
      } finally { disposeTensors(out); input_points.dispose(); input_labels.dispose(); }
    },
  };
}


function disposeTensors(value: unknown) { if (!value || typeof value !== 'object') return; for (const item of Object.values(value)) { if (item && typeof item === 'object' && 'dispose' in item && typeof item.dispose === 'function') item.dispose(); } }
