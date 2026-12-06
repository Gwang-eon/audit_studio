import { parentPort, workerData } from 'node:worker_threads';
import { PNG } from 'pngjs';
try {
  const image = PNG.sync.read(Buffer.from(workerData), { checkCRC: true });
  parentPort.postMessage({ width: image.width, height: image.height });
} catch {
  parentPort.postMessage({ error: 'PNG 디코딩 또는 체크섬 검증에 실패했습니다.' });
}
