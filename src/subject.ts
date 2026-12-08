import type { Mask } from './mask.ts';
export { cutout, keepClicked, type Mask } from './mask.ts';
export type Session = { width: number; height: number; segment(points: [number, number][]): Promise<Mask | null>; dispose(): void };

/** Heavy preprocessing and inference never run on the UI thread. */
export async function startSession(source: HTMLCanvasElement, onProgress: (fraction: number) => void = () => {}, signal?: AbortSignal): Promise<Session> {
  const worker = new Worker(new URL('./subject.worker.ts', import.meta.url), { type: 'module' });
  let nextId = 0, disposed = false;
  const pending = new Map<number, { resolve: (value: Mask | null) => void; reject: (reason: Error) => void }>();
  const dispose = () => {
    if (disposed) return;
    disposed = true; worker.terminate();
    for (const job of pending.values()) job.reject(new DOMException('Selection canceled.', 'AbortError'));
    pending.clear(); signal?.removeEventListener('abort', dispose);
  };
  worker.onmessage = ({ data }) => {
    if (data.progress !== undefined) { onProgress(data.progress); return; }
    const job = pending.get(data.id); if (!job) return;
    pending.delete(data.id);
    if (data.error) job.reject(new Error(data.error)); else job.resolve(data.result);
  };
  worker.onerror = event => { for (const job of pending.values()) job.reject(new Error(event.message || 'The subject tool could not start.')); pending.clear(); dispose(); };
  function send(type: string, payload: object, transfer: Transferable[] = []) {
    return new Promise<Mask | null>((resolve, reject) => {
      if (disposed) { reject(new DOMException('Selection canceled.', 'AbortError')); return; }
      const id = ++nextId; pending.set(id, { resolve, reject }); worker.postMessage({ id, type, ...payload }, transfer);
    });
  }
  signal?.addEventListener('abort', dispose, { once: true });
  if (signal?.aborted) dispose();
  try {
    const image = source.getContext('2d')!.getImageData(0, 0, source.width, source.height);
    await send('start', { image }, [image.data.buffer]);
    return { width: source.width, height: source.height, segment: points => send('segment', { points }), dispose };
  } catch (error) { dispose(); throw error; }
}
