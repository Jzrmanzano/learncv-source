<script setup lang="ts">
import type { ObjectDetector, ObjectDetectorResult } from '@mediapipe/tasks-vision';
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { link } from '../router';
import { deviceText, DETECTOR_FLOOR, DETECTOR_MAX, loadObjectDetector, type Loaded } from '../vision';
import { firstMb, hitsOf, inputOf, useYolo, YOLO } from '../yolo';
import { boxAt, centerOf, type Found } from './lab/boxes';
import { COCO_LABELS } from './lab/coco';
import LabStage from './lab/LabStage.vue';
import ModelSwitch from './lab/ModelSwitch.vue';
import { drawTag, useStage } from './lab/stage';
import { CLASS_COLOR, LABEL_COLORS, tagInk, two } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();

type Status = 'kept' | 'below' | 'cut';
interface Shown extends Found { status: Status; rank: number }

const canvas = useTemplateRef('canvas');
const detector = shallowRef<Loaded<ObjectDetector> | null>(null);
const loadError = ref('');
const boxes = shallowRef<Found[]>([]);
const showAll = ref(true);
/** The box being followed, by label and center, so it can be found again in the next frame */
const followed = ref<{ label: string; x: number; y: number } | null>(null);
let mode: 'VIDEO' | 'IMAGE' = 'VIDEO';
let busy = false; // true while the model changes settings and can't be asked

const stage = useStage(canvas, () => props.stream, {
  async prepare(still) {
    const want = still ? 'IMAGE' : 'VIDEO';
    if (mode === want) return;
    mode = want;
    const d = detector.value?.model;
    if (!d) return;
    busy = true;
    try {
      await d.setOptions({ runningMode: mode });
    } finally {
      busy = false;
    }
  },
  detect(c, still) {
    if (onYolo.value) {
      const y = yolo.value?.model;
      if (!y) return;
      // Timed from preparing the picture to reading the answer, as MediaPipe's own call is
      return stage.timed(() => {
        const { input, fit } = inputOf(c, 'detect');
        return y.run(input).then(([out]) => {
          // Every row already stands for a different object: there are no duplicates to remove
          if (onYolo.value) take(hitsOf(out, fit, DETECTOR_FLOOR, c.width, c.height).slice(0, DETECTOR_MAX)
            .map(h => ({ label: COCO_LABELS[h.cls], score: h.score, x: h.x, y: h.y, w: h.w, h: h.h })));
        });
      });
    }
    const d = detector.value?.model;
    if (!d || busy || mode !== (still ? 'IMAGE' : 'VIDEO')) return;
    take(fromMediaPipe(stage.timed(() => (still ? d.detect(c) : d.detectForVideo(c, performance.now())))));
  },
  draw: drawBoxes,
  clear() {
    boxes.value = [];
    followed.value = null;
  },
});

const { engine, yolo, yoloError, onYolo } = useYolo('detect', () => {
  boxes.value = [];
  stage.ms.value = 0;
  stage.showPhoto();
});

/** LabStage's line about the model, for whichever one runs */
const status = computed(() => onYolo.value
  ? { device: deviceText(`${YOLO.detect.name} model`, yolo.value, yoloError.value, firstMb('detect')), ready: !!yolo.value, error: yoloError.value }
  : { device: deviceText('object model', detector.value, loadError.value), ready: !!detector.value, error: loadError.value });

const threshold = computed(() => props.params.score / 100);

/** Every box with what happened to it: kept, below the threshold, or cut by the box limit */
const judged = computed<Shown[]>(() => {
  let kept = 0;
  return boxes.value.map((b, rank) => {
    const status: Status = b.score < threshold.value ? 'below' : kept++ < props.params.max ? 'kept' : 'cut';
    return { ...b, status, rank };
  });
});
const kept = computed(() => judged.value.filter(b => b.status === 'kept'));
const visible = computed(() => (showAll.value ? judged.value : kept.value));

function nearest(label: string, x: number, y: number) {
  let best: Shown | null = null, bestD = Infinity;
  for (const b of visible.value) {
    if (b.label !== label) continue;
    const [cx, cy] = centerOf(b), d = Math.hypot(cx - x, cy - y);
    if (d < bestD) [best, bestD] = [b, d];
  }
  return best;
}

