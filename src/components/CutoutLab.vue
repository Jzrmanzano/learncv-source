<script setup lang="ts">
import type { BrushMode, Stroke } from '@mediapipe/tasks-vision';
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { stopCamera } from '../camera';
import { link } from '../router';
import { cutterProgress, cutterReady, cutterSize, loadCutter } from '../vision';
import LabStage from './lab/LabStage.vue';
import { checker, scoreAt } from './lab/mask';
import { useStage } from './lab/stage';
import { INK, two, type Box } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();

// MediaPipe's BrushMode values, written out so this page does not load the engine before it is needed
const POSITIVE = 1 as BrushMode, NEGATIVE = 2 as BrushMode;
type Brush = 'keep' | 'remove';
const BRUSH_COLOR: Record<Brush, string> = { keep: '#2f5bd3', remove: '#e0620f' };
const MASK_TINT: [number, number, number] = [47, 91, 211];
/** Canvas pixels the pointer must move before a stroke gets another point */
const SPACING = 6;
// Inside interactive_segmentation.task, from the file itself
const ENCODER_MB = 28.3, DECODER_MB = 2.3;

/**
 * The points MediaPipe gets for a stroke, as fractions of the picture. A stroke
 * of one point, a tap, is drawn as a line of no length and the model ignores
 * it, cutting out whatever stands out instead, so a tap is sent as a line one
 * pixel long.
 */
const strokePoints = (pts: [number, number][], w: number, h: number) =>
  (pts.length > 1 ? pts : [pts[0], [pts[0][0] + 1, pts[0][1]]]).map(([x, y]) => ({ x: x / w, y: y / h }));

interface Line { brush: Brush; pts: [number, number][]; done: boolean }

const canvas = useTemplateRef('canvas');
const cutter = computed(() => cutterReady.value);
const loadError = ref('');
const starting = ref(false);
const size = ref(0);
const brush = ref<Brush>('keep');
const view = ref<'overlay' | 'cutout'>('overlay');
const lines = shallowRef<Line[]>([]);
/** Whether the model has been given the picture on the canvas */
const pictured = ref(false);
/** True while the model works on a stroke; it holds up the page meanwhile */
const working = ref(false);
const strokeMs = ref(0);
const stats = shallowRef<{ pixels: number; total: number; box: Box | null } | null>(null);
const hoverScore = ref<number | null>(null);
let scores: Float32Array | null = null;
let mw = 0, mh = 0;
let drawing: Line | null = null;

const threshold = computed(() => props.params.score / 100);

const stage = useStage(canvas, () => props.stream, {
  async prepare() {},
  detect(c, still) {
    if (!still) return; // the camera is only a viewfinder here: one stroke takes about a second
    const m = cutter.value?.model;
    if (!m) return;
    m.setImage(c); // copies the picture into the engine; the model itself runs on each stroke
    pictured.value = true;
  },
  draw: paint,
  clear() {
    lines.value = [];
    scores = null;
    stats.value = null;
    pictured.value = false;
    strokeMs.value = 0;
  },
});

const nextFrame = () => new Promise(done => requestAnimationFrame(() => done(null)));
/** Set when the strokes change while the model is busy, so it runs once more afterwards */
let again = false;

/** Runs the model on every stroke so far, and keeps the mask it returns */
async function cut() {
  const m = cutter.value?.model, c = canvas.value;
  if (working.value) return void (again = true);
  if (!m || !c || !pictured.value || !lines.value.length) {
    scores = null;
    stats.value = null;
    return stage.redraw();
  }
  working.value = true;
  again = false;
  // The model holds up the page while it runs, so let "Cutting out…" show first
  await nextFrame();
  await nextFrame();
  try {
    const strokes: Stroke[] = lines.value.map(l => ({
      brushMode: l.brush === 'keep' ? POSITIVE : NEGATIVE,
      point: strokePoints(l.pts, c.width, c.height),
      isCompleted: l.done,
    }));
    const start = performance.now(), mask = m.segment(strokes);
    try {
      [scores, mw, mh] = [mask.getAsFloat32Array().slice(), mask.width, mask.height];
    } finally {
      mask.close();
    }
    strokeMs.value = performance.now() - start;
  } finally {
    working.value = false;
  }
  if (again) return cut();
  count();
  stage.redraw();
}

