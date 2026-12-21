<script setup lang="ts">
import type { PoseLandmarker, PoseLandmarkerResult } from '@mediapipe/tasks-vision';
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { link } from '../router';
import { smoothPoints, type P3 } from '../smoothing';
import { deviceText, loadPoseTracker, type Loaded } from '../vision';
import { firstMb, hitsOf, inputOf, pointsOf, useYolo, YOLO, YOLO_CONF } from '../yolo';
import { angleAt, BODY_BONES, BODY_NAMES, COCO_BONES, COCO_IN_BLAZE, JOINTS, MIRROR, SIDE_COLOR } from './lab/body';
import LabStage from './lab/LabStage.vue';
import ModelSwitch from './lab/ModelSwitch.vue';
import { dot, line } from './lab/skeleton';
import { drawTag, useStage } from './lab/stage';
import { ACCENT, INK } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();

/**
 * One body's points, in BlazePose's numbering of 33. YOLO26n-pose gives only
 * COCO's 17 of them, with no depth: its other slots stay empty, and `present`
 * says which slots the model filled.
 */
interface Body {
  /** Canvas pixels, with BlazePose's own depth guess as z (0 for YOLO) */
  pts: P3[];
  /** BlazePose's 3D guess in whole centimeters, with the point between the hips at 0, 0, 0; null for YOLO, which has none */
  world: P3[] | null;
  /** How likely each point is to be in view, from 0 to 1: BlazePose's visibility, or YOLO's confidence */
  vis: number[];
  present: readonly number[];
}
/** One frame's points before mirroring and smoothing, with world in meters instead of centimeters */
type Raw = Body;

/** How much of the last frame a still point keeps, like the hand lesson's Smoothing slider at 6 */
const SMOOTH = 0.6;
/** Angles kept for the chart: about five seconds of camera frames */
const HISTORY = 150;
const IN_ORDER = MIRROR.map((_, i) => i);
/** The chart's height in its own units, and where 0° and 180° sit in it */
const CHART_H = 120;
const yOf = (deg: number) => CHART_H - 10 - (deg / 180) * (CHART_H - 20);

const canvas = useTemplateRef('canvas');
const tracker = shallowRef<Loaded<PoseLandmarker> | null>(null);
const loadError = ref('');
const body = shallowRef<Body | null>(null);
const jointId = ref('left-elbow');
const view = ref<'front' | 'side'>('front');
/** The joint's angle on each recent camera frame; NaN where it could not be read */
const history = shallowRef<number[]>([]);
const reps = ref(0);
const phase = ref<'bent' | 'straight' | null>(null);
let mode: 'VIDEO' | 'IMAGE' = 'VIDEO';
let busy = false; // true while the model changes settings and can't be asked
/** Last frame's points before rounding, to smooth the next frame with */
let previous: { pts: P3[]; world: P3[] | null } | null = null;

const joint = computed(() => JOINTS.find(j => j.id === jointId.value)!);
const floor = computed(() => props.params.vis / 100);
const shortName = (i: number) => BODY_NAMES[i].replace(/^(left|right) /, '');

const stage = useStage(canvas, () => props.stream, {
  async prepare(still) {
    const want = still ? 'IMAGE' : 'VIDEO';
    if (mode === want) return;
    mode = want;
    const t = tracker.value?.model;
    if (!t) return;
    busy = true;
    try {
      await t.setOptions({ runningMode: mode });
    } finally {
      busy = false;
    }
  },
  detect(c, still) {
    if (onYolo.value) {
      const y = yolo.value?.model;
      if (!y) return;
      // Timed from preparing the picture to reading the answer, as MediaPipe's own call is
      return stage.timed(() => {
        const { input, fit } = inputOf(c, 'pose');
        return y.run(input).then(([out]) => {
          if (!onYolo.value) return;
          const best = hitsOf(out, fit, YOLO_CONF, c.width, c.height)[0]; // the most confident person
          if (!best) return take(null, still);
          // Into BlazePose's numbering, so the joints, bones and mirroring are the same for both models
          const pts = BODY_NAMES.map((): P3 => [0, 0, 0]), vis = BODY_NAMES.map(() => 0);
          pointsOf(out, best.row, fit).forEach(([x, y2, conf], k) => {
            pts[COCO_IN_BLAZE[k]] = [x, y2, 0];
            vis[COCO_IN_BLAZE[k]] = conf;
          });
          take({ pts, world: null, vis, present: COCO_IN_BLAZE }, still);
        });
      });
    }
    const t = tracker.value?.model;
    if (!t || busy || mode !== (still ? 'IMAGE' : 'VIDEO')) return;
    take(fromMediaPipe(stage.timed(() => (still ? t.detect(c) : t.detectForVideo(c, performance.now())))), still);
  },
  draw,
  clear() {
    previous = null;
    body.value = null;
    startAgain();
  },
});

