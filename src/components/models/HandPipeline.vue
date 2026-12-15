<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { link } from '../../router';
import HandShape from './HandShape.vue';
import { BONES, handPoints, PALM, type P } from './hand';
import { ACCENT, CLASS_COLOR, reducedMotion, textWidth } from './shared';
import Stepper from './Stepper.vue';

// The camera frame is 360 x 240. A placement puts the hand's wrist at (x, y),
// turned by r degrees and scaled by s; a camera zooms and turns the whole view.
interface Place { x: number; y: number; r: number; s: number }
interface Camera { cx: number; cy: number; z: number; r: number }
const FW = 360, FH = 240;
const WRIST: P = [150, 300];
const LOCAL = handPoints({ curl: [0.1, 0.15, 0.2, 0.3], thumb: [56, 196] }).pts;
const HERE: Place = { x: 214, y: 188, r: -24, s: 0.42 };
const NEXT: Place = { x: 234, y: 180, r: -15, s: 0.42 };
const AWAY: Place = { x: 84, y: 176, r: 14, s: 0.42 };
const STILL: Camera = { cx: FW / 2, cy: FH / 2, z: 1, r: 0 };
const STEPS = ['Find the palm', 'Read the 21 points', 'Follow the hand'];
const PALM_COLOR = CLASS_COLOR.person;
const CROP_COLOR = ACCENT;

const rad = (d: number) => (d * Math.PI) / 180;
const turn = ([x, y]: P, deg: number): P => {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return [x * c - y * s, x * s + y * c];
};
const placeAt = (p: P, at: Place): P => {
  const [x, y] = turn([(p[0] - WRIST[0]) * at.s, (p[1] - WRIST[1]) * at.s], at.r);
  return [at.x + x, at.y + y];
};
const view = (p: P, cam: Camera): P => {
  const [x, y] = turn([(p[0] - cam.cx) * cam.z, (p[1] - cam.cy) * cam.z], cam.r);
  return [FW / 2 + x, FH / 2 + y];
};

/** A box around some landmarks, upright in the hand's own coordinates, padded, then placed in the frame */
function boxAround(indices: number[], pad: number, at: Place): P[] {
  const xs = indices.map(i => LOCAL[i][0]), ys = indices.map(i => LOCAL[i][1]);
  const [x0, x1, y0, y1] = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...ys) - pad, Math.max(...ys) + pad];
  return ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as P[]).map(p => placeAt(p, at));
}
const ALL_POINTS = LOCAL.map((_, i) => i);
const cropAt = (at: Place) => boxAround(ALL_POINTS, 26, at);

/** The camera that fills the view with the crop, turned so the hand points up */
function cameraOn(at: Place): Camera {
  const crop = cropAt(at);
  const cx = crop.reduce((s, p) => s + p[0], 0) / 4, cy = crop.reduce((s, p) => s + p[1], 0) / 4;
  const w = Math.hypot(crop[1][0] - crop[0][0], crop[1][1] - crop[0][1]);
  const h = Math.hypot(crop[3][0] - crop[0][0], crop[3][1] - crop[0][1]);
  return { cx, cy, z: Math.min(FW / w, FH / h) * 0.94, r: -at.r };
}

const step = ref(0);
const away = ref(false);
const place = ref<Place>({ ...HERE });
const cam = ref<Camera>({ ...STILL });
let anim = 0;

function target(): { place: Place; cam: Camera } {
  if (step.value === 1) return { place: HERE, cam: cameraOn(HERE) };
  if (step.value === 2) return { place: away.value ? AWAY : NEXT, cam: STILL };
  return { place: HERE, cam: STILL };
}

function animate() {
  cancelAnimationFrame(anim);
  const goal = target();
  const p0 = { ...place.value }, c0 = { ...cam.value };
  if (reducedMotion()) { place.value = { ...goal.place }; cam.value = { ...goal.cam }; return; }
  const t0 = performance.now();
  const mix = <T extends object>(a: T, b: T, k: number) =>
    Object.fromEntries(Object.keys(a).map(key => [key, (a as any)[key] + ((b as any)[key] - (a as any)[key]) * k])) as T;
  const tick = (now: number) => {
    const k = Math.min(1, (now - t0) / 650);
    const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    place.value = mix(p0, goal.place, e);
    cam.value = mix(c0, goal.cam, e);
    if (k < 1) anim = requestAnimationFrame(tick);
  };
  anim = requestAnimationFrame(tick);
}
watch([step, away], animate);
onUnmounted(() => cancelAnimationFrame(anim));

function choose(i: number) {
  if (i !== 2) away.value = false;
  step.value = i;
}

const onScreen = (p: P) => view(p, cam.value);
const poly = (pts: P[]) => pts.map(p => onScreen(p).map(n => n.toFixed(1)).join(',')).join(' ');
const pts = computed(() => LOCAL.map(p => onScreen(placeAt(p, place.value))));
const arm = computed(() => onScreen(placeAt([150, 470], place.value)));
const scale = computed(() => place.value.s * cam.value.z);
const frame = computed(() => poly([[0, 0], [FW, 0], [FW, FH], [0, FH]]));
const floor = computed(() => poly([[0, 170], [FW, 170], [FW, FH], [0, FH]]));

const palmBox = computed(() => {
  const at = step.value === 2 && away.value ? place.value : step.value === 0 ? place.value : null;
  return at ? boxAround(PALM, 14, at) : null;
});
const showPoints = computed(() => step.value === 1 || (step.value === 2 && !away.value));
const lastCrop = computed(() => (step.value === 2 ? cropAt(HERE) : step.value === 1 ? cropAt(HERE) : null));