/** The mask's size and its tightest box, at the current threshold */
function count() {
  const c = canvas.value;
  if (!scores || !c) return (stats.value = null);
  const { width: w, height: h } = c, t = threshold.value;
  let pixels = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (scoreAt(scores, mw, mh, w, h, x, y) >= t) {
        pixels++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  stats.value = { pixels, total: w * h, box: x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
}

function paint(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = ctx.canvas;
  if (scores) {
    const t = threshold.value, img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, inside = scoreAt(scores, mw, mh, w, h, x, y) >= t;
        if (view.value === 'cutout') {
          if (!inside) d.fill(checker(x, y), i, i + 3);
        } else if (inside) {
          for (let ch = 0; ch < 3; ch++) d[i + ch] = d[i + ch] * 0.55 + MASK_TINT[ch] * 0.45;
        }
      }
    ctx.putImageData(img, 0, 0);
    const b = stats.value?.box;
    if (b && view.value === 'overlay') {
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK;
      ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      ctx.setLineDash([]);
    }
  }
  // Strokes on top, each a line with a white edge so it shows on any picture
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const l of lines.value)
    for (const [width, color] of [[9, '#ffffff'], [5, BRUSH_COLOR[l.brush]]] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.beginPath();
      l.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (l.pts.length === 1) ctx.lineTo(l.pts[0][0] + 0.1, l.pts[0][1]); // a tap is a dot
      ctx.stroke();
    }
}

function where(e: PointerEvent): [number, number] {
  const { x, y } = stage.toCanvas(e), c = canvas.value!;
  return [Math.min(c.width - 1, Math.max(0, x)), Math.min(c.height - 1, Math.max(0, y))];
}

function down(e: PointerEvent) {
  if (!pictured.value) return;
  const flip = e.shiftKey || e.button === 2; // Shift or the right button swaps the brush for one stroke
  drawing = { brush: flip ? (brush.value === 'keep' ? 'remove' : 'keep') : brush.value, pts: [where(e)], done: false };
  lines.value = [...lines.value, drawing];
  canvas.value!.setPointerCapture(e.pointerId);
  stage.redraw();
}

function move(e: PointerEvent) {
  const p = where(e), c = canvas.value!;
  hoverScore.value = scores ? scoreAt(scores, mw, mh, c.width, c.height, Math.floor(p[0]), Math.floor(p[1])) : null;
  if (!drawing) return;
  const last = drawing.pts[drawing.pts.length - 1];
  if (Math.hypot(p[0] - last[0], p[1] - last[1]) < SPACING) return;
  drawing.pts.push(p);
  lines.value = [...lines.value];
  stage.redraw(); // only the stroke: the model waits until the finger lifts
}

function up() {
  if (!drawing) return;
  drawing.done = true;
  drawing = null;
  cut();
}

function undo() {
  lines.value = lines.value.slice(0, -1);
  cut();
}

function startOver() {
  lines.value = [];
  cut();
}

async function startLoad() {
  starting.value = true;
  loadError.value = '';
  try {
    await loadCutter();
    await stage.showPhoto(); // a photo opened while it downloaded still has to be handed to the model
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  } finally {
    starting.value = false;
  }
}
const loading = computed(() => starting.value || !!cutterProgress.value);
const mb = (bytes: number) => (bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0);

async function takePicture() {
  stage.keepStill(await stage.snapshot());
  stopCamera(); // the still takes the camera's place
}

const keeps = computed(() => lines.value.filter(l => l.brush === 'keep').length);
const removes = computed(() => lines.value.length - keeps.value);

const banner = computed(() => {
  const src = stage.source.value;
  if (!src || loadError.value) return '';
  if (src === 'camera') return 'Frame something, then take a picture to cut it out of.';
  if (!cutter.value) return 'Download the model below, then tap what to cut out.';
  if (!lines.value.length) return 'Tap a thing to cut it out.';
  if (working.value) return 'Cutting out…';
  return '';
});

