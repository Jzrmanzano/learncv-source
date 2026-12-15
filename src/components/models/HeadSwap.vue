<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import RoomScene from './RoomScene.vue';
import { FINAL_BOXES, LIMBS, POSE, SCENE_LABEL } from './scene';
import { CLASS_COLOR, INK, reducedMotion, tagInk, textWidth, two } from './shared';

type HeadId = 'classify' | 'detect' | 'segment' | 'points';
interface Head {
  id: HeadId;
  name: string;
  model: string;
  /** Each step of the forward pass: what happens, the output shape, what to notice */
  rows: [string, string, string][];
  answer: string;
}

// Every head here sits on the same ResNet-50 backbone, so the shapes are the
// real ones for that network at each input size.
const BACKBONE = 1;
const HEADS: Head[] = [
  {
    id: 'classify', name: 'Classify', model: 'ResNet-50, trained on ImageNet', answer: 'One label for the whole picture',
    rows: [
      ['Picture, resized', '224 × 224 × 3', 'Every model starts from numbers: a height, a width and three colors.'],
      ['Backbone: ResNet-50', '7 × 7 × 2,048', 'The same 50 layers in every tab. The picture shrinks 32 times while the feature maps grow to 2,048.'],
      ['Average each map', '2,048', 'Each feature map becomes one number. Where things are no longer matters, only what is there.'],
      ['Fully connected layer', '1,000', 'Weights mix the 2,048 numbers into one score for each ImageNet category.'],
      ['Softmax', '1,000 scores', 'Turns the scores into probabilities that add up to 1. The biggest is the answer.'],
    ],
  },
  {
    id: 'detect', name: 'Detect', model: 'A YOLO-style detector on a ResNet-50 backbone, trained on COCO', answer: 'A box, a label and a score for each object',
    rows: [
      ['Picture, resized', '640 × 640 × 3', 'Detectors take bigger pictures, so small objects survive the shrinking.'],
      ['Backbone: ResNet-50', '80², 40², 20²', 'Same layers. The head reads maps from three depths, 80 × 80, 40 × 40 and 20 × 20: early ones are sharp, late ones see more of the picture.'],
      ['Prediction head', '8,400 × 84', 'Every grid cell, 80 × 80 + 40 × 40 + 20 × 20 = 8,400 of them, gives 4 box numbers and 80 category scores.'],
      ['Drop scores below 0.5', '6 boxes', 'Most cells see nothing in particular, and their scores are tiny.'],
      ['Non-max suppression', '4 boxes', 'Repeated boxes on the same object are removed, as in the Object detection article.'],
    ],
  },
  {
    id: 'segment', name: 'Segment', model: 'A U-Net-style segmenter on a ResNet-50 backbone, trained on PASCAL VOC', answer: 'A category for every pixel',
    rows: [
      ['Picture, resized', '512 × 512 × 3', 'Resized to the size the model was trained on.'],
      ['Backbone: ResNet-50', '16 × 16 × 2,048', 'Same layers. Shrinking found what is in the picture, but blurred where.'],
      ['Decoder', '512 × 512 × 21', 'Grows the maps back to full size, mixing in the sharper maps from early layers. 21 scores per pixel: 20 categories plus background.'],
      ['Best category per pixel', '512 × 512 labels', 'Every pixel takes the name with the highest score.'],
    ],
  },
  {
    id: 'points', name: 'Find points', model: 'A pose model on a ResNet-50 backbone (Simple Baselines), trained on COCO keypoints', answer: '17 body points for the person',
    rows: [
      ['Crop around the person', '256 × 192 × 3', 'A person detector runs first, like the palm detector in hand tracking. This model only sees the crop.'],
      ['Backbone: ResNet-50', '8 × 6 × 2,048', 'Same layers, smaller input.'],
      ['Three upsampling layers', '64 × 48 × 17', 'One heatmap per body point. The brightest spot in each map is where that point probably is.'],
      ['Brightest spot in each map', '17 points', 'Each point is an x and a y, mapped back from the crop onto the picture.'],
    ],
  },
];

// Hand-drawn answers that show the shape of each output, not real model output
const TOP5: [string, number][] = [['dining table', 0.41], ['desk', 0.17], ['folding chair', 0.12], ['water bottle', 0.08], ['coffee mug', 0.06]];
const MASK = { person: CLASS_COLOR.person, chair: CLASS_COLOR.chair, bottle: CLASS_COLOR.bottle, table: CLASS_COLOR['dining table'] };
const LEGEND: [string, string][] = [['person', MASK.person], ['chair', MASK.chair], ['bottle', MASK.bottle], ['dining table', MASK.table]];
const SIDE_COLOR: Record<number, string> = { 1: '#2f5bd3', [-1]: '#e0620f', 0: '#8a94a3' };

