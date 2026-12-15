<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { drawSample, gray, H, W } from '../../image';
import { signed, signedBytes, signedInk } from './shared';

// Goals: the answer picture we want, made with a hand-written kernel the network never sees
const GOALS: Record<string, number[]> = {
  'Left-to-right edges': [-1, 0, 1, -2, 0, 2, -1, 0, 1],
  'Top-to-bottom edges': [-1, -2, -1, 0, 0, 0, 1, 2, 1],
  'Outlines': [-1, -1, -1, -1, 8, -1, -1, -1, -1],
};
const S = 48; // training pictures are S x S
const TW = W / 4, TH = H / 4; // the test picture is the sample picture at quarter size
const MAX_STEPS = 600;
const STEPS_PER_FRAME = 2;
const RATE = 0.1;

/** A training picture: a few random shapes in random grays, so edges point every way */
function randomPicture() {
  const img = new Float32Array(S * S).fill(Math.random());
  for (let n = 0; n < 4; n++) {
    const v = Math.random(), cx = Math.random() * S, cy = Math.random() * S, r = 5 + Math.random() * 12;
    const a = Math.random() * Math.PI, c = Math.cos(a), s = Math.sin(a);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = x - cx, dy = y - cy;
        const inside = n % 3 === 0 ? dx * dx + dy * dy < r * r
          : n % 3 === 1 ? Math.abs(dx * c + dy * s) < r && Math.abs(-dx * s + dy * c) < r * 0.6
          : dy < r * 0.6 && dy > -r && Math.abs(dx) < (dy + r) * 0.6;
        if (inside) img[y * S + x] = v;
      }
  }
  return img;
}

/** The 3 x 3 neighborhood of (x, y), shifted so mid-gray is 0 */
function patch(img: Float32Array, w: number, x: number, y: number, out: number[]) {
  let n = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) out[n++] = img[(y + j) * w + x + i] - 0.5;
}

function apply(img: Float32Array, w: number, h: number, k: number[]) {
  const out = new Float32Array(w * h), p: number[] = [];
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      patch(img, w, x, y, p);
      let v = 0;
      for (let n = 0; n < 9; n++) v += k[n] * p[n];
      out[y * w + x] = v;
    }
  return out;
}

const randomKernel = () => Array.from({ length: 9 }, () => +(Math.random() * 2 - 1).toFixed(2));

const pool = Array.from({ length: 32 }, randomPicture);
const goal = ref(Object.keys(GOALS)[0]);
const k = ref(randomKernel());
const step = ref(0);
const running = ref(false);
const history = ref<[number, number][]>([]); // [step, how wrong]
let mean = Array(9).fill(0), square = Array(9).fill(0); // Adam's running averages
let test = new Float32Array(TW * TH);
let wanted = new Float32Array(TW * TH);
let wantedMax = 1;
let frame = 0;

const target = computed(() => GOALS[goal.value]);
const kmax = computed(() => Math.max(...target.value.map(Math.abs)));
const off = computed(() => Math.max(...k.value.map((w, n) => Math.abs(w - target.value[n]))));
const done = computed(() => off.value < 0.05 || step.value >= MAX_STEPS);
const loss = computed(() => history.value[history.value.length - 1]?.[1] ?? 0);

const canvasTest = useTemplateRef('testCanvas');
const canvasWanted = useTemplateRef('wantedCanvas');
const canvasGot = useTemplateRef('gotCanvas');
const mosaic: HTMLCanvasElement[] = [];

function testLoss(kernel = k.value) {
  const got = apply(test, TW, TH, kernel);
  let s = 0;
  for (let i = 0; i < got.length; i++) s += (got[i] - wanted[i]) ** 2;
  return s / got.length;
}

/** One training step: compare with the wanted answer, then nudge all nine numbers */
function trainStep() {
  const img = pool[step.value % pool.length];
  const t = target.value, w = [...k.value], g = Array(9).fill(0), p: number[] = [];
  let count = 0;
  for (let y = 1; y < S - 1; y++)
    for (let x = 1; x < S - 1; x++) {
      patch(img, S, x, y, p);
      let err = 0;
      for (let n = 0; n < 9; n++) err += (w[n] - t[n]) * p[n];
      for (let n = 0; n < 9; n++) g[n] += 2 * err * p[n];
      count++;
    }
  const s = step.value + 1;
  for (let n = 0; n < 9; n++) {
    const grad = g[n] / count;
    mean[n] = 0.9 * mean[n] + 0.1 * grad;
    square[n] = 0.999 * square[n] + 0.001 * grad * grad;
    w[n] -= (RATE * mean[n] / (1 - 0.9 ** s)) / (Math.sqrt(square[n] / (1 - 0.999 ** s)) + 1e-8);
  }
  k.value = w;
  step.value = s;
}