function fromMediaPipe(r: PoseLandmarkerResult): Raw | null {
  const marks = r.landmarks[0], world = r.worldLandmarks[0];
  if (!marks || !world) return null;
  const { width: w, height: h } = canvas.value!;
  return {
    pts: marks.map((m): P3 => [m.x * w, m.y * h, m.z]),
    world: world.map((m): P3 => [m.x, m.y, m.z]),
    vis: marks.map(m => m.visibility ?? 0),
    present: IN_ORDER,
  };
}

function take(raw: Raw | null, still: boolean) {
  if (!raw) {
    previous = body.value = null;
    if (!still) count();
    return;
  }
  // A photo is read as it is; the camera view is mirrored, so its left and right are swapped back
  const order = still ? IN_ORDER : MIRROR, world = raw.world;
  let pts = order.map(k => raw.pts[k]), meters = world && order.map(k => world[k]);
  const across = (p: P3[]) => Math.hypot(p[11][0] - p[12][0], p[11][1] - p[12][1]); // shoulder to shoulder
  if (!still && previous) {
    pts = smoothPoints(previous.pts, pts, SMOOTH, across(pts));
    if (meters && previous.world) meters = smoothPoints(previous.world, meters, SMOOTH, across(meters));
  }
  previous = still ? null : { pts, world: meters };
  // Whole centimeters, so every number in the readout can be checked by hand
  const cm = meters && meters.map(p => p.map(v => Math.round(v * 100)) as P3);
  body.value = { pts, world: cm, vis: order.map(k => raw.vis[k]), present: raw.present };
  if (!still) count();
}

// The angle at the picked joint, in 3D and as it looks in the picture

/** A point in whole picture pixels, flat, so the 2D readout can be checked by hand */
const px = (p: P3): P3 => [Math.round(p[0]), Math.round(p[1]), 0];

const angles = computed(() => {
  const b = body.value;
  if (!b) return null;
  const [i, j, k] = joint.value.at, w = b.world;
  return {
    world: w ? angleAt(w[i], w[j], w[k]) : null,
    flat: angleAt(px(b.pts[i]), px(b.pts[j]), px(b.pts[k]), true),
    vis: [b.vis[i], b.vis[j], b.vis[k]],
  };
});
/** The angle that counts: the 3D one where the model gives depth, otherwise the flat one */
const main = computed(() => angles.value && (angles.value.world ?? angles.value.flat));
/** Whether all three of the joint's points are likely enough to be in view to count */
const seen = computed(() => !!angles.value && Math.min(...angles.value.vis) >= floor.value);

// The counter: bent below one threshold, then straight above another, makes one rep

function count() {
  const deg = main.value && seen.value ? main.value.degrees : NaN;
  history.value = [...history.value.slice(1 - HISTORY), deg];
  if (Number.isNaN(deg)) return;
  const { down, up } = props.params;
  if (phase.value === 'straight' && deg < down) phase.value = 'bent';
  else if (phase.value === 'bent' && deg > up) {
    phase.value = 'straight';
    reps.value++;
  } else if (phase.value === null) phase.value = deg > up ? 'straight' : deg < down ? 'bent' : null;
}

function startAgain() {
  reps.value = 0;
  phase.value = null;
  history.value = [];
}

const trace = computed(() => {
  let d = '', gap = true;
  history.value.forEach((deg, i) => {
    if (Number.isNaN(deg)) return (gap = true);
    d += `${gap ? 'M' : 'L'}${((i + HISTORY - history.value.length) * 300) / (HISTORY - 1)} ${yOf(deg)}`;
    gap = false;
  });
  return d;
});

