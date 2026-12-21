<script setup lang="ts">
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { link } from '../router';
import { deviceText, loadPersonSegmenter, type Loaded } from '../vision';
import { firstMb, hitsOf, inputOf, maskScores, useYolo, YOLO, YOLO_CONF, type Hit } from '../yolo';
import LabStage from './lab/LabStage.vue';
import { bandWidth, checker, keepAmount, scoreAt } from './lab/mask';
import ModelSwitch from './lab/ModelSwitch.vue';
import { drawTag, useStage } from './lab/stage';
import { ACCENT, CLASS_COLOR, tagInk, two } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();

type View = 'cutout' | 'blur' | 'scores';
const VIEWS: [View, string][] = [['cutout', 'Cut out'], ['blur', 'Blur the background'], ['scores', 'Scores']];
const BINS = 20;
const PERSON = CLASS_COLOR.person;

const canvas = useTemplateRef('canvas');
const segmenter = shallowRef<Loaded<ImageSegmenter> | null>(null);
const loadError = ref('');
const view = ref<View>('cutout');
/** The model's latest answer: one score per pixel, `mw` × `mh`, row by row. NaN where YOLO gives no score. */
let scores: Float32Array | null = null;
let mw = 0, mh = 0;
/** How many pixels fell in each twentieth of the scores, from 0 to 1, and how many counted as person */
const tally = shallowRef<{ bins: number[]; person: number; none: number; total: number } | null>(null);
/** YOLO26n-seg's people, best first, each with a box and a mask of their own; the MediaPipe model has none */
const people = shallowRef<Hit[]>([]);
const picked = ref<[number, number] | null>(null);
const pickedScore = ref<number | null>(null);
let mode: 'VIDEO' | 'IMAGE' = 'VIDEO';
let busy = false; // true while the model changes settings and can't be asked

const threshold = computed(() => props.params.score / 100);
const softness = computed(() => props.params.soft / 100);

const stage = useStage(canvas, () => props.stream, {
  async prepare(still) {
    const want = still ? 'IMAGE' : 'VIDEO';
    if (mode === want) return;
    mode = want;
    const s = segmenter.value?.model;
    if (!s) return;
    busy = true;
    try {
      await s.setOptions({ runningMode: mode });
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
        const { input, fit } = inputOf(c, 'segment'), { width: w, height: h } = c;
        return y.run(input).then(([out, patterns]) => {
          if (!onYolo.value) return;
          people.value = hitsOf(out, fit, YOLO_CONF, w, h).filter(hit => hit.cls === 0); // COCO's class 0 is person
          [scores, mw, mh] = [maskScores(out, patterns, people.value, fit, w, h), w, h];
        });
      });
    }
    const s = segmenter.value?.model;
    if (!s || busy || mode !== (still ? 'IMAGE' : 'VIDEO')) return;
    const r = stage.timed(() => (still ? s.segment(c) : s.segmentForVideo(c, performance.now())));
    try {
      // The person's scores are the last mask, whether the model reports one mask or background and person
      const masks = r.confidenceMasks ?? [], m = masks[masks.length - 1];
      if (m) [scores, mw, mh] = [m.getAsFloat32Array().slice(), m.width, m.height];
    } finally {
      r.close(); // the masks live on the graphics card or in the engine until closed
    }
  },
  draw: paint,
  clear() {
    scores = null;
    tally.value = null;
    pickedScore.value = null;
    people.value = [];
  },
});

const { engine, yolo, yoloError, onYolo } = useYolo('segment', () => {
  stage.ms.value = 0;
  scores = null;
  tally.value = null;
  people.value = [];
  stage.showPhoto();
});

/** LabStage's line about the model, for whichever one runs */
const status = computed(() => onYolo.value
  ? { device: deviceText(`${YOLO.segment.name} model`, yolo.value, yoloError.value, firstMb('segment')), ready: !!yolo.value, error: yoloError.value }
  : { device: deviceText('person segmenter', segmenter.value, loadError.value, 4), ready: !!segmenter.value, error: loadError.value });

