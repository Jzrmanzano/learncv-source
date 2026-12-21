<script lang="ts">
// What a visitor teaches lasts for the visit, even across lessons, so it lives
// here, outside the component. It is never saved or sent anywhere.
import { shallowRef } from 'vue';
import { LABEL_COLORS } from './models/shared';

interface Example {
  /** The embedder's 1,024 numbers, scaled to length 1 */
  features: Float32Array;
  /** The picture as 32 × 32 gray, also 1,024 numbers of length 1 */
  pixels: Float32Array;
  /** A small copy of the picture, to show which example matched */
  thumb: string;
}
interface Thing { id: number; label: string; color: string; examples: Example[] }

let nextId = 1;
const things = shallowRef<Thing[]>([]);
function newThing(): Thing {
  const used = new Set(things.value.map(t => t.color));
  const color = LABEL_COLORS.find(c => !used.has(c)) ?? LABEL_COLORS[0];
  return { id: nextId, label: `Thing ${nextId++}`, color, examples: [] };
}
// One at a time, so the second sees the first's color as taken
things.value = [newThing()];
things.value = [...things.value, newThing()];
</script>

<script setup lang="ts">
import type { ImageEmbedder } from '@mediapipe/tasks-vision';
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue';
import { link } from '../router';
import { deviceText, loadEmbedder, type Loaded } from '../vision';
import { DIM, dot, flatMap, nearest, PIXEL_SIDE, pixelVector, place, unit, vote } from './lab/embed';
import LabStage from './lab/LabStage.vue';
import { drawTag, useStage } from './lab/stage';
import { signedBytes, two } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();

/** Examples taken per recording, the time between them, and the time to get ready first */
const RECORD = 20;
const RECORD_GAP_MS = 100;
const READY_MS = 1000;
const MAX_EXAMPLES = 60;
const MAX_THINGS = 5;
const THUMB_W = 96;
const GRAY = '#5b6474';

type Basis = 'features' | 'pixels';
const BASES: [Basis, string][] = [['features', 'Features'], ['pixels', 'Pixels']];

const fmt = (n: number) => n.toLocaleString('en-US');
const nameOf = (t: Thing) => t.label.trim() || 'Unnamed';

const canvas = useTemplateRef('canvas');
const liveGrid = useTemplateRef('liveGrid');
const matchGrid = useTemplateRef('matchGrid');
const embedder = shallowRef<Loaded<ImageEmbedder> | null>(null);
const loadError = ref('');
const basis = ref<Basis>('features');
/** The picture on the canvas, both ways; null when there is none */
const live = shallowRef<{ features: Float32Array; pixels: Float32Array } | null>(null);
/** A photo's small copy, in case it is added as an example */
let liveThumb = '';
const scratch = document.createElement('canvas');
const thumbCanvas = document.createElement('canvas');
let mode: 'VIDEO' | 'IMAGE' = 'VIDEO';
let busy = false; // true while the model changes settings and can't be asked

const k = computed(() => props.params.k);
const floor = computed(() => props.params.floor / 100);

const stage = useStage(canvas, () => props.stream, {
  async prepare(still) {
    const want = still ? 'IMAGE' : 'VIDEO';
    if (mode === want) return;
    mode = want;
    const m = embedder.value?.model;
    if (!m) return;
    busy = true;
    try {
      await m.setOptions({ runningMode: mode });
    } finally {
      busy = false;
    }
  },
  detect(c, still) {
    const m = embedder.value?.model;
    if (!m || busy || mode !== (still ? 'IMAGE' : 'VIDEO')) return;
    const r = stage.timed(() => (still ? m.embed(c) : m.embedForVideo(c, performance.now())));
    const f = r.embeddings[0]?.floatEmbedding;
    if (!f) return;
    live.value = { features: unit(f), pixels: pixelVector(c, scratch) };
    if (still) liveThumb = thumb(c);
    else record(c, performance.now());
  },
  draw,
  clear() {
    live.value = null;
    liveThumb = '';
    recording.value = null;
  },
});

/** A small copy of the bare picture; detect runs before anything is drawn over it */
function thumb(c: HTMLCanvasElement) {
  [thumbCanvas.width, thumbCanvas.height] = [THUMB_W, Math.round((THUMB_W * c.height) / c.width)];
  thumbCanvas.getContext('2d')!.drawImage(c, 0, 0, thumbCanvas.width, thumbCanvas.height);
  return thumbCanvas.toDataURL('image/jpeg', 0.8);
}