function paint(c: HTMLCanvasElement | null, values: Float32Array, w: number, h: number, max?: number) {
  if (!c) return;
  const img = new ImageData(w, h);
  for (let i = 0; i < values.length; i++) {
    const [r, g, b] = max === undefined ? [values[i] * 255, values[i] * 255, values[i] * 255] : signedBytes(values[i], max);
    img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
  }
  c.getContext('2d')!.putImageData(img, 0, 0);
}

function show() {
  paint(canvasGot.value, apply(test, TW, TH, k.value), TW, TH, wantedMax);
}

const record = () => (history.value = [...history.value, [step.value, testLoss()]]);

function loop() {
  for (let i = 0; i < STEPS_PER_FRAME && !done.value; i++) trainStep();
  record();
  show();
  if (done.value) running.value = false;
  else frame = requestAnimationFrame(loop);
}

function toggle() {
  if (running.value) { running.value = false; cancelAnimationFrame(frame); return; }
  running.value = true;
  loop();
}

function once() {
  trainStep();
  record();
  show();
}

function startOver() {
  cancelAnimationFrame(frame);
  running.value = false;
  k.value = randomKernel();
  step.value = 0;
  mean = Array(9).fill(0);
  square = Array(9).fill(0);
  wanted = apply(test, TW, TH, target.value);
  wantedMax = wanted.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  history.value = [];
  record();
  paint(canvasWanted.value, wanted, TW, TH, wantedMax);
  show();
}

watch(goal, startOver);

// Loss curve on a log scale, so the long tail of small improvements stays visible
const CURVE_W = 260, CURVE_H = 84;
const curve = computed(() => {
  const all = history.value;
  if (!all.length) return '';
  const top = Math.log10(Math.max(all[0][1], 1e-5)), bottom = -6;
  return all.map(([s, l]) => {
    const x = (s / MAX_STEPS) * CURVE_W;
    const y = ((top - Math.log10(Math.max(l, 1e-6))) / (top - bottom)) * (CURVE_H - 4) + 2;
    return `${x.toFixed(1)},${Math.max(2, Math.min(CURVE_H - 2, y)).toFixed(1)}`;
  }).join(' ');
});

const weight = (w: number) => (Math.round(w * 100) / 100).toFixed(2).replace('-', '−');
const whole = (w: number) => String(w).replace('-', '−');
const action = computed(() => (done.value ? 'Trained' : running.value ? 'Pause' : step.value ? 'Keep training' : 'Train'));
const status = computed(() => {
  if (done.value && off.value < 0.05) return `Finished after ${step.value} steps. Every number is within 0.05 of the hand-written kernel.`;
  if (done.value) return `Stopped after ${step.value} steps.`;
  if (running.value) return 'Training. Each step nudges all nine numbers a little.';
  return step.value ? 'Paused.' : 'Random numbers, not trained yet.';
});
/** The error now as a share of the error before training, which reads better than a tiny raw number */
const errorShare = computed(() => {
  const first = history.value[0]?.[1];
  if (!first) return '100%';
  const p = (loss.value / first) * 100;
  return p >= 10 ? `${Math.round(p)}%` : p >= 0.01 ? `${p.toFixed(2)}%` : '<0.01%';
});

onMounted(() => {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  drawSample(g);
  const d = g.getImageData(0, 0, W, H).data;
  for (let y = 0; y < TH; y++)
    for (let x = 0; x < TW; x++) {
      let s = 0;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += gray(d, ((y * 4 + j) * W + x * 4 + i) * 4);
      test[y * TW + x] = s / 16 / 255;
    }
  paint(canvasTest.value, test, TW, TH);
  mosaic.forEach((m, i) => paint(m, pool[i], S, S));
  startOver();
});
onUnmounted(() => cancelAnimationFrame(frame));
</script>