const phaseText = computed(() => {
  if (!body.value) return 'Waiting for a body';
  if (!seen.value) return `Paused: a point is under ${props.params.vis}% visibility`;
  return phase.value === 'bent' ? 'Bent: straighten to count it' : phase.value === 'straight' ? 'Straight: bend to start a rep' : 'Waiting for a clear bend or stretch';
});

// What the notes say

const headline = computed(() => {
  if (!stage.source.value) return 'No picture yet';
  const a = angles.value;
  return a ? `${joint.value.name} ${Math.round((a.world ?? a.flat).degrees)}°${a.world ? '' : ', 2D'}` : 'No body found';
});
const subline = computed(() => {
  const a = angles.value;
  if (!a) return '';
  return a.world
    ? `In 3D, from the model's guess. Flat in the picture it looks ${Math.round(a.flat.degrees)}°.`
    : 'Flat, in the picture. YOLO26n-pose gives 17 points with no depth, so there is no 3D angle.';
});

/** A real minus sign, not a hyphen */
const num = (n: number, digits = 0) => (n < 0 ? `−${(-n).toFixed(digits)}` : n.toFixed(digits));
const signed = (n: number, first: boolean) => (first ? num(n) : n < 0 ? `− ${-n}` : `+ ${n}`);
const vec = (v: readonly number[]) => `(${v.map(n => num(n)).join(', ')})`;

/**
 * The angle worked through: in whole centimeters in 3D for BlazePose, in whole
 * picture pixels in 2D for YOLO. Lines stay under about 32 characters.
 */
const readout = computed(() => {
  const a = angles.value, b = body.value;
  if (!a || !b) return 'The angle is worked out here once the model finds a body.';
  const [i, j, k] = joint.value.at, [n1, n2, n3] = [i, j, k].map(shortName);
  const world = b.world, w = a.world ?? a.flat, unit = world ? 'cm' : 'px';
  const keep = (v: readonly number[]) => (world ? v : v.slice(0, 2)); // a flat angle has no z to show
  const id = (n: number) => (world ? n : COCO_IN_BLAZE.indexOf(n)); // each model's own point numbers
  const pt = (n: number) => `${shortName(n).padEnd(9)}${vec(world ? world[n] : keep(px(b.pts[n])))}`;
  return [
    joint.value.name.toLowerCase(),
    `${n1} ${id(i)}, ${n2} ${id(j)}, ${n3} ${id(k)}`,
    '',
    world ? 'in 3D, cm from the hips' : 'in 2D, picture pixels',
    pt(i), pt(j), pt(k),
    '',
    `a = ${n1} − ${n2}`,
    `  = ${vec(keep(w.u))}, ${w.lu.toFixed(1)} ${unit}`,
    `b = ${n3} − ${n2}`,
    `  = ${vec(keep(w.v))}, ${w.lv.toFixed(1)} ${unit}`,
    `a·b = ${keep(w.products).map((p, n) => signed(p, n === 0)).join(' ')}`,
    `    = ${num(w.dot)}`,
    `cos = ${num(w.dot)} ÷ (${w.lu.toFixed(1)} × ${w.lv.toFixed(1)})`,
    // Three decimals: near −1 and 1 the angle changes fast, and two would be off by degrees
    `    = ${num(w.cos, 3)}`,
    `angle = acos(${num(w.cos, 3)}) = ${Math.round(w.degrees)}°`,
    '',
    world ? `flat, in the picture: ${Math.round(a.flat.degrees)}°` : 'no depth, so no 3D angle',
    `${world ? 'visibility' : 'confidence'} ${a.vis.map(v => v.toFixed(2)).join(', ')}`,
  ].join('\n');
});

/** Points the model placed but thinks are hidden, under the visibility threshold */
const hidden = computed(() => (body.value ? body.value.present.filter(i => body.value!.vis[i] < floor.value) : []));

// The 3D guess, seen from the front or the side

const across = (p: P3) => (view.value === 'front' ? p[0] : p[2]);
const isJointBone = (a: number, b: number) => {
  const [i, j, k] = joint.value.at;
  return (a === i && b === j) || (a === j && b === i) || (a === j && b === k) || (a === k && b === j);
};

// The picture