// Scratch canvases for the blurred background: shrinking a picture 16 times and stretching it back blurs it
const small = document.createElement('canvas');
const big = document.createElement('canvas');
function blurred(src: HTMLCanvasElement) {
  const { width: w, height: h } = src;
  [small.width, small.height] = [Math.max(1, Math.round(w / 16)), Math.max(1, Math.round(h / 16))];
  if (big.width !== w || big.height !== h) [big.width, big.height] = [w, h];
  const s = small.getContext('2d')!, b = big.getContext('2d', { willReadFrequently: true })!;
  s.imageSmoothingQuality = b.imageSmoothingQuality = 'high';
  s.drawImage(src, 0, 0, small.width, small.height);
  b.drawImage(small, 0, 0, w, h);
  return b.getImageData(0, 0, w, h).data;
}

/** Draws the chosen view over the bare picture, and counts the scores on the way */
function paint(ctx: CanvasRenderingContext2D) {
  if (!scores) return;
  const { width: w, height: h } = ctx.canvas, t = threshold.value, soft = softness.value;
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const back = view.value === 'blur' ? blurred(ctx.canvas) : null;
  const bins = new Array<number>(BINS).fill(0);
  let person = 0, none = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = scoreAt(scores, mw, mh, w, h, x, y), i = (y * w + x) * 4;
      if (Number.isNaN(s)) {
        // Outside every person's box YOLO gives no score: counted apart, shown dimmed, and cut away like background
        none++;
        for (let ch = 0; ch < 3; ch++) d[i + ch] = view.value === 'scores' ? d[i + ch] * 0.35 : back ? back[i + ch] : checker(x, y);
        continue;
      }
      bins[Math.min(BINS - 1, Math.floor(s * BINS))]++;
      if (s >= t) person++;
      if (view.value === 'scores') {
        // The raw answer in gray, with the threshold's outline wherever a pixel and its right or lower neighbor disagree
        const right = x < w - 1 ? scoreAt(scores, mw, mh, w, h, x + 1, y) : s, below = y < h - 1 ? scoreAt(scores, mw, mh, w, h, x, y + 1) : s;
        if ((s >= t) !== (right >= t) || (s >= t) !== (below >= t)) d.set([14, 124, 112], i);
        else d.fill(Math.round(s * 255), i, i + 3);
        continue;
      }
      const a = keepAmount(s, t, soft);
      if (a >= 1) continue;
      for (let ch = 0; ch < 3; ch++) d[i + ch] = d[i + ch] * a + (back ? back[i + ch] : checker(x, y)) * (1 - a);
    }
  ctx.putImageData(img, 0, 0);
  tally.value = { bins, person, none, total: w * h };

  if (view.value === 'scores')
    people.value.forEach((b, k) => {
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = PERSON;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.setLineDash([]);
      drawTag(ctx, `person ${k + 1}, box ${two(b.score)}`, b.x - 1, b.y - 21, PERSON, tagInk('person'));
    });

  if (!picked.value) return;
  const [px, py] = picked.value;
  pickedScore.value = scoreAt(scores, mw, mh, w, h, px, py);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(px - 5, py - 5, 11, 11);
  ctx.lineWidth = 2;
  ctx.strokeStyle = ACCENT;
  ctx.strokeRect(px - 5, py - 5, 11, 11);
  drawTag(ctx, Number.isNaN(pickedScore.value) ? 'no score' : `score ${two(pickedScore.value)}`, px + 12, py - 26);
}

function pick(e: PointerEvent) {
  const { x, y } = stage.toCanvas(e), c = canvas.value!;
  picked.value = [Math.min(c.width - 1, Math.max(0, Math.floor(x))), Math.min(c.height - 1, Math.max(0, Math.floor(y)))];
  stage.redraw();
}

const share = computed(() => (tally.value ? tally.value.person / tally.value.total : 0));
/** The share of pixels the model is sure about either way, and the share in between */
const sureness = computed(() => {
  const b = tally.value?.bins, total = tally.value && tally.value.total - tally.value.none; // only pixels with a score
  if (!b || !total) return null;
  const no = b[0] / total, yes = b[BINS - 1] / total;
  return { no, yes, between: 1 - no - yes };
});
const tallest = computed(() => Math.sqrt(Math.max(1, ...(tally.value?.bins ?? [1]))));
const pct = (n: number) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;