// Every example, in the way chosen to compare them

const bank = computed(() => {
  const owners: number[] = [], vectors: Float32Array[] = [], examples: Example[] = [];
  for (const t of things.value)
    for (const e of t.examples) {
      owners.push(t.id);
      vectors.push(e[basis.value]);
      examples.push(e);
    }
  return { owners, vectors, examples };
});
const taught = computed(() => things.value.filter(t => t.examples.length));
const thingOf = (id: number) => things.value.find(t => t.id === id)!;

const liveVector = computed(() => live.value?.[basis.value] ?? null);
/** The picture's similarity to every example: one dot product each */
const sims = computed(() => {
  const v = liveVector.value;
  return v ? bank.value.vectors.map(e => dot(e, v)) : [];
});
const matches = computed(() => nearest(sims.value, k.value));
const guess = computed(() => vote(matches.value, bank.value.owners, floor.value));
const guessed = computed(() => (guess.value ? thingOf(guess.value.owner) : null));
/** How similar the winner's own nearest example is */
const guessSim = computed(() => matches.value.find(m => bank.value.owners[m.index] === guess.value?.owner)?.similarity ?? 0);

/** Each taught thing's most similar example */
const bars = computed(() => taught.value.map(t => {
  let best = -Infinity;
  bank.value.owners.forEach((o, i) => {
    if (o === t.id && sims.value[i] > best) best = sims.value[i];
  });
  return { thing: t, best: sims.value.length ? best : null };
}));

const cards = computed(() => matches.value.map(m => {
  const t = thingOf(bank.value.owners[m.index]);
  return { ...m, thing: t, thumb: bank.value.examples[m.index].thumb, votes: m.similarity >= floor.value };
}));

const headline = computed(() => {
  if (!taught.value.length) return 'Nothing taught yet';
  if (!live.value) return 'No picture yet';
  return guessed.value ? nameOf(guessed.value) : 'No match';
});
const subline = computed(() => {
  const g = guess.value, n = Math.min(k.value, bank.value.vectors.length);
  if (!live.value || !n) return '';
  if (!g) return `None of the ${n} most similar ${n === 1 ? 'example reaches' : 'examples reach'} ${props.params.floor}%.`;
  const below = n - g.voters;
  return `${g.votes} of the ${n} most similar ${n === 1 ? 'example' : 'examples'}${below ? `, with ${below} below ${props.params.floor}%` : ''}`;
});

// Teaching: a thing is only its examples

const recording = ref<{ id: number; got: number; at: number } | null>(null);

function add(id: number, e: Example) {
  things.value = things.value.map(t => (t.id === id ? { ...t, examples: [...t.examples, e].slice(-MAX_EXAMPLES) } : t));
}

function teach(id: number) {
  if (stage.source.value === 'photo') {
    if (live.value && liveThumb) add(id, { ...live.value, thumb: liveThumb });
  } else if (stage.source.value === 'camera') {
    recording.value = { id, got: 0, at: performance.now() + READY_MS };
  }
}

/** Takes an example every RECORD_GAP_MS while a recording runs */
function record(c: HTMLCanvasElement, now: number) {
  const r = recording.value, v = live.value;
  if (!r || !v || now < r.at) return;
  add(r.id, { ...v, thumb: thumb(c) });
  r.got++;
  r.at = now + RECORD_GAP_MS;
  if (r.got >= RECORD) recording.value = null;
}

const rename = (id: number, label: string) => (things.value = things.value.map(t => (t.id === id ? { ...t, label } : t)));
const forget = (id: number) => (things.value = things.value.map(t => (t.id === id ? { ...t, examples: [] } : t)));
function remove(id: number) {
  if (recording.value?.id === id) recording.value = null;
  things.value = things.value.filter(t => t.id !== id);
}
function addThing() {
  if (things.value.length < MAX_THINGS) things.value = [...things.value, newThing()];
}

