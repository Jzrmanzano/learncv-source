<script setup lang="ts">
import { computed, ref } from 'vue';
import { signed, signedInk } from './shared';

// A 6 x 6 corner of a left-to-right edge map: a dark-to-light edge on the right
// gives positive values, a light-to-dark edge on the left gives negative ones.
const MAP = [
  [12, -40, -88, 5, 60, 14],
  [8, -52, -95, 10, 72, 9],
  [-3, -30, -70, 22, 110, 30],
  [0, -12, -35, 40, 130, 41],
  [4, -2, -10, 35, 96, 20],
  [2, 0, -4, 18, 50, 6],
];
const MAX = 130;
const RELU = MAP.map(row => row.map(v => Math.max(0, v)));
const POOLED = [0, 1, 2].map(pr => [0, 1, 2].map(pc =>
  Math.max(RELU[pr * 2][pc * 2], RELU[pr * 2][pc * 2 + 1], RELU[pr * 2 + 1][pc * 2], RELU[pr * 2 + 1][pc * 2 + 1])));

const CELL = 'relative grid size-8 place-items-center rounded-md ring-1 ring-ink/10 ring-inset font-mono text-[0.68rem] font-medium tabular-nums sm:size-9';
const LIT = 'z-10 outline-[2.5px] outline-ink outline-solid -outline-offset-1';
const WIN = 'z-10 outline-[3px] outline-accent outline-solid -outline-offset-1';

type Spot = { r: number; c: number; pooled: boolean };
const spot = ref<Spot | null>(null);

const num = (v: number) => String(v).replace('-', '−');
const inBlock = (r: number, c: number) => {
  const s = spot.value;
  if (!s) return false;
  return s.pooled ? r >> 1 === s.r && c >> 1 === s.c : r === s.r && c === s.c;
};
const pooledLit = (r: number, c: number) => {
  const s = spot.value;
  return !!s && (s.pooled ? s.r === r && s.c === c : s.r >> 1 === r && s.c >> 1 === c);
};
/** In the ReLU grid, the cell that wins its 2 x 2 block */
const isWinner = (r: number, c: number) => {
  const s = spot.value;
  return !!s && s.pooled && inBlock(r, c) && RELU[r][c] === POOLED[s.r][s.c];
};

const readout = computed(() => {
  const s = spot.value;
  if (!s) return 'Point at any cell, or select a cell in the pooled map, to follow it through.';
  if (s.pooled) {
    const block = [RELU[s.r * 2][s.c * 2], RELU[s.r * 2][s.c * 2 + 1], RELU[s.r * 2 + 1][s.c * 2], RELU[s.r * 2 + 1][s.c * 2 + 1]];
    return `The largest of ${block.join(', ')} is ${POOLED[s.r][s.c]}, so that is all the next layer sees of this patch.`;
  }
  const v = MAP[s.r][s.c];
  return v < 0 ? `${num(v)} becomes 0 after ReLU.` : `${v} stays ${v} after ReLU.`;
});
</script>

<template>
  <figure class="fig">
    <div class="well flex flex-wrap items-center gap-x-6 gap-y-5 p-4 sm:p-5" @pointerleave="spot = null">
      <div>
        <div class="grid grid-cols-6 gap-0.5" role="img" aria-label="Six by six feature map with negative and positive values">
          <template v-for="(row, r) in MAP" :key="r">
            <span v-for="(v, c) in row" :key="c" :class="[CELL, inBlock(r, c) && LIT]"
              :style="{ background: signed(v, MAX), color: signedInk(v, MAX) }"
              @pointerenter="spot = { r, c, pooled: false }">{{ num(v) }}</span>
          </template>
        </div>
        <p class="mt-2 text-sm text-ink-soft">Feature map <span class="font-mono text-xs">6 × 6</span></p>
      </div>
      <p class="max-w-32 text-sm leading-snug text-ink-soft"><b class="block font-semibold text-ink">ReLU</b><code class="my-1 inline-block rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-ink">max(0, x)</code><br>negatives become 0</p>
      <div>
        <div class="grid grid-cols-6 gap-0.5" role="img" aria-label="The same map after ReLU, with negative values replaced by zero">
          <template v-for="(row, r) in RELU" :key="r">
            <span v-for="(v, c) in row" :key="c" :class="[CELL, isWinner(r, c) ? WIN : inBlock(r, c) && LIT]"
              :style="{ background: signed(v, MAX), color: signedInk(v, MAX) }"
              @pointerenter="spot = { r, c, pooled: false }">{{ v }}</span>
          </template>
        </div>
        <p class="mt-2 text-sm text-ink-soft">After ReLU <span class="font-mono text-xs">6 × 6</span></p>
      </div>
      <p class="max-w-32 text-sm leading-snug text-ink-soft"><b class="block font-semibold text-ink">Max pooling</b><code class="my-1 inline-block rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-ink">2 × 2</code><br>keep the largest of each block</p>
      <div>
        <div class="grid grid-cols-3 gap-0.5" role="group" aria-label="Pooled map, three by three">
          <template v-for="(row, r) in POOLED" :key="r">
            <button v-for="(v, c) in row" :key="c" type="button" :class="[CELL, 'sm:size-12', pooledLit(r, c) && WIN]"
              :aria-pressed="spot?.pooled && spot.r === r && spot.c === c"
              :aria-label="`Pooled cell, row ${r + 1}, column ${c + 1}: ${v}`"
              :style="{ background: signed(v, MAX), color: signedInk(v, MAX) }"
              @pointerenter="spot = { r, c, pooled: true }" @focus="spot = { r, c, pooled: true }"
              @click="spot = { r, c, pooled: true }">{{ v }}</button>
          </template>
        </div>
        <p class="mt-2 text-sm text-ink-soft">Pooled <span class="font-mono text-xs">3 × 3</span></p>
      </div>
    </div>
    <p class="min-h-12" aria-live="polite">{{ readout }}</p>
    <figcaption class="try">
      <strong>Try this.</strong> Point at the middle cell of the pooled map. Of the four numbers it came from,
      only the largest survives, and the map is now a quarter of the size.
    </figcaption>
  </figure>
</template>