const pointText = computed(() => {
  const s = pickedScore.value, p = picked.value;
  if (s === null || !p) return 'Tap the picture to see one pixel\'s score and what the threshold makes of it.';
  if (Number.isNaN(s)) return `pixel (${p[0]}, ${p[1]})\nno score: outside every\nperson's box\n\ncut away, like background`;
  const who = people.value.findIndex(b => p[0] >= b.x && p[0] < b.x + b.w && p[1] >= b.y && p[1] < b.y + b.h);
  const t = threshold.value, keep = keepAmount(s, t, softness.value), band = bandWidth(t, softness.value);
  // A third decimal when two would round the score onto the threshold, as 0.4996 would to 0.50
  const score = two(s) === two(t) ? s.toFixed(3) : two(s);
  // Inside the soft band, show the fade's division too, with a third decimal so the sum comes out right
  const fade = s >= t && band && keep < 1 ? `in the soft band: (${s.toFixed(3)} − ${two(t)}) ÷ ${two(band)} = ${two(keep)}\n` : '';
  return `pixel (${p[0]}, ${p[1]})\n${who >= 0 ? `in person ${who + 1}'s box\n` : ''}person score ${score}\n\n` +
    `${score} ${s >= t ? '≥' : '<'} ${two(t)}  ->  ${s >= t ? 'person' : 'background'}\n` +
    `${fade}kept ${Math.round(keep * 100)}% of the picture here`;
});

const banner = computed(() => {
  if (!stage.source.value || loadError.value) return '';
  if (!status.value.ready) return onYolo.value ? `Loading ${YOLO.segment.name}…` : 'Loading the person segmenter…';
  if (onYolo.value && tally.value && !people.value.length)
    return stage.source.value === 'camera' ? 'No person found. Step into the picture.' : 'No person found in this photo.';
  if (!tally.value || tally.value.person) return '';
  return stage.source.value === 'camera'
    ? `No pixel scores ${props.params.score}% or more. Step into the picture, or lower the threshold.`
    : `No pixel scores ${props.params.score}% or more in this photo.`;
});

// Threshold, softness and view are applied here, not by the model, so a change shows at once
watch([threshold, softness, view], stage.redraw);

