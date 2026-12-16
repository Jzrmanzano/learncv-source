<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue';
import RoomScene from './RoomScene.vue';
import { SCENE_LABEL } from './scene';
import { CATEGORIES, CATEGORY_COLOR, K, sceneLabels, shares, SW } from './segment';
import { INK, two } from './shared';

// Each square stands for 10 × 10 pixels so its scores are big enough to read;
// a real model scores every pixel. The scores are made from what each square
// really holds, plus a little steady noise, to show the shape of a model's
// answer. They are not the output of a real model.
const CELL = 10;
const { cols, rows, data: share } = shares(sceneLabels(), CELL);
const CELLS = cols * rows;
const SHARPNESS = 5; // how sure a square is about what fills it

/** Noise from 0 to 1 that is the same on every visit */
const noise = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/** Softmax scores for every square and category: scores[cell * K + k] */
const scores = new Float32Array(CELLS * K);
for (let c = 0; c < CELLS; c++) {
  let sum = 0;
  for (let k = 0; k < K; k++) sum += scores[c * K + k] = Math.exp(SHARPNESS * share[c * K + k] + noise(c * K + k) - 0.5);
  for (let k = 0; k < K; k++) scores[c * K + k] /= sum;
}
const bestOf = (c: number) => {
  let best = 0;
  for (let k = 1; k < K; k++) if (scores[c * K + k] > scores[c * K + best]) best = k;
  return best;
};
const BEST = Array.from({ length: CELLS }, (_, c) => bestOf(c));
/** A square that holds more than one thing sits on an edge */
const ON_EDGE = Array.from({ length: CELLS }, (_, c) => share[c * K + BEST[c]] < 0.999);

// Start on the square of the person's outline that is most torn between person and background
const START = (() => {
  let pick = 0, gap = Infinity;
  for (let c = 0; c < CELLS; c++) {
    const g = Math.abs(share[c * K + 1] - 0.55);
    if (share[c * K] > 0.3 && g < gap) [pick, gap] = [c, g];
  }
  return pick;
})();

const threshold = ref(70);
const picked = ref(START);
const canvas = useTemplateRef('canvas');

const t = computed(() => threshold.value / 100);
const unsure = computed(() => {
  let n = 0, edge = 0;
  for (let c = 0; c < CELLS; c++)
    if (scores[c * K + BEST[c]] < t.value) {
      n++;
      if (ON_EDGE[c]) edge++;
    }
  return { n, edge };
});

const cell = computed(() => {
  const c = picked.value, col = c % cols, row = Math.floor(c / cols);
  const list = CATEGORIES.map((name, k) => ({ k, name, score: scores[c * K + k], share: share[c * K + k] })).sort((a, b) => b.score - a.score);
  return { c, col, row, list, best: list[0], kept: list[0].score >= t.value };
});
const holds = computed(() => cell.value.list.filter(x => x.share > 0).sort((a, b) => b.share - a.share)
  .map(x => `${Math.round(x.share * 100)}% ${x.name}`).join(', '));

