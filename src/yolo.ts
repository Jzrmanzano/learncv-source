// Loads Ultralytics' YOLO26 nano models (AGPL-3.0), the second model four Lab
// lessons can switch to and the only one in the depth lesson, and runs them with
// ONNX Runtime Web (Microsoft, MIT). See the Credits page. The files in
// public/models/yolo26 come unchanged from scripts/yolo26-export.py, which
// printed every shape this file relies on. Nothing here downloads until a
// lesson asks for it: a switch to YOLO26, or opening the depth lesson.
import type { Tensor } from 'onnxruntime-web/webgpu';
import split from 'virtual:split-files';
import { computed, ref, shallowRef, watch } from 'vue';
import { joined } from './parts';
import { once, onBestDevice, type Loaded } from './vision';

export type YoloTask = 'classify' | 'detect' | 'segment' | 'pose' | 'depth';
/** Which model a lesson runs: Google's MediaPipe one, the default, or YOLO26 */
export type Engine = 'mediapipe' | 'yolo';

/** A model file and its size in bytes */
interface ModelFile { file: string; bytes: number }

/**
 * Each model's name, file, size in bytes and square input size, as the export
 * printed them. `half` is a 16-bit copy, for graphics cards that can run one.
 */
export const YOLO: Record<YoloTask, ModelFile & { name: string; input: number; half?: ModelFile }> = {
  classify: { name: 'YOLO26n-cls', file: 'yolo26n-cls.onnx', bytes: 11_293_106, input: 224 },
  detect: { name: 'YOLO26n', file: 'yolo26n.onnx', bytes: 9_941_955, input: 640 },
  segment: { name: 'YOLO26n-seg', file: 'yolo26n-seg.onnx', bytes: 11_219_036, input: 640 },
  pose: { name: 'YOLO26n-pose', file: 'yolo26n-pose.onnx', bytes: 12_126_046, input: 640 },
  depth: {
    name: 'YOLO26n-depth', file: 'yolo26n-depth.onnx', bytes: 20_771_865, input: 512,
    // On an Intel Iris Xe it ran in 186 ms instead of 265, and its distances were typically 0.6% from the 32-bit file's
    half: { file: 'yolo26n-depth-fp16.onnx', bytes: 10_420_793 },
  },
};

/** ONNX Runtime's engine, downloaded the first time any ONNX model loads: YOLO26 or OWL-ViT */
export const ENGINE_BYTES = split.ortWasm.size;

/** The lowest box score Ultralytics' own predictions keep, unless told otherwise */
export const YOLO_CONF = 0.25;

type Ort = typeof import('onnxruntime-web/webgpu');
let ort: Ort;

const site = (path: string) => new URL(path, new URL(import.meta.env.BASE_URL, document.baseURI)).href;

const loadEngine = once(async () => {
  ort = await import('onnxruntime-web/webgpu');
  // The engine finder.ts also hands over, joined from its parts. Given the bytes,
  // ONNX Runtime never fetches it itself, which by default it would do from a CDN.
  if (!ort.env.wasm.wasmBinary) {
    ort.env.wasm.wasmBinary = await joined(split.ortWasm.parts.map(site), split.ortWasm.size, () => {}).arrayBuffer();
    ort.env.wasm.wasmPaths = {};
    ort.env.wasm.numThreads = 1; // more threads need cross-origin isolation, which this site doesn't set up
  }
});

export interface Yolo {
  /** Runs the model on one input and returns its outputs in order. Runs wait their turn: a session takes one at a time. */
  run(input: Tensor): Promise<Tensor[]>;
}

const loaders: Partial<Record<YoloTask, () => Promise<Loaded<Yolo>>>> = {};

/** Whether the graphics card does 16-bit math in WebGPU (shader-f16), once asked; false until then */
const half = ref(false);
/** The little of WebGPU asked here; TypeScript's own library doesn't describe it yet */
type Gpu = { requestAdapter(): Promise<{ features: ReadonlySet<string> } | null> };
const askHalf = once(async () => {
  const gpu = (navigator as Navigator & { gpu?: Gpu }).gpu;
  const adapter = await gpu?.requestAdapter().catch(() => null);
  return (half.value = !!adapter?.features.has('shader-f16'));
});

/** The file a task downloads on this device: its 16-bit copy where the graphics card can run one */
function fileOf(task: YoloTask): ModelFile {
  const y = YOLO[task];
  if (y.half) askHalf();
  return y.half && half.value ? y.half : y;
}