const teachLabel = computed(() => (stage.source.value === 'photo' ? 'Add this picture' : `Record ${RECORD}`));
const teachHint = computed(() => {
  const r = recording.value;
  if (r) return r.got ? `Recording ${r.got} of ${RECORD}…` : 'Get ready…';
  if (stage.source.value === 'camera')
    return `Hold a thing up and press Record: it takes ${RECORD} examples over ${(RECORD * RECORD_GAP_MS) / 1000} seconds. Move it a little as it records.`;
  if (stage.source.value === 'photo') return 'Adds the photo as one example of a thing.';
  return 'Turn on the camera or open a photo first.';
});

const banner = computed(() => {
  if (!stage.source.value || loadError.value) return '';
  if (!embedder.value) return 'Loading the image embedder…';
  const r = recording.value;
  if (r) return r.got ? `Recording ${nameOf(thingOf(r.id))}: ${r.got} of ${RECORD}` : `Get ready to show ${nameOf(thingOf(r.id))}…`;
  if (!taught.value.length) return stage.source.value === 'camera' ? 'Teach it a thing: hold it up and press Record below.' : 'Add this photo to a thing below.';
  return '';
});

// The flat map waits for a recording to finish, so it is not redrawn 20 times in two seconds
const mapBank = shallowRef(bank.value);
watch([bank, recording], () => {
  if (!recording.value) mapBank.value = bank.value;
});
const MAP_W = 320, MAP_H = 200, MAP_PAD = 12;
const map = computed(() => flatMap(mapBank.value.vectors));
const mapScale = computed(() => {
  const m = map.value;
  if (!m) return null;
  const pts = mapBank.value.vectors.map(v => place(v, m));
  const wide = Math.max(1e-9, ...pts.map(p => Math.abs(p[0]))), tall = Math.max(1e-9, ...pts.map(p => Math.abs(p[1])));
  // One scale for both directions, so the map is squeezed, never stretched
  const s = Math.min((MAP_W / 2 - MAP_PAD) / wide, (MAP_H / 2 - MAP_PAD) / tall);
  const at = (p: [number, number]): [number, number] => [MAP_W / 2 + p[0] * s, MAP_H / 2 - p[1] * s];
  return { at, dots: pts.map((p, i) => ({ xy: at(p), color: thingOf(mapBank.value.owners[i])?.color ?? GRAY })) };
});
const liveDot = computed(() => {
  const m = map.value, sc = mapScale.value, v = liveVector.value;
  if (!m || !sc || !v || v.length !== m.mean.length) return null;
  const [x, y] = sc.at(place(v, m));
  const cx = Math.min(MAP_W - 6, Math.max(6, x)), cy = Math.min(MAP_H - 6, Math.max(6, y));
  return { x: cx, y: cy, outside: cx !== x || cy !== y };
});

// The 1,024 numbers, drawn as a 32 × 32 square

