<script setup lang="ts">
// What one training label looks like in Ultralytics' YOLO format, for each of
// the four tasks, on the readings' drawn room. Every position is a fraction of
// the picture's width or height, so one label fits the picture at any size.
// The formats are from Ultralytics' dataset pages; see the reading's links.
import { computed, ref, useTemplateRef } from 'vue';
import { COCO_LABELS } from '../lab/coco';
import RoomScene from './RoomScene.vue';
import { LIMBS, POSE, SCENE_LABEL } from './scene';
import { boxOf, CATEGORIES, CATEGORY_COLOR, sceneLabels, SH, SW } from './segment';
import { svgPoint, textWidth, type Box } from './shared';

type Task = 'classify' | 'detect' | 'segment' | 'pose';
const TASKS: [Task, string][] = [['classify', 'Classify'], ['detect', 'Detect'], ['segment', 'Segment'], ['pose', 'Pose']];
const OBJECTS = [1, 2, 3, 4]; // person, chair, dining table, bottle
/** Rows the outline is traced on, as a person with a labeling tool might click around an edge */
const ROWS = 10;

const labels = sceneLabels();
const svg = useTemplateRef('svg');
const task = ref<Task>('detect');
const picked = ref(1);
/** How far the box has been dragged, in picture pixels */
const shift = ref<[number, number]>([0, 0]);
let grab: [number, number] | null = null;

const k = computed(() => (task.value === 'pose' ? 1 : picked.value)); // pose labels are for people only
const name = computed(() => CATEGORIES[k.value]);
const color = computed(() => CATEGORY_COLOR[k.value]);
/** The class number: the object's place in COCO's list of 80, counted from 0 */
const cls = computed(() => (COCO_LABELS as readonly string[]).indexOf(name.value));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const box = computed<Box>(() => {
  const b = boxOf(labels, k.value)!, [dx, dy] = task.value === 'detect' ? shift.value : [0, 0];
  return { x: clamp(b.x + dx, 0, SW - b.w), y: clamp(b.y + dy, 0, SH - b.h), w: b.w, h: b.h };
});

/** A coarse outline of the object: its left and right edges on ROWS + 1 rows, down one side and up the other */
const outline = computed(() => {
  const b = boxOf(labels, k.value)!, left: [number, number][] = [], right: [number, number][] = [];
  for (let r = 0; r <= ROWS; r++) {
    const y = Math.round(b.y + (r * (b.h - 1)) / ROWS);
    let x0 = -1, x1 = -1;
    for (let x = b.x; x < b.x + b.w; x++)
      if (labels[y * SW + x] === k.value) {
        if (x0 < 0) x0 = x;
        x1 = x + 1;
      }
    if (x0 >= 0) [left[left.length], right[right.length]] = [[x0, y], [x1, y]];
  }
  return [...left, ...right.reverse()];
});

const f = (n: number) => n.toFixed(3);
const nx = (x: number) => f(x / SW), ny = (y: number) => f(y / SH);
const boxRow = computed(() => {
  const b = box.value;
  return `${nx(b.x + b.w / 2)} ${ny(b.y + b.h / 2)} ${nx(b.w)} ${ny(b.h)}`;
});

/** The label's one line, shortened in the middle when it is long */
const line = computed(() => {
  const c = cls.value;
  if (task.value === 'classify') return `train/${name.value}/room.jpg`;
  if (task.value === 'detect') return `${c} ${boxRow.value}`;
  const pts = task.value === 'segment' ? outline.value : POSE.map(([, x, y]): [number, number] => [x, y]);
  const nums = pts.map(([x, y]) => `${nx(x)} ${ny(y)}`);
  return `${c}${task.value === 'pose' ? ` ${boxRow.value}` : ''} ${nums.slice(0, 3).join(' ')} … ${nums.at(-1)}`;
});

/** What the numbers are, worked through */
const worked = computed(() => {
  const b = box.value, c = cls.value;
  if (task.value === 'classify') return `The folder is the label.\nOne answer for the whole photo.`;
  const head = `class ${c} = ${name.value}, ${c === 0 ? 'the first' : `number ${c} from 0`} of COCO's 80`;
  const boxLines = [
    `x center (${b.x} + ${b.w}/2) ÷ ${SW} = ${nx(b.x + b.w / 2)}`,
    `y center (${b.y} + ${b.h}/2) ÷ ${SH} = ${ny(b.y + b.h / 2)}`,
    `width    ${b.w} ÷ ${SW} = ${nx(b.w)}`,
    `height   ${b.h} ÷ ${SH} = ${ny(b.h)}`,
  ];
  if (task.value === 'detect') return [head, ...boxLines].join('\n');
  if (task.value === 'segment') {
    const [x, y] = outline.value[0];
    return [head, `then ${outline.value.length} points around the edge,`, `each x ÷ ${SW} and y ÷ ${SH}:`, `first (${x}, ${y}) -> ${nx(x)} ${ny(y)}`,
      `${outline.value.length * 2 + 1} numbers in all`].join('\n');
  }
  const [, x, y] = POSE[0];
  return [head, 'then the box, as for Detect,', 'then 17 points in a fixed order:', `nose (${x}, ${y}) -> ${nx(x)} ${ny(y)}`, `${1 + 4 + 17 * 2} numbers in all`].join('\n');
});

