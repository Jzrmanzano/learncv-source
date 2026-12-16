<script setup lang="ts">
// The room from scene.ts, drawn as SVG shapes. With `mask`, it draws only the
// listed objects, each flat in one color, the way a segmentation model's
// answer looks laid over the picture.
import { THINGS, type Thing } from './scene';

const props = defineProps<{ mask?: Partial<Record<Thing, string>> }>();

const show = (t: Thing) => !props.mask || t in props.mask;
const paint = (t: Thing) => (props.mask ? { '--c': props.mask[t] } : undefined);
</script>

<template>
  <g :class="{ mask }">
    <g v-if="!mask">
      <rect width="480" height="252" fill="#e9e5df" />
      <rect y="252" width="480" height="68" fill="#cbb9a3" />
      <rect y="248" width="480" height="5" fill="#d9d2c7" />
      <!-- window light on the wall -->
      <path d="M20 0 L120 0 L60 252 L-40 252 Z" fill="#ffffff" opacity="0.45" />
      <!-- picture frame, the detector's false alarm -->
      <rect x="304" y="44" width="84" height="58" fill="#3a3d44" />
      <rect x="310" y="50" width="72" height="46" fill="#a9c4dd" />
      <path d="M310 96 L332 70 L346 84 L360 64 L382 96 Z" fill="#6f8fb0" />
      <circle cx="368" cy="60" r="5" fill="#f7d774" />
    </g>
    <template v-for="[thing, shapes] in THINGS" :key="thing">
      <g v-if="show(thing)" :style="paint(thing)">
        <component :is="s.el" v-for="(s, i) in shapes" :key="i" v-bind="s.a" />
      </g>
    </template>
  </g>
</template>

<style scoped>
/* CSS beats SVG's fill and stroke attributes, so one rule recolors every shape */
.mask * {
  fill: var(--c);
  stroke: var(--c);
  opacity: 1;
}
</style>