/** The box the readout explains: the one being followed, or else the top kept box */
const focus = computed(() => {
  const f = followed.value;
  return (f && nearest(f.label, f.x, f.y)) || kept.value[0] || null;
});

function follow(b: Found | null) {
  if (!b) return (followed.value = null);
  const [x, y] = centerOf(b);
  followed.value = { label: b.label, x, y };
}

const fromMediaPipe = (r: ObjectDetectorResult) => r.detections.map((d): Found => {
  const best = d.categories[0], box = d.boundingBox;
  return { label: best?.categoryName ?? '?', score: best?.score ?? 0, x: box?.originX ?? 0, y: box?.originY ?? 0, w: box?.width ?? 0, h: box?.height ?? 0 };
});

function take(found: Found[]) {
  boxes.value = found.sort((a, b) => b.score - a.score);
  // Move the followed point along with its box, so a moving object stays picked
  const f = followed.value, match = f && nearest(f.label, f.x, f.y);
  if (match) follow(match);
}

/** The Detection article's colors where it has one, otherwise a steady color per label */
const colorOf = (label: string) =>
  CLASS_COLOR[label] ?? LABEL_COLORS[Math.max(0, (COCO_LABELS as readonly string[]).indexOf(label)) % LABEL_COLORS.length];

function outline(ctx: CanvasRenderingContext2D, b: Found, width: number, color: string, dash: number[] = []) {
  ctx.setLineDash(dash);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  ctx.setLineDash([]);
}

function drawBoxes(ctx: CanvasRenderingContext2D) {
  const f = focus.value;
  // Weak boxes first, so the kept ones draw on top of them
  for (const b of visible.value.filter(b => b.status !== 'kept')) {
    ctx.globalAlpha = 0.8;
    outline(ctx, b, 1.5, colorOf(b.label), [6, 5]);
    ctx.globalAlpha = 1;
  }
  for (const b of kept.value) {
    outline(ctx, b, 4.5, 'rgb(255 255 255 / 0.8)'); // a white edge keeps the color readable on any background
    outline(ctx, b, 2.5, colorOf(b.label));
    if (b !== f) drawTag(ctx, `${b.label} ${Math.round(b.score * 100)}%`, b.x - 1.25, b.y - 21, colorOf(b.label), tagInk(b.label));
  }
  if (f) {
    outline(ctx, f, 7, '#ffffff');
    outline(ctx, f, 4, colorOf(f.label), f.status === 'kept' ? [] : [10, 6]);
    drawTag(ctx, `${f.label} ${Math.round(f.score * 100)}%`, f.x - 2, f.y - 22, colorOf(f.label), tagInk(f.label));
  }
}

const banner = computed(() => {
  if (!stage.source.value || loadError.value) return '';
  if (!status.value.ready) return onYolo.value ? `Loading ${YOLO.detect.name}…` : 'Loading the object model…';
  if (kept.value.length) return '';
  if (boxes.value.length) return `Nothing at ${props.params.score}% or more. Lower the threshold to see the weaker guesses.`;
  return stage.source.value === 'camera'
    ? 'Nothing found. It only knows the 80 labels listed below: try a cup, a phone, a chair or a person.'
    : 'Nothing found in this photo.';
});

const headline = computed(() => {
  const n = kept.value.length;
  return n ? `${n} ${n === 1 ? 'object' : 'objects'}` : stage.source.value ? `Nothing at ${props.params.score}% or more` : 'No picture yet';
});

const listed = computed(() => visible.value.slice(0, 10));
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** The focused box's numbers, worked through */
const boxText = computed(() => {
  const b = focus.value, c = canvas.value;
  if (!b || !c) return 'A box\'s numbers appear here once the model finds something.';
  const verdict = {
    kept: `kept: ${two(b.score)} is at least ${two(threshold.value)}`,
    below: `dropped: ${two(b.score)} is under ${two(threshold.value)}`,
    cut: `dropped: box ${b.rank + 1}, Most boxes is ${props.params.max}`,
  }[b.status];
  const [cx, cy] = centerOf(b), area = b.w * b.h;
  // Lines stay under about 32 characters so they fit the panel without wrapping
  return `${b.label}, score ${two(b.score)}\n${verdict}\n\n` +
    `top-left ${fmt(b.x)}, ${fmt(b.y)}\n` +
    `size     ${fmt(b.w)} × ${fmt(b.h)}\n` +
    `center   ${fmt(b.x)} + ${fmt(b.w)}/2 = ${fmt(cx)}\n` +
    `         ${fmt(b.y)} + ${fmt(b.h)}/2 = ${fmt(cy)}\n` +
    `area     ${fmt(b.w)} × ${fmt(b.h)}\n` +
    `         = ${fmt(area)} px²\n` +
    `         = ${((area / (c.width * c.height)) * 100).toFixed(1)}% of the picture\n\n` +
    `All in pixels of the ${c.width} × ${c.height} picture.`;
});