const headline = computed(() => {
  const s = stats.value;
  if (s?.pixels) return `${((s.pixels / s.total) * 100).toFixed(1)}% of the picture`;
  if (working.value) return 'Cutting out…';
  if (lines.value.length) return `Nothing at ${props.params.score}% or more`;
  return pictured.value ? 'Nothing cut out yet' : 'No picture yet';
});

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const maskText = computed(() => {
  const s = stats.value;
  if (!s?.box) return 'The mask\'s numbers appear here once you tap something.';
  const boxArea = s.box.w * s.box.h;
  return `mask     ${fmt(s.pixels)} px\n` +
    `         = ${((s.pixels / s.total) * 100).toFixed(1)}% of the picture\n\n` +
    `its box  ${s.box.w} × ${s.box.h}\n` +
    `         = ${fmt(boxArea)} px\n` +
    `mask ÷ box = ${two(s.pixels / boxArea)}\n\n` +
    `score under the pointer: ${hoverScore.value === null ? '–' : two(hoverScore.value)}`;
});

const deviceLine = computed(() => {
  if (loadError.value) return `The interactive segmenter did not load: ${loadError.value}`;
  const c = cutter.value;
  if (c) return c.device === 'GPU' ? 'Running on your graphics card' : 'Running on your processor';
  const p = cutterProgress.value;
  if (p) return `Downloading the interactive segmenter: ${mb(p.loaded)} of ${mb(p.total)} MB`;
  return 'The interactive segmenter is not downloaded yet';
});

watch([threshold, view], () => {
  count();
  stage.redraw();
});

onMounted(() => {
  cutterSize().then(n => (size.value = n), () => {});
  stage.showPhoto(); // the model may already be loaded from an earlier visit to this lesson
});
</script>