function tagAt(box: P[], text: string) {
  const s = box.map(onScreen);
  const top = s.reduce((a, b) => (b[1] < a[1] ? b : a));
  const w = textWidth(text);
  return { x: Math.max(2, Math.min(FW - w - 2, top[0] - w / 2)), y: Math.max(2, top[1] - 20), w, text };
}
const palmTag = computed(() => (palmBox.value ? tagAt(palmBox.value, away.value ? 'palm 0.95' : 'palm 0.97') : null));
const cropTag = computed(() => {
  if (!lastCrop.value) return null;
  return tagAt(lastCrop.value, step.value === 1 ? 'hand 0.99' : 'crop from the last frame');
});

/** Which of the two models ran on this frame */
const ran = computed(() => ({
  palm: step.value === 0 || (step.value === 2 && away.value),
  landmarks: step.value === 1 || (step.value === 2 && !away.value),
}));

const status = computed(() => {
  if (step.value === 0) return 'The palm detector searched the whole frame.';
  if (step.value === 1) return 'The landmark model sees only the crop, turned upright.';
  return away.value
    ? 'Hand lost: the crop from the last frame is empty, so the palm detector searches the whole frame again.'
    : 'The hand moved a little but is still inside the crop. The palm detector is skipped.';
});
</script>

<template>
  <figure class="fig">
    <Stepper :steps="STEPS" :model-value="step" @update:model-value="choose" />

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <svg :viewBox="`0 0 ${FW} ${FH}`" class="block h-auto w-full rounded-xl ring-1 ring-line [--skin-edge:#8a6450] [--skin:#c99a7c]"
        role="img" :aria-label="status">
        <rect :width="FW" :height="FH" fill="#dfe4ea" />
        <polygon :points="frame" fill="#e9e5df" />
        <polygon :points="floor" fill="#cbb9a3" />
        <HandShape :pts="pts" :scale="scale" :arm="arm" />
        <polygon v-if="lastCrop" :points="poly(lastCrop)" fill="none" :stroke="CROP_COLOR" stroke-width="2.5"
          :stroke-dasharray="step === 2 ? '7 5' : undefined" />
        <polygon v-if="palmBox" :points="poly(palmBox)" :fill="PALM_COLOR" fill-opacity="0.15" :stroke="PALM_COLOR" stroke-width="3" />
        <g v-if="showPoints">
          <line v-for="[a, b] in BONES" :key="`${a}-${b}`" :x1="pts[a][0]" :y1="pts[a][1]" :x2="pts[b][0]" :y2="pts[b][1]"
            stroke="#ffffff" :stroke-width="step === 1 ? 2 : 1.4" stroke-linecap="round" />
          <circle v-for="(p, i) in pts" :key="i" :cx="p[0]" :cy="p[1]" :r="step === 1 ? 4.5 : 2.8"
            :fill="CROP_COLOR" stroke="#ffffff" :stroke-width="step === 1 ? 1.5 : 1" />
        </g>
        <g v-if="palmTag" class="tag">
          <rect :x="palmTag.x" :y="palmTag.y" :width="palmTag.w" height="16" :fill="PALM_COLOR" />
          <text :x="palmTag.x + 4" :y="palmTag.y + 12" fill="#ffffff">{{ palmTag.text }}</text>
        </g>
        <g v-if="cropTag" class="tag">
          <rect :x="cropTag.x" :y="cropTag.y" :width="cropTag.w" height="16" :fill="CROP_COLOR" />
          <text :x="cropTag.x + 4" :y="cropTag.y + 12" fill="#ffffff">{{ cropTag.text }}</text>
        </g>
      </svg>

      <div class="grid gap-4">
        <div class="grid grid-cols-2 gap-2" aria-hidden="true">
          <p class="rounded-xl border p-3 transition-colors" :class="ran.palm ? 'border-[#d92d4a] bg-[#d92d4a] text-white' : 'border-line bg-white text-ink-soft'">
            <b class="block">Palm detector</b>
            <span class="text-sm">{{ ran.palm ? 'Ran on this frame' : 'Skipped' }}</span>
          </p>
          <p class="rounded-xl border p-3 transition-colors" :class="ran.landmarks ? 'border-accent bg-accent text-white' : 'border-line bg-white text-ink-soft'">
            <b class="block">Landmark model</b>
            <span class="text-sm">{{ ran.landmarks ? 'Ran on this frame' : 'Skipped' }}</span>
          </p>
        </div>
        <p v-if="step === 0">
          <b class="font-semibold">Palm detector.</b> A single-shot detector, like the one in
          <a :href="link('models', 'object-detection')" class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-4 hover:decoration-accent">Object detection</a>,
          searches the whole frame for palms. Palms are easier than whole hands because they are a roughly square, rigid shape.
        </p>
        <p v-else-if="step === 1">
          <b class="font-semibold">Landmark model.</b> It takes the cropped hand, turned upright, and predicts the 21 points. It also reports
          how likely it is that a hand is really there, and whether it is a left or right hand.
        </p>
        <template v-else>
          <p>
            <b class="font-semibold">Tracking.</b> The points from the last frame give the crop for this one, so the palm detector only runs
            again when the hand is lost.
          </p>
          <div><button type="button" class="btn btn-primary" @click="away = !away">{{ away ? 'Move the hand back' : 'Move the hand away' }}</button></div>
        </template>
        <p class="min-h-14 well p-3" aria-live="polite">{{ status }}</p>
      </div>
    </div>
    <figcaption class="try">
      <strong>Try this.</strong> Step from 1 to 3 and watch which model runs. Then move the hand away to see when
      the palm detector has to start over.
    </figcaption>
  </figure>
</template>
