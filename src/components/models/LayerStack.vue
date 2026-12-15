<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { drawSample, H, W } from '../../image';

// A typical image classifier. "sees" is roughly how many pixels across one position is summarizing.
const STAGES = [
  { name: 'Image', size: '224 × 224 × 3', side: 224, channels: 3, sees: 1,
    note: 'Red, green and blue numbers for every pixel.' },
  { name: 'Early layers', size: '112 × 112 × 64', side: 112, channels: 64, sees: 5,
    note: 'Small kernels respond to edges, corners and color changes.' },
  { name: 'Middle layers', size: '56 × 56 × 128', side: 56, channels: 128, sees: 30,
    note: 'Combinations of edges respond to textures and simple parts.' },
  { name: 'Late layers', size: '7 × 7 × 512', side: 7, channels: 512, sees: 200,
    note: 'Many parts together respond to whole objects.' },
  { name: 'Output', size: '1000 scores', side: 1, channels: 1000, sees: 224,
    note: 'One score per category. The highest is the model\'s guess.' },
];
const pick = ref(1);
const picture = ref('');

const CY = 100, GAP = 34;
// Height and width shrink with the square root of the size, depth grows with the log of the channel count,
// so every stage stays readable. The labels give the real sizes.
const boxes = computed(() => {
  let x = 16;
  return STAGES.map((s, i) => {
    const output = i === STAGES.length - 1;
    const side = output ? 150 : 10 + 140 * Math.sqrt(s.side / 224);
    const depth = output ? 0 : 3 + 34 * (Math.log2(s.channels) - 1) / (Math.log2(512) - 1);
    const w = output ? 14 : side;
    const box = { x, top: CY - side / 2, side, w, d: depth * 0.7, output };
    x += w + box.d + GAP;
    return box;
  });
});
const width = computed(() => {
  const last = boxes.value[boxes.value.length - 1];
  return last.x + last.w + 16;
});
const stage = computed(() => STAGES[pick.value]);
const seesText = computed(() => {
  const s = stage.value.sees;
  if (s === 1) return 'One position is one pixel.';
  if (s >= 224) return 'Each score depends on the whole picture.';
  return `One position summarizes about ${s} × ${s} pixels${s > 150 ? ', most of the picture' : ''}.`;
});
// The thumbnail is 160 x 120 and the network's 224 pixels map onto its height.
// The box is centered on the red circle and kept inside the picture.
const seen = computed(() => {
  if (stage.value.sees >= 224) return { x: 1, y: 1, w: 158, h: 118 };
  const s = Math.max(3, (stage.value.sees / 224) * 120);
  const fit = (c: number, max: number) => Math.max(1, Math.min(max - s - 1, c - s / 2));
  return { x: fit(40, 160), y: fit(45, 120), w: s, h: s };
});

function onKey(e: KeyboardEvent, i: number) {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick.value = i; }
}

onMounted(() => {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  drawSample(c.getContext('2d')!);
  picture.value = c.toDataURL();
});
</script>

<template>
  <figure class="fig">
    <svg :viewBox="`0 0 ${width} 222`" class="well block h-auto w-full overflow-visible px-8 py-3" role="group" aria-label="Stages of an image classifier">
      <defs>
        <clipPath id="stack-picture"><rect :x="boxes[0].x" :y="boxes[0].top" :width="boxes[0].side" :height="boxes[0].side" /></clipPath>
      </defs>
      <g v-for="(b, i) in boxes" :key="i" class="group cursor-pointer outline-none" tabindex="0" role="button"
        :aria-pressed="pick === i" :aria-label="`${STAGES[i].name}, ${STAGES[i].size}`"
        @click="pick = i" @keydown="onKey($event, i)">
        <template v-if="!b.output">
          <polygon :points="`${b.x},${b.top} ${b.x + b.w},${b.top} ${b.x + b.w + b.d},${b.top - b.d} ${b.x + b.d},${b.top - b.d}`"
            :class="pick === i ? 'fill-[#bfe5de]' : 'fill-[#dfe4eb]'" />
          <polygon :points="`${b.x + b.w},${b.top} ${b.x + b.w + b.d},${b.top - b.d} ${b.x + b.w + b.d},${b.top + b.side - b.d} ${b.x + b.w},${b.top + b.side}`"
            :class="pick === i ? 'fill-[#8fcfc4]' : 'fill-[#c9d1dc]'" />
          <rect :x="b.x" :y="b.top" :width="b.w" :height="b.side"
            :class="i === 0 ? 'fill-[#f2f2f2]' : pick === i ? 'fill-accent-soft' : 'fill-[#eef1f5]'" />
          <image v-if="i === 0 && picture" :href="picture" :x="b.x" :y="b.top" :width="b.side" :height="b.side"
            preserveAspectRatio="xMidYMid meet" clip-path="url(#stack-picture)" />
          <g v-if="STAGES[i].side === 7" class="stroke-ink/25 [stroke-width:0.8]">
            <line v-for="n in 6" :key="`v${n}`" :x1="b.x + (b.w / 7) * n" :y1="b.top" :x2="b.x + (b.w / 7) * n" :y2="b.top + b.side" />
            <line v-for="n in 6" :key="`h${n}`" :x1="b.x" :y1="b.top + (b.side / 7) * n" :x2="b.x + b.w" :y2="b.top + (b.side / 7) * n" />
          </g>
          <rect :x="b.x" :y="b.top" :width="b.w" :height="b.side" class="fill-none"
            :class="pick === i ? 'stroke-accent [stroke-width:2.5]' : 'stroke-[#c9d1dc] group-focus-visible:stroke-accent group-focus-visible:[stroke-width:2.5]'" />
        </template>
        <template v-else>
          <rect v-for="n in 20" :key="n" :x="b.x" :y="b.top + (n - 1) * 7.5" :width="b.w" height="6.5"
            :class="n === 7 ? 'fill-accent' : pick === i ? 'fill-[#8fcfc4]' : 'fill-[#d3dae3]'" />
        </template>
        <text :x="b.x + b.w / 2" y="198" class="text-[12px] font-semibold [text-anchor:middle]"
          :class="pick === i ? 'fill-accent' : 'fill-ink'">{{ STAGES[i].name }}</text>
        <text :x="b.x + b.w / 2" y="215" class="fill-ink-soft font-mono text-[10px] [text-anchor:middle]">{{ STAGES[i].size }}</text>
      </g>
    </svg>

    <div class="grid items-start gap-5 sm:grid-cols-[180px_1fr]" aria-live="polite">
      <svg viewBox="0 0 160 120" class="block w-44 rounded-lg ring-1 ring-line" role="img" :aria-label="seesText">
        <image v-if="picture" :href="picture" x="0" y="0" width="160" height="120" />
        <rect :x="seen.x" :y="seen.y" :width="seen.w" :height="seen.h" class="fill-accent/25 stroke-accent [stroke-width:2]" />
      </svg>
      <div>
        <p class="text-2xl leading-tight font-bold tracking-[-0.02em] [font-stretch:110%]">{{ stage.name }}</p>
        <p class="mt-1 inline-block rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-xs">{{ stage.size }}</p>
        <p class="mt-3">{{ stage.note }}</p>
        <p class="mt-1">{{ seesText }}</p>
      </div>
    </div>
    <figcaption class="try">
      <strong>Try this.</strong> Select each stage from left to right. The picture gets smaller while the number
      of questions asked about each position grows.
    </figcaption>
  </figure>
</template>
