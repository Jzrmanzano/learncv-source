<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue';
import { convolve, drawSample, H, W } from '../../image';
import { signed, signedBytes, signedInk } from './shared';

type K = number[];
const SX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
const SY = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
const DIAG = [-2, -1, 0, -1, 0, 1, 0, 1, 2];
const SPOT = [-1, -1, -1, -1, 8, -1, -1, -1, -1];
const ONE: K = Array(9).fill(1);
const LESS: K = Array(9).fill(-0.5);
const same = (k: K): [K, K, K] => [k, k, k];

// Eight kernels a first layer might learn. Each has 3 x 3 weights for each of red, green and blue.
const QUESTIONS: { name: string; ask: string; rgb: [K, K, K] }[] = [
  { name: 'Left to right', ask: 'Is brightness rising from left to right?', rgb: same(SX) },
  { name: 'Top to bottom', ask: 'Is brightness rising from top to bottom?', rgb: same(SY) },
  { name: 'Diagonal', ask: 'Is brightness rising toward the bottom right?', rgb: same(DIAG) },
  { name: 'Spots and lines', ask: 'Is this pixel different from all its neighbors?', rgb: same(SPOT) },
  { name: 'Red', ask: 'Is there more red here than green and blue?', rgb: [ONE, LESS, LESS] },
  { name: 'Green', ask: 'Is there more green here than red and blue?', rgb: [LESS, ONE, LESS] },
  { name: 'Blue', ask: 'Is there more blue here than red and green?', rgb: [LESS, LESS, ONE] },
  { name: 'Brightness', ask: 'How bright is it around here?', rgb: same(ONE) },
];
const CHANNELS = ['Red', 'Green', 'Blue'];

const input = useTemplateRef('input');
const output = useTemplateRef('output');
const thumbs: HTMLCanvasElement[] = [];
const pick = ref(0);
const point = ref<[number, number] | null>(null);
const ready = ref(false);
let source: ImageData;
let maps: { values: Float32Array; max: number; image: ImageData }[] = [];

const q = computed(() => QUESTIONS[pick.value]);
const kmax = computed(() => Math.max(...q.value.rgb.flat().map(Math.abs)));
const weight = (w: number) => (Number.isInteger(w) ? String(w) : w.toFixed(1)).replace('-', '−');
const sum = (v: number) => Math.round(v).toLocaleString('en', { signDisplay: 'exceptZero' }).replace('-', '−');

const readout = computed(() => {
  if (!ready.value || !point.value) return null;
  const [x, y] = point.value;
  const { values, max } = maps[pick.value];
  const v = values[y * W + x], r = v / max;
  const word = Math.abs(r) < 0.08 ? 'Nothing here' : r > 0
    ? (r > 0.5 ? 'A strong yes' : 'A weak yes')
    : (r < -0.5 ? 'A strong opposite' : 'A weak opposite');
  return { value: sum(v), color: signed(v, max), text: `${word} at pixel (${x}, ${y}).` };
});

function computeMaps() {
  const d = source.data;
  maps = QUESTIONS.map(({ rgb }) => {
    const values = new Float32Array(W * H);
    let max = 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = convolve(d, x, y, rgb[0], 0) + convolve(d, x, y, rgb[1], 1) + convolve(d, x, y, rgb[2], 2);
        values[y * W + x] = v;
        if (Math.abs(v) > max) max = Math.abs(v);
      }
    const image = new ImageData(W, H);
    for (let i = 0; i < values.length; i++) {
      const [r, g, b] = signedBytes(values[i], max);
      image.data[i * 4] = r; image.data[i * 4 + 1] = g; image.data[i * 4 + 2] = b; image.data[i * 4 + 3] = 255;
    }
    return { values, max, image };
  });
}

function mark(g: CanvasRenderingContext2D, [x, y]: [number, number]) {
  g.lineWidth = 2;
  g.strokeStyle = '#ffffff';
  g.strokeRect(x - 6, y - 6, 13, 13);
  g.strokeStyle = '#0f1729';
  g.strokeRect(x - 4, y - 4, 9, 9);
}

function draw() {
  if (!ready.value) return;
  const gi = input.value!.getContext('2d')!, go = output.value!.getContext('2d')!;
  gi.putImageData(source, 0, 0);
  go.putImageData(maps[pick.value].image, 0, 0);
  if (point.value) { mark(gi, point.value); mark(go, point.value); }
}

