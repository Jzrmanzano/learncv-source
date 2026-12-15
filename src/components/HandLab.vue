<script setup lang="ts">
import type { HandLandmarker, HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { link } from '../router';
import { smoothPoints, type P3 } from '../smoothing';
import { deviceText, loadHandTracker, type Loaded } from '../vision';
import LabStage from './lab/LabStage.vue';
import { drawTag, useStage } from './lab/stage';
import FingerTable from './models/FingerTable.vue';
import { BONES, NAMES, readHand, type P } from './models/hand';
import { ACCENT, FINGER_COLOR, INK, two } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();
const emit = defineEmits<{ camera: [] }>();

interface Hand { label: string; score: number; pts: P3[] }

const canvas = useTemplateRef('canvas');
const tracker = shallowRef<Loaded<HandLandmarker> | null>(null);
const loadError = ref('');
const hands = shallowRef<Hand[]>([]);
const picked = ref(8);
let mode: 'VIDEO' | 'IMAGE' = 'VIDEO';
let busy = false; // true while the model changes settings and can't be asked
let previous: Hand[] = [];

const stage = useStage(canvas, () => props.stream, {
  async prepare(still) {
    const want = still ? 'IMAGE' : 'VIDEO';
    if (mode !== want) {
      mode = want;
      await applyOptions();
    }
  },
  detect(c, still) {
    const t = tracker.value?.model;
    if (!t || busy || mode !== (still ? 'IMAGE' : 'VIDEO')) return;
    take(stage.timed(() => (still ? t.detect(c) : t.detectForVideo(c, performance.now()))), still);
  },
  draw: drawHands,
  clear() {
    previous = [];
    hands.value = [];
  },
});

const hand = computed(() => hands.value[0] ?? null);
const read = computed(() => hand.value && readHand(hand.value.pts.map(([x, y]): P => [x, y])));

const banner = computed(() => {
  if (!stage.source.value || loadError.value) return '';
  if (!tracker.value) return 'Loading the hand model…';
  if (hands.value.length) return '';
  return stage.source.value === 'camera'
    ? 'No hand found. Hold one hand up, palm toward the camera, in good light.'
    : 'No hand found in this photo.';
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

function line(ctx: CanvasRenderingContext2D, a: P3, b: P3, width: number, color: string) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function dot(ctx: CanvasRenderingContext2D, p: P3, r: number, fill: string, stroke: string, width: number) {
  ctx.beginPath();
  ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function drawHands(ctx: CanvasRenderingContext2D) {
  ctx.lineCap = 'round';
  hands.value.forEach((h, n) => {
    // A white edge under each bone keeps the colors readable on any background
    for (const [a, b] of BONES) line(ctx, h.pts[a], h.pts[b], 7, 'rgb(255 255 255 / 0.85)');
    for (const [a, b, f] of BONES) line(ctx, h.pts[a], h.pts[b], 3.5, f < 0 ? '#8a94a3' : FINGER_COLOR[f]);
    h.pts.forEach(p => dot(ctx, p, 4, '#ffffff', INK, 1.5));
    const wrist = h.pts[0];
    drawTag(ctx, `${h.label} hand ${Math.round(h.score * 100)}%`, wrist[0] - 40, wrist[1] + 14);
    if (n === 0) {
      const p = h.pts[picked.value];
      dot(ctx, p, 7.5, ACCENT, '#ffffff', 2.5);
      drawTag(ctx, `${picked.value} ${NAMES[picked.value]}`, p[0] + 14, p[1] - 26);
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

/** Sends the slider values and running mode to the model */
async function applyOptions() {
  const t = tracker.value?.model;
  if (!t) return;
  busy = true;
  try {
    await t.setOptions({
      runningMode: mode,
      numHands: props.params.hands,
      minHandDetectionConfidence: props.params.score / 100,
    });
  } finally {
    busy = false;
  }
  previous = [];
}

// Picking: the point nearest the pointer, within reach, becomes the one to follow
function pick(e: PointerEvent) {
  const h = hand.value;
  if (!h) return;
  const { x, y, k } = stage.toCanvas(e);
  let best = -1, bestD = 28 / k;
  h.pts.forEach(([px, py], i) => {
    const d = Math.hypot(px - x, py - y);
    if (d < bestD) [best, bestD] = [i, d];
  });
  if (best >= 0) picked.value = best;
}

// A photo is drawn once, so redraw it when the picked point changes
watch(picked, stage.redraw);

// Changing settings rebuilds part of the model, so wait until the slider rests
let settle = 0;
watch(() => [props.params.hands, props.params.score], () => {
  clearTimeout(settle);
  settle = window.setTimeout(async () => {
    await applyOptions();
    await stage.showPhoto();
  }, 150);
});

onMounted(async () => {
  try {
    tracker.value = await loadHandTracker();
    await applyOptions();
    await stage.showPhoto();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
});

onUnmounted(() => clearTimeout(settle));
</script>

<template>
  <section id="views" class="fig my-0" aria-label="Hand tracking">
    <LabStage :source="stage.source.value" :banner="banner" ask="Show the model a hand"
      ask-text="Turn on your camera, or open a photo with a hand in it."
      :device="deviceText('hand model', tracker, loadError)" :state="loadError ? 'error' : tracker ? 'ready' : 'loading'"
      :ms="stage.ms.value" :photo-error="stage.photoError.value" @camera="emit('camera')" @photo="stage.openPhoto">
      <canvas ref="canvas" class="size-full object-contain" :class="hand ? 'cursor-crosshair' : ''"
        role="img" :aria-label="hand ? `${hand.label} hand with 21 points; following point ${picked}, ${NAMES[picked]}` : 'Camera or photo view'"
        @pointerdown="pick" @pointermove="e => e.buttons && pick(e)"></canvas>
    </LabStage>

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