<template>
  <figure class="fig">
    <div class="flex flex-wrap gap-2" role="group" aria-label="What the kernel should find">
      <button v-for="(_, name) in GOALS" :key="name" type="button" class="btn" :aria-pressed="goal === name"
        @click="goal = name">{{ name }}</button>
    </div>

    <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
      <div>
        <div class="grid grid-cols-3 gap-1" aria-hidden="true">
          <canvas v-for="n in 6" :key="n" :ref="el => { if (el) mosaic[n - 1] = el as HTMLCanvasElement }" :width="S" :height="S" class="rounded-md"></canvas>
        </div>
        <p class="mt-2 text-sm leading-snug text-ink-soft">It learns from {{ pool.length }} pictures of random shapes like these</p>
      </div>
      <figure>
        <canvas ref="testCanvas" :width="TW" :height="TH" role="img" class="rounded-lg ring-1 ring-line" aria-label="Test picture, the sample picture in gray"></canvas>
        <figcaption class="mt-2 text-sm leading-snug text-ink-soft">Then answers on a picture it has never seen</figcaption>
      </figure>
      <figure>
        <canvas ref="wantedCanvas" :width="TW" :height="TH" role="img" class="rounded-lg ring-1 ring-line" :aria-label="`Wanted answer: ${goal}`"></canvas>
        <figcaption class="mt-2 text-sm leading-snug text-ink-soft">Wanted answer</figcaption>
      </figure>
      <figure>
        <canvas ref="gotCanvas" :width="TW" :height="TH" role="img" class="rounded-lg ring-2 ring-accent" aria-label="The kernel's current answer"></canvas>
        <figcaption class="mt-2 text-sm leading-snug font-semibold text-accent">Its answer now</figcaption>
      </figure>
    </div>

    <div class="grid items-start gap-8 md:grid-cols-[auto_1fr]">
      <div class="flex flex-wrap items-start gap-5">
        <div class="grid grid-cols-3 gap-0.5" role="img" :aria-label="`Learned weights: ${k.map(weight).join(', ')}`">
          <span v-for="(w, n) in k" :key="n" class="grid size-14 place-items-center rounded-lg ring-1 ring-ink/10 ring-inset font-mono text-[0.8rem] font-medium tabular-nums"
            :style="{ background: signed(w, kmax), color: signedInk(w, kmax) }">{{ weight(w) }}</span>
          <b class="col-span-3 mt-1.5 text-sm font-semibold">Its nine numbers</b>
        </div>
        <div v-if="done" class="grid grid-cols-3 gap-0.5" role="img"
          :aria-label="`Hand-written kernel: ${target.map(whole).join(', ')}`">
          <span v-for="(w, n) in target" :key="n" class="grid size-14 place-items-center rounded-lg ring-1 ring-ink/10 ring-inset font-mono text-[0.8rem] font-medium tabular-nums"
            :style="{ background: signed(w, kmax), color: signedInk(w, kmax) }">{{ whole(w) }}</span>
          <b class="col-span-3 mt-1.5 text-sm font-semibold">The hand-written kernel</b>
        </div>
        <p v-else class="max-w-40 pt-2 text-sm text-ink-soft">Train to the end to compare with the hand-written kernel.</p>
      </div>

      <div>
        <div class="flex flex-wrap items-end gap-x-6 gap-y-2">
          <p>
            <span class="block text-sm text-ink-soft">Step</span>
            <span class="readout text-4xl leading-none">{{ step }}<span class="text-lg text-ink-soft"> / {{ MAX_STEPS }}</span></span>
          </p>
          <p>
            <span class="block text-sm text-ink-soft">Error on the test picture, compared with the start</span>
            <span class="readout text-4xl leading-none text-accent">{{ errorShare }}</span>
          </p>
        </div>
        <div class="well mt-3 max-w-md p-3">
          <svg :viewBox="`0 0 ${CURVE_W} ${CURVE_H}`" class="block h-auto w-full overflow-visible" role="img"
            :aria-label="`Error over time, now ${errorShare} of where it started`">
            <line v-for="n in 3" :key="n" x1="0" :y1="(CURVE_H / 4) * n" :x2="CURVE_W" :y2="(CURVE_H / 4) * n"
              class="stroke-line [stroke-dasharray:2_3] [vector-effect:non-scaling-stroke]" />
            <line x1="0" :y1="CURVE_H" :x2="CURVE_W" :y2="CURVE_H" class="stroke-ink-soft/50 [vector-effect:non-scaling-stroke]" />
            <polyline :points="curve" class="fill-none stroke-accent [stroke-linejoin:round] [stroke-width:2] [vector-effect:non-scaling-stroke]" />
          </svg>
          <p class="mt-1.5 flex justify-between font-mono text-[0.7rem] text-ink-soft" aria-hidden="true">
            <span>error, log scale</span><span>step {{ MAX_STEPS }}</span>
          </p>
        </div>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="btn btn-primary" :disabled="done" @click="toggle">{{ action }}</button>
          <button type="button" class="btn" :disabled="running || done" @click="once">One step</button>
          <button type="button" class="btn" @click="startOver">Start over</button>
        </div>
        <p class="mt-3 min-h-6 text-sm text-ink-soft" role="status">{{ status }}</p>
      </div>
    </div>
    <figcaption class="try">
      <strong>Try this.</strong> Press Train and watch the nine numbers settle. The answer looks right long
      before the numbers stop moving. Then pick Outlines and start over.
    </figcaption>
  </figure>
</template>
