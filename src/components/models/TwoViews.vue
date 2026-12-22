<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import { meters } from '../../depth';
import { disparity, FOCAL, logPlace, logStep, oneOff, PICTURE_W } from './depthcues';
import { INK, svgPoint } from './shared';

// Two cameras side by side look at a ball straight ahead. Each sees it a little
// to one side, and the gap between the two places, the disparity, gives the
// distance: focal length × gap between the cameras ÷ shift. The diagram on the
// left is drawn on a log scale so near and far both fit; the numbers are exact.
const NEAR = 0.25, FAR = 64;
const PAIRS = [
  { label: 'Two phone lenses', gap: 0.01, about: 'about 1 cm apart' },
  { label: 'Your eyes', gap: 0.063, about: 'about 6.3 cm apart' },
  { label: 'A test car', gap: 0.54, about: '54 cm apart, as on the car that recorded KITTI' },
];
const LEFT = '#0e7c70', RIGHT = '#b45309', BALL = '#d92d4a';

const step = ref(Math.round(logPlace(2, NEAR, FAR) * 1000));
const pair = ref(1);
const z = computed(() => logStep(step.value / 1000, NEAR, FAR));
const gap = computed(() => PAIRS[pair.value].gap);
const shift = computed(() => disparity(z.value, gap.value));
const range = computed(() => oneOff(z.value, gap.value));
const px = (d: number) => `${d < 100 ? d.toFixed(1) : Math.round(d)} px`;
const gapText = (g: number) => `${+(g * 100).toFixed(1)} cm`;

// From above: the cameras along the bottom, distance upward on a log scale
const TW = 300, CAM_Y = 252, TOP = 18, BOTTOM = 236;
const yOf = (m: number) => BOTTOM - (BOTTOM - TOP) * logPlace(m, NEAR, FAR);
const drawnGap = computed(() => 24 + 100 * logPlace(gap.value, 0.01, 0.54));
const cams = computed(() => [
  { x: TW / 2 - drawnGap.value / 2, color: LEFT, name: 'left' },
  { x: TW / 2 + drawnGap.value / 2, color: RIGHT, name: 'right' },
]);
const TICKS = [0.5, 1, 2, 5, 10, 20, 50];

const above = useTemplateRef('above');
const dragging = ref(false);
function grab(e: PointerEvent) {
  dragging.value = true;
  above.value!.setPointerCapture(e.pointerId);
}
function drag(e: PointerEvent) {
  if (!dragging.value) return;
  const [, y] = svgPoint(above.value!, e);
  step.value = Math.round(Math.min(1, Math.max(0, (BOTTOM - y) / (BOTTOM - TOP))) * 1000);
}

// What each camera sees: one row of its picture, 640 pixels across
const SX = 50, SW = 286, sx = (p: number) => SX + (p / PICTURE_W) * SW;
const views = computed(() => {
  const c = PICTURE_W / 2, half = shift.value / 2;
  return [
    { name: 'Left', y: 10, at: c + half, color: LEFT },
    { name: 'Right', y: 54, at: c - half, color: RIGHT },
  ];
});
const inView = (p: number) => p >= 0 && p <= PICTURE_W;
const clampView = (p: number) => Math.min(PICTURE_W, Math.max(0, p));

// The shift against distance, 0 to 20 m: a 1 ÷ distance curve
const CW = 640, CH = 150, CX0 = 52, CX1 = 624, CY0 = 120, CY1 = 14, MAX_M = 20;
const top0 = computed(() => disparity(0.5, gap.value)); // the chart's top: the shift at 0.5 m
const cx = (m: number) => CX0 + (m / MAX_M) * (CX1 - CX0);
const cy = (d: number) => CY0 - (Math.min(d, top0.value) / top0.value) * (CY0 - CY1);
const curve = computed(() => {
  const pts: string[] = [];
  for (let m = 0.5; m <= MAX_M + 1e-9; m += 0.1) pts.push(`${cx(m).toFixed(1)},${cy(disparity(m, gap.value)).toFixed(1)}`);
  return pts.join(' ');
});
const onePixel = computed(() => cy(1));
</script>

