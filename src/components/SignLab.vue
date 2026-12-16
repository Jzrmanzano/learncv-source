<script setup lang="ts">
import type { HandLandmarker, HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { link } from '../router';
import { loadLetters, loadTaught, saveTaught, type Letters, type Taught } from '../signs';
import { smoothPoints, type P3 } from '../smoothing';
import { deviceText, loadHandTracker, type Loaded } from '../vision';
import HandShape from './lab/HandShape.vue';
import LabStage from './lab/LabStage.vue';
import { mirror, nearest, SIZE, toShape, typical, vote } from './lab/nearest';
import { drawSkeleton } from './lab/skeleton';
import { drawTag, useStage } from './lab/stage';
import { INK } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();
const emit = defineEmits<{ camera: [] }>();

/** How long a sign must be held before it is typed */
const HOLD_MS = 800;
/** Examples taken per recording, the time between them, and the time to get ready first */
const RECORD = 20;
const RECORD_GAP_MS = 100;
const READY_MS = 1200;
const SMOOTHING = 0.5;
const MAX_TYPED = 40;

const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (d: number) => `${(d * 100).toFixed(1)}%`;
const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

const canvas = useTemplateRef('canvas');
const tracker = shallowRef<Loaded<HandLandmarker> | null>(null);
const loadError = ref('');
const letters = shallowRef<Letters | null>(null);
const lettersError = ref('');
const useLetters = ref(true);
const taught = ref<Taught[]>(loadTaught());
const saved = ref(true);
/** The hand's 21 points in canvas pixels, or null when there is no hand */
const pts = shallowRef<P3[] | null>(null);
let mode: 'VIDEO' | 'IMAGE' = 'VIDEO';
let busy = false; // true while the model changes settings and can't be asked

const stage = useStage(canvas, () => props.stream, {
  async prepare(still) {
    const want = still ? 'IMAGE' : 'VIDEO';
    if (mode !== want) {
      mode = want;
      await applyOptions();
    }
  },
  detect(c, still) {
    const t = tracker.value?.model;
    if (!t || busy || mode !== (still ? 'IMAGE' : 'VIDEO')) return;
    take(stage.timed(() => (still ? t.detect(c) : t.detectForVideo(c, performance.now()))), still);
  },
  draw,
  clear() {
    pts.value = null;
    resetHold();
  },
});

// Everything a hand is compared with: the letters first, then the visitor's own signs
const bank = computed(() => {
  const L = useLetters.value ? letters.value : null;
  const mine = taught.value.flatMap(t => t.shapes.map(s => ({ label: t.label, s })));
  const firstMine = L ? L.labels.length : 0;
  const shapes = new Float32Array((firstMine + mine.length) * SIZE);
  if (L) shapes.set(L.shapes);
  mine.forEach((m, i) => shapes.set(m.s, (firstMine + i) * SIZE));
  return { labels: [...(L?.labels ?? []), ...mine.map(m => m.label)], shapes, firstMine };
});
const examples = computed(() => bank.value.labels.length);
const k = computed(() => props.params.k);
const limit = computed(() => props.params.limit / 100);

const shape = computed(() => pts.value && toShape(pts.value));
const near = computed(() => (shape.value ? nearest(bank.value.shapes, shape.value, k.value) : []));
const guess = computed(() => vote(near.value, bank.value.labels, limit.value));

const cards = computed(() => near.value.map(n => {
  const b = bank.value, s = b.shapes.subarray(n.index * SIZE, (n.index + 1) * SIZE);
  return {
    ...n,
    label: b.labels[n.index],
    mine: n.index >= b.firstMine,
    votes: n.distance <= limit.value,
    // An example that matched the mirrored hand is drawn mirrored, so it lines up with the hand as you see it
    shape: n.mirrored ? mirror(s) : s,
  };
}));

/**
 * Flips a shape if needed so it looks like a right hand in the mirrored camera
 * view, palm toward the camera: index finger side on the left. With the wrist
 * at 0, 0, the sign of this cross product says which side that is.
 */
const asRightHand = (s: Float32Array) => (s[10] * s[35] - s[11] * s[34] < 0 ? mirror(s) : s);

const chart = computed(() => {
  const L = useLetters.value ? letters.value : null;
  const tiles = (L?.letters ?? []).map((label, n) => ({
    key: `letter-${label}`, label, count: L!.counts[n], mine: false, moves: label === 'J' || label === 'Z',
    shape: asRightHand(L!.shapes.subarray(L!.typical[n] * SIZE, (L!.typical[n] + 1) * SIZE)),
  }));
  for (const t of taught.value) {
    const flat = Float32Array.from(t.shapes.flat()), i = typical(flat, t.shapes.map((_, j) => j));
    tiles.push({ key: `mine-${t.label}`, label: t.label, count: t.shapes.length, mine: true, moves: false, shape: asRightHand(flat.subarray(i * SIZE, (i + 1) * SIZE)) });
  }
  return tiles;
});

const headline = computed(() => guess.value?.label ?? (shape.value ? 'No match' : 'No hand yet'));
/** A letter fills the space; a taught sign's name or a status line has to fit beside the subline */
const headlineSize = computed(() => (headline.value.length <= 2 ? 'text-7xl' : headline.value.length <= 8 ? 'text-4xl' : 'text-3xl'));
const subline = computed(() => {
  const g = guess.value;
  if (!shape.value) return '';
  if (!examples.value) return 'There is nothing to compare it with.';
  if (!g) return `None of the ${k.value} nearest is within ${props.params.limit}% of your hand's shape.`;
  const far = k.value - g.voters;
  return `${g.votes} of the ${k.value} nearest ${k.value === 1 ? 'example' : 'examples'}${far ? `, with ${far} too far to vote` : ''}`;
});

const readout = computed(() => {
  if (!examples.value) return 'Nothing to compare with. Turn the built-in letters back on, or teach it a sign.';
  if (!shape.value) return `${fmt(examples.value)} examples are ready.\nShow a hand to see the nearest.`;
  const width = Math.min(12, Math.max(...cards.value.map(c => c.label.length)));
  const rows = cards.value.map((c, n) =>
    `${String(n + 1).padStart(2)}. ${c.label.slice(0, 12).padEnd(width)} ${pct(c.distance).padStart(6)}${c.mirrored ? '  mirrored' : ''}${c.votes ? '' : '  too far'}`);
  const tally = new Map<string, number>();
  for (const c of cards.value) if (c.votes) tally.set(c.label, (tally.get(c.label) ?? 0) + 1);
  const votes = [...tally].map(([label, n]) => `${label} ${n}`).join(', ');
  return `Nearest ${k.value} of ${fmt(examples.value)} examples,\neach compared as is and mirrored:\n\n${rows.join('\n')}\n\n` +
    `Limit ${props.params.limit}%. ${guess.value ? `Votes: ${votes}\n-> ${guess.value.label}` : 'No votes, no answer.'}`;
});

const banner = computed(() => {
  if (!stage.source.value || loadError.value) return '';
  if (!tracker.value) return 'Loading the hand model…';
  if (pts.value) return '';
  return stage.source.value === 'camera'
    ? 'No hand found. Hold one hand up, palm toward the camera, in good light.'
    : 'No hand found in this photo.';
});

// Holding a sign types it

const typed = ref('');
/** How far the current sign is toward being typed, 0 to 1 */
const holding = ref(0);
/** The sign just typed, so its square in the chart can flash */
const flash = ref<string | null>(null);
let flashTimer = 0;
let held: string | null = null, heldSince = 0, typedLast: string | null = null;

function resetHold() {
  held = typedLast = null;
  holding.value = 0;
}

function holdToType(now: number) {
  const label = guess.value?.label ?? null;
  if (!pts.value) typedLast = null; // taking the hand away lets the same sign be typed again
  if (label !== held) [held, heldSince] = [label, now];
  if (!label || label === typedLast || recording.value) return void (holding.value = 0);
  holding.value = Math.min(1, (now - heldSince) / HOLD_MS);
  if (holding.value < 1) return;
  type(label.length > 1 ? `${typed.value && !typed.value.endsWith(' ') ? ' ' : ''}${label} ` : label);
  typedLast = label;
  holding.value = 0;
  flash.value = label;
  clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => (flash.value = null), 450);
}

