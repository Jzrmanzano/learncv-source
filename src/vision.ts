// Loads Google's MediaPipe models (Apache License 2.0). See the Credits page.
// Every file comes from this site: the engine from the npm package, the models
// from public/models. Nothing is fetched from Google.
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import engineUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

export type Device = 'GPU' | 'CPU';
export interface Loaded<T> {
  model: T;
  device: Device;
}

const ENGINE = { wasmLoaderPath: loaderUrl, wasmBinaryPath: engineUrl };
const file = (name: string) => `${import.meta.env.BASE_URL}models/${name}`;

/** Loads once per visit, and later calls share the same copy. After a failure the next call tries again. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let loading: Promise<T> | null = null;
  return () => {
    if (!loading) {
      loading = load();
      loading.catch(() => (loading = null));
    }
    return loading;
  };
}

/** The graphics card is several times faster, but not every browser offers it */
async function onBestDevice<T>(create: (device: Device) => Promise<T>): Promise<Loaded<T>> {
  try {
    return { model: await create('GPU'), device: 'GPU' };
  } catch {
    return { model: await create('CPU'), device: 'CPU' };
  }
}

// The package is imported on demand, so pages without a model don't download it

export const loadHandTracker = once(async () => {
  const { HandLandmarker } = await import('@mediapipe/tasks-vision');
  return onBestDevice(delegate => HandLandmarker.createFromOptions(ENGINE, {
    baseOptions: { modelAssetPath: file('hand_landmarker.task'), delegate },
    runningMode: 'VIDEO',
    numHands: 1,
  }));
});

/** Boxes scoring below this never reach the page; the lesson's own threshold works above it */
export const DETECTOR_FLOOR = 0.05;
/** The most boxes the detector returns, kept or not */
export const DETECTOR_MAX = 30;

export const loadObjectDetector = once(async () => {
  const { ObjectDetector } = await import('@mediapipe/tasks-vision');
  return onBestDevice(delegate => ObjectDetector.createFromOptions(ENGINE, {
    baseOptions: { modelAssetPath: file('efficientdet_lite0.tflite'), delegate },
    runningMode: 'VIDEO',
    scoreThreshold: DETECTOR_FLOOR,
    maxResults: DETECTOR_MAX,
  }));
});

/** The status line under a model's picture */
export function deviceText(what: string, loaded: Loaded<unknown> | null, error: string) {
  if (error) return `The ${what} did not load: ${error}`;
  // The engine travels compressed (about 4 MB); the models barely compress, about 8 MB each
  if (!loaded) return `Loading the ${what} (about 12 MB the first time)`;
  return loaded.device === 'GPU' ? 'Running on your graphics card' : 'Running on your processor';
}