function draw(ctx: CanvasRenderingContext2D) {
  const b = body.value, a = angles.value;
  if (!b || !a) return;
  const solid = (i: number) => b.vis[i] >= floor.value;
  ctx.lineCap = 'round';
  for (const [i, j, side] of b.world ? BODY_BONES : COCO_BONES) {
    ctx.globalAlpha = solid(i) && solid(j) ? 1 : 0.35; // a bone to a hidden point is drawn faint
    line(ctx, b.pts[i], b.pts[j], 6, 'rgb(255 255 255 / 0.85)'); // a white edge keeps the colors readable on any background
    line(ctx, b.pts[i], b.pts[j], 3, SIDE_COLOR[side]);
  }
  ctx.globalAlpha = 1;
  for (const i of b.present) {
    const p = b.pts[i], r = i < 11 ? 2.5 : 4; // the face's points are close together
    if (solid(i)) dot(ctx, p, r, '#ffffff', INK, 1.5);
    else dot(ctx, p, r, 'rgb(255 255 255 / 0.3)', 'rgb(15 23 41 / 0.45)', 1.5);
  }
  // The joint: its two bones, an arc for the angle, and the angle itself
  const [i, j, k] = joint.value.at, [pi, pj, pk] = [b.pts[i], b.pts[j], b.pts[k]];
  for (const p of [pi, pk]) {
    line(ctx, p, pj, 9, '#ffffff');
    line(ctx, p, pj, 5, ACCENT);
  }
  const start = Math.atan2(pi[1] - pj[1], pi[0] - pj[0]);
  let turn = Math.atan2(pk[1] - pj[1], pk[0] - pj[0]) - start;
  if (turn > Math.PI) turn -= 2 * Math.PI;
  if (turn <= -Math.PI) turn += 2 * Math.PI;
  ctx.beginPath();
  ctx.arc(pj[0], pj[1], 28, start, start + turn, turn < 0);
  ctx.lineWidth = 3;
  ctx.strokeStyle = ACCENT;
  ctx.stroke();
  dot(ctx, pj, 7, ACCENT, '#ffffff', 2.5);
  drawTag(ctx, `${Math.round((a.world ?? a.flat).degrees)}°${a.world ? '' : ' 2D'}`, pj[0] + 14, pj[1] - 32, ACCENT);
}

/** Tapping near one of the eight joints picks it */
function pick(e: PointerEvent) {
  const b = body.value;
  if (!b) return;
  const { x, y, k } = stage.toCanvas(e);
  let best = '', bestD = 32 / k;
  for (const jt of JOINTS) {
    const p = b.pts[jt.at[1]], d = Math.hypot(p[0] - x, p[1] - y);
    if (d < bestD) [best, bestD] = [jt.id, d];
  }
  if (best) jointId.value = best;
}

const banner = computed(() => {
  if (!stage.source.value || loadError.value) return '';
  if (!status.value.ready) return onYolo.value ? `Loading ${YOLO.pose.name}…` : 'Loading the pose model…';
  if (body.value) return '';
  return stage.source.value === 'camera'
    ? 'No body found. Step back until your head, shoulders and hips are in view.'
    : 'No body found in this photo.';
});

const { engine, yolo, yoloError, onYolo } = useYolo('pose', () => {
  stage.ms.value = 0;
  previous = body.value = null; // the two models' points don't mix
  startAgain();
  stage.showPhoto();
});

/** LabStage's line about the model, for whichever one runs */
const status = computed(() => onYolo.value
  ? { device: deviceText(`${YOLO.pose.name} model`, yolo.value, yoloError.value, firstMb('pose')), ready: !!yolo.value, error: yoloError.value }
  : { device: deviceText('pose model', tracker.value, loadError.value, 10), ready: !!tracker.value, error: loadError.value });

watch(jointId, startAgain);
// A photo is drawn once, so redraw it when something drawn on it changes
watch([jointId, floor], stage.redraw);