function draw() {
  const ctx = canvas.value!.getContext('2d')!;
  ctx.clearRect(0, 0, SW, rows * CELL);
  for (let c = 0; c < CELLS; c++) {
    const x = (c % cols) * CELL, y = Math.floor(c / cols) * CELL, best = BEST[c];
    if (scores[c * K + best] < t.value) {
      ctx.fillStyle = 'rgb(15 23 41 / 0.7)';
      ctx.fillRect(x, y, CELL, CELL);
    } else if (best) {
      ctx.fillStyle = CATEGORY_COLOR[best];
      ctx.globalAlpha = 0.6;
      ctx.fillRect(x, y, CELL, CELL);
      ctx.globalAlpha = 1;
    }
  }
  ctx.strokeStyle = 'rgb(15 23 41 / 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = CELL; x < SW; x += CELL) ctx.moveTo(x + 0.5, 0), ctx.lineTo(x + 0.5, rows * CELL);
  for (let y = CELL; y < rows * CELL; y += CELL) ctx.moveTo(0, y + 0.5), ctx.lineTo(SW, y + 0.5);
  ctx.stroke();
  const { col, row } = cell.value;
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(col * CELL - 1, row * CELL - 1, CELL + 2, CELL + 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.strokeRect(col * CELL - 1, row * CELL - 1, CELL + 2, CELL + 2);
}

function pick(e: PointerEvent) {
  const r = canvas.value!.getBoundingClientRect();
  const col = Math.floor(((e.clientX - r.left) / r.width) * cols), row = Math.floor(((e.clientY - r.top) / r.height) * rows);
  if (col >= 0 && col < cols && row >= 0 && row < rows) picked.value = row * cols + col;
}

function onKey(e: KeyboardEvent) {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  const col = Math.min(cols - 1, Math.max(0, cell.value.col + d[0])), row = Math.min(rows - 1, Math.max(0, cell.value.row + d[1]));
  picked.value = row * cols + col;
}

onMounted(draw);
watch([t, picked], draw);
</script>

<template>
  <figure class="fig">
    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <div class="grid gap-3">
        <div class="relative overflow-hidden rounded-xl ring-1 ring-line">
          <svg :viewBox="`0 0 ${SW} ${rows * CELL}`" class="block h-auto w-full" aria-hidden="true"><RoomScene /></svg>
          <canvas ref="canvas" :width="SW" :height="rows * CELL" tabindex="0"
            class="absolute inset-0 size-full cursor-pointer touch-none [image-rendering:auto]"
            role="img" :aria-label="`${SCENE_LABEL} Each 10 by 10 square is colored by its best category. ${unsure.n} squares are unsure. Arrow keys move the selected square.`"
            @pointerdown="pick" @pointermove="e => e.buttons && pick(e)" @keydown="onKey"></canvas>
        </div>
        <label class="grid gap-1.5">
          <span class="flex items-baseline justify-between gap-3 font-semibold">
            Lowest score that counts, %
            <b class="readout text-xl leading-none">{{ threshold }}</b>
          </span>
          <input v-model.number="threshold" type="range" min="25" max="99" class="w-full">
        </label>
        <p aria-live="polite">
          <b class="readout">{{ unsure.n.toLocaleString('en') }}</b> of {{ CELLS.toLocaleString('en') }} squares are unsure, drawn dark.
          <template v-if="unsure.n">
            {{ unsure.edge === unsure.n ? (unsure.n === 1 ? 'It sits' : 'Every one of them sits') : `${Math.round((unsure.edge / unsure.n) * 100)}% of them sit` }}
            on an edge, where two things meet.
          </template>
        </p>
      </div>

      <div class="grid gap-3" aria-live="polite">
        <p>
          <span class="block text-sm font-semibold text-ink-soft">Square {{ cell.col }}, {{ cell.row }}</span>
          <span class="text-sm text-ink-soft">pixels {{ cell.col * CELL }} to {{ cell.col * CELL + CELL - 1 }} across,
            {{ cell.row * CELL }} to {{ cell.row * CELL + CELL - 1 }} down</span>
        </p>
        <ol class="well grid gap-1.5 p-3" aria-label="Its five scores, highest first">
          <li v-for="x in cell.list" :key="x.k" class="grid grid-cols-[0.75rem_6.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm"
            :class="x.k === cell.best.k ? 'font-semibold' : 'text-ink-soft'">
            <i class="size-3 rounded-sm" :style="{ background: CATEGORY_COLOR[x.k] }"></i>
            <span class="truncate">{{ x.name }}</span>
            <span class="relative h-2 rounded-full bg-surface-2">
              <span class="absolute inset-y-0 left-0 rounded-full" :style="{ width: `${x.score * 100}%`, background: CATEGORY_COLOR[x.k] }"></span>
              <span class="absolute -inset-y-1 w-0.5 bg-ink" :style="{ left: `${t * 100}%` }"></span>
            </span>
            <span class="text-right font-mono tabular-nums">{{ two(x.score) }}</span>
          </li>
        </ol>
        <p class="well px-4 py-3 font-mono text-[0.8rem] leading-relaxed">
          best: {{ cell.best.name }} {{ two(cell.best.score) }}<br>
          <template v-if="cell.kept">{{ two(cell.best.score) }} ≥ {{ two(t) }} → <b>{{ cell.best.name }}</b></template>
          <template v-else>{{ two(cell.best.score) }} &lt; {{ two(t) }} → <b>unsure</b></template>
        </p>
        <p class="text-sm text-ink-soft">What this square really holds: {{ holds }}.</p>
      </div>
    </div>

    <figcaption class="try">
      <strong>Try this.</strong> Tap a square inside the person, then one on their outline: inside, one score takes almost
      everything; on the edge, two scores split it. Raise the threshold and watch where the dark squares gather. The scores
      are made to show the shape of a model's answer, not produced by a real one.
    </figcaption>
  </figure>
</template>