const head = ref<HeadId>('classify');
const current = computed(() => HEADS.find(h => h.id === head.value)!);
const stage = ref(HEADS[0].rows.length); // rows finished; the row at `stage` is running
const picked = ref<number | null>(null);
const done = computed(() => stage.value >= current.value.rows.length);
const noteRow = computed(() => picked.value ?? Math.min(stage.value, current.value.rows.length - 1));
let timer = 0;

function run() {
  clearTimeout(timer);
  picked.value = null;
  if (reducedMotion()) return void (stage.value = current.value.rows.length);
  stage.value = 0;
  const tick = () => {
    timer = window.setTimeout(() => {
      stage.value++;
      if (!done.value) tick();
    }, 650);
  };
  tick();
}

function choose(id: HeadId) {
  head.value = id;
  run();
}
onUnmounted(() => clearTimeout(timer));

const rowState = (i: number) => (done.value || i < stage.value ? 'done' : i === stage.value ? 'running' : 'waiting');
const tagFor = (label: string, score: number) => `${label} ${two(score)}`;
const TOP_TAG = tagFor(...TOP5[0]);
</script>

<template>
  <figure class="fig">
    <div class="flex flex-wrap gap-2" role="group" aria-label="Choose a head">
      <button v-for="h in HEADS" :key="h.id" type="button" class="btn" :aria-pressed="head === h.id" @click="choose(h.id)">{{ h.name }}</button>
    </div>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)]">
      <div class="grid gap-4">
        <div class="relative">
          <svg viewBox="0 0 480 320" class="block h-auto w-full rounded-xl ring-1 ring-line" role="img"
            :aria-label="`${SCENE_LABEL} ${done ? `Output: ${current.answer}.` : 'The model is running.'}`">
            <RoomScene />
            <g v-if="done && head === 'classify'">
              <rect x="3" y="3" width="474" height="314" fill="none" :stroke="INK" stroke-width="6" />
              <g class="tag">
                <rect x="0" y="0" :width="textWidth(TOP_TAG)" height="18" :fill="INK" />
                <text x="5" y="13" fill="#ffffff">{{ TOP_TAG }}</text>
              </g>
            </g>
            <g v-else-if="done && head === 'detect'">
              <g v-for="b in FINAL_BOXES" :key="b.id">
                <rect :x="b.x" :y="b.y" :width="b.w" :height="b.h" :stroke="CLASS_COLOR[b.label]" :fill="CLASS_COLOR[b.label]"
                  fill-opacity="0.14" stroke-width="3" />
                <g class="tag">
                  <rect :x="b.x - 1" :y="b.y - 16" :width="textWidth(tagFor(b.label, b.score))" height="16" :fill="CLASS_COLOR[b.label]" />
                  <text :x="b.x + 3" :y="b.y - 4" :fill="tagInk(b.label)">{{ tagFor(b.label, b.score) }}</text>
                </g>
              </g>
            </g>
            <RoomScene v-else-if="done && head === 'segment'" :mask="MASK" opacity="0.72" />
            <g v-else-if="done && head === 'points'" stroke-linecap="round">
              <line v-for="([a, b], i) in LIMBS" :key="`u${i}`" :x1="POSE[a][1]" :y1="POSE[a][2]" :x2="POSE[b][1]" :y2="POSE[b][2]"
                stroke="#ffffff" stroke-width="6" />
              <line v-for="([a, b, side], i) in LIMBS" :key="`l${i}`" :x1="POSE[a][1]" :y1="POSE[a][2]" :x2="POSE[b][1]" :y2="POSE[b][2]"
                :stroke="SIDE_COLOR[side]" stroke-width="3" />
              <circle v-for="[name, x, y] in POSE" :key="name" :cx="x" :cy="y" r="3.5" fill="#ffffff" :stroke="INK" stroke-width="1.5" />
            </g>
          </svg>
          <p v-if="!done" class="absolute top-2 left-2 flex items-center gap-2 rounded-lg bg-white/95 px-2.5 py-1.5 text-sm font-semibold shadow-xs ring-1 ring-line" aria-hidden="true">
            <i class="size-2 animate-pulse rounded-full bg-accent"></i>Running: {{ current.rows[stage][0] }}
          </p>
        </div>

        <div class="well min-h-32 p-4" aria-live="polite">
          <p class="text-sm font-semibold text-ink-soft">Output</p>
          <template v-if="done">
            <p class="mt-0.5 text-lg font-bold tracking-tight">{{ current.answer }}</p>
            <ol v-if="head === 'classify'" class="mt-3 grid gap-1.5" aria-label="Top 5 of 1,000 categories">
              <li v-for="[label, p] in TOP5" :key="label" class="grid grid-cols-[8rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
                <span class="truncate">{{ label }}</span>
                <span class="h-2 rounded-full bg-surface-2"><span class="block h-full rounded-full bg-ink" :style="{ width: `${p * 100}%` }"></span></span>
                <span class="text-right font-mono">{{ two(p) }}</span>
              </li>
            </ol>
            <ul v-else-if="head === 'detect'" class="mt-3 flex flex-wrap gap-2">
              <li v-for="b in FINAL_BOXES" :key="b.id" class="rounded-md px-2 py-0.5 text-sm font-semibold"
                :style="{ background: CLASS_COLOR[b.label], color: tagInk(b.label) }">{{ tagFor(b.label, b.score) }}</li>
            </ul>
            <ul v-else-if="head === 'segment'" class="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
              <li v-for="[label, color] in LEGEND" :key="label" class="flex items-center gap-2"><i class="size-3 rounded-sm" :style="{ background: color }"></i>{{ label }}</li>
              <li class="flex items-center gap-2"><i class="size-3 rounded-sm bg-surface-2 ring-1 ring-line"></i>background</li>
            </ul>
            <p class="mt-3 text-sm text-ink-soft">
              <template v-if="head === 'classify'">ImageNet has no "person" category, so this model cannot say there is a person.</template>
              <template v-else-if="head === 'detect'">COCO's 80 categories include person, chair, cup and bottle.</template>
              <template v-else-if="head === 'segment'">PASCAL VOC's 20 categories have no cup, so the cup counts as background.</template>
              <template v-else>Nose, eyes, ears, shoulders, elbows, wrists, hips, knees and ankles. The Lab's hand model finds 21 points the same way, except it outputs the numbers directly instead of heatmaps.</template>
            </p>
          </template>
          <p v-else class="mt-1 text-ink-soft">Waiting for the last step…</p>
        </div>
      </div>

      <div class="grid gap-3">
        <table class="well w-full border-collapse overflow-hidden text-sm">
          <caption class="mb-2 text-left">
            <span class="block text-sm text-ink-soft">Example model</span>
            <span class="font-semibold">{{ current.model }}</span>
          </caption>
          <thead class="text-ink-soft">
            <tr class="border-b border-line bg-surface">
              <th scope="col" class="py-2 pl-3 text-left font-medium">Step</th>
              <th scope="col" class="py-2 pr-3 text-right font-medium">Output shape</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in current.rows" :key="`${head}-${i}`" class="border-b border-line transition-colors last:border-0"
              :class="[rowState(i) === 'running' ? 'bg-accent-soft' : picked === i ? 'bg-surface' : '', rowState(i) === 'waiting' ? 'text-ink-soft/50' : '']">
              <th scope="row" class="py-2 pl-3 text-left font-semibold" :class="i === BACKBONE ? 'border-l-4 border-accent' : 'border-l-4 border-transparent'">
                <button type="button" class="text-left font-semibold disabled:cursor-default" :disabled="!done" :aria-pressed="picked === i" @click="picked = i">{{ r[0] }}</button>
                <span v-if="i === BACKBONE" class="block text-xs font-medium text-accent">Same in every head</span>
              </th>
              <td class="py-2 pr-3 text-right font-mono text-[0.8rem]">{{ rowState(i) === 'waiting' ? '…' : r[1] }}</td>
            </tr>
          </tbody>
        </table>
        <p class="min-h-16 text-[0.95rem]">
          <strong class="font-semibold">{{ current.rows[noteRow][0] }}.</strong> {{ current.rows[noteRow][2] }}
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" class="btn btn-primary px-4 py-2" :disabled="!done" @click="run">Run again</button>
          <span v-if="done" class="text-sm text-ink-soft">Select a step to read about it.</span>
        </div>
      </div>
    </div>

    <figcaption class="try">
      <strong>Try this.</strong> Switch between the four heads and watch the table. The backbone row is always there; only
      its output shape changes, because it follows the picture size. The answers are drawn by hand to show what each kind
      of output looks like, not produced by a real model.
    </figcaption>
  </figure>
</template>
