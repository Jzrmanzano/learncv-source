<script setup lang="ts">
// The room from scene.ts, drawn as SVG shapes. With `mask`, it draws only the
// listed objects, each flat in one color, the way a segmentation model's
// answer looks laid over the picture.
type Thing = 'person' | 'chair' | 'cup' | 'bottle' | 'table';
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
    <g v-if="show('table')" :style="paint('table')">
      <rect x="188" y="206" width="8" height="96" fill="#7b5a43" />
      <rect x="316" y="206" width="8" height="96" fill="#7b5a43" />
      <rect x="180" y="198" width="152" height="10" rx="2" fill="#94704f" />
    </g>
    <g v-if="show('cup')" :style="paint('cup')">
      <path d="M246 180 q11 1 0 13" fill="none" stroke="#9aa3ad" stroke-width="3" />
      <rect x="220" y="174" width="26" height="24" rx="3" fill="#ffffff" stroke="#9aa3ad" stroke-width="1.5" />
    </g>
    <g v-if="show('bottle')" :style="paint('bottle')">
      <rect x="274" y="128" width="12" height="6" rx="1" fill="#1d4f42" />
      <rect x="275" y="133" width="10" height="20" fill="#2f8a70" />
      <rect x="270" y="150" width="20" height="48" rx="5" fill="#2f8a70" />
      <rect x="273" y="160" width="4" height="30" rx="2" fill="#ffffff" opacity="0.25" />
    </g>
    <g v-if="show('chair')" :style="paint('chair')">
      <rect x="412" y="148" width="9" height="154" rx="2" fill="#7b5a43" />
      <rect x="358" y="232" width="63" height="10" rx="2" fill="#94704f" />
      <rect x="361" y="242" width="8" height="60" fill="#7b5a43" />
      <rect x="404" y="160" width="10" height="56" rx="2" fill="#94704f" />
    </g>
    <g v-if="show('person')" :style="paint('person')">
      <path d="M91 207 L149 207 L146 298 L125 298 L120 238 L115 298 L94 298 Z" fill="#2a3145" />
      <ellipse cx="104" cy="300" rx="12" ry="5" fill="#151a26" />
      <ellipse cx="136" cy="300" rx="12" ry="5" fill="#151a26" />
      <path d="M93 128 L84 198 M147 128 L157 196" stroke="#3f8f9c" stroke-width="14" stroke-linecap="round" />
      <circle cx="84" cy="202" r="7" fill="#c99a7c" />
      <circle cx="157" cy="200" r="7" fill="#c99a7c" />
      <path d="M92 126 Q120 116 148 126 L152 210 L88 210 Z" fill="#4aa3b0" />
      <rect x="113" y="106" width="14" height="14" fill="#c99a7c" />
      <circle cx="120" cy="90" r="22" fill="#c99a7c" />
      <path d="M98 88 Q100 64 122 66 Q144 68 142 88 Q132 76 112 80 Z" fill="#2a211f" />
    </g>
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