<template>
  <section id="views" class="fig lab-bench my-0" aria-label="Cutting out what you tap">
    <div class="flex flex-wrap items-center gap-2">
      <div class="flex flex-wrap gap-2" role="group" aria-label="Brush">
        <button type="button" class="btn" :aria-pressed="brush === 'keep'" @click="brush = 'keep'">
          <i class="size-3 rounded-full" :style="{ background: BRUSH_COLOR.keep }" aria-hidden="true"></i>Keep
        </button>
        <button type="button" class="btn" :aria-pressed="brush === 'remove'" @click="brush = 'remove'">
          <i class="size-3 rounded-full" :style="{ background: BRUSH_COLOR.remove }" aria-hidden="true"></i>Remove
        </button>
      </div>
      <div class="flex flex-wrap gap-2" role="group" aria-label="What to show">
        <button type="button" class="btn" :aria-pressed="view === 'overlay'" @click="view = 'overlay'">Over the picture</button>
        <button type="button" class="btn" :aria-pressed="view === 'cutout'" @click="view = 'cutout'">Cut out</button>
      </div>
      <div class="ml-auto flex gap-2">
        <button type="button" class="btn" :disabled="!lines.length" @click="undo">Undo</button>
        <button type="button" class="btn" :disabled="!lines.length" @click="startOver">Start over</button>
      </div>
    </div>

    <LabStage :source="stage.source.value" :input="stage.input" :banner="banner" ask="Show the model a picture"
      ask-text="Open a photo, or turn on your camera and take a picture. Then tap what to cut out."
      :device="deviceLine" :state="loadError ? 'error' : cutter ? 'ready' : 'loading'"
      :ms="0" :photo-error="stage.photoError.value" @photo="stage.openPhoto">
      <canvas ref="canvas" class="size-full touch-none object-contain" :class="pictured ? (working ? 'cursor-wait' : 'cursor-crosshair') : ''"
        role="img" :aria-label="stats?.pixels ? `Cut out: ${headline}` : 'Camera or photo view'"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @contextmenu.prevent></canvas>
      <button v-if="stage.source.value === 'camera'" type="button"
        class="btn btn-primary absolute bottom-4 left-1/2 -translate-x-1/2 px-5 py-2.5 text-base shadow-md" @click="takePicture">
        Take a picture
      </button>
    </LabStage>

    <div v-if="!cutter" class="grid gap-4 rounded-xl border border-line bg-white p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div>
        <p class="font-semibold">This lesson's model is {{ size ? `${mb(size)} MB` : 'about 35 MB' }} to download the first time.</p>
        <p class="mt-1 text-sm text-ink-soft">
          It downloads only when you ask, from this site, and runs on this device. Your browser keeps a copy for next time.
        </p>
        <div v-if="loading" class="mt-3 grid gap-1">
          <span class="relative h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Download"
            :aria-valuenow="cutterProgress ? Math.round((cutterProgress.loaded / cutterProgress.total) * 100) : 0" aria-valuemin="0" aria-valuemax="100">
            <span class="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width]"
              :style="{ width: cutterProgress ? `${(cutterProgress.loaded / cutterProgress.total) * 100}%` : '0%' }"></span>
          </span>
          <span class="text-sm text-ink-soft">{{ cutterProgress ? `${mb(cutterProgress.loaded)} of ${mb(cutterProgress.total)} MB` : 'Starting…' }}</span>
        </div>
        <p v-if="loadError" role="alert" class="mt-2 font-semibold text-bad">It did not load: {{ loadError }}</p>
      </div>
      <button v-if="!loading" type="button" class="btn btn-primary justify-self-start px-4 py-2" @click="startLoad">
        {{ loadError ? 'Try again' : 'Download the model' }}
      </button>
    </div>
  </section>

  <section class="fig lab-notes my-0" aria-label="What the interactive segmenter cut out">
    <div class="grid gap-6 @xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <div class="grid content-start gap-4">
        <p aria-live="polite">
          <strong class="block text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%]">{{ headline }}</strong>
          <span v-if="lines.length" class="mt-1 block text-ink-soft">
            from {{ keeps }} keep {{ keeps === 1 ? 'stroke' : 'strokes' }}<template v-if="removes"> and {{ removes }} remove {{ removes === 1 ? 'stroke' : 'strokes' }}</template>
          </span>
        </p>

        <div class="grid grid-cols-2 gap-3">
          <div class="well p-4">
            <p class="text-sm font-semibold text-ink-soft">Encoder</p>
            <p class="readout mt-1 text-3xl leading-none">{{ ENCODER_MB }} MB</p>
            <p class="mt-2 text-sm">Reads the whole picture into feature maps.</p>
          </div>
          <div class="well p-4">
            <p class="text-sm font-semibold text-ink-soft">Decoder</p>
            <p class="readout mt-1 text-3xl leading-none">{{ DECODER_MB }} MB</p>
            <p class="mt-2 text-sm">Turns your strokes and those maps into a mask.</p>
          </div>
        </div>
        <p class="text-[0.95rem]">
          Segment Anything (SAM) is split the same way so the encoder can run once per picture, leaving only the small decoder
          for each tap. The browser version of MagicTouch runs both again for every stroke, so the cut comes when you lift
          your finger, not while you drag.
          <span class="whitespace-nowrap">Last stroke: <strong class="readout">{{ working ? '…' : strokeMs ? `${fmt(strokeMs)} ms` : '–' }}</strong>.</span>
        </p>
      </div>

      <div class="grid content-start gap-3">
        <pre class="well min-h-44 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap" aria-live="polite">{{ maskText }}</pre>
        <p class="text-sm text-ink-soft">The dashed box is the mask's tightest box, the answer a detector would give.</p>
      </div>
    </div>

    <div class="grid gap-5 border-t border-line pt-5 @2xl:grid-cols-2">
      <div>
        <h3 class="font-bold">Strokes are the prompt</h3>
        <p class="mt-2 text-[0.95rem]">
          There is no list of categories. Each stroke is a few points, as fractions of the picture's width and height, marked
          keep or remove. The decoder reads all of them together, so a remove stroke can carve a hole in what a keep stroke
          took. Hold Shift, or use the right mouse button, to swap the brush for one stroke.
        </p>
      </div>
      <div>
        <h3 class="font-bold">Still a score per pixel</h3>
        <p class="mt-2 text-[0.95rem]">
          The decoder returns one score per pixel, how likely it is part of what you marked, and the slider decides which
          count. It is the same answer as in
          <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('lab', 'people')">Cutting out a person</a>,
          for a category you choose by pointing.
        </p>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Interactive segmenter:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://developers.google.com/edge/mediapipe/solutions/vision/interactive_segmenter" target="_blank" rel="noopener">MediaPipe MagicTouch</a>,
      version 2, by Google, Apache License 2.0. Its model card is for photo editing and labelling objects, and puts
      cutting out a person who has not agreed to it, and any form of surveillance, outside what it is for.
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