/** The chart square of the sign being read fills from the bottom as it is held, then flashes once it is typed */
function squareStyle(label: string) {
  if (label === flash.value) return { background: 'var(--color-accent)', color: '#ffffff' };
  if (label !== guess.value?.label) return undefined;
  const p = `${Math.round(holding.value * 100)}%`;
  return { background: `linear-gradient(to top, var(--color-accent-soft) ${p}, #ffffff ${p})` };
}

const messageHint = computed(() => {
  if (stage.source.value === 'camera') return `Hold a sign until its square in the chart fills, about ${HOLD_MS / 1000} seconds. For a double letter, lower your hand out of view between the two.`;
  if (stage.source.value === 'photo') return 'Spelling needs the camera: a photo holds one sign.';
  return 'Turn on the camera, then hold signs to spell a message.';
});

const type = (text: string) => (typed.value = (typed.value + text).slice(-MAX_TYPED));

// Teaching: a new sign is only more examples

const newLabel = ref('');
const name = computed(() => newLabel.value.trim());
const recording = ref<{ label: string; shapes: number[][]; at: number } | null>(null);
const rounded = (s: Float32Array) => Array.from(s, v => Math.round(v * 1000) / 1000);

function addExamples(label: string, shapes: number[][]) {
  const sign = taught.value.find(t => t.label === label);
  if (sign) sign.shapes.push(...shapes);
  else taught.value.push({ label, shapes });
}

