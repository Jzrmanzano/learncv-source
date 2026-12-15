<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef } from 'vue';
import { ACCENT, CLASS_COLOR, INK, intersect, svgPoint, textWidth, two, type Box } from './shared';

const GUESS = CLASS_COLOR.chair;

const VW = 320, VH = 220, MIN = 20;
const truth: Box = { x: 70, y: 50, w: 150, h: 120 };
const START: Box = { x: 110, y: 75, w: 150, h: 120 };
const guess = reactive<Box>({ ...START });
const svg = useTemplateRef('svg');
const dragging = ref<null | 'move' | 'resize'>(null);
let grab: [number, number] = [0, 0];

const shared = computed(() => intersect(truth, guess));
const sharedArea = computed(() => shared.value.w * shared.value.h);
const union = computed(() => truth.w * truth.h + guess.w * guess.h - sharedArea.value);
const score = computed(() => sharedArea.value / union.value);
const area = (n: number) => Math.round(n).toLocaleString('en');

function clampBox() {
  guess.w = Math.max(MIN, Math.min(VW, guess.w));
  guess.h = Math.max(MIN, Math.min(VH, guess.h));
  guess.x = Math.max(0, Math.min(VW - guess.w, guess.x));
  guess.y = Math.max(0, Math.min(VH - guess.h, guess.y));
}

function start(e: PointerEvent, mode: 'move' | 'resize') {
  const [x, y] = svgPoint(svg.value!, e);
  grab = mode === 'move' ? [x - guess.x, y - guess.y] : [guess.x + guess.w - x, guess.y + guess.h - y];
  dragging.value = mode;
  svg.value!.setPointerCapture(e.pointerId);
}

function drag(e: PointerEvent) {
  if (!dragging.value) return;
  const [x, y] = svgPoint(svg.value!, e);
  if (dragging.value === 'move') {
    guess.x = x - grab[0];
    guess.y = y - grab[1];
  } else {
    guess.w = Math.min(VW - guess.x, x + grab[0] - guess.x);
    guess.h = Math.min(VH - guess.y, y + grab[1] - guess.y);
  }
  clampBox();
}

function onKey(e: KeyboardEvent) {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  const step = 4;
  if (e.shiftKey) { guess.w += d[0] * step; guess.h += d[1] * step; }
  else { guess.x += d[0] * step; guess.y += d[1] * step; }
  clampBox();
}

const reset = () => Object.assign(guess, START);
</script>

<template>
  <figure class="fig">
    <div class="grid items-center gap-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:gap-10">
      <svg ref="svg" :viewBox="`0 0 ${VW} ${VH}`" class="well block h-auto w-full touch-none"
        @pointermove="drag" @pointerup="dragging = null" @pointercancel="dragging = null">
        <g stroke="#0f1729" stroke-opacity="0.06" aria-hidden="true">
          <line v-for="n in 15" :key="`v${n}`" :x1="n * 20" y1="0" :x2="n * 20" :y2="VH" />
          <line v-for="n in 10" :key="`h${n}`" x1="0" :y1="n * 20" :x2="VW" :y2="n * 20" />
        </g>
        <rect :x="truth.x" :y="truth.y" :width="truth.w" :height="truth.h" fill="#0f1729" fill-opacity="0.05" />
        <rect :x="guess.x" :y="guess.y" :width="guess.w" :height="guess.h" :fill="GUESS" fill-opacity="0.08" />
        <rect :x="shared.x" :y="shared.y" :width="shared.w" :height="shared.h" :fill="ACCENT" fill-opacity="0.32" />
        <rect :x="truth.x" :y="truth.y" :width="truth.w" :height="truth.h" fill="none" :stroke="INK" stroke-width="2" stroke-dasharray="6 4" />
        <g class="tag">
          <rect :x="truth.x - 1" :y="truth.y - 16" :width="textWidth('true box')" height="16" :fill="INK" />
          <text :x="truth.x + 3" :y="truth.y - 4" fill="#ffffff">true box</text>
        </g>
        <g class="outline-none" tabindex="0" role="img"
          :aria-label="`Predicted box, IoU ${two(score)} with the true box. Arrow keys move it, Shift with arrow keys resizes it.`"
          @keydown="onKey">
          <rect :x="guess.x" :y="guess.y" :width="guess.w" :height="guess.h" fill="transparent"
            :stroke="GUESS" :stroke-width="dragging ? 3.5 : 2.5"
            :class="dragging === 'move' ? 'cursor-grabbing' : 'cursor-grab'" @pointerdown.prevent="start($event, 'move')" />
          <g class="tag">
            <rect :x="guess.x - 1.25" :y="guess.y + guess.h" :width="textWidth('prediction')" height="16" :fill="GUESS" />
            <text :x="guess.x + 3" :y="guess.y + guess.h + 12" fill="#ffffff">prediction</text>
          </g>
          <circle :cx="guess.x + guess.w" :cy="guess.y + guess.h" r="7" fill="#ffffff" :stroke="GUESS" stroke-width="2.5"
            class="cursor-nwse-resize" @pointerdown.prevent.stop="start($event, 'resize')" />
        </g>
      </svg>

      <div class="grid gap-5">
        <div class="flex items-center gap-4" aria-live="polite">
          <div class="grid gap-1.5 text-sm">
            <span class="flex items-center gap-2"><i class="size-3.5 rounded bg-accent/35 ring-1 ring-accent/40"></i>shared area <b class="font-mono font-medium">{{ area(sharedArea) }}</b></span>
            <span class="border-t border-ink"></span>
            <span class="flex items-center gap-2"><i class="size-3.5 rounded border border-dashed border-ink bg-ink/5"></i>covered together <b class="font-mono font-medium">{{ area(union) }}</b></span>
          </div>
          <span class="text-2xl text-ink-soft" aria-hidden="true">=</span>
          <p>
            <span class="block text-sm font-semibold text-ink-soft">IoU</span>
            <strong class="readout text-6xl leading-none" :class="score >= 0.5 ? 'text-good' : 'text-ink'">{{ two(score) }}</strong>
          </p>
        </div>
        <div>
          <div class="relative h-2.5 overflow-hidden rounded-full bg-surface-2" role="img"
            :aria-label="`IoU ${two(score)} on a scale from 0 to 1, with the usual cutoff at 0.5`">
            <span class="absolute inset-y-0 left-0 rounded-full transition-[width] duration-75" :class="score >= 0.5 ? 'bg-good' : 'bg-ink-soft'"
              :style="{ width: `${score * 100}%` }"></span>
            <span class="absolute inset-y-0 left-1/2 w-0.5 bg-ink"></span>
          </div>
          <p class="mt-1 flex justify-between font-mono text-xs text-ink-soft" aria-hidden="true"><span>0</span><span>0.5</span><span>1</span></p>
        </div>
        <p class="min-h-18">
          <template v-if="score >= 0.5"><b class="font-semibold text-good">A match.</b> In testing this prediction counts as correct, and during non-max suppression it counts as a duplicate.</template>
          <template v-else><b class="font-semibold">Not a match.</b> In testing this prediction counts as a miss, and during non-max suppression it counts as a separate box.</template>
        </p>
        <div><button type="button" class="btn" @click="reset">Put the box back</button></div>
      </div>
    </div>
    <figcaption class="try">
      <strong>Try this.</strong> Drag the blue box, or pull its corner to resize it. Make it twice as wide as the
      true box: what is the best IoU you can get? Then shrink it until it fits inside the true box.
      Everything it covers is part of the object, so why is the score low?
    </figcaption>
  </figure>
</template>