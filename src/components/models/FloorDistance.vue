<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef } from 'vue';
import { meters } from '../../depth';
import { FOCAL, floorDistance, floorRow, PICTURE_H, PICTURE_W } from './depthcues';
import { INK, svgPoint } from './shared';

// A camera held level above a flat floor. The farther a point on the floor, the
// nearer it shows to the horizon, so its row gives its distance exactly:
// focal length × camera height ÷ rows under the horizon. The picture is drawn
// for a camera 1.5 m up with 50 cm tiles, but the same picture comes from a
// camera 1 m up over 33 cm tiles, so the camera's height sets the scale of
// every distance in it.
const HORIZON = PICTURE_H / 2;
const DRAWN_AT = 1.5, TILE = 0.5;
/** What a model used to ordinary photos takes for granted: the camera was about where a person holds a phone */
const ASSUMED = 1.5;
const HEIGHTS = [
  { label: 'Near the floor', height: 0.3 },
  { label: 'Held low', height: 1 },
  { label: 'At eye level', height: 1.5 },
  { label: 'Up a ladder', height: 2.5 },
];

const real = ref(2);
const height = computed(() => HEIGHTS[real.value].height);
const cone = reactive({ x: 400, y: HORIZON + 140 });
const rows = computed(() => Math.round(cone.y - HORIZON));
const truth = computed(() => floorDistance(rows.value, height.value));
const guess = computed(() => floorDistance(rows.value, ASSUMED));
const factor = computed(() => ASSUMED / height.value);
const factorText = computed(() => (factor.value >= 1 ? `${factor.value.toFixed(1)} times too far` : `${(1 / factor.value).toFixed(1)} times too near`));

// The floor as the camera sees it: a checkerboard of 50 cm tiles from 3 m to 24 m ahead
const NEAREST = 3, FARTHEST = 24, SIDE = 5;
const tiles = (() => {
  const out: { d: string; dark: boolean }[] = [];
  const at = (x: number, zz: number) => `${(PICTURE_W / 2 + (FOCAL * x) / zz).toFixed(1)},${(HORIZON + floorRow(zz, DRAWN_AT)).toFixed(1)}`;
  for (let j = 0; NEAREST + j * TILE < FARTHEST; j++) {
    const z0 = NEAREST + j * TILE, z1 = z0 + TILE;
    for (let i = -SIDE / TILE; i < SIDE / TILE; i++) {
      const x0 = i * TILE, x1 = x0 + TILE;
      out.push({ d: `M${at(x0, z0)} L${at(x1, z0)} L${at(x1, z1)} L${at(x0, z1)} Z`, dark: (i + j) % 2 === 0 });
    }
  }
  return out;
})();

const svg = useTemplateRef('svg');
const dragging = ref(false);
function place(e: PointerEvent) {
  const [x, y] = svgPoint(svg.value!, e);
  cone.x = Math.min(PICTURE_W - 30, Math.max(30, x));
  cone.y = Math.min(PICTURE_H - 4, Math.max(HORIZON + 14, y));
}
function grab(e: PointerEvent) {
  dragging.value = true;
  svg.value!.setPointerCapture(e.pointerId);
  place(e);
}
function onKey(e: KeyboardEvent) {
  const d = ({ ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] } as Record<string, number[]>)[e.key];
  if (!d) return;
  e.preventDefault();
  cone.x = Math.min(PICTURE_W - 30, Math.max(30, cone.x + d[0]));
  cone.y = Math.min(PICTURE_H - 4, Math.max(HORIZON + 14, cone.y + d[1]));
}
/** A traffic cone 50 cm tall in the drawn world: its rows shrink toward the horizon like everything on the floor */
const coneRows = computed(() => (rows.value * TILE) / DRAWN_AT);
/** The measuring bracket goes right of the cone, or left near the right edge so its label stays in the picture */
const side = computed(() => (cone.x > PICTURE_W - 170 ? -1 : 1));
</script>