<template>
  <figure class="fig">
    <div class="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-end">
      <label class="grid gap-1.5">
        <span class="flex items-baseline justify-between gap-3 font-semibold">
          Distance to the ball
          <b class="readout text-xl leading-none">{{ meters(z) }}</b>
        </span>
        <input v-model.number="step" type="range" min="0" max="1000" class="w-full" :aria-valuetext="meters(z)">
        <span class="text-sm text-ink-soft">From 25 cm to 64 m. You can also drag the ball.</span>
      </label>
      <div class="grid gap-1.5">
        <span class="font-semibold">Two cameras</span>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Two cameras">
          <button v-for="(p, i) in PAIRS" :key="p.label" type="button" class="btn" :aria-pressed="pair === i" @click="pair = i">
            {{ p.label }} <span class="font-mono text-xs opacity-70">{{ gapText(p.gap) }}</span>
          </button>
        </div>
        <span class="text-sm text-ink-soft">{{ PAIRS[pair].label }}: {{ PAIRS[pair].about }}.</span>
      </div>
    </div>

    <div class="grid items-start gap-6 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <svg ref="above" :viewBox="`0 0 ${TW} 280`" class="well block h-auto w-full touch-none" role="img"
        :aria-label="`From above: two cameras ${gapText(gap)} apart, and a ball ${meters(z)} ahead of them. Drawn on a log scale.`"
        @pointermove="drag" @pointerup="dragging = false" @pointercancel="dragging = false">
        <g font-size="10" fill="#566173">
          <template v-for="m in TICKS" :key="m">
            <line x1="34" :y1="yOf(m)" :x2="TW - 10" :y2="yOf(m)" stroke="#0f1729" stroke-opacity="0.06" />
            <text x="30" :y="yOf(m) + 3.5" text-anchor="end">{{ m }} m</text>
          </template>
          <text :x="TW - 10" y="276" text-anchor="end">seen from above, distance on a log scale</text>
        </g>
        <line v-for="c in cams" :key="`l${c.name}`" :x1="c.x" :y1="CAM_Y - 6" :x2="TW / 2" :y2="yOf(z)" :stroke="c.color" stroke-width="1.75" />
        <g v-for="c in cams" :key="c.name">
          <rect :x="c.x - 9" :y="CAM_Y - 6" width="18" height="12" rx="3" :fill="c.color" />
          <circle :cx="c.x" :cy="CAM_Y - 6" r="3.5" fill="#ffffff" :stroke="c.color" stroke-width="1.5" />
        </g>
        <circle :cx="TW / 2" :cy="yOf(z)" :r="dragging ? 9 : 8" :fill="BALL" stroke="#ffffff" stroke-width="2"
          class="cursor-grab" :class="{ 'cursor-grabbing': dragging }"
          @pointerdown.prevent="grab" />
      </svg>

      <div class="grid gap-4">
        <svg :viewBox="`0 0 340 132`" class="well block h-auto w-full p-1" role="img"
          :aria-label="`Each camera's view of the ball: it sits ${px(shift)} apart between the two.`">
          <g v-for="v in views" :key="v.name">
            <text x="4" :y="v.y + 17" font-size="11" font-weight="600" :fill="v.color">{{ v.name }}</text>
            <rect :x="SX" :y="v.y" :width="SW" height="26" rx="4" fill="#f4f6f9" stroke="#dce1e9" />
            <line :x1="sx(PICTURE_W / 2)" :y1="v.y" :x2="sx(PICTURE_W / 2)" :y2="v.y + 26" stroke="#0f1729" stroke-opacity="0.25" stroke-dasharray="3 3" />
            <circle v-if="inView(v.at)" :cx="sx(v.at)" :cy="v.y + 13" r="6" :fill="BALL" />
            <text v-else :x="sx(clampView(v.at)) + (v.at > PICTURE_W ? -4 : 4)" :y="v.y + 17" font-size="10" fill="#566173"
              :text-anchor="v.at > PICTURE_W ? 'end' : 'start'">out of view</text>
          </g>
          <text x="4" y="115" font-size="11" font-weight="600" :fill="INK">Both</text>
          <rect :x="SX" y="98" :width="SW" height="26" rx="4" fill="#ffffff" stroke="#dce1e9" />
          <template v-if="inView(views[0].at) && inView(views[1].at)">
            <line :x1="sx(views[1].at)" y1="111" :x2="sx(views[0].at)" y2="111" :stroke="INK" stroke-width="1.5" />
            <circle :cx="sx(views[1].at)" cy="111" r="5" fill="none" :stroke="RIGHT" stroke-width="2.5" />
            <circle :cx="sx(views[0].at)" cy="111" r="5" fill="none" :stroke="LEFT" stroke-width="2.5" />
          </template>
          <text v-else :x="SX + SW / 2" y="115" font-size="10" fill="#566173" text-anchor="middle">too near: one camera can't see it</text>
        </svg>

        <div class="grid gap-2" aria-live="polite">
          <p>
            <span class="block text-sm font-semibold text-ink-soft">Shift between the two views</span>
            <strong class="readout text-6xl leading-none" :class="shift < 1 ? 'text-bad' : ''">{{ px(shift) }}</strong>
          </p>
          <p class="readout text-sm text-ink-soft">{{ FOCAL }} px × {{ gapText(gap) }} ÷ {{ meters(z) }} = {{ px(shift) }}</p>
          <p class="min-h-12">
            <template v-if="range.far < Infinity">
              Matched one pixel wrong, the answer would be anywhere from <b>{{ meters(range.near) }}</b> to <b>{{ meters(range.far) }}</b>.
            </template>
            <template v-else>
              <b class="text-bad">Under a pixel.</b> The two views look the same, so anything from {{ meters(range.near) }} to
              infinitely far fits.
            </template>
          </p>
        </div>
      </div>
    </div>

    <svg :viewBox="`0 0 ${CW} ${CH}`" class="well block h-auto w-full p-1" role="img"
      :aria-label="`The shift against distance for cameras ${gapText(gap)} apart: it falls as 1 ÷ distance, and drops under one pixel at ${meters(disparity(1, gap))}.`">
      <rect :x="CX0" :y="onePixel" :width="CX1 - CX0" :height="CY0 - onePixel" fill="#b42318" fill-opacity="0.1" />
      <text :x="CX1 - 4" :y="onePixel - 4" font-size="10" fill="#b42318" text-anchor="end">under 1 pixel: too small to measure</text>
      <g font-size="10" fill="#566173">
        <line :x1="CX0" :y1="CY0" :x2="CX1" :y2="CY0" stroke="#0f1729" stroke-opacity="0.3" />
        <template v-for="m in [0, 5, 10, 15, 20]" :key="m">
          <text :x="cx(m)" :y="CY0 + 14" text-anchor="middle">{{ m }} m</text>
        </template>
        <text :x="CX0 - 6" :y="CY1 + 4" text-anchor="end">{{ px(top0) }}</text>
        <text :x="CX0 - 6" :y="CY0 + 3" text-anchor="end">0</text>
        <text :x="CX0 - 6" :y="CY1 + 16" text-anchor="end">shift</text>
      </g>
      <polyline :points="curve" fill="none" :stroke="INK" stroke-width="2" />
      <template v-if="z <= MAX_M">
        <line :x1="cx(z)" :y1="CY0" :x2="cx(z)" :y2="cy(shift)" :stroke="BALL" stroke-dasharray="3 3" />
        <circle :cx="cx(z)" :cy="cy(shift)" r="5" :fill="BALL" stroke="#ffffff" stroke-width="1.5" />
      </template>
      <text v-else :x="CX1 - 4" :y="CY0 - 6" font-size="10" :fill="BALL" text-anchor="end">the ball: {{ meters(z) }} →</text>
    </svg>

    <figcaption class="try">
      <strong>Try this.</strong> With your eyes, move the ball from 1 m to 10 m. The shift falls from 31.5 pixels to 3.2,
      and a one-pixel mistake grows from a few centimeters to several meters. Where does the shift drop under a pixel?
      Then pick the test car: its cameras are almost nine times farther apart, so every shift is nine times bigger.
    </figcaption>
  </figure>
</template>
