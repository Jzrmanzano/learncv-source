<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue';
import { CATEGORIES, CATEGORY_COLOR, grow, K, maskIou, rgb, sceneLabels, shares, SH, SW } from './segment';
import { ACCENT, INK, two } from './shared';

// A sketch of an encoder-decoder such as U-Net. Each step down halves the
// picture; the bottom then holds one summary per square of pixels. Without
// skip connections the decoder has only those squares to grow the answer back
// from. With them, it also gets the sharp maps from the way down, here the
// half-size ones. The squares are made from the room's true outlines, so this
// shows what each path can keep, not the output of a trained model.
const truth = sceneLabels();
const LEVELS = 5;
const PAPER: [number, number, number] = [244, 242, 238];
const COLORS = CATEGORY_COLOR.map(rgb);

const depth = ref(3);
const skips = ref(false);
const canvas = useTemplateRef('canvas');

const cell = computed(() => 2 ** depth.value);
const sizeAt = (level: number) => `${SW / 2 ** level} × ${SH / 2 ** level}`;
const answer = computed(() => grow(shares(truth, skips.value ? 2 : cell.value)));
const ious = computed(() => CATEGORIES.map((name, k) => ({ k, name, iou: maskIou(answer.value, truth, k) })));
const mean = computed(() => ious.value.reduce((s, x) => s + x.iou, 0) / K);