const found = computed(() => new Set(kept.value.map(b => b.label)));

function pick(e: PointerEvent) {
  const { x, y } = stage.toCanvas(e);
  follow(boxAt(x, y, visible.value));
}

// The threshold and limit are applied here, not by the model, so a change shows at once
watch([threshold, () => props.params.max, showAll, followed], stage.redraw);

onMounted(async () => {
  try {
    const loaded = await loadObjectDetector();
    // A copy loaded by an earlier visit to this lesson may still be in photo mode
    await loaded.model.setOptions({ runningMode: mode });
    detector.value = loaded;
    await stage.showPhoto();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
});
</script>

<template>
  <section id="views" class="fig lab-bench my-0" aria-label="Object detection">
    <ModelSwitch v-model="engine" task="detect" :mediapipe="['EfficientDet-Lite0', 7_254_339]" />
    <LabStage :source="stage.source.value" :input="stage.input" :banner="banner" ask="Show the model some objects"
      ask-text="Turn on your camera, or open a photo of a room, a desk or a street."
      :device="status.device" :state="status.error ? 'error' : status.ready ? 'ready' : 'loading'"
      :ms="stage.ms.value" :photo-error="stage.photoError.value" @photo="stage.openPhoto">
      <canvas ref="canvas" class="size-full object-contain" :class="visible.length ? 'cursor-pointer' : ''"
        role="img" :aria-label="kept.length ? `${headline}: ${kept.map(b => b.label).join(', ')}` : 'Camera or photo view'"
        @pointerdown="pick"></canvas>
    </LabStage>
  </section>

  <section class="fig lab-notes my-0" aria-label="What the object model found">
    <div class="grid gap-6 @xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <div class="grid content-start gap-4">
        <p aria-live="polite">
          <strong class="block text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%]">{{ headline }}</strong>
          <span v-if="judged.length > kept.length" class="mt-1 block text-ink-soft">
            {{ judged.length - kept.length }} more {{ judged.length - kept.length === 1 ? 'guess' : 'guesses' }} dropped{{ showAll ? ', drawn dashed' : '' }}
          </span>
        </p>

        <ol v-if="listed.length" class="grid gap-1" aria-label="Boxes, highest score first">
          <li v-for="b in listed" :key="b.rank">
            <button type="button" class="grid w-full grid-cols-[0.75rem_minmax(0,8rem)_minmax(0,1fr)_2.75rem] items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface"
              :class="[b === focus ? 'bg-surface ring-1 ring-line' : '', b.status === 'kept' ? '' : 'text-ink-soft']"
              :aria-pressed="b === focus" @click="follow(b)">
              <i class="size-3 rounded-sm" :style="{ background: colorOf(b.label), opacity: b.status === 'kept' ? 1 : 0.5 }"></i>
              <span class="truncate font-semibold">{{ b.label }}</span>
              <span class="relative h-2 rounded-full bg-surface-2" aria-hidden="true">
                <span class="absolute inset-y-0 left-0 rounded-full" :style="{ width: `${b.score * 100}%`, background: colorOf(b.label), opacity: b.status === 'kept' ? 1 : 0.45 }"></span>
                <span class="absolute -inset-y-1 w-0.5 bg-ink" :style="{ left: `${threshold * 100}%` }"></span>
              </span>
              <span class="text-right font-mono tabular-nums">{{ two(b.score) }}</span>
            </button>
          </li>
        </ol>
        <p v-if="visible.length > listed.length" class="text-sm text-ink-soft">And {{ visible.length - listed.length }} more.</p>
        <p v-if="!listed.length" class="text-ink-soft">Boxes are listed here, highest score first. The black tick on each bar is the threshold.</p>

        <label class="flex items-center gap-2 text-sm font-semibold">
          <input v-model="showAll" type="checkbox" class="size-4 accent-accent">
          Show the boxes that were dropped
        </label>
      </div>

      <div class="grid content-start gap-3">
        <pre class="well min-h-44 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap">{{ boxText }}</pre>
        <p class="text-sm text-ink-soft">Tap a box on the picture, or a row in the list, to see its numbers.</p>
      </div>
    </div>

    <div class="grid gap-5 border-t border-line pt-5 @2xl:grid-cols-2">
      <div>
        <h3 class="font-bold">Before the threshold</h3>
        <template v-if="onYolo">
          <p class="mt-2 text-[0.95rem]">
            YOLO26n scores 8,400 places on a 640 × 640 copy of the picture: one guess for every cell of three grids, with
            no preset box shapes.
          </p>
          <p class="well mt-3 px-4 py-3 font-mono text-[0.8rem] leading-relaxed">80² + 40² + 20²<br>= 6,400 + 1,600 + 400 = 8,400</p>
          <p class="mt-3 text-[0.95rem]">
            There is no non-max suppression here. YOLO26 was trained to give each object one box, so its best guesses
            arrive without duplicates; this page keeps the best {{ DETECTOR_MAX }} that score at least
            {{ DETECTOR_FLOOR * 100 }}%. The two sliders choose which of those count.
          </p>
        </template>
        <template v-else>
          <p class="mt-2 text-[0.95rem]">
            The model scores 19,206 candidate boxes on a 320 × 320 copy of the picture: 9 box shapes on every cell of five grids.
          </p>
          <p class="well mt-3 px-4 py-3 font-mono text-[0.8rem] leading-relaxed">
            (40² + 20² + 10² + 5² + 3²) × 9<br>= 2,134 × 9 = 19,206
          </p>
          <p class="mt-3 text-[0.95rem]">
            MediaPipe removes the duplicates with non-max suppression, then passes on the best {{ DETECTOR_MAX }} that score at
            least {{ DETECTOR_FLOOR * 100 }}%. The two sliders choose which of those count.
          </p>
        </template>
      </div>
      <div>
        <h3 class="font-bold">The 80 things it can name</h3>
        <p class="mt-2 text-[0.95rem]">
          Both models were trained on COCO, so these are the only labels they have. Anything else is missed, or called the nearest thing it knows.
        </p>
        <p class="mt-3 rounded-xl border border-line bg-white p-3 text-[0.95rem]">
          <strong class="font-semibold">A high score is not a right answer.</strong>
          Shown a white travel tumbler, EfficientDet-Lite0 said <b class="font-mono text-[0.85rem]">toilet 0.81</b>. An AirPods case got
          <b class="font-mono text-[0.85rem]">toilet 0.72</b>, and the earbuds <b class="font-mono text-[0.85rem]">mouse 0.72</b>.
          It has no label for any of them, so it picked the closest of its 80. The score says how sure it is among its own
          labels, not whether the object is one of them. In <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('lab', 'words')">Finding what you type</a>
          you type the label instead.
        </p>
        <ul class="mt-3 flex flex-wrap gap-1" aria-label="Labels the model knows; found ones are marked">
          <li v-for="l in COCO_LABELS" :key="l" class="rounded-md px-1.5 py-0.5 font-mono text-[0.7rem]"
            :class="found.has(l) ? 'font-semibold text-white' : 'bg-surface-2 text-ink-soft'"
            :style="found.has(l) ? { background: colorOf(l) } : {}">
            {{ l }}<span v-if="found.has(l)" class="sr-only"> (found)</span>
          </li>
        </ul>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Object model:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://developers.google.com/edge/mediapipe/solutions/vision/object_detector" target="_blank" rel="noopener">EfficientDet-Lite0</a>,
      as packaged for MediaPipe by Google, Apache License 2.0. Google recommends it as a balance of speed and accuracy; its
      larger sibling, EfficientDet-Lite2, is more accurate but slower.
      <template v-if="onYolo">
        Second model: <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
          href="https://docs.ultralytics.com/models/yolo26/" target="_blank" rel="noopener">YOLO26n</a>, by Ultralytics, AGPL-3.0.
      </template>
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