function aim(e: PointerEvent) {
  const r = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
  const x = Math.max(0, Math.min(W - 1, Math.floor(((e.clientX - r.left) / r.width) * W)));
  const y = Math.max(0, Math.min(H - 1, Math.floor(((e.clientY - r.top) / r.height) * H)));
  point.value = [x, y];
}

watch([pick, point], draw);

onMounted(() => {
  const g = input.value!.getContext('2d', { willReadFrequently: true })!;
  drawSample(g);
  source = g.getImageData(0, 0, W, H);
  computeMaps();
  thumbs.forEach((c, i) => c.getContext('2d')!.putImageData(maps[i].image, 0, 0));
  ready.value = true;
  draw();
});
</script>

<template>
  <figure class="fig">
    <div class="grid grid-cols-4 gap-2 sm:grid-cols-8" role="group" aria-label="Kernels in the layer">
      <button v-for="(item, i) in QUESTIONS" :key="item.name" type="button" :aria-pressed="pick === i"
        class="grid content-start gap-1.5 rounded-lg bg-white p-1.5 text-left text-xs leading-tight font-semibold shadow-xs transition"
        :class="pick === i ? 'text-ink ring-2 ring-ink' : 'text-ink-soft ring-1 ring-line hover:text-ink hover:ring-ink-soft'"
        @click="pick = i">
        <canvas :ref="el => { if (el) thumbs[i] = el as HTMLCanvasElement }" :width="W" :height="H" class="rounded-md" aria-hidden="true"></canvas>
        <span>{{ item.name }}</span>
      </button>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <canvas ref="input" :width="W" :height="H" role="img" class="cursor-crosshair touch-none rounded-xl ring-1 ring-line"
        aria-label="The sample picture: a red circle, a green square, a blue triangle and the letters CV"
        @pointermove="aim" @pointerdown="aim" @pointerleave="point = null"></canvas>
      <canvas ref="output" :width="W" :height="H" role="img" class="cursor-crosshair touch-none rounded-xl ring-1 ring-line"
        :aria-label="`Feature map answering: ${q.ask}`"
        @pointermove="aim" @pointerdown="aim" @pointerleave="point = null"></canvas>
    </div>

    <div class="grid gap-6 md:grid-cols-[auto_1fr] md:gap-10">
      <div>
        <p class="text-lg leading-snug font-semibold">{{ q.ask }}</p>
        <div class="mt-3 flex flex-wrap gap-3">
          <div v-for="(k, c) in q.rgb" :key="c" class="grid grid-cols-3 gap-0.5" role="img"
            :aria-label="`${CHANNELS[c]} weights: ${k.map(weight).join(', ')}`">
            <span v-for="(w, n) in k" :key="n" class="grid size-8 place-items-center rounded-md ring-1 ring-ink/10 ring-inset font-mono text-[0.7rem] font-medium tabular-nums sm:size-9"
              :style="{ background: signed(w, kmax), color: signedInk(w, kmax) }">{{ weight(w) }}</span>
            <b class="col-span-3 mt-1 text-xs font-medium text-ink-soft">{{ CHANNELS[c] }}</b>
          </div>
        </div>
      </div>
      <div aria-live="polite">
        <template v-if="readout">
          <p class="flex items-center gap-3">
            <i class="size-9 rounded-lg ring-1 ring-line" :style="{ background: readout.color }"></i>
            <span class="readout text-5xl leading-none">{{ readout.value }}</span>
          </p>
          <p class="mt-2">{{ readout.text }} The number is the 27 pixel values under the kernel, each multiplied by its weight, added up.</p>
        </template>
        <p v-else class="text-ink-soft">Point at either picture to read the kernel's answer at that spot.</p>
        <div class="mt-4 max-w-xs text-xs text-ink-soft" aria-hidden="true">
          <div class="h-2.5 rounded-full bg-[linear-gradient(90deg,rgb(33_102_172),rgb(247_247_247),rgb(224_98_16))] ring-1 ring-line"></div>
          <p class="mt-1 flex justify-between"><span>the opposite</span><span>nothing</span><span>yes</span></p>
        </div>
      </div>
    </div>
    <figcaption class="try">
      <strong>Try this.</strong> Pick Red and point at the circle, then at the triangle.
      Then pick Left to right and find where the answer turns blue.
    </figcaption>
  </figure>
</template>