<template>
  <figure class="fig">
    <div class="grid gap-1.5">
      <span class="font-semibold">Where the camera really was</span>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Where the camera really was">
        <button v-for="(h, i) in HEIGHTS" :key="h.label" type="button" class="btn" :aria-pressed="real === i" @click="real = i">
          {{ h.label }} <span class="font-mono text-xs opacity-70">{{ h.height.toFixed(1) }} m</span>
        </button>
      </div>
    </div>

    <div class="grid items-start gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <svg ref="svg" :viewBox="`0 0 ${PICTURE_W} ${PICTURE_H}`" class="block h-auto w-full touch-none rounded-xl ring-1 ring-line"
        :class="dragging ? 'cursor-grabbing' : 'cursor-crosshair'"
        @pointerdown.prevent="grab" @pointermove="e => dragging && place(e)" @pointerup="dragging = false" @pointercancel="dragging = false">
        <defs>
          <linearGradient id="fd-haze" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#eef1f5" stop-opacity="1" /><stop offset="1" stop-color="#eef1f5" stop-opacity="0" />
          </linearGradient>
        </defs>
        <rect :width="PICTURE_W" :height="HORIZON" fill="#eef1f5" />
        <rect :y="HORIZON" :width="PICTURE_W" :height="PICTURE_H - HORIZON" fill="#c9b79c" />
        <path v-for="(t, i) in tiles" :key="i" :d="t.d" :fill="t.dark ? '#b49c7c' : '#d8c8ae'" />
        <rect :y="HORIZON" :width="PICTURE_W" height="34" fill="url(#fd-haze)" />
        <line x1="0" :y1="HORIZON" :x2="PICTURE_W" :y2="HORIZON" :stroke="INK" stroke-width="1.5" stroke-dasharray="8 6" />
        <text x="12" :y="HORIZON - 10" font-size="18" fill="#566173">horizon: level with the camera</text>

        <g :stroke="INK" stroke-width="2.5">
          <line :x1="cone.x + side * 34" :y1="HORIZON" :x2="cone.x + side * 34" :y2="cone.y" />
          <line :x1="cone.x + side * 26" :y1="HORIZON" :x2="cone.x + side * 42" :y2="HORIZON" />
          <line :x1="cone.x + side * 26" :y1="cone.y" :x2="cone.x + side * 42" :y2="cone.y" />
        </g>
        <g font-size="20" font-weight="600" :fill="INK">
          <rect :x="side > 0 ? cone.x + 46 : cone.x - 150" :y="(HORIZON + cone.y) / 2 - 15" width="104" height="28" rx="6" fill="#ffffff" fill-opacity="0.9" />
          <text :x="side > 0 ? cone.x + 54 : cone.x - 142" :y="(HORIZON + cone.y) / 2 + 6">{{ rows }} rows</text>
        </g>
        <g class="outline-none" tabindex="0" role="img"
          :aria-label="`A traffic cone on the floor, ${rows} rows under the horizon: ${meters(truth)} away with the camera ${height.toFixed(1)} m up. Arrow keys move it.`"
          @keydown="onKey">
          <ellipse :cx="cone.x" :cy="cone.y" :rx="coneRows * 0.42" :ry="coneRows * 0.09" fill="#0f1729" fill-opacity="0.25" />
          <path :d="`M${cone.x - coneRows * 0.34} ${cone.y} L${cone.x} ${cone.y - coneRows} L${cone.x + coneRows * 0.34} ${cone.y} Z`" fill="#ea580c" />
          <path :d="`M${cone.x - coneRows * 0.2} ${cone.y - coneRows * 0.42} L${cone.x + coneRows * 0.2} ${cone.y - coneRows * 0.42} L${cone.x + coneRows * 0.13} ${cone.y - coneRows * 0.62} L${cone.x - coneRows * 0.13} ${cone.y - coneRows * 0.62} Z`" fill="#ffffff" />
        </g>
      </svg>

      <div class="grid gap-4" aria-live="polite">
        <p>
          <span class="block text-sm font-semibold text-ink-soft">The cone, with the camera really {{ height.toFixed(1) }} m up</span>
          <strong class="readout text-6xl leading-none">{{ meters(truth) }}</strong>
        </p>
        <p class="readout text-sm text-ink-soft">{{ FOCAL }} px × {{ height.toFixed(1) }} m ÷ {{ rows }} rows = {{ meters(truth) }}</p>
        <div class="well grid gap-1 p-4">
          <span class="text-sm font-semibold text-ink-soft">A model used to photos taken {{ ASSUMED.toFixed(1) }} m up</span>
          <strong class="readout text-3xl leading-none" :class="factor === 1 ? 'text-good' : 'text-bad'">{{ meters(guess) }}</strong>
          <span class="text-sm">
            <template v-if="factor === 1">Right: the camera was where the model expects.</template>
            <template v-else><b>{{ factorText }}</b>, and so is every other point on this floor.</template>
          </span>
        </div>
      </div>
    </div>

    <figcaption class="try">
      <strong>Try this.</strong> Drag the cone toward the horizon: each step of rows means more meters than the last,
      and right at the horizon the floor is infinitely far. Then change where the camera really was. The picture cannot
      change, because the same picture comes from a lower camera over smaller tiles. Only the answer does, and it changes
      by the same factor everywhere: the shape of the floor stays right, and its size goes wrong.
    </figcaption>
  </figure>
</template>