function down(e: PointerEvent) {
  if (task.value !== 'detect') return;
  const [x, y] = svgPoint(svg.value!, e), b = box.value;
  if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) return;
  grab = [x - shift.value[0], y - shift.value[1]];
  svg.value!.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  if (!grab) return;
  const [x, y] = svgPoint(svg.value!, e), b = boxOf(labels, k.value)!;
  // Kept so the box stays inside the picture
  shift.value = [clamp(Math.round(x - grab[0]), -b.x, SW - b.w - b.x), clamp(Math.round(y - grab[1]), -b.y, SH - b.h - b.y)];
}
const up = () => (grab = null);

function choose(t: Task, o = picked.value) {
  [task.value, picked.value, shift.value] = [t, o, [0, 0]];
}
</script>

<template>
  <figure class="fig">
    <div class="flex flex-wrap gap-2" role="group" aria-label="Task">
      <button v-for="[t, label] in TASKS" :key="t" type="button" class="btn" :aria-pressed="task === t" @click="choose(t)">{{ label }}</button>
    </div>
    <div v-if="task !== 'pose'" class="flex flex-wrap gap-2" role="group" aria-label="Object">
      <button v-for="o in OBJECTS" :key="o" type="button" class="btn px-3 py-1 text-sm" :aria-pressed="picked === o" @click="choose(task, o)">
        <i class="size-3 rounded-sm" :style="{ background: CATEGORY_COLOR[o] }" aria-hidden="true"></i>{{ CATEGORIES[o] }}
      </button>
    </div>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)]">
      <svg ref="svg" :viewBox="`0 0 ${SW} ${SH}`" class="block h-auto w-full touch-none rounded-xl ring-1 ring-line"
        :class="task === 'detect' ? 'cursor-move' : ''" role="img"
        :aria-label="`${SCENE_LABEL} The ${name}'s ${task === 'classify' ? 'folder name labels the whole photo' : task === 'detect' ? 'box is drawn' : task === 'segment' ? 'outline is drawn' : 'box and 17 points are drawn'}.`"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
        <RoomScene />
        <rect v-if="task === 'classify'" x="3" y="3" :width="SW - 6" :height="SH - 6" fill="none" :stroke="color" stroke-width="6" />
        <template v-if="task === 'detect' || task === 'pose'">
          <rect :x="box.x" :y="box.y" :width="box.w" :height="box.h" fill="none" stroke="#ffffff" stroke-width="4" />
          <rect :x="box.x" :y="box.y" :width="box.w" :height="box.h" :fill="task === 'detect' ? color : 'none'" fill-opacity="0.12" :stroke="color" stroke-width="2" />
        </template>
        <template v-if="task === 'segment'">
          <polygon :points="outline.map(p => p.join(',')).join(' ')" :fill="color" fill-opacity="0.3" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round" />
          <polygon :points="outline.map(p => p.join(',')).join(' ')" fill="none" :stroke="color" stroke-width="1.75" stroke-linejoin="round" />
          <circle v-for="([x, y], i) in outline" :key="i" :cx="x" :cy="y" r="2.5" fill="#ffffff" :stroke="color" stroke-width="1.5" />
        </template>
        <template v-if="task === 'pose'">
          <line v-for="([a, b], i) in LIMBS" :key="i" :x1="POSE[a][1]" :y1="POSE[a][2]" :x2="POSE[b][1]" :y2="POSE[b][2]" stroke="#ffffff" stroke-width="2.5" />
          <circle v-for="([n, x, y], i) in POSE" :key="n" :cx="x" :cy="y" :r="i === 0 ? 4 : 3" :fill="i === 0 ? color : '#ffffff'" :stroke="color" stroke-width="1.5" />
        </template>
        <g class="tag">
          <rect :x="task === 'classify' ? 6 : box.x - 1" :y="task === 'classify' ? 6 : box.y - 16" :width="textWidth(task === 'classify' ? `${name}/` : String(cls))" height="16" :fill="color" />
          <text :x="(task === 'classify' ? 6 : box.x - 1) + 4" :y="task === 'classify' ? 18 : box.y - 4" fill="#ffffff">{{ task === 'classify' ? `${name}/` : cls }}</text>
        </g>
      </svg>

      <div class="grid gap-3">
        <p class="text-sm font-semibold text-ink-soft">The label, one line in a text file</p>
        <pre class="well overflow-x-auto p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre">{{ line }}</pre>
        <pre class="well p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap" aria-live="polite">{{ worked }}</pre>
      </div>
    </div>

    <figcaption class="try">
      <strong>Try this.</strong> Pick Detect and drag the box: only the two center numbers change. Then pick Segment and the
      bottle, then the chair: an outline traced edge to edge on rows cannot leave the gaps between the chair's legs. Last, pick
      Classify: the whole photo gets one folder, so the other three things in it go unnamed.
    </figcaption>
  </figure>
</template>