onMounted(async () => {
  try {
    const loaded = await loadPoseTracker();
    // A copy loaded by an earlier visit to this lesson may still be in photo mode
    await loaded.model.setOptions({ runningMode: mode });
    tracker.value = loaded;
    await stage.showPhoto();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
});
</script>

<template>
  <section id="views" class="fig lab-bench my-0" aria-label="Body pose">
    <ModelSwitch v-model="engine" task="pose" :mediapipe="['BlazePose lite', 5_777_746]" />
    <LabStage :source="stage.source.value" :input="stage.input" :banner="banner" ask="Show the model a body"
      ask-text="Turn on your camera and step back until your upper body is in view, or open a photo of a person."
      :device="status.device" :state="status.error ? 'error' : status.ready ? 'ready' : 'loading'"
      :ms="stage.ms.value" :photo-error="stage.photoError.value" @photo="stage.openPhoto">
      <canvas ref="canvas" class="size-full object-contain" :class="body ? 'cursor-pointer' : ''"
        role="img" :aria-label="angles ? headline : 'Camera or photo view'" @pointerdown="pick"></canvas>
    </LabStage>
  </section>

  <section class="fig lab-notes my-0" aria-label="What the pose model found">
    <div class="grid gap-6 @xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <div class="grid content-start gap-4">
        <p aria-live="polite">
          <strong class="block text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%]">{{ headline }}</strong>
          <span v-if="subline" class="mt-1 block text-ink-soft">{{ subline }}</span>
        </p>

        <div class="grid grid-cols-2 gap-1.5 @md:grid-cols-4" role="group" aria-label="Joint to measure">
          <button v-for="j in JOINTS" :key="j.id" type="button" class="btn px-2 py-1.5 text-sm" :aria-pressed="j.id === jointId"
            @click="jointId = j.id">{{ j.name }}</button>
        </div>

        <div class="rounded-xl border border-line bg-white p-4">
          <template v-if="stage.source.value === 'camera'">
            <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p aria-live="polite"><b class="readout text-4xl leading-none">{{ reps }}</b> <span class="font-semibold">{{ reps === 1 ? 'rep' : 'reps' }}</span></p>
              <p class="text-sm text-ink-soft">{{ phaseText }}</p>
              <button type="button" class="btn px-3 py-1.5 text-sm" @click="startAgain">Start again</button>
            </div>
            <svg :viewBox="`0 0 300 ${CHART_H}`" class="mt-3 w-full" role="img" aria-label="The angle over the last five seconds, with the two thresholds">
              <rect x="0" :y="yOf(params.down)" width="300" :height="Math.max(0, yOf(0) - yOf(params.down))" :fill="ACCENT" opacity="0.1" />
              <rect x="0" :y="yOf(180)" width="300" :height="Math.max(0, yOf(params.up) - yOf(180))" :fill="INK" opacity="0.06" />
              <line x1="0" x2="300" :y1="yOf(params.down)" :y2="yOf(params.down)" :stroke="ACCENT" stroke-width="1.5" stroke-dasharray="5 4" />
              <line x1="0" x2="300" :y1="yOf(params.up)" :y2="yOf(params.up)" :stroke="INK" stroke-width="1.5" stroke-dasharray="5 4" />
              <text x="4" :y="yOf(params.down) + 13" font-size="10" :fill="ACCENT">bent, under {{ params.down }}°</text>
              <text x="4" :y="yOf(params.up) - 5" font-size="10" :fill="INK">straight, over {{ params.up }}°</text>
              <path :d="trace" fill="none" :stroke="INK" stroke-width="2" stroke-linejoin="round" />
            </svg>
            <p class="mt-2 text-sm text-ink-soft">
              A rep is a bend under {{ params.down }}°, then a stretch back over {{ params.up }}°. Between the two lines nothing
              changes, so a shaky angle near one line cannot count twice.<template v-if="body && !body.world"> With
                YOLO26n-pose it counts the flat angle.</template>
            </p>
          </template>
          <p v-else class="text-[0.95rem] text-ink-soft">
            The rep counter needs the camera: a rep happens across many frames, and a photo is only one.
          </p>
        </div>
      </div>

      <div class="grid content-start gap-3">
        <pre class="well min-h-44 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap">{{ readout }}</pre>
        <p class="text-sm text-ink-soft">Tap a joint on the picture, or pick one above.</p>
      </div>
    </div>

    <div class="grid gap-5 border-t border-line pt-5 @2xl:grid-cols-2">
      <div>
        <h3 class="font-bold">Depth from one camera</h3>
        <p class="mt-2 text-[0.95rem]">
          One camera gives a flat picture, yet BlazePose gives every point a depth. It guesses it from how bodies are
          built, the way you can tell from a photo that an arm points at you. Turn the guess to the side to see it.
        </p>
        <p v-if="body && !body.world" class="well mt-3 p-4 text-[0.95rem]">
          YOLO26n-pose gives no depth, only where each point is in the picture, so there is nothing to turn.
        </p>
        <template v-else>
        <div class="mt-3 flex gap-2" role="group" aria-label="Look from">
          <button type="button" class="btn px-3 py-1.5 text-sm" :aria-pressed="view === 'front'" @click="view = 'front'">Front</button>
          <button type="button" class="btn px-3 py-1.5 text-sm" :aria-pressed="view === 'side'" @click="view = 'side'">Side</button>
        </div>
        <svg viewBox="-110 -110 220 220" class="well mt-3 aspect-square w-full max-w-72" role="img"
          :aria-label="body ? `The model's 3D guess, from the ${view}` : 'The 3D guess appears here'">
          <template v-if="body?.world">
            <line v-for="[a, b2, side] in BODY_BONES" :key="`${a}-${b2}`" :x1="across(body.world[a])" :y1="body.world[a][1]"
              :x2="across(body.world[b2])" :y2="body.world[b2][1]" :stroke="isJointBone(a, b2) ? ACCENT : SIDE_COLOR[side]"
              :stroke-width="isJointBone(a, b2) ? 4 : 2.5" stroke-linecap="round" :opacity="body.vis[a] >= floor && body.vis[b2] >= floor ? 1 : 0.35" />
            <circle v-for="(p, i) in body.world" :key="i" :cx="across(p)" :cy="p[1]" :r="i < 11 ? 1.5 : 2.5"
              fill="#ffffff" :stroke="INK" stroke-width="1" :opacity="body.vis[i] >= floor ? 1 : 0.35" />
          </template>
          <text v-if="view === 'side'" x="-104" y="104" font-size="10" :fill="INK">← toward the camera</text>
          <text v-else x="-104" y="104" font-size="10" :fill="INK">as the camera sees it</text>
        </svg>
        </template>
      </div>

      <div>
        <h3 class="font-bold">Points it cannot see</h3>
        <p v-if="onYolo" class="mt-2 text-[0.95rem]">
          YOLO26n-pose places all 17 of its points every time, even ones it cannot see. Each comes with what Ultralytics
          calls a confidence, used here in place of visibility: under {{ params.vis }}% a point is drawn faint, and the
          counter pauses.
        </p>
        <p v-else class="mt-2 text-[0.95rem]">
          The model places all 33 points every time, even behind your back or outside the picture. Each comes with a
          visibility score: how likely it is that the point is really in view. Under {{ params.vis }}% it is drawn faint here,
          and the counter pauses.
        </p>
        <ul v-if="hidden.length" class="mt-3 flex flex-wrap gap-1" aria-label="Points under the visibility threshold">
          <li v-for="i in hidden" :key="i" class="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[0.75rem]">
            {{ BODY_NAMES[i] }} <span class="opacity-60">{{ body!.vis[i].toFixed(2) }}</span>
          </li>
        </ul>
        <p v-else-if="body" class="mt-3 text-sm text-ink-soft">All {{ body.present.length }} points are at {{ params.vis }}% or more.</p>

        <template v-if="onYolo">
          <h3 class="mt-6 font-bold">One model, one pass</h3>
          <p class="mt-2 text-[0.95rem]">
            YOLO26n-pose finds every person and their 17 points in a single pass over a 640 × 640 copy of the picture:
            each box comes with its own points. There is no second model and no crop. This page follows the person
            whose box scores highest.
          </p>
        </template>
        <template v-else>
        <h3 class="mt-6 font-bold">Two models in one file</h3>
        <p class="mt-2 text-[0.95rem]">
          As in <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('lab', 'hands')">Tracking a hand</a>,
          a detector finds the person on a 224 × 224 copy of the picture, then a points model reads a 256 × 256 crop around
          them and places the 33 points. On the camera, the detector only runs again when the points model loses you.
        </p>
        </template>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Pose model:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker" target="_blank" rel="noopener">MediaPipe Pose Landmarker</a>,
      the lite version of BlazePose GHUM 3D, by Google, Apache License 2.0. The full and heavy versions are more
      accurate but slower, and the heavy one is too big for this site to serve.
      <template v-if="onYolo">
        Second model: <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
          href="https://docs.ultralytics.com/models/yolo26/" target="_blank" rel="noopener">YOLO26n-pose</a>, by Ultralytics, AGPL-3.0.
      </template>
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
