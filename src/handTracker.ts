// Loads Google's MediaPipe Hand Landmarker (Apache License 2.0). See the
// Credits page. Every file comes from this site: the engine from the npm
// package, the model from public/models. Nothing is fetched from Google.
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import engineUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

const MODEL_URL = `${import.meta.env.BASE_URL}models/hand_landmarker.task`;

export type Device = 'GPU' | 'CPU';
export interface Tracker {
  landmarker: HandLandmarker;
  device: Device;
}

let loading: Promise<Tracker> | null = null;

/** Loads the model once per visit; later calls share the same copy */
export function loadHandTracker(): Promise<Tracker> {
  loading ??= (async () => {
    // Imported on demand, so pages without hand tracking don't download it
    const { HandLandmarker } = await import('@mediapipe/tasks-vision');
    const files = { wasmLoaderPath: loaderUrl, wasmBinaryPath: engineUrl };
    const create = async (device: Device): Promise<Tracker> => ({
      device,
      landmarker: await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: device },
        runningMode: 'VIDEO',
        numHands: 1,
      }),
    });
    // The graphics card is several times faster, but not every browser offers it
    return create('GPU').catch(() => create('CPU'));
  })();
  loading.catch(() => (loading = null)); // let the next visit try again
  return loading;
}