async function download({ file }: ModelFile) {
  const res = await fetch(site(`models/yolo26/${file}`));
  if (!res.ok) throw new Error(`could not download ${file} (HTTP ${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

export function loadYolo(task: YoloTask): Promise<Loaded<Yolo>> {
  const load = (loaders[task] ??= once(async () => {
    await loadEngine();
    const y = YOLO[task];
    // The 16-bit copy runs only on the graphics card; if it fails to start there, the 32-bit file runs as everywhere else
    const fast = y.half && (await askHalf())
      ? await ort.InferenceSession.create(await download(y.half), { executionProviders: ['webgpu'] }).catch(() => null)
      : null;
    if (y.half) half.value = !!fast; // so the download size shown is the file that came
    const { model: session, device } = fast ? { model: fast, device: 'GPU' as const } : await download(y).then(bytes =>
      onBestDevice(d => ort.InferenceSession.create(bytes, { executionProviders: [d === 'GPU' ? 'webgpu' : 'wasm'] })));
    let queue: Promise<unknown> = Promise.resolve();
    const run = (input: Tensor) => {
      const next = queue.then(async () => {
        const out = await session.run({ [session.inputNames[0]]: input });
        return session.outputNames.map(n => out[n]);
      });
      queue = next.catch(() => {});
      return next;
    };
    return { model: { run }, device };
  }));
  return load();
}

/** Megabytes to download the first time a lesson switches to this model: the model this device runs, and the engine */
export const firstMb = (task: YoloTask) => Math.round((fileOf(task).bytes + ENGINE_BYTES) / 1e6);

/**
 * A lesson's switch to YOLO26: which model runs, and YOLO's copy once loaded.
 * `changed` runs after every switch, once the picked model is ready, so the
 * lesson can forget the other model's results and read the picture again.
 */
export function useYolo(task: YoloTask, changed: () => void) {
  const engine = ref<Engine>('mediapipe');
  const yolo = shallowRef<Loaded<Yolo> | null>(null);
  const error = ref('');
  watch(engine, async e => {
    if (e === 'yolo' && !yolo.value)
      try {
        yolo.value = await loadYolo(task);
      } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
      }
    changed();
  });
  return { engine, yolo, yoloError: error, onYolo: computed(() => engine.value === 'yolo') };
}

/** Where the picture sits in the model's square: square pixel = picture pixel × scale + (dx, dy) */
export interface Fit { scale: number; dx: number; dy: number }

let square: HTMLCanvasElement | undefined;
/** The n × n canvas the picture is drawn onto for the model, made on first use so this file also loads where there is no page, in the tests */
function squareOf(n: number) {
  square ??= document.createElement('canvas');
  [square.width, square.height] = [n, n]; // also clears it, so a see-through photo shows nothing of the last picture
  return square.getContext('2d', { willReadFrequently: true })!;
}

/**
 * The picture as the model takes it, prepared the way Ultralytics does. For
 * boxes, masks and points the whole picture is shrunk to fit the square and the
 * rest is padded gray (114): a letterbox. The classifier instead shrinks the
 * short side to fit and keeps only the middle square, so the sides are cut off.
 */
export function inputOf(c: HTMLCanvasElement, task: YoloTask): { input: Tensor; fit: Fit } {
  const n = YOLO[task].input, { width: w, height: h } = c;
  const scale = task === 'classify' ? n / Math.min(w, h) : Math.min(n / w, n / h);
  const sw = Math.round(w * scale), sh = Math.round(h * scale);
  const dx = Math.round((n - sw) / 2 - 0.1), dy = Math.round((n - sh) / 2 - 0.1); // as Ultralytics rounds its padding
  const g = squareOf(n);
  g.fillStyle = 'rgb(114 114 114)';
  g.fillRect(0, 0, n, n);
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, dx, dy, sw, sh);
  return { input: planes(g, n), fit: { scale, dx, dy } };
}

/**
 * The picture as the depth model takes it: the whole of it stretched onto the
 * square, with no padding and nothing cut off, as Ultralytics prepares it for
 * depth. A picture pixel (x, y) lands at (x × n ÷ width, y × n ÷ height).
 */
export function depthInput(c: HTMLCanvasElement): Tensor {
  const n = YOLO.depth.input;
  const g = squareOf(n);
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, n, n);
  return planes(g, n);
}

/** The square's pixels as the model's input: values 0 to 1, red, green and blue planes one after another */
function planes(g: CanvasRenderingContext2D, n: number): Tensor {
  const px = g.getImageData(0, 0, n, n).data, plane = n * n, data = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    data[i] = px[i * 4] / 255;
    data[plane + i] = px[i * 4 + 1] / 255;
    data[2 * plane + i] = px[i * 4 + 2] / 255;
  }
  return new ort.Tensor('float32', data, [1, 3, n, n]);
}

/** One row of the NMS-free head's answer: a box in picture pixels, its score, its class, and which row it was */
export interface Hit { x: number; y: number; w: number; h: number; score: number; cls: number; row: number }

/**
 * The rows scoring at least `floor`, best first. Each row is
 * x1, y1, x2, y2, score, class in the square's pixels, then the task's extras.
 * The head was trained to give one row per object, so no duplicates are removed.
 */
export function hitsOf(out: Tensor, fit: Fit, floor: number, w: number, h: number): Hit[] {
  const d = out.data as Float32Array, [, rows, cols] = out.dims, hits: Hit[] = [];
  const back = (v: number, shift: number, max: number) => Math.min(max, Math.max(0, (v - shift) / fit.scale));
  for (let row = 0; row < rows; row++) {
    const o = row * cols, score = d[o + 4];
    if (score < floor) continue;
    const x1 = back(d[o], fit.dx, w), y1 = back(d[o + 1], fit.dy, h);
    const x2 = back(d[o + 2], fit.dx, w), y2 = back(d[o + 3], fit.dy, h);
    hits.push({ x: x1, y: y1, w: x2 - x1, h: y2 - y1, score, cls: d[o + 5], row });
  }
  return hits.sort((a, b) => b.score - a.score);
}

/** A pose row's 17 points, COCO's, as x and y in picture pixels and a confidence from 0 to 1 */
export function pointsOf(out: Tensor, row: number, fit: Fit): [number, number, number][] {
  const d = out.data as Float32Array, o = row * out.dims[2] + 6;
  return Array.from({ length: 17 }, (_, k) => [
    (d[o + 3 * k] - fit.dx) / fit.scale,
    (d[o + 3 * k + 1] - fit.dy) / fit.scale,
    d[o + 3 * k + 2],
  ]);
}

/**
 * Each person's mask as a score for every picture pixel inside their box; NaN
 * outside every box, where the model gives no score at all. A row's 32 mask
 * weights mix the 32 mask patterns of the second output into one coarse map
 * (160 × 160 for the 640 square). It is stretched to the picture smoothly
 * (bilinear) and cut to the box, as Ultralytics does, but kept as a score
 * instead of cut at 0.5, so the lesson's threshold can do the cutting.
 * Where boxes overlap, the higher score wins.
 */
export function maskScores(out: Tensor, patterns: Tensor, hits: Hit[], fit: Fit, w: number, h: number): Float32Array {
  const d = out.data as Float32Array, p = patterns.data as Float32Array, cols = out.dims[2];
  const [, n, ph, pw] = patterns.dims, plane = ph * pw;
  const scores = new Float32Array(w * h).fill(NaN);
  for (const hit of hits) {
    const o = hit.row * cols + 6;
    // Where the box's picture pixels land on the coarse map, one cell to spare for the smoothing
    const at = (v: number, shift: number) => (v * fit.scale + shift) * (ph / YOLO.segment.input) - 0.5;
    const u0 = Math.max(0, Math.floor(at(hit.x, fit.dx))), u1 = Math.min(pw - 1, Math.ceil(at(hit.x + hit.w, fit.dx)) + 1);
    const v0 = Math.max(0, Math.floor(at(hit.y, fit.dy))), v1 = Math.min(ph - 1, Math.ceil(at(hit.y + hit.h, fit.dy)) + 1);
    const mw = u1 - u0 + 1, map = new Float32Array(mw * (v1 - v0 + 1));
    for (let v = v0; v <= v1; v++)
      for (let u = u0; u <= u1; u++) {
        let sum = 0;
        for (let c = 0; c < n; c++) sum += d[o + c] * p[c * plane + v * pw + u];
        map[(v - v0) * mw + (u - u0)] = sum;
      }
    const read = (u: number, v: number) => map[(Math.min(v1, Math.max(v0, v)) - v0) * mw + (Math.min(u1, Math.max(u0, u)) - u0)];
    for (let y = Math.floor(hit.y); y < Math.min(h, Math.ceil(hit.y + hit.h)); y++) {
      const fy = at(y + 0.5, fit.dy), vy = Math.floor(fy), ty = fy - vy;
      for (let x = Math.floor(hit.x); x < Math.min(w, Math.ceil(hit.x + hit.w)); x++) {
        const fx = at(x + 0.5, fit.dx), ux = Math.floor(fx), tx = fx - ux;
        const logit = (read(ux, vy) * (1 - tx) + read(ux + 1, vy) * tx) * (1 - ty) + (read(ux, vy + 1) * (1 - tx) + read(ux + 1, vy + 1) * tx) * ty;
        const s = 1 / (1 + Math.exp(-logit)), i = y * w + x;
        if (!(scores[i] >= s)) scores[i] = s; // NaN, or a lower score from another person
      }
    }
  }
  return scores;
}
