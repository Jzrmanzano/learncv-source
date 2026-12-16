<script setup lang="ts">
// A hand shape from nearest.ts drawn as its bones, optionally over a second
// shape in gray, both scaled together so they can be compared point for point.
import { computed } from 'vue';
import { BONES } from '../models/hand';
import { FINGER_COLOR } from '../models/shared';
import { POINTS } from './nearest';
import { PALM_COLOR } from './skeleton';

const props = defineProps<{
  shape: ArrayLike<number>;
  /** Drawn first, in gray, such as the hand in front of the camera */
  under?: ArrayLike<number> | null;
  label: string;
}>();

const viewBox = computed(() => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of props.under ? [props.shape, props.under] : [props.shape]) {
    for (let i = 0; i < POINTS; i++) {
      x0 = Math.min(x0, s[2 * i]);
      x1 = Math.max(x1, s[2 * i]);
      y0 = Math.min(y0, s[2 * i + 1]);
      y1 = Math.max(y1, s[2 * i + 1]);
    }
  }
  const side = Math.max(x1 - x0, y1 - y0) * 1.2 || 1;
  return `${(x0 + x1 - side) / 2} ${(y0 + y1 - side) / 2} ${side} ${side}`;
});

const bones = (s: ArrayLike<number>) => BONES.map(([a, b, f]) => ({
  key: `${a}-${b}`, x1: s[2 * a], y1: s[2 * a + 1], x2: s[2 * b], y2: s[2 * b + 1],
  color: f < 0 ? PALM_COLOR : FINGER_COLOR[f],
}));
</script>

<template>
  <svg :viewBox="viewBox" role="img" :aria-label="label" class="block size-full" stroke-linecap="round">
    <g v-if="under" stroke="#c3c9d2">
      <line v-for="b in bones(under)" :key="b.key" :x1="b.x1" :y1="b.y1" :x2="b.x2" :y2="b.y2" stroke-width="6" vector-effect="non-scaling-stroke" />
    </g>
    <line v-for="b in bones(shape)" :key="b.key" :x1="b.x1" :y1="b.y1" :x2="b.x2" :y2="b.y2" :stroke="b.color" stroke-width="2.5" vector-effect="non-scaling-stroke" />
  </svg>
</template>