function teach() {
  if (!name.value) return;
  if (stage.source.value === 'photo') {
    if (shape.value) addExamples(name.value, [rounded(shape.value)]);
  } else if (stage.source.value === 'camera') {
    recording.value = { label: name.value, shapes: [], at: performance.now() + READY_MS };
  }
}

/** Takes an example every RECORD_GAP_MS while a recording runs and a hand is in view */
function record(now: number) {
  const r = recording.value;
  if (!r || !shape.value || now < r.at) return;
  r.shapes.push(rounded(shape.value));
  r.at = now + RECORD_GAP_MS;
  if (r.shapes.length < RECORD) return;
  addExamples(r.label, r.shapes);
  recording.value = null;
}

const forget = (label: string) => (taught.value = taught.value.filter(t => t.label !== label));

const teachButton = computed(() => (stage.source.value === 'photo' ? 'Add this hand' : `Record ${RECORD}`));
const teachHint = computed(() => {
  const r = recording.value;
  if (r) return r.shapes.length ? `Recording ${r.shapes.length} of ${RECORD}…` : shape.value ? 'Get ready…' : 'Show your hand to start.';
  if (stage.source.value === 'camera')
    return `Hold the sign up: it takes ${RECORD} examples over ${(RECORD * RECORD_GAP_MS) / 1000} seconds. Tilt it a little as it records, for variety.`;
  if (stage.source.value === 'photo') return shape.value ? 'Adds the hand in this photo as one example.' : 'This photo has no hand to add.';
  return 'Turn on the camera or open a photo first.';
});

watch(taught, v => (saved.value = saveTaught(v)), { deep: true });
watch(() => props.stream, () => (recording.value = null));

function take(r: HandLandmarkerResult, still: boolean) {
  const { width: w, height: h } = canvas.value!;
  const raw = r.landmarks[0]?.map((m): P3 => [m.x * w, m.y * h, m.z]) ?? null;
  pts.value = raw && (still ? raw : smoothPoints(pts.value, raw, SMOOTHING));
  if (still) return;
  const now = performance.now();
  record(now);
  holdToType(now);
}

