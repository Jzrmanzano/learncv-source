// Loads Google's MediaPipe models (Apache License 2.0). See the Credits page.
// Every file comes from this site: the engine from the npm package, the models
// from public/models. Nothing is fetched from Google.
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import engineUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import type { InteractiveSegmenter } from '@mediapipe/tasks-vision';
import { shallowRef } from 'vue';
import { joined, partList, type Progress } from './parts';

export type Device = 'GPU' | 'CPU';
export interface Loaded<T> {
  model: T;
  device: Device;
}

const ENGINE = { wasmLoaderPath: loaderUrl, wasmBinaryPath: engineUrl };
const file = (name: string) => `${import.meta.env.BASE_URL}models/${name}`;

/** Loads once per visit, and later calls share the same copy. After a failure the next call tries again. */
export function once<T>(load: () => Promise<T>): () => Promise<T> {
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
export async function onBestDevice<T>(create: (device: Device) => Promise<T>): Promise<Loaded<T>> {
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

/**
 * Loads the pose model, BlazePose's lite version: a person detector and a
 * points model, bundled in one file, which place 33 points on one body
 */
export const loadPoseTracker = once(async () => {
  const { PoseLandmarker } = await import('@mediapipe/tasks-vision');
  return onBestDevice(delegate => PoseLandmarker.createFromOptions(ENGINE, {
    baseOptions: { modelAssetPath: file('pose_landmarker_lite.task'), delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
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

/** Loads the person segmenter: one score per pixel, how likely it is part of a person */
export const loadPersonSegmenter = once(async () => {
  const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
  return onBestDevice(delegate => ImageSegmenter.createFromOptions(ENGINE, {
    baseOptions: { modelAssetPath: file('selfie_segmenter.tflite'), delegate },
    runningMode: 'VIDEO',
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  }));
});

/**
 * Loads the image classifier: EfficientNet-Lite0, backbone and head, which gives
 * every one of ImageNet's 1,000 categories a score. All 1,000 come back, not only
 * the best few, so the lesson can add them up.
 */
export const loadClassifier = once(async () => {
  const { ImageClassifier } = await import('@mediapipe/tasks-vision');
  return onBestDevice(delegate => ImageClassifier.createFromOptions(ENGINE, {
    baseOptions: { modelAssetPath: file('efficientnet_lite0.tflite'), delegate },
    runningMode: 'VIDEO',
    maxResults: -1,
  }));
});

/**
 * Loads the image embedder: MobileNetV3 Small without its last layer, so it
 * sums a picture up as 1,024 numbers instead of naming one of 1,000 categories
 */
export const loadEmbedder = once(async () => {
  const { ImageEmbedder } = await import('@mediapipe/tasks-vision');
  return onBestDevice(delegate => ImageEmbedder.createFromOptions(ENGINE, {
    baseOptions: { modelAssetPath: file('mobilenet_v3_small.tflite'), delegate },
    runningMode: 'VIDEO',
    quantize: false, // the lesson shows the numbers, so keep them as decimals
  }));
});

// The interactive segmenter is 30.5 MB, more than Cloudflare serves in one file,
// so it is stored in parts (scripts/magic-touch.mjs) and joined here.
const CUTTER_DIR = file('magic-touch/');
const cutterParts = partList(`${CUTTER_DIR}interactive_segmentation.task.parts.json`);
/** Bytes to download the first time: the engine, about 4 MB compressed, and the model */
export const cutterSize = async () => 4e6 + (await cutterParts()).size;
/** Bytes downloaded so far while the interactive segmenter loads; null before and after */
export const cutterProgress = shallowRef<Progress | null>(null);

/** The interactive segmenter once it has loaded, so a lesson opened again this visit can use it at once */
export const cutterReady = shallowRef<Loaded<InteractiveSegmenter> | null>(null);

/** Loads the interactive segmenter, which cuts out whatever you tap. It downloads only when asked. */
export const loadCutter = once(async () => {
  try {
    const list = await cutterParts();
    cutterProgress.value = { loaded: 0, total: list.size };
    const bytes = new Uint8Array(await joined(list.parts.map(p => CUTTER_DIR + p), list.size,
      loaded => (cutterProgress.value = { loaded, total: list.size })).arrayBuffer());
    // A part cut short or left over from an older copy would otherwise fail inside the engine with a vaguer message
    if (bytes.length !== list.size) throw new Error(`the model arrived as ${bytes.length.toLocaleString('en-US')} of ${list.size.toLocaleString('en-US')} bytes`);
    const { InteractiveSegmenter } = await import('@mediapipe/tasks-vision');
    // A copy each try, in case the engine takes over the buffer it is given
    return (cutterReady.value = await onBestDevice(delegate => InteractiveSegmenter.createFromOptions(ENGINE, {
      baseOptions: { modelAssetBuffer: bytes.slice(), delegate },
    })));
  } finally {
    cutterProgress.value = null;
  }
});

/** The status line under a model's picture. `mb` is how much loads the first time, engine included. */
export function deviceText(what: string, loaded: Loaded<unknown> | null, error: string, mb = 12) {
  if (error) return `The ${what} did not load: ${error}`;
  // The engine travels compressed (about 4 MB); the hand and object models barely compress, about 8 MB each
  if (!loaded) return `Loading the ${what} (about ${mb} MB the first time)`;
  return loaded.device === 'GPU' ? 'Running on your graphics card' : 'Running on your processor';
}
