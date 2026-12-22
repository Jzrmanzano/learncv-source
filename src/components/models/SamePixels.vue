<script setup lang="ts">
import { computed, ref } from 'vue';
import { meters } from '../../depth';
import { distanceForSize, FOCAL, logPlace, logStep, PICTURE_H, PICTURE_W } from './depthcues';
import { INK } from './shared';

// One picture of a car, 75 rows tall, and every world that makes it: a pinhole
// camera records only the direction to each point, so a car twice as tall twice
// as far away fills exactly the same rows. The side view spreads distances on a
// log scale so the toy and the bus both fit; the numbers are exact.
const ROWS = 75;
const LO = 0.03, HI = 4;
const PRESETS = [
  { label: 'A 1:25 toy car', height: 0.06 },
  { label: 'A real car', height: 1.5 },
  { label: 'A bus', height: 3 },
];
const BODY = '#2f5bd3';

const step = ref(Math.round(logPlace(1.5, LO, HI) * 1000));
const height = computed(() => logStep(step.value / 1000, LO, HI));
const z = computed(() => distanceForSize(height.value, ROWS));
const sizeText = (h: number) => (h < 1 ? `${Math.round(h * 100)} cm` : `${h.toFixed(1)} m`);
const pick = (h: number) => (step.value = Math.round(logPlace(h, LO, HI) * 1000));
const near = (h: number) => Math.abs(Math.log(height.value / h)) < 0.04;

// The side view: camera at the left, a cone of rays through its pinhole, distance to the right on a log scale
const VW = 600, VH = 200, AXIS = 92, PIN = 46, X0 = 70, X1 = 580, Z_LO = 0.2, Z_HI = 40;
const SLOPE = 76 / (VW - 10 - PIN); // the cone's half-height per unit to the right of the pinhole
const xOf = (m: number) => X0 + (X1 - X0) * logPlace(m, Z_LO, Z_HI);
const fillsCone = (x: number) => 2 * SLOPE * (x - PIN);
/** A car seen from the front, 120 × 100, scaled to `h` tall with its middle at (x, AXIS) */
const carAt = (m: number) => {
  const x = xOf(m), h = fillsCone(x), s = h / 100;
  return { x, h, transform: `translate(${x - 60 * s} ${AXIS - h / 2}) scale(${s})` };
};
const ghosts = computed(() => PRESETS.map(p => ({ ...p, z: distanceForSize(p.height, ROWS), ...carAt(distanceForSize(p.height, ROWS)) })));
const car = computed(() => carAt(z.value));
const TICKS = [0.5, 1, 2, 5, 10, 20];
</script>

