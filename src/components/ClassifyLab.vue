<script setup lang="ts">
import type { ImageClassifier, ImageClassifierResult } from '@mediapipe/tasks-vision';
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { stopCamera } from '../camera';
import { link } from '../router';
import { deviceText, loadClassifier, type Loaded } from '../vision';
import { firstMb, inputOf, useYolo, YOLO } from '../yolo';
import { coverRect, mapPlaces, mattered, paintCover, type Place } from './lab/cover';
import { IMAGENET_LABELS } from './lab/imagenet';
import LabStage from './lab/LabStage.vue';
import ModelSwitch from './lab/ModelSwitch.vue';
import { drawTag, useStage } from './lab/stage';
import { INK, signed, two } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();

const CATEGORIES = IMAGENET_LABELS.length;
/** Search results shown at once */
const MAX_FOUND = 24;

interface CoverMap {
  cols: number;
  rows: number;
  /** What `mattered` said for each place, row by row */
  heat: Float32Array;
  /** The mapped category's score with each place covered */
  covered: Float32Array;
  /** The mapped category, and its score with nothing covered */
  index: number;
  base: number;
}

const canvas = useTemplateRef('canvas');
const classifier = shallowRef<Loaded<ImageClassifier> | null>(null);
const loadError = ref('');
/** Every category's score for the picture as the model read it, cover and all, by category number */
const scores = shallowRef<Float32Array | null>(null);
/** The same for the picture without the cover; null while there is no cover */
const bare = shallowRef<Float32Array | null>(null);
/** The center of the gray cover, in canvas pixels; null for no cover */
const cover = ref<Place | null>(null);
/** The category picked from the list or the search; null follows whichever scores highest */
const picked = ref<number | null>(null);
const query = ref('');
const map = shallowRef<CoverMap | null>(null);
const showMap = ref(true);
const mapping = ref<{ done: number; total: number } | null>(null);
/** Goes up when the picture changes, so a map half made for the old one stops */
let mapRun = 0;
/** The latest picture without the cover, for the map and for a still */
const plain = document.createElement('canvas');
let mode: 'VIDEO' | 'IMAGE' = 'VIDEO';
let busy = false; // true while the model changes settings and can't be asked
let lastTime = 0;

const nameOf = (i: number) => IMAGENET_LABELS[i];
const coverSize = (w: number) => (w * props.params.cover) / 100;
const threshold = computed(() => props.params.score / 100);

/** All 1,000 scores in category order. MediaPipe returns them best first, each with its number. */
function scoresOf(r: ImageClassifierResult) {
  const out = new Float32Array(CATEGORIES);
  for (const c of r.classifications[0]?.categories ?? []) out[c.index] = c.score;
  return out;
}

const stage = useStage(canvas, () => props.stream, {
  async prepare(still) {
    const want = still ? 'IMAGE' : 'VIDEO';
    if (mode === want) return;
    mode = want;
    const m = classifier.value?.model;
    if (!m) return;
    busy = true;
    try {
      await m.setOptions({ runningMode: mode });
    } finally {
      busy = false;
    }
  },
  detect(c, still) {
    const m = classifier.value?.model, y = yolo.value?.model;
    if (onYolo.value ? !y : !m || busy || mode !== (still ? 'IMAGE' : 'VIDEO')) return;
    if (plain.width !== c.width || plain.height !== c.height) [plain.width, plain.height] = [c.width, c.height];
    const g = plain.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(c, 0, 0);
    if (onYolo.value && y) {
      // Both inputs are taken now, before the cover is painted; YOLO answers later, one at a time
      const first = cover.value ? inputOf(c, 'classify').input : null;
      if (cover.value) paintCover(c.getContext('2d')!, cover.value, coverSize(c.width));
      const second = inputOf(c, 'classify').input;
      const read = (input: typeof second) => stage.timed(() => y.run(input)).then(([out]) => out.data as Float32Array);
      return (async () => {
        const b = first && (await read(first)), s = await read(second);
        if (onYolo.value) [bare.value, scores.value] = [b, s];
      })();
    }
    if (!m) return;
    // Each video frame needs a later time than the one before, even when read twice
    const read = () => stage.timed(() => scoresOf(still ? m.classify(c) : m.classifyForVideo(c, (lastTime = Math.max(performance.now(), lastTime + 1)))));
    if (cover.value) {
      bare.value = read();
      paintCover(c.getContext('2d')!, cover.value, coverSize(c.width)); // the model reads the cover too
    } else bare.value = null;
    scores.value = read();
  },
  draw,
  clear() {
    scores.value = bare.value = cover.value = map.value = mapping.value = null;
    mapRun++;
  },
});