onMounted(async () => {
  try {
    const loaded = await loadPersonSegmenter();
    await loaded.model.setOptions({ runningMode: mode }); // an earlier visit may have left it in photo mode
    segmenter.value = loaded;
    await stage.showPhoto();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
});
</script>

<template>
  <section id="views" class="fig lab-bench my-0" aria-label="Cutting out a person">
    <ModelSwitch v-model="engine" task="segment" :mediapipe="['Selfie Segmentation', 249_537]" />
    <div class="flex flex-wrap gap-2" role="group" aria-label="What to show">
      <button v-for="[id, label] in VIEWS" :key="id" type="button" class="btn" :aria-pressed="view === id" @click="view = id">{{ label }}</button>
    </div>
    <LabStage :source="stage.source.value" :banner="banner" ask="Show the model a person"
      ask-text="Turn on your camera, or open a photo with a person in it."
      :device="status.device" :state="status.error ? 'error' : status.ready ? 'ready' : 'loading'"
      :ms="stage.ms.value" :photo-error="stage.photoError.value" @photo="stage.openPhoto">
      <canvas ref="canvas" class="size-full cursor-crosshair object-contain" role="img"
        :aria-label="tally ? `${pct(share)} of the picture counts as person` : 'Camera or photo view'"
        @pointerdown="pick" @pointermove="e => e.buttons && pick(e)"></canvas>
    </LabStage>
  </section>

  <section class="fig lab-notes my-0" aria-label="What the person segmenter found">
    <div class="grid gap-6 @xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <div class="grid content-start gap-4">
        <p aria-live="polite">
          <strong class="block text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%]">
            {{ tally ? `${pct(share)} person` : 'No picture yet' }}
          </strong>
          <span v-if="tally" class="mt-1 block text-ink-soft">of the picture's {{ tally.total.toLocaleString('en') }} pixels score {{ params.score }}% or more</span>
        </p>

        <div>
          <h3 class="font-bold">Every pixel's score</h3>
          <div class="well mt-2 p-3">
            <div class="relative flex h-28 items-end gap-px" role="img"
              :aria-label="sureness ? `${pct(sureness.no)} of pixels score under 0.05, ${pct(sureness.yes)} score 0.95 or more, and ${pct(sureness.between)} are in between` : 'No scores yet'">
              <span v-for="(n, i) in tally?.bins ?? []" :key="i" class="flex-1 rounded-t-sm"
                :style="{ height: `${(Math.sqrt(n) / tallest) * 100}%`, background: (i + 0.5) / BINS >= threshold ? PERSON : '#8a94a3' }"></span>
              <span class="absolute -inset-y-1 w-0.5 bg-ink" :style="{ left: `${threshold * 100}%` }" aria-hidden="true"></span>
            </div>
            <p class="mt-1 flex justify-between font-mono text-xs text-ink-soft" aria-hidden="true"><span>0</span><span>0.5</span><span>1</span></p>
          </div>
          <p class="mt-2 text-[0.95rem]">
            <template v-if="sureness">
              {{ pct(sureness.no) }} of pixels score under 0.05 and {{ pct(sureness.yes) }} score 0.95 or more. Only
              {{ pct(sureness.between) }} are in between, and those are the ones the threshold decides.
            </template>
            <template v-else>Once the model has a picture, its scores are counted here, from 0 to 1.</template>
            <template v-if="tally?.none">
              {{ pct(tally.none / tally.total) }} of the picture is outside every person's box, where YOLO gives no score at
              all, so those pixels are left out of the bars.
            </template>
            Bar heights use a square-root scale, so the small middle bars stay visible.
          </p>
        </div>
      </div>

      <div class="grid content-start gap-3">
        <pre class="well min-h-36 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap" aria-live="polite">{{ pointText }}</pre>
        <p class="text-sm text-ink-soft">Tap or drag on the picture. Try your hair, your fingers and the edge of your shoulder.</p>
      </div>
    </div>

    <div class="grid gap-5 border-t border-line pt-5 @2xl:grid-cols-2">
      <div v-if="onYolo">
        <h3 class="font-bold">One mask per person</h3>
        <p class="mt-2 text-[0.95rem]">
          YOLO26n-seg first finds each person as a box, on a 640 × 640 copy of the picture. This page keeps the boxes that
          score at least {{ YOLO_CONF * 100 }}%, Ultralytics' own default. Each box comes with 32 numbers that mix 32 mask
          patterns, shared by the whole picture, into that person's own mask, 160 × 160. The mask is stretched to the
          picture and cut to the box. Two people side by side get two masks: instance segmentation. Outside every box,
          there is no score at all.
        </p>
      </div>
      <div v-else>
        <h3 class="font-bold">One answer per pixel</h3>
        <p class="mt-2 text-[0.95rem]">
          The model shrinks each frame to 256 × 256, scores every position, and MediaPipe stretches the scores back to the
          picture's size. There is only one category, person, so it is semantic segmentation in its simplest form: two
          people side by side come out as one person area.
        </p>
      </div>
      <div>
        <h3 class="font-bold">The threshold, again</h3>
        <p class="mt-2 text-[0.95rem]">
          The score is not a decision. Turning it into one is the same step as the
          <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('lab', 'threshold')">Threshold</a>
          lesson, except the number being cut is the model's confidence instead of a pixel's brightness.
        </p>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Person segmenter:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter" target="_blank" rel="noopener">MediaPipe Selfie Segmentation</a>,
      the square 256 × 256 model, by Google, Apache License 2.0. Its model card puts people more than 4 meters from the
      camera, and any form of surveillance or identity recognition, outside what it is for.
      <template v-if="onYolo">
        Second model: <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
          href="https://docs.ultralytics.com/models/yolo26/" target="_blank" rel="noopener">YOLO26n-seg</a>, by Ultralytics, AGPL-3.0.
      </template>
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