<template>
  <figure class="fig">
    <div class="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-end">
      <label class="grid gap-1.5">
        <span class="flex items-baseline justify-between gap-3 font-semibold">
          How tall the car really is
          <b class="readout text-xl leading-none">{{ sizeText(height) }}</b>
        </span>
        <input v-model.number="step" type="range" min="0" max="1000" class="w-full" :aria-valuetext="sizeText(height)">
      </label>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Sizes">
        <button v-for="p in PRESETS" :key="p.label" type="button" class="btn" :aria-pressed="near(p.height)" @click="pick(p.height)">
          {{ p.label }} <span class="font-mono text-xs opacity-70">{{ sizeText(p.height) }}</span>
        </button>
      </div>
    </div>

    <div class="grid items-center gap-6 md:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
      <div class="grid gap-2">
        <svg :viewBox="`0 0 ${PICTURE_W} ${PICTURE_H}`" class="block h-auto w-full rounded-xl ring-1 ring-line" role="img"
          :aria-label="`What the camera sees: a car ${ROWS} rows tall in a ${PICTURE_W} by ${PICTURE_H} picture, on a plain background. It is the same picture for every size.`">
          <defs>
            <linearGradient id="sp-backdrop" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#eef1f5" /><stop offset="1" stop-color="#d6dce5" />
            </linearGradient>
          </defs>
          <rect :width="PICTURE_W" :height="PICTURE_H" fill="url(#sp-backdrop)" />
          <g :transform="`translate(${PICTURE_W / 2 - 112.5} ${PICTURE_H / 2 - 37.5}) scale(0.75)`">
            <path d="M8 80 L8 58 Q10 48 28 46 L78 43 L112 10 Q118 2 130 2 L196 2 Q208 2 216 9 L252 43 L284 47 Q296 49 296 62 L296 80 Z" :fill="BODY" />
            <path d="M88 43 L116 14 Q120 10 128 10 L150 10 L150 43 Z M160 43 L160 10 L194 10 Q202 10 208 16 L236 43 Z" fill="#dbe6fb" />
            <g :fill="INK"><circle cx="72" cy="82" r="17" /><circle cx="232" cy="82" r="17" /></g>
            <g fill="#9aa3ad"><circle cx="72" cy="82" r="7" /><circle cx="232" cy="82" r="7" /></g>
          </g>
          <g font-size="22" fill="#566173">
            <line :x1="PICTURE_W / 2 + 130" :y1="PICTURE_H / 2 - 37.5" :x2="PICTURE_W / 2 + 130" :y2="PICTURE_H / 2 + 37.5" stroke="#566173" stroke-width="2" />
            <text :x="PICTURE_W / 2 + 140" :y="PICTURE_H / 2 + 7">{{ ROWS }} rows</text>
          </g>
        </svg>
        <p class="text-sm text-ink-soft">What the camera sees. It never changes as you move the slider.</p>
      </div>

      <div class="grid gap-3">
        <svg :viewBox="`0 0 ${VW} ${VH}`" class="well block h-auto w-full p-1" role="img"
          :aria-label="`Seen from the side: a car ${sizeText(height)} tall, ${meters(z)} from the camera, exactly filling the camera's cone of view. The toy car, the real car and the bus all fill it, each at its own distance.`">
          <path :d="`M${PIN} ${AXIS} L${VW - 10} ${AXIS - SLOPE * (VW - 10 - PIN)} L${VW - 10} ${AXIS + SLOPE * (VW - 10 - PIN)} Z`" fill="#0e7c70" fill-opacity="0.08" />
          <g stroke="#0e7c70" stroke-width="1.25">
            <line :x1="PIN" :y1="AXIS" :x2="VW - 10" :y2="AXIS - SLOPE * (VW - 10 - PIN)" />
            <line :x1="PIN" :y1="AXIS" :x2="VW - 10" :y2="AXIS + SLOPE * (VW - 10 - PIN)" />
          </g>
          <g>
            <rect x="14" :y="AXIS - 13" width="32" height="26" rx="4" :fill="INK" />
            <circle :cx="PIN" :cy="AXIS" r="3" fill="#ffffff" />
          </g>
          <g v-for="gh in ghosts" :key="gh.label" opacity="0.18">
            <g :transform="gh.transform">
              <path d="M8 92 L8 58 Q8 48 18 46 L24 22 Q26 12 38 12 L82 12 Q94 12 96 22 L102 46 Q112 48 112 58 L112 92 Z" :fill="BODY" />
            </g>
          </g>
          <g :transform="car.transform">
            <path d="M8 92 L8 58 Q8 48 18 46 L24 22 Q26 12 38 12 L82 12 Q94 12 96 22 L102 46 Q112 48 112 58 L112 92 Z" :fill="BODY" />
            <path d="M32 44 L36 24 Q37 19 43 19 L77 19 Q83 19 84 24 L88 44 Z" fill="#dbe6fb" />
            <g fill="#f2a516"><circle cx="24" cy="62" r="6" /><circle cx="96" cy="62" r="6" /></g>
            <rect x="44" y="62" width="32" height="10" rx="2" :fill="INK" fill-opacity="0.5" />
            <g :fill="INK"><rect x="12" y="88" width="18" height="12" rx="2" /><rect x="90" y="88" width="18" height="12" rx="2" /></g>
          </g>
          <g font-size="10" fill="#566173">
            <line :x1="X0" :y1="VH - 22" :x2="X1" :y2="VH - 22" stroke="#0f1729" stroke-opacity="0.25" />
            <template v-for="m in TICKS" :key="m">
              <line :x1="xOf(m)" :y1="VH - 25" :x2="xOf(m)" :y2="VH - 19" stroke="#0f1729" stroke-opacity="0.35" />
              <text :x="xOf(m)" :y="VH - 8" text-anchor="middle">{{ m }} m</text>
            </template>
            <text :x="VW - 10" y="12" text-anchor="end">seen from the side, distance on a log scale</text>
          </g>
        </svg>
        <div class="flex flex-wrap items-end gap-x-6 gap-y-2" aria-live="polite">
          <p>
            <span class="block text-sm font-semibold text-ink-soft">{{ sizeText(height) }} tall fills {{ ROWS }} rows at</span>
            <strong class="readout text-6xl leading-none">{{ meters(z) }}</strong>
          </p>
          <p class="readout pb-1 text-sm text-ink-soft">{{ FOCAL }} px × {{ sizeText(height) }} ÷ {{ ROWS }} rows = {{ meters(z) }}</p>
        </div>
      </div>
    </div>

    <figcaption class="try">
      <strong>Try this.</strong> Pick the toy car, then the real car. The picture stays the same, and the distance jumps
      from 40 cm to 10 m, 25 times farther, because the real car is 25 times taller. The pale cars are the other two
      sizes: each fills the cone exactly. Which one would you guess if you had only the picture?
    </figcaption>
  </figure>
</template>