const { engine, yolo, yoloError, onYolo } = useYolo('classify', () => {
  stage.ms.value = 0;
  scores.value = bare.value = map.value = mapping.value = null; // the cover stays where it was
  mapRun++;
  stage.showPhoto();
});

/** LabStage's line about the model, for whichever one runs */
const status = computed(() => onYolo.value
  ? { device: deviceText(`${YOLO.classify.name} model`, yolo.value, yoloError.value, firstMb('classify')), ready: !!yolo.value, error: yoloError.value }
  : { device: deviceText('classifier', classifier.value, loadError.value, 23), ready: !!classifier.value, error: loadError.value });

/**
 * Every category's score for a canvas, from whichever model runs, for the map;
 * null while the model can't be asked. The picture is read when it is called.
 */
function reader(): ((cv: HTMLCanvasElement) => Promise<Float32Array>) | null {
  if (onYolo.value) {
    const y = yolo.value?.model;
    return y ? async cv => (await y.run(inputOf(cv, 'classify').input))[0].data as Float32Array : null;
  }
  const m = classifier.value?.model;
  return m && !busy && mode === 'IMAGE' ? async cv => scoresOf(m.classify(cv)) : null;
}

/** The middle square YOLO26n-cls reads, in canvas pixels; the rest is cut off */
function middleSquare(w: number, h: number) {
  const side = Math.min(w, h);
  return { x: (w - side) / 2, y: (h - side) / 2, side };
}

// The scores, ranked

/** Category numbers, highest score first */
const ranked = computed(() => {
  const s = scores.value;
  return s ? Array.from(s.keys()).sort((a, b) => s[b] - s[a]) : [];
});
const listed = computed(() => ranked.value.slice(0, props.params.top));
const best = computed(() => ranked.value[0] ?? null);
const answer = computed(() => (best.value !== null && scores.value![best.value] >= threshold.value ? best.value : null));
/** The category the readout explains */
const focus = computed(() => picked.value ?? best.value);

