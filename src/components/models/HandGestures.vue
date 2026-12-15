<script setup lang="ts">
import { computed, onUnmounted, ref, useTemplateRef } from 'vue';
import HandShape from './HandShape.vue';
import {
  BONES, curlToward, handPoints, lerpState, NAMES, POSES, reachThumb, readHand, TIPS, type HandState, type P,
} from './hand';
import { ACCENT, FINGER_COLOR, INK, reducedMotion, svgPoint, textWidth, two } from './shared';

const copy = (s: HandState): HandState => ({ curl: [...s.curl], thumb: [...s.thumb] });
const state = ref(copy(POSES['Open palm']));
const pose = ref<string | null>('Open palm');
const picked = ref(8);
const dragging = ref<number | null>(null);
const svg = useTemplateRef('svg');
let anim = 0;

const hand = computed(() => handPoints(state.value));
const read = computed(() => readHand(hand.value.pts));
// Points closer to the camera are drawn last and a little larger, as depth would show
const order = computed(() => hand.value.z.map((z, i) => [z, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i));
const radius = (i: number) => (picked.value === i ? 7.5 : TIPS.includes(i) ? 6.5 : 5) * (1 + hand.value.z[i] / 160);

const pickedTag = computed(() => {
  const [x, y] = hand.value.pts[picked.value];
  const text = `${picked.value} ${NAMES[picked.value]}`;
  const w = textWidth(text);
  const left = x + 12 + w > 296 ? x - 12 - w : x + 12;
  return { text, x: left, y: Math.max(2, y - 22), w };
});

function setPose(name: string) {
  pose.value = name;
  cancelAnimationFrame(anim);
  const from = copy(state.value), to = POSES[name];
  if (reducedMotion()) { state.value = copy(to); return; }
  const t0 = performance.now();
  const tick = (now: number) => {
    const k = Math.min(1, (now - t0) / 380);
    state.value = lerpState(from, to, k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
    if (k < 1) anim = requestAnimationFrame(tick);
  };
  anim = requestAnimationFrame(tick);
}

function bend(i: number, p: P) {
  const s = state.value;
  pose.value = null;
  if (i === 4) { state.value = { ...s, thumb: reachThumb(p) }; return; }
  const f = TIPS.indexOf(i) - 1;
  const curl = [...s.curl] as HandState['curl'];
  curl[f] = curlToward(f, p, s);
  state.value = { ...s, curl };
}

function grab(e: PointerEvent, i: number) {
  picked.value = i;
  if (!TIPS.includes(i)) return;
  cancelAnimationFrame(anim);
  dragging.value = i;
  svg.value!.setPointerCapture(e.pointerId);
}

function move(e: PointerEvent) {
  if (dragging.value !== null) bend(dragging.value, svgPoint(svg.value!, e));
}

function onKey(e: KeyboardEvent, i: number) {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picked.value = i; return; }
  const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (!dir || !TIPS.includes(i)) return;
  e.preventDefault();
  cancelAnimationFrame(anim);
  picked.value = i;
  pose.value = null;
  const s = state.value;
  if (i === 4) { state.value = { ...s, thumb: reachThumb([s.thumb[0] + dir[0] * 6, s.thumb[1] + dir[1] * 6]) }; return; }
  const f = TIPS.indexOf(i) - 1;
  const curl = [...s.curl] as HandState['curl'];
  curl[f] = Math.max(0, Math.min(1, curl[f] + dir[1] * 0.1)); // down bends the finger, up straightens it
  state.value = { ...s, curl };
}

const label = (i: number) => `Point ${i}, ${NAMES[i]}${i === 4 ? '. Arrow keys move the thumb tip.' : TIPS.includes(i) ? '. Arrow keys bend or straighten the finger.' : ''}`;

onUnmounted(() => cancelAnimationFrame(anim));
</script>

<template>
  <figure class="fig">
    <div class="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-10">
      <svg ref="svg" viewBox="0 0 300 340" class="mx-auto block h-auto w-full max-w-sm touch-none well"
        role="group" aria-label="Hand with 21 landmark points"
        @pointermove="move" @pointerup="dragging = null" @pointercancel="dragging = null">
        <HandShape :pts="hand.pts" />
        <line v-for="[a, b, f] in BONES" :key="`${a}-${b}`" stroke-width="3.5" stroke-linecap="round"
          :stroke="f < 0 ? '#8a94a3' : FINGER_COLOR[f]"
          :x1="hand.pts[a][0]" :y1="hand.pts[a][1]" :x2="hand.pts[b][0]" :y2="hand.pts[b][1]" />
        <circle v-for="i in order" :key="i" :cx="hand.pts[i][0]" :cy="hand.pts[i][1]" :r="radius(i)" tabindex="0" role="button"
          :fill="picked === i ? ACCENT : '#ffffff'" :stroke="picked === i ? '#ffffff' : INK" :stroke-width="picked === i ? 2.5 : 1.75"
          :class="TIPS.includes(i) ? (dragging === i ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-pointer'"
          :aria-label="label(i)" :aria-pressed="picked === i"
          @pointerdown.prevent="grab($event, i)" @keydown="onKey($event, i)" />
        <g class="tag" aria-hidden="true">
          <rect :x="pickedTag.x" :y="pickedTag.y" :width="pickedTag.w" height="16" :fill="INK" />
          <text :x="pickedTag.x + 4" :y="pickedTag.y + 12" fill="#ffffff">{{ pickedTag.text }}</text>
        </g>
      </svg>

      <div class="grid gap-5">
        <div class="flex flex-wrap gap-2" role="group" aria-label="Hand poses">
          <button v-for="(_, name) in POSES" :key="name" type="button" class="btn" :aria-pressed="pose === name"
            @click="setPose(name)">{{ name }}</button>
        </div>
        <p aria-live="polite">
          <strong class="block text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%] sm:text-5xl">{{ read.gesture }}</strong>
          <span v-if="!read.pinch && !read.gesture.endsWith(' up')" class="mt-1 block text-ink-soft">
            {{ read.count }} {{ read.count === 1 ? 'finger' : 'fingers' }} up
          </span>
        </p>
        <table class="well w-full border-collapse overflow-hidden text-sm">
          <caption class="mb-2 text-left font-semibold">Is the tip farther away than the middle joint?</caption>
          <thead class="text-ink-soft">
            <tr class="border-b border-line bg-surface">
              <th scope="col" class="py-2 pl-3 text-left font-medium">Finger</th>
              <th scope="col" class="py-2 text-right font-medium">Tip</th>
              <th scope="col" class="py-2 text-right font-medium">Joint</th>
              <th scope="col" class="py-1.5"><span class="sr-only">Result</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(f, n) in read.fingers" :key="f.name" class="border-b border-line last:border-0">
              <th scope="row" class="py-2 pl-3 text-left font-semibold">
                <span class="flex items-center gap-2"><i class="size-3 rounded-full" :style="{ background: FINGER_COLOR[n] }"></i>{{ f.name }}</span>
              </th>
              <td class="py-2 text-right font-mono" :class="f.up ? 'text-ink' : 'text-ink-soft'">{{ two(f.tipD) }}</td>
              <td class="py-2 text-right font-mono text-ink-soft">{{ two(f.jointD) }}</td>
              <td class="py-2 pr-3 pl-3 text-right">
                <span class="inline-block w-14 rounded-md px-1.5 py-0.5 text-center text-xs font-semibold"
                  :class="f.up ? 'bg-good text-white' : 'bg-surface-2 text-ink-soft'">{{ f.up ? 'up' : 'down' }}</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p class="text-sm text-ink-soft">
          Distances are in palm lengths from the wrist. The thumb bends sideways, so it is measured from the pinky knuckle,
          using its end joint.
        </p>
        <p class="rounded-xl border p-3 text-sm transition-colors" :class="read.pinch ? 'border-accent bg-accent text-white' : 'border-line bg-white'">
          Thumb tip to index tip: <b class="tabular-nums">{{ two(read.pinchRatio) }}</b> palm lengths. Below 0.25 counts as a pinch.
        </p>
      </div>
    </div>
    <figcaption class="try">
      <strong>Try this.</strong> Drag the index fingertip down toward the palm and watch for the moment its row flips
      to down. Then drag the thumb tip onto the index tip to make a pinch.
    </figcaption>
  </figure>
</template>
