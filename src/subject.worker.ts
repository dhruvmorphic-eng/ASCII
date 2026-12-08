import { startSession, type Session } from './subject-engine.ts';
let session: Session | null = null;
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  // Serialize inference: ONNX sessions must not run concurrently.
  queue = queue.then(async () => {
    const { id, type } = data;
    try {
      if (type === 'start') {
        session = await startSession(data.image, fraction => self.postMessage({ id, progress: fraction }));
        self.postMessage({ id, result: null });
      } else {
        if (!session) throw new Error('The image is not ready.');
        const result = await session.segment(data.points);
        self.postMessage({ id, result }, result ? { transfer: [result.data.buffer as ArrayBuffer] } : undefined);
      }
    } catch (error) { self.postMessage({ id, error: error instanceof Error ? error.message : String(error) }); }
  });
};
