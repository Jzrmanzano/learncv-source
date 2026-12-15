<script setup lang="ts">
import type { HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { loadHandTracker, type Tracker } from '../handTracker';
import { link } from '../router';
import { smoothPoints, type P3 } from '../smoothing';
import FingerTable from './models/FingerTable.vue';
import { BONES, NAMES, readHand, type P } from './models/hand';
import { ACCENT, FINGER_COLOR, INK, two } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();
const emit = defineEmits<{ camera: [] }>();

interface Hand { label: string; score: number; pts: P3[] }

const WIDTH = 640; // canvas width; the height follows the picture's shape
const canvas = useTemplateRef('canvas');
const tracker = shallowRef<Tracker | null>(null);
const loadError = ref('');
const photo = shallowRef<ImageBitmap | null>(null);
const hands = shallowRef<Hand[]>([]);
const picked = ref(8);
const ms = ref(0);
const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
let ctx: CanvasRenderingContext2D;
let frame = 0;
let lastTime = -1;
let mode: 'VIDEO' | 'IMAGE' = 'VIDEO';
let busy = false; // true while the model changes settings and can't be asked
let previous: Hand[] = [];

const source = computed(() => (props.stream ? 'camera' : photo.value ? 'photo' : null));
const hand = computed(() => hands.value[0] ?? null);
const read = computed(() => hand.value && readHand(hand.value.pts.map(([x, y]): P => [x, y])));

const banner = computed(() => {
  if (!source.value || loadError.value) return '';
  if (!tracker.value) return 'Loading the hand model…';
  if (hands.value.length) return '';
  return source.value === 'camera'
    ? 'No hand found. Hold one hand up, palm toward the camera, in good light.'
    : 'No hand found in this photo.';
});

const device = computed(() => {
  if (loadError.value) return `The hand model did not load: ${loadError.value}`;
  if (!tracker.value) return 'Loading the hand model (about 22 MB the first time)';
  return tracker.value.device === 'GPU' ? 'Running on your graphics card' : 'Running on your processor';
});

/** The picked point as the model reports it, then converted to pixels */
const pointText = computed(() => {
  const h = hand.value, c = canvas.value;
  if (!h || !c) return 'Points appear here once the model finds a hand.';
  const [x, y, z] = h.pts[picked.value];
  const side = z < 0 ? 'closer to the camera than the wrist' : z > 0 ? 'farther from the camera than the wrist' : 'the wrist is the zero point';
  return `${picked.value} ${NAMES[picked.value]}\n\n` +
    `x = ${(x / c.width).toFixed(3)} × ${c.width} = ${Math.round(x)} px\n` +
    `y = ${(y / c.height).toFixed(3)} × ${c.height} = ${Math.round(y)} px\n` +
    `z = ${z.toFixed(3)}  (${side})`;
});

// Canvas size is set by hand, not by Vue, because resizing a canvas clears it
// and a Vue update would land after this frame has been drawn.
function fitTo(w: number, h: number) {
  const c = canvas.value!, height = Math.round((WIDTH * h) / w);
  if (c.width !== WIDTH || c.height !== height) [c.width, c.height] = [WIDTH, height];
}

function drawPicture() {
  const { width: w, height: h } = canvas.value!;
  ctx.save();
  if (source.value === 'camera') {
    ctx.translate(w, 0);
    ctx.scale(-1, 1); // mirror, so it feels natural
    ctx.drawImage(video, 0, 0, w, h);
  } else if (photo.value) ctx.drawImage(photo.value, 0, 0, w, h);
  else ctx.clearRect(0, 0, w, h);
  ctx.restore();
}

function line(a: P3, b: P3, width: number, color: string) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function dot(p: P3, r: number, fill: string, stroke: string, width: number) {
  ctx.beginPath();
  ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function tag(text: string, x: number, y: number) {
  ctx.font = '650 13px "Mona Sans Variable", system-ui, sans-serif';
  const w = ctx.measureText(text).width + 12, c = canvas.value!;
  const left = Math.min(Math.max(2, x), c.width - w - 2), top = Math.min(Math.max(2, y), c.height - 22);
  ctx.fillStyle = INK;
  ctx.fillRect(left, top, w, 20);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, left + 6, top + 14.5);
}

function drawHands() {
  ctx.lineCap = 'round';
  hands.value.forEach((h, n) => {
    // A white edge under each bone keeps the colors readable on any background
    for (const [a, b] of BONES) line(h.pts[a], h.pts[b], 7, 'rgb(255 255 255 / 0.85)');
    for (const [a, b, f] of BONES) line(h.pts[a], h.pts[b], 3.5, f < 0 ? '#8a94a3' : FINGER_COLOR[f]);
    h.pts.forEach(p => dot(p, 4, '#ffffff', INK, 1.5));
    const wrist = h.pts[0];
    tag(`${h.label} hand ${Math.round(h.score * 100)}%`, wrist[0] - 40, wrist[1] + 14);
    if (n === 0) {
      const p = h.pts[picked.value];
      dot(p, 7.5, ACCENT, '#ffffff', 2.5);
      tag(`${picked.value} ${NAMES[picked.value]}`, p[0] + 14, p[1] - 26);
    }
  });
}

// MediaPipe names the hand as if the picture were a mirrored selfie. The camera
// view is mirrored before the model sees it, so its labels already fit; a photo
// is not mirrored, so its labels are swapped back.
const swap = (label: string) => ({ Left: 'Right', Right: 'Left' })[label] ?? label;

function take(r: HandLandmarkerResult, still: boolean) {
  const { width: w, height: h } = canvas.value!;
  const amount = still ? 0 : props.params.smooth / 10;
  hands.value = r.landmarks.map((marks, i) => {
    const best = r.handedness[i]?.[0];
    const label = still ? swap(best?.categoryName ?? '') : (best?.categoryName ?? '');
    const raw = marks.map((m): P3 => [m.x * w, m.y * h, m.z]);
    // Only mix in the last frame if it was the same hand in the same slot
    const before = !still && previous[i]?.label === label ? previous[i].pts : null;
    return { label, score: best?.score ?? 0, pts: smoothPoints(before, raw, amount) };
  });
  previous = hands.value;
}

function timed<T>(run: () => T): T {
  const start = performance.now(), out = run(), took = performance.now() - start;
  ms.value = ms.value ? ms.value * 0.9 + took * 0.1 : took;
  return out;
}

function loop() {
  frame = requestAnimationFrame(loop);
  if (video.readyState < 2 || video.currentTime === lastTime) return; // no new frame yet
  lastTime = video.currentTime;
  fitTo(video.videoWidth, video.videoHeight);
  drawPicture();
  const t = tracker.value;
  if (t && mode === 'VIDEO' && !busy) take(timed(() => t.landmarker.detectForVideo(canvas.value!, performance.now())), false);
  drawHands();
}

async function detectPhoto() {
  const t = tracker.value, img = photo.value;
  if (!img) return;
  fitTo(img.width, img.height);
  drawPicture();
  if (t) {
    if (mode !== 'IMAGE') await setMode('IMAGE');
    take(timed(() => t.landmarker.detect(canvas.value!)), true);
  }
  drawHands();
}

/** Sends the slider values and running mode to the model */
async function applyOptions() {
  const t = tracker.value;
  if (!t) return;
  busy = true;
  try {
    await t.landmarker.setOptions({
      runningMode: mode,
      numHands: props.params.hands,
      minHandDetectionConfidence: props.params.score / 100,
    });
  } finally {
    busy = false;
  }
  previous = [];
}

async function setMode(m: typeof mode) {
  mode = m;
  await applyOptions();
}

async function useSource() {
  cancelAnimationFrame(frame);
  previous = [];
  hands.value = [];
  ms.value = 0;
  const stream = props.stream;
  video.srcObject = stream;
  if (stream) {
    photo.value?.close();
    photo.value = null;
    if (mode !== 'VIDEO') await setMode('VIDEO');
    await video.play().catch(() => {}); // rejects if the camera is stopped meanwhile
    lastTime = -1;
    if (props.stream === stream) loop();
  } else if (photo.value) await detectPhoto();
  else drawPicture();
}

const photoError = ref(false);
async function openPhoto(e: Event) {
  const input = e.target as HTMLInputElement, file = input.files?.[0];
  input.value = ''; // so choosing the same file again still counts as a change
  if (!file) return;
  photoError.value = false;
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return (photoError.value = true);
  photo.value?.close();
  photo.value = img;
  previous = [];
  ms.value = 0;
  await detectPhoto();
}

// Picking: the point nearest the pointer, within reach, becomes the one to follow
function pick(e: PointerEvent) {
  const h = hand.value, c = canvas.value!;
  if (!h) return;
  const r = c.getBoundingClientRect();
  const k = Math.min(r.width / c.width, r.height / c.height); // object-contain scale
  const x = (e.clientX - r.left - (r.width - c.width * k) / 2) / k;
  const y = (e.clientY - r.top - (r.height - c.height * k) / 2) / k;
  let best = -1, bestD = 28 / k;
  h.pts.forEach(([px, py], i) => {
    const d = Math.hypot(px - x, py - y);
    if (d < bestD) [best, bestD] = [i, d];
  });
  if (best >= 0) picked.value = best;
}

// A photo is drawn once, so redraw it when the picked point changes
watch(picked, () => source.value === 'photo' && (drawPicture(), drawHands()));

// Changing settings rebuilds part of the model, so wait until the slider rests
let settle = 0;
watch(() => [props.params.hands, props.params.score], () => {
  clearTimeout(settle);
  settle = window.setTimeout(async () => {
    await applyOptions();
    if (source.value === 'photo') await detectPhoto();
  }, 150);
});

watch(() => props.stream, useSource);

onMounted(async () => {
  ctx = canvas.value!.getContext('2d')!;
  fitTo(4, 3);
  useSource();
  try {
    tracker.value = await loadHandTracker();
    await applyOptions();
    if (source.value === 'photo') await detectPhoto();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
});

onUnmounted(() => {
  cancelAnimationFrame(frame);
  clearTimeout(settle);
  video.srcObject = null;
  photo.value?.close();
});
</script>

<template>
  <section id="views" class="fig my-0" aria-label="Hand tracking">
    <div class="relative aspect-[4/3] overflow-hidden rounded-lg bg-surface-2 ring-1 ring-line">
      <canvas ref="canvas" class="size-full object-contain" :class="hand ? 'cursor-crosshair' : ''"
        role="img" :aria-label="hand ? `${hand.label} hand with 21 points; following point ${picked}, ${NAMES[picked]}` : 'Camera or photo view'"
        @pointerdown="pick" @pointermove="e => e.buttons && pick(e)"></canvas>

      <div v-if="!source" class="plot-paper absolute inset-0 grid place-content-center justify-items-center gap-3 p-6 text-center">
        <p class="text-xl font-bold tracking-tight">Show the model a hand</p>
        <p class="max-w-sm text-ink-soft">Turn on your camera, or open a photo with a hand in it. Both stay on this device.</p>
        <div class="mt-2 flex flex-wrap justify-center gap-2">
          <button type="button" class="btn btn-primary px-4 py-2" @click="emit('camera')">Use my camera</button>
          <label class="btn cursor-pointer px-4 py-2 focus-within:ring-2 focus-within:ring-accent">
            Open a photo<input type="file" accept="image/*" class="sr-only" @change="openPhoto">
          </label>
        </div>
      </div>
      <p v-else-if="banner" role="status"
        class="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] rounded-lg bg-white/95 px-3 py-1.5 text-sm font-semibold shadow-xs ring-1 ring-line">
        {{ banner }}
      </p>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
      <p class="flex items-center gap-2" :class="loadError ? 'font-semibold text-bad' : 'text-ink-soft'">
        <i class="size-2 rounded-full" :class="loadError ? 'bg-bad' : tracker ? 'bg-good' : 'bg-ink-soft/50'"></i>{{ device }}
      </p>
      <p v-if="ms" class="text-ink-soft"><b class="readout text-base text-ink">{{ Math.round(ms) }} ms</b> per picture</p>
      <label v-if="source === 'photo'" class="btn cursor-pointer px-3 py-1.5 focus-within:ring-2 focus-within:ring-accent">
        Open another photo<input type="file" accept="image/*" class="sr-only" @change="openPhoto">
      </label>
      <p v-if="photoError" role="alert" class="w-full font-semibold text-bad">That file could not be opened as a picture. Try a JPEG or PNG.</p>
    </div>

    <div class="grid gap-6 border-t border-line pt-5 md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
      <div class="grid content-start gap-4">
        <p aria-live="polite">
          <strong class="block text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%]">{{ read ? read.gesture : 'No hand yet' }}</strong>
          <span v-if="read && !read.pinch && !read.gesture.endsWith(' up')" class="mt-1 block text-ink-soft">
            {{ read.count }} {{ read.count === 1 ? 'finger' : 'fingers' }} up
          </span>
        </p>
        <FingerTable v-if="read" :read="read" />
        <p v-if="read" class="rounded-xl border p-3 text-sm transition-colors" :class="read.pinch ? 'border-accent bg-accent text-white' : 'border-line bg-white'">
          Thumb tip to index tip: <b class="tabular-nums">{{ two(read.pinchRatio) }}</b> palm lengths. Below 0.25 counts as a pinch.
        </p>
        <p v-else class="text-ink-soft">The finger table fills in when the model finds a hand.</p>
      </div>
      <div class="grid content-start gap-3">
        <label class="grid gap-1.5 text-sm font-semibold">
          Point to follow
          <select v-model.number="picked" class="rounded-lg border border-line bg-white px-3 py-2 font-normal">
            <option v-for="(name, i) in NAMES" :key="i" :value="i">{{ i }} {{ name }}</option>
          </select>
        </label>
        <pre class="well min-h-36 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap">{{ pointText }}</pre>
        <p class="text-sm text-ink-soft">Or tap a dot on the picture.</p>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Hand model:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker" target="_blank" rel="noopener">MediaPipe Hand Landmarker</a>
      by Google, Apache License 2.0. Its model card says it works best on a bare, clearly visible hand in good light, and is
      least accurate at the fingertips.
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