function draw(ctx: CanvasRenderingContext2D) {
  const p = pts.value;
  if (!p) return;
  drawSkeleton(ctx, p);
  const g = guess.value;
  drawTag(ctx, g ? `${g.label}  ${g.votes} of ${k.value}` : 'no match', p[0][0] - 40, p[0][1] + 14, g ? INK : '#5b6474');
}

// A photo is drawn once, so redraw it when the answer changes
watch(guess, stage.redraw);

/** Sends the running mode to the model; one hand, at the usual palm score */
async function applyOptions() {
  const t = tracker.value?.model;
  if (!t) return;
  busy = true;
  try {
    await t.setOptions({ runningMode: mode, numHands: 1, minHandDetectionConfidence: 0.5 });
  } finally {
    busy = false;
  }
  pts.value = null;
}

onUnmounted(() => clearTimeout(flashTimer));

onMounted(async () => {
  loadLetters().then(l => (letters.value = l), err => (lettersError.value = message(err)));
  try {
    tracker.value = await loadHandTracker();
    await applyOptions();
    await stage.showPhoto();
  } catch (err) {
    loadError.value = message(err);
  }
});
</script>

<template>
  <section id="views" class="fig my-0" aria-label="Reading sign language letters">
    <!-- The desk: everything used while signing fits beside the camera -->
    <div class="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
      <div class="grid gap-3">
        <LabStage :source="stage.source.value" :banner="banner" ask="Show the model a letter"
          ask-text="Turn on your camera and sign a letter, or open a photo of a hand signing one."
          :device="deviceText('hand model', tracker, loadError)" :state="loadError ? 'error' : tracker ? 'ready' : 'loading'"
          :ms="stage.ms.value" :photo-error="stage.photoError.value" @camera="emit('camera')" @photo="stage.openPhoto">
          <canvas ref="canvas" class="size-full object-contain" role="img"
            :aria-label="pts ? `Hand with 21 points, read as ${guess ? guess.label : 'no match'}` : 'Camera or photo view'"></canvas>
        </LabStage>
        <p v-if="lettersError" role="alert" class="font-semibold text-bad">The letter examples did not load: {{ lettersError }}</p>

        <form class="well grid gap-2.5 p-3 sm:p-4" aria-labelledby="teach-title" @submit.prevent="teach">
          <p class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span id="teach-title" class="font-bold">Teach it a sign</span>
            <span class="text-sm text-ink-soft">There is no training to wait for: a new sign is just more examples.</span>
          </p>
          <div class="flex gap-2">
            <label for="sign-name" class="sr-only">Name of the sign</label>
            <input id="sign-name" v-model="newLabel" type="text" maxlength="24" autocomplete="off" placeholder="Name it, such as Salamat"
              :disabled="!!recording" class="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2 focus:border-accent focus:outline-none">
            <button v-if="recording" type="button" class="btn px-4 py-2" @click="recording = null">Stop</button>
            <button v-else type="submit" class="btn btn-primary px-4 py-2"
              :disabled="!name || !tracker || !stage.source.value || (stage.source.value === 'photo' && !shape)">{{ teachButton }}</button>
          </div>
          <p class="text-sm" :class="recording ? 'font-semibold' : 'text-ink-soft'" aria-live="polite">{{ teachHint }}</p>
          <ul v-if="taught.length" class="flex flex-wrap gap-1.5" aria-label="Your signs">
            <li v-for="t in taught" :key="t.label" class="flex items-center gap-1.5 rounded-full bg-surface-2 py-0.5 pr-0.5 pl-3 text-sm">
              <b class="max-w-40 truncate">{{ t.label }}</b>
              <span class="text-ink-soft">{{ t.shapes.length }} examples</span>
              <button type="button" class="grid size-6 place-content-center rounded-full text-base leading-none text-ink-soft hover:bg-white hover:text-ink"
                :aria-label="`Remove ${t.label}`" @click="forget(t.label)">×</button>
            </li>
          </ul>
          <p class="text-xs text-ink-soft">
            {{ saved ? 'Your signs are kept in this browser only, as numbers, never as pictures.' : 'This browser would not save your signs, so they last until you leave the page.' }}
          </p>
        </form>
      </div>

      <div class="grid content-start gap-4">
        <p class="flex min-h-[4.5rem] flex-wrap items-end gap-x-4 gap-y-1">
          <strong class="leading-[0.85] font-bold tracking-[-0.03em] [font-stretch:112%] break-all" :class="headlineSize" aria-live="polite">{{ headline }}</strong>
          <span v-if="subline" class="pb-1 text-sm text-ink-soft">{{ subline }}</span>
        </p>

        <div class="grid gap-2">
          <output class="well block min-h-14 px-3 py-2.5 font-mono text-2xl tracking-wider break-all" aria-label="Your message">
            <template v-if="typed">{{ typed }}<span class="text-accent" aria-hidden="true">▏</span></template>
            <span v-else class="text-base tracking-normal text-ink-soft">Your message appears here.</span>
          </output>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn px-3 py-1.5" @click="type(' ')">Space</button>
            <button type="button" class="btn px-3 py-1.5" :disabled="!typed" @click="typed = typed.slice(0, -1)">Delete</button>
            <button type="button" class="btn px-3 py-1.5" :disabled="!typed" @click="typed = ''">Clear</button>
          </div>
          <p class="text-sm text-ink-soft">{{ messageHint }}</p>
        </div>

        <div class="grid gap-2">
          <p class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span class="font-bold">The signs it knows</span>
            <label class="flex items-center gap-1.5 text-sm">
              <input v-model="useLetters" type="checkbox" class="size-4 accent-accent">
              Built-in ASL letters
            </label>
          </p>
          <div v-if="chart.length" class="overflow-hidden rounded-xl bg-white ring-1 ring-line">
            <!-- One sheet, like a printed chart. The last column's and row's borders sit under the clipped edge. -->
            <ul class="-mr-px -mb-px grid grid-cols-7 sm:grid-cols-[repeat(13,minmax(0,1fr))] md:grid-cols-7">
              <li v-for="t in chart" :key="t.key" class="relative border-r border-b border-line px-1 pt-1 pb-1.5 text-center transition-colors"
                :class="[t.label === guess?.label ? 'z-10 ring-2 ring-accent ring-inset' : '', t.mine ? 'col-span-2' : '']" :style="squareStyle(t.label)"
                :title="t.mine ? `${t.label}: your sign, ${t.count} examples` : `${t.label}: ${t.count} examples`">
                <!-- Your signs take two columns so their names fit; the drawing stays the letters' size -->
                <div class="mx-auto aspect-square" :class="t.mine ? 'w-[calc(50%-0.25rem)]' : ''"><HandShape :shape="t.shape" :label="`${t.label}, a typical example`" /></div>
                <!-- Notes share the letter's line, so every row of the chart stays the same height -->
                <p class="flex items-baseline justify-center gap-1 leading-tight">
                  <b class="min-w-0 truncate text-[0.95rem]">{{ t.label }}</b>
                  <span v-if="t.moves || t.mine" class="hidden shrink-0 text-[0.6rem] opacity-75 lg:inline">{{ t.moves ? 'moves' : 'yours' }}</span>
                </p>
              </li>
            </ul>
          </div>
          <p v-else class="well px-3 py-6 text-center text-ink-soft">
            {{ useLetters && !lettersError ? 'Loading the letters…' : 'No signs yet. Teach it one, or turn the built-in letters on.' }}
          </p>
          <p class="text-sm text-ink-soft">
            Each drawing is the most typical example, the one nearest all the others, shown as your right hand looks in the camera
            view. J and Z are traced in the air, so one frame catches only a moment of them.
          </p>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-6 border-t border-line pt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <div>
        <h3 class="font-bold">The nearest examples</h3>
        <p class="mt-2">
          Your hand in gray, each example in color, after both are moved and scaled the same way. A faded one is past the
          limit and does not vote.
        </p>
        <div v-if="cards.length" class="mt-3 overflow-hidden rounded-xl bg-white ring-1 ring-line">
          <ol class="-mr-px -mb-px grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))]">
            <li v-for="(c, n) in cards" :key="n" class="border-r border-b border-line p-2 transition-opacity" :class="c.votes ? '' : 'opacity-40'">
              <div class="aspect-square">
                <HandShape :shape="c.shape" :under="shape" :label="`Example ${n + 1}: ${c.label}, ${pct(c.distance)} away`" />
              </div>
              <p class="mt-1 flex items-baseline justify-between gap-1">
                <b class="truncate">{{ c.label }}</b><span class="font-mono text-xs tabular-nums">{{ pct(c.distance) }}</span>
              </p>
              <p class="min-h-4 text-xs text-ink-soft">{{ [c.mirrored && 'mirrored', c.mine && 'yours', !c.votes && 'too far'].filter(Boolean).join(', ') }}</p>
            </li>
          </ol>
        </div>
        <p v-else class="mt-3 text-ink-soft">They appear here once the model finds a hand.</p>
      </div>
      <div class="grid content-start gap-3">
        <pre class="well min-h-44 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap">{{ readout }}</pre>
        <p class="text-sm text-ink-soft">
          Distances are in hand sizes: at 6%, a point sits on average 6% of the hand's size away from its partner in the example.
        </p>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-6 border-t border-line pt-5 lg:grid-cols-2">
      <div>
        <h3 class="font-bold">How it reads a sign</h3>
        <ol class="mt-3 grid list-decimal gap-2 pl-5">
          <li>The hand model from Tracking a hand places 21 points on your hand.</li>
          <li>
            The points move so the wrist sits at 0, 0, and are scaled to one size, so a hand near the camera or far from it
            gives the same numbers. They are not turned upright, because turning changes the letter: H is U held sideways.
          </li>
          <li>
            That makes 42 numbers. They are compared with each example's 42 numbers, and again mirrored, so a left hand
            matches examples signed with a right one.
          </li>
          <li>The {{ k }} nearest {{ k === 1 ? 'example votes' : 'examples vote' }}, leaving out any past the limit. If none is near enough, there is no answer.</li>
        </ol>
      </div>
      <div class="grid content-start gap-3">
        <p class="well px-4 py-3 font-mono text-[0.8rem] leading-relaxed">
          {{ fmt(examples) }} examples × 2 ways<br>= {{ fmt(examples * 2) }} comparisons of 42 numbers, every frame
        </p>
        <p v-if="letters">
          Tested on its own letters, each of the {{ fmt(letters.labels.length) }} hidden in turn and named by the rest, k = {{ k }}
          gets <b class="font-semibold">{{ pct(letters.accuracy[k]) }}</b> right. Expect less for your hand, which none of
          them came from.
        </p>
        <p class="rounded-xl border border-line bg-white p-3">
          <strong class="font-semibold">One hand, one moment.</strong>
          Fingerspelling is a small part of ASL. Most signs move, and many use both hands and the face, which a single frame
          of one hand cannot show. Reading them takes a model that watches the whole body over a sequence of frames.
        </p>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Letter examples:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://huggingface.co/datasets/sid220/asl-now-fingerspelling" target="_blank" rel="noopener">ASLNow! fingerspelling dataset</a>
      by Sidney Trzepacz, MIT License: hands recorded by several people with the same hand model, turned into shapes for this
      lesson. Hand model: MediaPipe Hand Landmarker by Google, Apache License 2.0.
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
