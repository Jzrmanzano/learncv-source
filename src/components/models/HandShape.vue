<script setup lang="ts">
import { computed } from 'vue';
import { BONES, PALM, type P } from './hand';

// The hand as a camera would see it, drawn from the landmark positions.
// Widths are in hand units; scale converts them when the hand is drawn smaller.
const props = withDefaults(defineProps<{ pts: P[]; scale?: number; arm?: P | null }>(), { scale: 1, arm: null });
const WIDTH = [26, 22, 22, 20, 17];
const palm = computed(() => PALM.map(i => props.pts[i].join(',')).join(' '));
// Fingers drawn index to pinky, then the thumb on top, so a folded thumb crosses the palm
const fingers = computed(() => [1, 2, 3, 4, 0].map(f => ({
  f, bones: BONES.filter(b => b[2] === f).map(([a, b]) => [props.pts[a], props.pts[b]] as [P, P]),
})));
</script>

<template>
  <g class="hand-shape" aria-hidden="true">
    <line v-if="arm" class="edge" :x1="pts[0][0]" :y1="pts[0][1]" :x2="arm[0]" :y2="arm[1]" :stroke-width="64 * scale + 3" />
    <line v-if="arm" class="skin" :x1="pts[0][0]" :y1="pts[0][1]" :x2="arm[0]" :y2="arm[1]" :stroke-width="64 * scale" />
    <polygon class="edge" :points="palm" :stroke-width="22 * scale + 3" />
    <polygon class="skin" :points="palm" :stroke-width="22 * scale" />
    <g v-for="{ f, bones } in fingers" :key="f">
      <line v-for="([a, b], n) in bones" :key="`e${n}`" class="edge" :x1="a[0]" :y1="a[1]" :x2="b[0]" :y2="b[1]" :stroke-width="WIDTH[f] * scale + 3" />
      <line v-for="([a, b], n) in bones" :key="`s${n}`" class="skin" :x1="a[0]" :y1="a[1]" :x2="b[0]" :y2="b[1]" :stroke-width="WIDTH[f] * scale" />
    </g>
  </g>
</template>
