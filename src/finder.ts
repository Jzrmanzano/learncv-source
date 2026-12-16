// Loads OWL-ViT (Google, Apache License 2.0), a detector that reads the words you
// type, and runs it with Transformers.js (Hugging Face) and ONNX Runtime
// (Microsoft). See the Credits page. As in vision.ts, every file comes from this
// site, nothing from a CDN or Hugging Face. Two files are bigger than the 25 MiB
// Cloudflare serves, so they are stored in parts and joined here: the model, in
// public/models/owlvit-base-patch32, and ONNX Runtime's engine, which the build
// splits (see vite.config.ts).
import split from 'virtual:split-files';
import { shallowRef } from 'vue';

const MODEL_ID = 'owlvit-base-patch32';
const MODEL_FILE = 'onnx/model_q4f16.onnx';

/** The model stretches the picture to 768 × 768 and cuts it into 32 × 32 patches: a 24 × 24 grid */
export const INPUT = 768;
export const GRID = 24;
export const PATCHES = GRID * GRID;

export interface Progress { loaded: number; total: number }
/** Bytes downloaded so far while the model loads; null before and after */
export const finderProgress = shallowRef<Progress | null>(null);

const site = (path: string) => new URL(path, new URL(import.meta.env.BASE_URL, document.baseURI)).href;
const modelDir = site(`models/${MODEL_ID}/`);

interface Manifest { size: number; parts: string[] }
let manifest: Promise<Manifest> | null = null;
/** The list of the model's parts, a small file, fetched once */
function getManifest() {
  if (!manifest) {
    manifest = fetch(`${modelDir}${MODEL_FILE}.parts.json`).then(r => {
      if (!r.ok) throw new Error(`could not download the model's file list (HTTP ${r.status})`);
      return r.json() as Promise<Manifest>;
    });
    manifest.catch(() => (manifest = null)); // so a later call tries again
  }
  return manifest;
}

/** Bytes to download the first time: the engine and the model */
export const downloadSize = async () => split.ortWasm.size + (await getManifest()).size;

/**
 * One response that streams `urls` one after another, as if they were one file.
 * Nothing downloads until the response is read.
 */
function joined(urls: string[], total: number, onBytes: (loaded: number) => void): Response {
  let next = 0, loaded = 0;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        if (!reader) {
          if (next === urls.length) return controller.close();
          const url = urls[next++], res = await fetch(url);
          if (!res.ok || !res.body) throw new Error(`could not download ${url.split('/').pop()} (HTTP ${res.status})`);
          reader = res.body.getReader();
        }
        const chunk = await reader.read();
        if (chunk.done) {
          reader = null;
          continue;
        }
        loaded += chunk.value.length;
        onBytes(loaded);
        return controller.enqueue(chunk.value);
      }
    },
  }, { highWaterMark: 0 });
  return new Response(body, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(total) } });
}

/** WebGPU with 16-bit float support, which this float16 model needs to run on the graphics card */
async function hasGpu() {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu;
  const adapter = await gpu?.requestAdapter().catch(() => null);
  return !!adapter?.features.has('shader-f16');
}

async function load() {
  // Imported on demand: Transformers.js is large, and only this lesson uses it
  const [tf, manifest] = await Promise.all([import('@huggingface/transformers'), getManifest()]);

  let engineBytes = 0, modelBytes = 0;
  const total = split.ortWasm.size + manifest.size;
  const report = () => (finderProgress.value = { loaded: engineBytes + modelBytes, total });
  report();

  // ONNX Runtime's engine, joined from its parts. Handing it the bytes means it
  // never fetches the engine itself, which by default it would do from a CDN.
  const onnx = tf.env.backends.onnx;
  onnx.wasm!.wasmBinary = await joined(split.ortWasm.parts.map(site), split.ortWasm.size, n => {
    engineBytes = n;
    report();
  }).arrayBuffer();
  onnx.wasm!.wasmPaths = {};
  onnx.wasm!.numThreads = 1; // more threads need cross-origin isolation, which this site doesn't set up

  // Model files come only from this site. Transformers.js asks its cache first,
  // and this cache answers for the split model file by joining the parts.
  // localModelPath must be a path, not a full URL: Transformers.js treats any
  // http(s) address as remote, and remote loading is off.
  Object.assign(tf.env, {
    allowRemoteModels: false,
    allowLocalModels: true,
    localModelPath: new URL(site('models/')).pathname,
    useBrowserCache: false,
    useCustomCache: true,
    customCache: {
      match: async (key: string) => key.endsWith(MODEL_FILE)
        ? joined(manifest.parts.map(p => `${modelDir}onnx/${p}`), manifest.size, n => {
          modelBytes = n;
          report();
        })
        : undefined,
      put: async () => {},
    },
  });

  const gpu = await hasGpu();
  const [tokenizer, processor, model] = await Promise.all([
    tf.AutoTokenizer.from_pretrained(MODEL_ID),
    tf.AutoProcessor.from_pretrained(MODEL_ID),
    tf.OwlViTForObjectDetection.from_pretrained(MODEL_ID, { dtype: 'q4f16', device: gpu ? 'webgpu' : 'wasm' }),
  ]);
  return { tf, tokenizer, processor, model, device: gpu ? ('GPU' as const) : ('CPU' as const) };
}

export type Finder = Awaited<ReturnType<typeof load>>;

let loading: Promise<Finder> | null = null;
/** The model once it has loaded, so a lesson opened again this visit can use it at once */
export const finderReady = shallowRef<Finder | null>(null);

/** Loads the model once per visit. After a failure the next call tries again. */
export function loadFinder(): Promise<Finder> {
  if (!loading) {
    loading = load().finally(() => (finderProgress.value = null));
    loading.then(f => (finderReady.value = f), () => (loading = null));
  }
  return loading;
}

/** What the model returns for one picture */
export interface Search {
  phrases: string[];
  /** One raw score per patch and phrase, patch by patch: logits[patch * phrases.length + phrase] */
  logits: Float32Array;
  /** One box per patch: center x, center y, width, height, as fractions of the picture */
  boxes: Float32Array;
}

/** Scores every patch of the picture on the canvas against every phrase */
export async function search(f: Finder, canvas: HTMLCanvasElement, phrases: string[]): Promise<Search> {
  const text = f.tokenizer(phrases, { padding: true, truncation: true });
  const { pixel_values } = await f.processor(f.tf.RawImage.fromCanvas(canvas));
  const out = await f.model({ ...text, pixel_values });
  // A float16 model may answer in 16-bit numbers; read everything as 32-bit
  return {
    phrases,
    logits: Float32Array.from(out.logits.to('float32').data as Float32Array),
    boxes: Float32Array.from(out.pred_boxes.to('float32').data as Float32Array),
  };
}

export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