/** 0.62 as 0.62, but 0.00041 as 0.00041, so a small score still shows */
const fmt = (s: number) => (s >= 0.01 || s === 0 ? s.toFixed(2) : s.toPrecision(2));
const pct = (s: number) => `${s * 100}%`;
const nth = (n: number) => `${n.toLocaleString('en-US')}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const signedFmt = (v: number) => `${v < 0 ? '−' : '+'}${fmt(Math.abs(v))}`;
const row = (label: string, value: string) => `${label.padEnd(18)}${value}`;

const pick = (i: number) => (picked.value = picked.value === i ? null : i);

const headline = computed(() => {
  if (!stage.source.value) return 'No picture yet';
  if (!scores.value) return 'Reading the picture…';
  return answer.value !== null ? nameOf(answer.value) : 'Not sure';
});
const subline = computed(() => {
  const b = best.value, s = scores.value;
  if (b === null || !s) return '';
  return answer.value !== null
    ? `${two(s[b])}, the highest of 1,000 scores`
    : `Its best guess, ${nameOf(b)}, scores ${two(s[b])}, under ${props.params.score}%.`;
});

/** The focused category's numbers, worked through. Lines stay under about 32 characters. */
const readout = computed(() => {
  const s = scores.value, i = focus.value;
  if (!s || i === null) return 'The scores appear here once the model reads a picture.';
  const rank = ranked.value.indexOf(i) + 1, t = threshold.value;
  const lines = [nameOf(i), `category ${i + 1} of 1,000`, ''];
  lines.push(`score ${fmt(s[i])}, ${rank === 1 ? 'the highest' : `${nth(rank)} highest`}`);
  if (rank > 1) lines.push(`${(rank - 1).toLocaleString('en-US')} ${rank === 2 ? 'category scores' : 'categories score'} higher`);
  else if (s[i] >= t) lines.push(`${two(s[i])} ≥ ${two(t)}  ->  the answer`);
  else lines.push(`${two(s[i])} < ${two(t)}  ->  not sure`);
  const b = bare.value;
  if (b) lines.push('', row('without the cover', fmt(b[i])), row('with it', fmt(s[i])), row('change', signedFmt(s[i] - b[i])));
  const n = listed.value.length, top = listed.value.reduce((sum, k) => sum + s[k], 0), all = s.reduce((sum, v) => sum + v, 0);
  lines.push('', row(`top ${n} add up to`, two(top)), row(`the other ${(CATEGORIES - n).toLocaleString('en-US')}`, two(all - top)), row('all 1,000', two(all)));
  return lines.join('\n');
});

// The cover, moved by tapping or dragging on the picture

let dragging = false;
let queued = false;

/** Reads a photo again on the next frame; the camera reads every frame anyway */
function reread() {
  if (stage.source.value !== 'photo' || queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    stage.showPhoto();
  });
}

function place(e: PointerEvent) {
  if (mapping.value || !stage.source.value) return;
  const { x, y } = stage.toCanvas(e);
  cover.value = { x, y };
  reread();
}
function down(e: PointerEvent) {
  if (!stage.source.value) return;
  dragging = true;
  canvas.value!.setPointerCapture(e.pointerId);
  place(e);
}
const move = (e: PointerEvent) => dragging && place(e);
const up = () => (dragging = false);
function removeCover() {
  cover.value = null;
  reread();
}

// The map: the cover on every place in turn

async function mapWhereItLooks() {
  const read = reader(), index = focus.value;
  if (!read || index === null || stage.source.value !== 'photo' || mapping.value) return;
  const run = ++mapRun;
  if (cover.value) removeCover(); // the map moves the cover itself
  const { width: w, height: h } = plain;
  const work = document.createElement('canvas');
  [work.width, work.height] = [w, h];
  const g = work.getContext('2d')!, size = coverSize(w);
  g.drawImage(plain, 0, 0);
  const base = (await read(work))[index];
  const { cols, rows, places } = mapPlaces(w, h);
  const heat = new Float32Array(places.length), covered = new Float32Array(places.length);
  map.value = null;
  mapping.value = { done: 0, total: places.length };
  for (const [k, p] of places.entries()) {
    g.drawImage(plain, 0, 0);
    paintCover(g, p, size);
    covered[k] = (await read(work))[index];
    heat[k] = mattered(base, covered[k]);
    mapping.value = { done: k + 1, total: places.length };
    await new Promise(requestAnimationFrame); // lets the page show the progress
    if (run !== mapRun) return; // the picture or the cover size changed meanwhile
  }
  mapping.value = null;
  map.value = { cols, rows, heat, covered, index, base };
  showMap.value = true;
}

async function takeStill() {
  stage.keepStill(await createImageBitmap(plain)); // without the cover, mirrored as shown
  stopCamera(); // the still takes the camera's place
}

const mapFacts = computed(() => {
  const m = map.value;
  if (!m) return null;
  let low = 0, high = 0;
  m.covered.forEach((v, k) => {
    if (v < m.covered[low]) low = k;
    if (v > m.covered[high]) high = k;
  });
  return { name: nameOf(m.index), base: m.base, low: m.covered[low], high: m.covered[high], places: m.covered.length };
});

function draw(ctx: CanvasRenderingContext2D) {
  const c = ctx.canvas, m = map.value;
  // Painted here as well as before the model reads, so a photo redrawn without reading shows it too
  if (cover.value) paintCover(ctx, cover.value, coverSize(c.width));
  if (m && showMap.value && stage.source.value === 'photo') {
    const max = Math.max(...m.heat.map(Math.abs)), w = c.width / m.cols, h = c.height / m.rows;
    if (max > 0)
      m.heat.forEach((v, k) => {
        ctx.globalAlpha = 0.15 + (0.6 * Math.abs(v)) / max; // the picture shows through where little changed
        ctx.fillStyle = signed(v, max);
        ctx.fillRect((k % m.cols) * w, Math.floor(k / m.cols) * h, w, h);
      });
    ctx.globalAlpha = 1;
  }
  if (onYolo.value && c.width !== c.height) {
    // The sides YOLO26n-cls never sees, dimmed
    const sq = middleSquare(c.width, c.height);
    ctx.fillStyle = 'rgb(15 23 41 / 0.55)';
    if (c.width > c.height) {
      ctx.fillRect(0, 0, sq.x, c.height);
      ctx.fillRect(sq.x + sq.side, 0, c.width - sq.x - sq.side, c.height);
    } else {
      ctx.fillRect(0, 0, c.width, sq.y);
      ctx.fillRect(0, sq.y + sq.side, c.width, c.height - sq.y - sq.side);
    }
    drawTag(ctx, 'cut off', 6, c.height - 28);
  }
  if (cover.value) {
    const r = coverRect(cover.value, coverSize(c.width));
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgb(255 255 255 / 0.85)'; // a white edge keeps the outline visible on any background
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
}

const banner = computed(() => {
  if (!stage.source.value || loadError.value) return '';
  if (!status.value.ready) return onYolo.value ? `Loading ${YOLO.classify.name}…` : 'Loading the classifier…';
  if (mapping.value) return `Covering place ${mapping.value.done} of ${mapping.value.total}…`;
  return '';
});

// The 1,000 categories, searched

/** Categories with a word starting with what was typed, so cup finds measuring cup but not porcupine */
const found = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return [];
  return IMAGENET_LABELS.flatMap((l, i) => (` ${l.toLowerCase().replace(/[-']/g, ' ')}`.includes(` ${q}`) ? [i] : []));
});

watch(() => props.params.cover, () => {
  // A map is only good for the cover size it was made with
  map.value = mapping.value = null;
  mapRun++;
  if (cover.value) reread();
});
watch([map, showMap, cover], stage.redraw);

onMounted(async () => {
  try {
    const loaded = await loadClassifier();
    // A copy loaded by an earlier visit to this lesson may still be in photo mode
    await loaded.model.setOptions({ runningMode: mode });
    classifier.value = loaded;
    await stage.showPhoto();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
});
</script>

<template>
  <section id="views" class="fig lab-bench my-0" aria-label="Image classification">
    <ModelSwitch v-model="engine" task="classify" :mediapipe="['EfficientNet-Lite0', 18_582_189]" />
    <LabStage :source="stage.source.value" :input="stage.input" :banner="banner" ask="Show the model one thing"
      ask-text="Turn on your camera, or open a photo of one thing, such as a mug, a plant, a pet or a shoe."
      :device="status.device" :state="status.error ? 'error' : status.ready ? 'ready' : 'loading'"
      :ms="stage.ms.value" :photo-error="stage.photoError.value" @photo="stage.openPhoto">
      <canvas ref="canvas" class="size-full touch-none object-contain" :class="stage.source.value ? (mapping ? 'cursor-wait' : 'cursor-crosshair') : ''"
        role="img" :aria-label="scores ? `The model says: ${headline}` : 'Camera or photo view'"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up"></canvas>
    </LabStage>
    <div v-if="stage.source.value" class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p class="text-ink-soft">
        Tap or drag on the output to put the gray cover there.<template v-if="onYolo"> YOLO26n-cls reads only the middle
          square, shrunk to 224 × 224, as Ultralytics prepares a picture: the dimmed sides are cut off, so a cover there
          changes nothing.</template>
      </p>
      <button v-if="cover" type="button" class="btn px-3 py-1.5" @click="removeCover">Remove the cover</button>
    </div>
  </section>

  <section class="fig lab-notes my-0" aria-label="What the classifier says">
    <div class="grid gap-6 @xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <div class="grid content-start gap-4">
        <p aria-live="polite">
          <strong class="block text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%]">{{ headline }}</strong>
          <span v-if="subline" class="mt-1 block text-ink-soft">{{ subline }}</span>
        </p>

        <ol v-if="scores && listed.length" class="grid gap-1" aria-label="Categories, highest score first">
          <li v-for="(i, rank) in listed" :key="i">
            <button type="button" class="grid w-full grid-cols-[1.25rem_minmax(0,9rem)_minmax(0,1fr)_3.25rem] items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface"
              :class="i === focus ? 'bg-surface ring-1 ring-line' : ''" :aria-pressed="i === focus" @click="pick(i)">
              <span class="font-mono text-xs text-ink-soft">{{ rank + 1 }}</span>
              <span class="truncate font-semibold">{{ nameOf(i) }}</span>
              <span class="relative h-2 rounded-full bg-surface-2" aria-hidden="true">
                <span v-if="bare" class="absolute inset-y-0 left-0 rounded-full ring-1 ring-ink/40" :style="{ width: pct(bare[i]) }"></span>
                <span class="absolute inset-y-0 left-0 rounded-full" :class="i === answer ? 'bg-accent' : 'bg-ink/35'" :style="{ width: pct(scores[i]) }"></span>
                <span class="absolute -inset-y-1 w-0.5 bg-ink" :style="{ left: pct(threshold) }"></span>
              </span>
              <span class="text-right font-mono tabular-nums">{{ fmt(scores[i]) }}</span>
            </button>
          </li>
        </ol>
        <p class="text-sm text-ink-soft">
          <template v-if="scores">The black tick on each bar is the threshold.<template v-if="bare"> The outline is the score without the cover.</template>
            Tap a row, or a category below, to follow its score.</template>
          <template v-else>The highest scores are listed here once the model reads a picture.</template>
        </p>
      </div>

      <div class="grid content-start gap-3">
        <pre class="well min-h-44 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap">{{ readout }}</pre>
        <button v-if="picked !== null" type="button" class="btn justify-self-start px-3 py-1.5 text-sm" @click="picked = null">Follow the highest again</button>
      </div>
    </div>

    <div class="grid gap-5 border-t border-line pt-5 @2xl:grid-cols-2">
      <div>
        <h3 class="font-bold">Where it looks</h3>
        <p class="mt-2 text-[0.95rem]">
          The model gives no place, only scores. You can still ask where it looked: put the cover on each place in turn and
          read the picture again. Where covering lowers the score, the model was using what it hid.
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button v-if="stage.source.value === 'camera'" type="button" class="btn btn-primary px-4 py-2" @click="takeStill">Take a still to map</button>
          <button v-else type="button" class="btn btn-primary px-4 py-2" :disabled="!scores || focus === null || !!mapping" @click="mapWhereItLooks">
            {{ map && map.index === focus ? 'Map it again' : `Map where it looks${focus !== null && scores ? ` for ${nameOf(focus)}` : ''}` }}
          </button>
          <label v-if="map" class="flex items-center gap-2 text-sm font-semibold">
            <input v-model="showMap" type="checkbox" class="size-4 accent-accent">
            Show the map
          </label>
        </div>
        <div v-if="mapping" class="mt-3 grid gap-1">
          <span class="relative h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Places covered"
            :aria-valuenow="mapping.done" aria-valuemin="0" :aria-valuemax="mapping.total">
            <span class="absolute inset-y-0 left-0 rounded-full bg-accent" :style="{ width: pct(mapping.done / mapping.total) }"></span>
          </span>
        </div>
        <div v-if="mapFacts" class="well mt-3 px-4 py-3 font-mono text-[0.8rem] leading-relaxed">
          <p>{{ mapFacts.name }}, one place covered at a time</p>
          <dl class="mt-1 grid grid-cols-[auto_1fr] gap-x-4">
            <dt>nothing covered</dt><dd>{{ fmt(mapFacts.base) }}</dd>
            <dt>lowest of {{ mapFacts.places }}</dt><dd>{{ fmt(mapFacts.low) }}</dd>
            <dt>highest of {{ mapFacts.places }}</dt><dd>{{ fmt(mapFacts.high) }}</dd>
          </dl>
        </div>
        <ul class="mt-3 grid gap-1.5 text-sm">
          <li class="flex items-center gap-2"><i class="size-3 shrink-0 rounded-sm" :style="{ background: signed(1, 1) }"></i>Covering it lowered the score: the model used this place</li>
          <li class="flex items-center gap-2"><i class="size-3 shrink-0 rounded-sm" :style="{ background: signed(-1, 1) }"></i>Covering it raised the score: this place was in the way</li>
        </ul>
        <p v-if="onYolo" class="mt-3 text-sm text-ink-soft">
          The gray is 127 for red, green and blue. YOLO26n-cls only divides every number by 255 before it reads them, so
          to it the cover is 0.5 everywhere: a plain gray patch, which it can read as something in its own right.
        </p>
        <p v-else class="mt-3 text-sm text-ink-soft">
          The gray is 127 for red, green and blue. The model takes 127 from every number and divides by 128 before it reads
          them, so the cover becomes 0: it hides what was there without adding anything of its own.
        </p>
      </div>

      <div>
        <h3 class="font-bold">The 1,000 things it can name</h3>
        <p class="mt-2 text-[0.95rem]">
          Both models learned from ImageNet's 1,000 categories, in the same order, so these are their only answers. 118 of them are breeds of dog, and none of them is a person.
        </p>
        <label class="mt-3 grid gap-1.5">
          <span class="text-sm font-semibold">Is there a category for…</span>
          <input v-model="query" type="search" placeholder="person, cup, dog…" class="rounded-lg border border-line bg-white px-3 py-2">
        </label>
        <template v-if="query.trim()">
          <p class="mt-3 text-sm" aria-live="polite">
            <template v-if="found.length">{{ found.length }} of the 1,000 {{ found.length === 1 ? 'has' : 'have' }} “{{ query.trim() }}” in the name.</template>
            <template v-else>
              No category has “{{ query.trim() }}” in its name. Shown one, the model cannot answer that. It still gives all its
              1,000 scores, and one of them comes out on top.
            </template>
          </p>
          <ul v-if="found.length" class="mt-2 flex flex-wrap gap-1" aria-label="Matching categories">
            <li v-for="i in found.slice(0, MAX_FOUND)" :key="i">
              <button type="button" class="rounded-md px-1.5 py-0.5 font-mono text-[0.75rem] transition-colors"
                :class="i === focus ? 'bg-ink text-white' : 'bg-surface-2 text-ink hover:bg-line'" :aria-pressed="i === focus" @click="pick(i)">
                {{ nameOf(i) }}<span class="ml-1 opacity-60">{{ i + 1 }}</span>
              </button>
            </li>
          </ul>
          <p v-if="found.length > MAX_FOUND" class="mt-2 text-sm text-ink-soft">And {{ found.length - MAX_FOUND }} more.</p>
        </template>

        <h3 class="mt-6 font-bold">From picture to 1,000 scores</h3>
        <dl v-if="onYolo" class="well mt-3 grid grid-cols-[auto_1fr] gap-x-4 px-4 py-3 font-mono text-[0.8rem] leading-relaxed">
          <dt>middle square, resized</dt><dd>224 × 224 × 3</dd>
          <dt>backbone</dt><dd>7 × 7 × 256</dd>
          <dt>head convolution</dt><dd>7 × 7 × 1,280</dd>
          <dt>average each map</dt><dd>1,280</dd>
          <dt>head</dt><dd>1,000 scores</dd>
          <dt>softmax</dt><dd>they add up to 1</dd>
        </dl>
        <dl v-else class="well mt-3 grid grid-cols-[auto_1fr] gap-x-4 px-4 py-3 font-mono text-[0.8rem] leading-relaxed">
          <dt>picture, resized</dt><dd>224 × 224 × 3</dd>
          <dt>backbone</dt><dd>7 × 7 × 1,280</dd>
          <dt>average each map</dt><dd>1,280</dd>
          <dt>head</dt><dd>1,000 scores</dd>
          <dt>softmax</dt><dd>they add up to 1</dd>
        </dl>
        <p class="mt-3 text-[0.95rem]">
          The Classify head from Model families. In <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('lab', 'objects')">Finding objects</a>,
          <template v-if="onYolo">YOLO26n is built on nearly the same backbone, one pooling layer longer, with a Detect head in place of this one.</template>
          <template v-else>EfficientDet-Lite0 is built on this same backbone, with a Detect head in place of this one.</template>
        </p>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Classifier:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://developers.google.com/edge/mediapipe/solutions/vision/image_classifier" target="_blank" rel="noopener">EfficientNet-Lite0</a>,
      as packaged for MediaPipe by Google, Apache License 2.0. This is its 32-bit copy: the smaller 8-bit one rounds
      every score to a step of 1/256, and most of the 1,000 would show as 0.
      <template v-if="onYolo">
        Second model: <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
          href="https://docs.ultralytics.com/models/yolo26/" target="_blank" rel="noopener">YOLO26n-cls</a>, by Ultralytics, AGPL-3.0.
      </template>
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