function paintGrid(c: HTMLCanvasElement | null, v: Float32Array | null) {
  if (!c) return;
  const ctx = c.getContext('2d')!, img = ctx.createImageData(PIXEL_SIDE, PIXEL_SIDE);
  if (v) {
    let max = 0;
    for (const x of v) max = Math.max(max, Math.abs(x));
    for (let i = 0; i < Math.min(DIM, v.length); i++) {
      // Pixels in gray, so they look like the tiny picture they are; features in the signed colors of the readings
      const rgb = basis.value === 'pixels' ? Array<number>(3).fill(128 + (127 * v[i]) / (max || 1)) : signedBytes(v[i], max);
      img.data.set([...rgb, 255], i * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
}
const nearestVector = computed(() => (matches.value[0] ? bank.value.vectors[matches.value[0].index] : null));
watch([liveVector, nearestVector], () => {
  paintGrid(liveGrid.value, liveVector.value);
  paintGrid(matchGrid.value, nearestVector.value);
}, { flush: 'post' });

const sumText = computed(() => {
  const v = liveVector.value, m = matches.value[0];
  if (!v) return 'Show the model a picture to see its numbers.';
  if (!m) return `This picture's ${fmt(v.length)} numbers are ready.\nTeach it a thing to compare them with.`;
  const e = bank.value.vectors[m.index], t = thingOf(bank.value.owners[m.index]);
  const top = Array.from(v, (x, i) => ({ i, p: x * e[i] })).sort((a, b) => Math.abs(b.p) - Math.abs(a.p)).slice(0, 3);
  const n = (x: number) => (x < 0 ? '' : ' ') + x.toFixed(3);
  const rows = top.map(({ i }) => `#${String(i + 1).padEnd(5)}${n(v[i])} × ${n(e[i])} = ${n(v[i] * e[i])}`);
  return `This picture · its nearest example,\nwhich is ${nameOf(t)}. The 3 largest of\n${fmt(v.length)} products:\n\n${rows.join('\n')}\n…and ${fmt(v.length - 3)} more\n\n` +
    `sum = ${two(m.similarity)}, the similarity`;
});

function draw(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = ctx.canvas, r = recording.value;
  if (r && r.got) {
    ctx.lineWidth = 8;
    ctx.strokeStyle = thingOf(r.id).color;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }
  if (!live.value || !taught.value.length) return;
  const g = guessed.value;
  drawTag(ctx, g ? `${nameOf(g)}  ${two(guessSim.value)}` : 'no match', 12, 12, g ? g.color : GRAY);
}

// A photo is drawn once, so redraw it when the answer changes
watch([guess, guessSim, things], stage.redraw);

onMounted(async () => {
  try {
    const loaded = await loadEmbedder();
    await loaded.model.setOptions({ runningMode: mode }); // an earlier visit may have left it in photo mode
    embedder.value = loaded;
    await stage.showPhoto();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
});
</script>

<template>
  <section id="views" class="fig lab-bench my-0" aria-label="Teach it your own things">
    <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Compare pictures by">
      <span class="text-sm font-semibold text-ink-soft">Compare by</span>
      <button v-for="[id, label] in BASES" :key="id" type="button" class="btn" :aria-pressed="basis === id" @click="basis = id">{{ label }}</button>
    </div>
    <LabStage :source="stage.source.value" :input="stage.input" :banner="banner" ask="Show the model your things"
      ask-text="Turn on your camera, or open a photo."
      :device="deviceText('image embedder', embedder, loadError, 8)" :state="loadError ? 'error' : embedder ? 'ready' : 'loading'"
      :ms="stage.ms.value" :photo-error="stage.photoError.value" @photo="stage.openPhoto">
      <canvas ref="canvas" class="size-full object-contain" role="img"
        :aria-label="live && taught.length ? `The picture, read as ${guessed ? nameOf(guessed) : 'no match'}` : 'Camera or photo view'"></canvas>
    </LabStage>

    <div class="well grid gap-2 p-3">
      <ul class="grid gap-2" aria-label="Your things">
        <li v-for="(t, n) in things" :key="t.id" class="grid gap-1.5">
          <div class="flex items-center gap-2">
            <i class="size-3 shrink-0 rounded-full" :style="{ background: t.color }" aria-hidden="true"></i>
            <input :value="t.label" type="text" maxlength="20" autocomplete="off" :aria-label="`Name of thing ${n + 1}`"
              class="min-w-0 flex-1 rounded-md border border-line bg-white px-2 py-1 text-sm font-semibold focus:border-accent focus:outline-none"
              @input="rename(t.id, ($event.target as HTMLInputElement).value)">
            <span class="w-20 shrink-0 text-right text-xs text-ink-soft tabular-nums">{{ t.examples.length }} {{ t.examples.length === 1 ? 'example' : 'examples' }}</span>
            <button v-if="recording?.id === t.id" type="button" class="btn px-2.5 py-1" @click="recording = null">Stop</button>
            <button v-else type="button" class="btn btn-primary px-2.5 py-1"
              :disabled="!embedder || !stage.source.value || !!recording || (stage.source.value === 'photo' && !live)" @click="teach(t.id)">{{ teachLabel }}</button>
            <button type="button" class="btn px-2 py-1" :disabled="!t.examples.length || recording?.id === t.id" :aria-label="`Forget the examples of ${nameOf(t)}`"
              title="Forget its examples" @click="forget(t.id)">Clear</button>
            <button type="button" class="grid size-7 shrink-0 place-content-center rounded-full text-lg leading-none text-ink-soft hover:bg-surface-2 hover:text-ink"
              :aria-label="`Remove ${nameOf(t)}`" @click="remove(t.id)">×</button>
          </div>
          <div v-if="t.examples.length" class="flex gap-1 overflow-hidden pl-5" aria-hidden="true">
            <img v-for="(e, i) in t.examples.slice(-10).reverse()" :key="t.examples.length - i" :src="e.thumb" alt=""
              class="h-8 w-auto rounded-sm ring-1 ring-line">
          </div>
        </li>
      </ul>
      <div class="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
        <button type="button" class="btn px-2.5 py-1" :disabled="things.length >= MAX_THINGS" @click="addThing">Add a thing</button>
        <p class="text-sm" :class="recording ? 'font-semibold' : 'text-ink-soft'" aria-live="polite">{{ teachHint }}</p>
      </div>
      <p class="text-xs text-ink-soft">
        Your examples stay in this page until you leave it. They are never saved or sent anywhere.
      </p>
    </div>
  </section>

  <section class="fig lab-notes my-0" aria-label="What the embedder compared">
    <p class="flex min-h-[4.5rem] flex-wrap items-end gap-x-4 gap-y-1" aria-live="polite">
      <strong class="text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%]"
        :style="guessed ? { color: guessed.color } : undefined">{{ headline }}</strong>
      <span v-if="subline" class="pb-1.5 text-sm text-ink-soft">{{ subline }}</span>
    </p>

    <div>
      <h3 class="font-bold">How similar each thing is</h3>
      <ul v-if="bars.length" class="well mt-2 grid gap-2 p-3" aria-label="Most similar example of each thing">
        <li v-for="b in bars" :key="b.thing.id" class="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
          <span class="truncate font-semibold">{{ nameOf(b.thing) }}</span>
          <span class="relative h-3 rounded-full bg-surface-2">
            <span class="absolute inset-y-0 left-0 rounded-full transition-[width] duration-100"
              :style="{ width: `${Math.max(0, b.best ?? 0) * 100}%`, background: b.thing.color, opacity: (b.best ?? 0) >= floor ? 1 : 0.35 }"></span>
            <span class="absolute -inset-y-1 w-0.5 bg-ink" :style="{ left: `${floor * 100}%` }" aria-hidden="true"></span>
          </span>
          <span class="text-right font-mono tabular-nums">{{ b.best === null ? '–' : two(b.best) }}</span>
        </li>
      </ul>
      <p v-else class="well mt-2 px-3 py-6 text-center text-ink-soft">Teach it at least one thing to compare with.</p>
      <p class="mt-2 text-sm text-ink-soft">
        Each bar is the thing's single most similar example: 1 would be the same picture. The black line is the lowest
        similarity that still votes.
      </p>
    </div>

    <div class="grid grid-cols-1 gap-6 border-t border-line pt-5 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <div>
        <h3 class="font-bold">The most similar examples</h3>
        <p class="mt-2">The {{ k }} nearest of {{ fmt(bank.vectors.length) }}, in vote order. A faded one is below the line and does not vote.</p>
        <ol v-if="cards.length" class="mt-3 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
          <li v-for="(c, n) in cards" :key="n" class="well overflow-hidden transition-opacity" :class="c.votes ? '' : 'opacity-40'">
            <img :src="c.thumb" :alt="`Example ${n + 1}, ${nameOf(c.thing)}`" class="aspect-[4/3] w-full object-cover">
            <p class="flex items-baseline justify-between gap-1 px-2 py-1">
              <b class="truncate text-sm" :style="{ color: c.thing.color }">{{ nameOf(c.thing) }}</b>
              <span class="font-mono text-xs tabular-nums">{{ two(c.similarity) }}</span>
            </p>
          </li>
        </ol>
        <p v-else class="mt-3 text-ink-soft">They appear here once it has a picture and something to compare it with.</p>
      </div>
      <div class="grid content-start gap-3">
        <pre class="well min-h-44 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap" aria-live="off">{{ sumText }}</pre>
        <p class="text-sm text-ink-soft">
          Every list of numbers is scaled to length 1 first, so multiplying two lists number by number and adding up gives
          their similarity, from -1 to 1. This is cosine similarity.
        </p>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-6 border-t border-line pt-5 @2xl:grid-cols-2">
      <div>
        <h3 class="font-bold">{{ fmt(DIM) }} numbers per picture</h3>
        <div class="mt-3 grid grid-cols-2 gap-3">
          <figure class="grid gap-1">
            <canvas ref="liveGrid" :width="PIXEL_SIDE" :height="PIXEL_SIDE" class="aspect-square rounded-md bg-white ring-1 ring-line"
              role="img" :aria-label="`This picture's ${DIM} numbers, as a 32 by 32 square`"></canvas>
            <figcaption class="text-sm text-ink-soft">This picture</figcaption>
          </figure>
          <figure class="grid gap-1">
            <canvas ref="matchGrid" :width="PIXEL_SIDE" :height="PIXEL_SIDE" class="aspect-square rounded-md bg-white ring-1 ring-line"
              role="img" :aria-label="`The nearest example's ${DIM} numbers, as a 32 by 32 square`"></canvas>
            <figcaption class="text-sm text-ink-soft">Its nearest example</figcaption>
          </figure>
        </div>
        <p class="mt-3 text-[0.95rem]">
          <template v-if="basis === 'pixels'">
            Comparing by pixels, the numbers are the picture itself, shrunk to 32 × 32 and turned gray: a lighter square is a
            brighter pixel. Move a thing and every number changes.
          </template>
          <template v-else>
            Comparing by features, each number is one answer from the network's last layer, laid out 32 to a row: orange above
            zero, blue below. None of them is a pixel, and none was named by a person: the network learned them while learning
            to tell 1,000 kinds of things apart. To us they look like noise; what matters is which pictures share them.
          </template>
        </p>
      </div>
      <div>
        <h3 class="font-bold">Your examples on a map</h3>
        <svg :viewBox="`0 0 ${MAP_W} ${MAP_H}`" class="well mt-3 block h-auto w-full" role="img"
          :aria-label="mapScale ? `${bank.vectors.length} examples placed by their numbers, colored by thing` : 'No map yet'">
          <template v-if="mapScale">
            <circle v-for="(d, i) in mapScale.dots" :key="i" :cx="d.xy[0]" :cy="d.xy[1]" r="4" :fill="d.color" fill-opacity="0.75" />
            <g v-if="liveDot">
              <circle :cx="liveDot.x" :cy="liveDot.y" r="8" fill="none" stroke="#ffffff" stroke-width="5" />
              <circle :cx="liveDot.x" :cy="liveDot.y" r="8" fill="none" stroke="#0f1729" stroke-width="2.5" :stroke-dasharray="liveDot.outside ? '3 3' : undefined" />
            </g>
          </template>
          <text v-else :x="MAP_W / 2" :y="MAP_H / 2" text-anchor="middle" font-size="13" fill="#566173">Teach it 3 examples to draw the map</text>
        </svg>
        <p class="mt-3 text-[0.95rem]">
          Each dot is one example, the ring is the picture now. A flat map has room for 2 of the {{ fmt(DIM) }} directions, so
          it uses the 2 along which your examples differ most<template v-if="map">, which hold {{ Math.round(map.kept * 100) }}%
          of how much they differ</template>. Things the model tells apart land in separate clusters.
        </p>
      </div>
    </div>

    <div class="grid gap-5 border-t border-line pt-5 @2xl:grid-cols-2">
      <div>
        <h3 class="font-bold">Keep the backbone, drop the head</h3>
        <p class="mt-2 text-[0.95rem]">
          MobileNetV3 was trained to name 1,000 kinds of thing in about 1.3 million ImageNet photos. The image embedder is
          that network with its naming layer taken off, so it stops at the features: what the backbone in
          <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('models', 'model-families')">Model families</a>
          hands to a head. Here the head is no trained layer at all, just your examples and a vote.
        </p>
      </div>
      <div>
        <h3 class="font-bold">Why the examples, not a new head?</h3>
        <p class="mt-2 text-[0.95rem]">
          Training a head takes many pictures and some minutes. Comparing with examples takes neither: a new thing works the
          moment it has one example, and forgetting it is deleting them. The cost comes later, because every picture is
          compared with every example. The
          <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('lab', 'signs')">sign language letters</a>
          lab votes the same way, on hand points instead of features.
        </p>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Image embedder:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://developers.google.com/edge/mediapipe/solutions/vision/image_embedder" target="_blank" rel="noopener">MediaPipe Image Embedder</a>
      with MobileNetV3 Small, by Google, Apache License 2.0, trained on ImageNet.
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
