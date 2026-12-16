<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import RoomScene from './RoomScene.vue';
import { SCENE_LABEL } from './scene';
import { boxOf, CATEGORIES, CATEGORY_COLOR, count, sceneLabels, SH, SW, THING_OF } from './segment';
import { svgPoint, textWidth, two } from './shared';

const labels = sceneLabels();
const OBJECTS = [1, 2, 3, 4]; // person, chair, dining table, bottle

const picked = ref(1);
const svg = useTemplateRef('svg');
const point = ref<[number, number] | null>(null);

const name = computed(() => CATEGORIES[picked.value]);
const color = computed(() => CATEGORY_COLOR[picked.value]);
const box = computed(() => boxOf(labels, picked.value)!);
const boxArea = computed(() => box.value.w * box.value.h);
const maskArea = computed(() => count(labels, picked.value));
/** The box holds the whole mask, so as a mask it shares maskArea pixels and covers boxArea together: IoU = mask / box */
const fill = computed(() => maskArea.value / boxArea.value);
const mask = computed(() => ({ [THING_OF[picked.value]!]: color.value }));
const fmt = (n: number) => n.toLocaleString('en');

function choose(k: number) {
  picked.value = k;
  point.value = null;
}

function inspect(e: PointerEvent) {
  const [x, y] = svgPoint(svg.value!, e);
  point.value = [Math.min(SW - 1, Math.max(0, Math.floor(x))), Math.min(SH - 1, Math.max(0, Math.floor(y)))];
}

const pointText = computed(() => {
  if (!point.value) return '';
  const [x, y] = point.value, k = labels[y * SW + x], b = box.value;
  const inBox = x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
  const what = `Pixel (${x}, ${y}) is ${k ? `part of the ${CATEGORIES[k]}` : 'background'}`;
  if (k === picked.value) return `${what}: in the mask, and in the box.`;
  return inBox ? `${what}. It is inside the ${name.value}'s box, but not in its mask.` : `${what}, outside the ${name.value}'s box.`;
});
</script>

<template>
  <figure class="fig">
    <div class="flex flex-wrap gap-2" role="group" aria-label="Choose an object">
      <button v-for="k in OBJECTS" :key="k" type="button" class="btn" :aria-pressed="picked === k" @click="choose(k)">
        <i class="size-3 rounded-sm" :style="{ background: CATEGORY_COLOR[k] }" aria-hidden="true"></i>{{ CATEGORIES[k] }}
      </button>
    </div>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <div class="grid gap-2">
        <svg ref="svg" :viewBox="`0 0 ${SW} ${SH}`" class="block h-auto w-full cursor-crosshair touch-none rounded-xl ring-1 ring-line"
          role="img" :aria-label="`${SCENE_LABEL} The ${name}'s mask is filled in, and its box is drawn around it.`"
          @pointerdown="inspect" @pointermove="e => e.buttons && inspect(e)">
          <RoomScene />
          <RoomScene :mask="mask" opacity="0.6" />
          <rect :x="box.x" :y="box.y" :width="box.w" :height="box.h" fill="none" stroke="#ffffff" stroke-width="4" />
          <rect :x="box.x" :y="box.y" :width="box.w" :height="box.h" fill="none" :stroke="color" stroke-width="2" stroke-dasharray="6 4" />
          <g class="tag">
            <rect :x="box.x - 1" :y="box.y - 16" :width="textWidth(`${name} box`)" height="16" :fill="color" />
            <text :x="box.x + 3" :y="box.y - 4" fill="#ffffff">{{ name }} box</text>
          </g>
          <g v-if="point" aria-hidden="true">
            <circle :cx="point[0] + 0.5" :cy="point[1] + 0.5" r="6" fill="none" stroke="#ffffff" stroke-width="3.5" />
            <circle :cx="point[0] + 0.5" :cy="point[1] + 0.5" r="6" fill="none" stroke="#0f1729" stroke-width="1.75" />
          </g>
        </svg>
        <p class="min-h-6 text-sm" aria-live="polite">{{ pointText || 'Tap or drag on the picture: the mask names every pixel.' }}</p>
      </div>

      <div class="grid gap-4">
        <p aria-live="polite">
          <span class="block text-sm font-semibold text-ink-soft">Share of the box that is {{ name }}</span>
          <strong class="readout text-6xl leading-none">{{ Math.round(fill * 100) }}%</strong>
        </p>
        <pre class="well p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap">box   {{ box.w }} × {{ box.h }} = {{ fmt(boxArea) }} px
mask  {{ fmt(maskArea) }} px

mask ÷ box = {{ fmt(maskArea) }} ÷ {{ fmt(boxArea) }}
           = {{ two(fill) }}</pre>
        <p class="text-[0.95rem]">
          Used as a mask, the box would score an IoU of <b class="font-mono">{{ two(fill) }}</b> against the true one. It holds the
          whole mask, so the two share {{ fmt(maskArea) }} pixels and cover {{ fmt(boxArea) }} together.
          <template v-if="fill < 0.5">That is under 0.5: as an outline, the box would count as a miss.</template>
        </p>
      </div>
    </div>

    <figcaption class="try">
      <strong>Try this.</strong> Pick the chair, then the dining table. Their boxes are mostly empty: tap inside one, between
      the legs, and read what the pixel really is. Which object does a box describe best, and what shape does it have?
    </figcaption>
  </figure>
</template>