function draw() {
  const ctx = canvas.value!.getContext('2d')!, img = ctx.createImageData(SW, SH), a = answer.value;
  for (let i = 0; i < a.length; i++) {
    // The true outline, in ink, wherever a pixel's right or lower neighbor has another category
    const x = i % SW, edge = (x < SW - 1 && truth[i] !== truth[i + 1]) || (i + SW < a.length && truth[i] !== truth[i + SW]);
    const [r, g, b] = edge ? [15, 23, 41] : a[i] ? COLORS[a[i]] : PAPER;
    img.data.set([r, g, b, 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  if (skips.value || cell.value < 8) return;
  // The bottom's squares, so you can see what each summary covered
  ctx.strokeStyle = 'rgb(15 23 41 / 0.15)';
  ctx.beginPath();
  for (let x = cell.value; x < SW; x += cell.value) ctx.moveTo(x + 0.5, 0), ctx.lineTo(x + 0.5, SH);
  for (let y = cell.value; y < SH; y += cell.value) ctx.moveTo(0, y + 0.5), ctx.lineTo(SW, y + 0.5);
  ctx.stroke();
}

// The U: blocks down the left (shrinking), across the bottom, and up the right (growing)
const VW = 760, BW = 78, BH = 22, STEP_X = 52, STEP_Y = 30, TOP = 12, LEFT = 8, RIGHT = VW - 8 - BW;
const blocks = computed(() => {
  const out: { x: number; y: number; level: number; side: 'down' | 'bottom' | 'up' }[] = [];
  for (let l = 0; l < depth.value; l++) {
    out.push({ x: LEFT + l * STEP_X, y: TOP + l * STEP_Y, level: l, side: 'down' });
    out.push({ x: RIGHT - l * STEP_X, y: TOP + l * STEP_Y, level: l, side: 'up' });
  }
  out.push({ x: (LEFT + RIGHT) / 2, y: TOP + depth.value * STEP_Y, level: depth.value, side: 'bottom' });
  return out;
});
const diagramHeight = computed(() => TOP + depth.value * STEP_Y + BH + 12);

onMounted(draw);
watch(answer, draw);
</script>

<template>
  <figure class="fig">
    <div class="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-end">
      <label class="grid gap-1.5">
        <span class="flex items-baseline justify-between gap-3 font-semibold">
          Steps down
          <b class="readout text-xl leading-none">{{ depth }}</b>
        </span>
        <input v-model.number="depth" type="range" min="1" :max="LEVELS" class="w-full">
        <span class="text-sm text-ink-soft">The bottom is {{ sizeAt(depth) }}: one summary for every {{ cell }} × {{ cell }} pixels.</span>
      </label>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Skip connections">
        <button type="button" class="btn" :aria-pressed="!skips" @click="skips = false">Without skip connections</button>
        <button type="button" class="btn" :aria-pressed="skips" @click="skips = true">With skip connections</button>
      </div>
    </div>

    <svg :viewBox="`0 0 ${VW} ${diagramHeight}`" class="well block h-auto w-full p-2" role="img"
      :aria-label="`An encoder-decoder ${depth} steps deep, ${skips ? 'with' : 'without'} skip connections. The bottom is ${sizeAt(depth)}.`">
      <defs>
        <marker id="sg-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0 L8 4 L0 8 Z" :fill="INK" />
        </marker>
        <marker id="sg-skip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0 L8 4 L0 8 Z" :fill="ACCENT" />
        </marker>
      </defs>
      <!-- down the left, across the bottom, up the right -->
      <g :stroke="INK" stroke-width="1.5" fill="none" marker-end="url(#sg-arrow)">
        <template v-for="l in depth" :key="`d${l}`">
          <line :x1="LEFT + (l - 1) * STEP_X + BW / 2" :y1="TOP + (l - 1) * STEP_Y + BH" :x2="l === depth ? (LEFT + RIGHT) / 2 + 6 : LEFT + l * STEP_X + BW / 2" :y2="TOP + l * STEP_Y - 1" />
          <line :x1="l === depth ? (LEFT + RIGHT) / 2 + BW - 6 : RIGHT - l * STEP_X + BW / 2" :y1="TOP + l * STEP_Y" :x2="RIGHT - (l - 1) * STEP_X + BW / 2" :y2="TOP + (l - 1) * STEP_Y + BH + 1" />
        </template>
      </g>
      <g v-if="skips" :stroke="ACCENT" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#sg-skip)">
        <line v-for="l in depth" :key="`s${l}`" :x1="LEFT + (l - 1) * STEP_X + BW + 2" :y1="TOP + (l - 1) * STEP_Y + BH / 2"
          :x2="RIGHT - (l - 1) * STEP_X - 3" :y2="TOP + (l - 1) * STEP_Y + BH / 2" />
      </g>
      <g v-for="b in blocks" :key="`${b.side}${b.level}`">
        <rect :x="b.x" :y="b.y" :width="BW" :height="BH" rx="5" :fill="b.side === 'bottom' ? INK : '#ffffff'" :stroke="INK" stroke-width="1.5" />
        <text :x="b.x + BW / 2" :y="b.y + 15" text-anchor="middle" font-size="11" font-weight="600" :fill="b.side === 'bottom' ? '#ffffff' : INK">{{ sizeAt(b.level) }}</text>
      </g>
      <text :x="LEFT" :y="diagramHeight - 4" font-size="11" fill="#5b6576">shrink: what is there</text>
      <text :x="VW - LEFT" :y="diagramHeight - 4" font-size="11" fill="#5b6576" text-anchor="end">grow back: exactly where</text>
    </svg>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <canvas ref="canvas" :width="SW" :height="SH" class="rounded-xl ring-1 ring-line [image-rendering:auto]" role="img"
        :aria-label="`The answer grown back to full size. Mean IoU ${two(mean)}.`"></canvas>
      <div class="grid gap-3" aria-live="polite">
        <p>
          <span class="block text-sm font-semibold text-ink-soft">Mean IoU: the best this path can do</span>
          <strong class="readout text-6xl leading-none" :class="mean >= 0.9 ? 'text-good' : ''">{{ two(mean) }}</strong>
        </p>
        <ol class="well grid gap-1.5 p-3" aria-label="IoU for each category">
          <li v-for="x in ious" :key="x.k" class="grid grid-cols-[0.75rem_6.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm">
            <i class="size-3 rounded-sm" :style="{ background: CATEGORY_COLOR[x.k] }"></i>
            <span class="truncate">{{ x.name }}</span>
            <span class="h-2 rounded-full bg-surface-2"><span class="block h-full rounded-full" :style="{ width: `${x.iou * 100}%`, background: CATEGORY_COLOR[x.k] }"></span></span>
            <span class="text-right font-mono tabular-nums">{{ two(x.iou) }}</span>
          </li>
        </ol>
        <p class="text-sm text-ink-soft">
          Black lines are the true outlines, and each row is that category's IoU against them. Mean IoU is the average of
          the five. A trained model also makes mistakes of its own, so it scores lower than this.
        </p>
      </div>
    </div>

    <figcaption class="try">
      <strong>Try this.</strong> Without skip connections, take the slider down one step at a time. Which thing goes
      first: the table's legs, the chair's legs or the bottle? At five steps a square is 32 × 32 pixels, wider than the
      bottle. Then turn the skip connections on. The squares are made from the true outlines, so this shows what each path
      can keep, not what a trained model would draw.
    </figcaption>
  </figure>
</template>
