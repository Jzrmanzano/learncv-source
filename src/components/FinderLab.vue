<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { stopCamera } from '../camera';
import { downloadSize, finderProgress, finderReady, GRID, INPUT, loadFinder, PATCHES, search, sigmoid, type Search } from '../finder';
import { link } from '../router';
import { boxAt } from './lab/boxes';
import LabStage from './lab/LabStage.vue';
import { bestPhrase, explain, judge, rowCol, topPatch, type Judged } from './lab/patches';
import { drawTag, useStage } from './lab/stage';
import { LABEL_COLORS, two } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();

const MAX_PHRASES = 8;
const EXAMPLES = ['a cup, a mug, a tumbler', 'earbuds, a charging case, a computer mouse', 'a hand, a face, glasses'];

/** One search, with the size of the picture it ran on */
interface Answer { s: Search; width: number; height: number }

const canvas = useTemplateRef('canvas');
const grid = useTemplateRef('grid');
const size = ref(0);
const starting = ref(false);
const loadError = ref('');
const query = ref('a cup, a phone, a pen');
const answer = shallowRef<Answer | null>(null);
const searching = ref(false);
const searchError = ref('');
const showDuplicates = ref(true);
/** The patch and phrase the readout explains, once picked by hand */
const followed = ref<{ patch: number; q: number } | null>(null);
/** The phrase the patch grid shows */
const gridQ = ref(0);
/** Counts pictures, so the grid redraws when the picture changes */
const pictureNo = ref(0);

// The model reads this copy of the picture, not the canvas, which has boxes drawn over it
const bare = document.createElement('canvas');
let generation = 0; // goes up when the picture changes, so an older search's answer is thrown away
let again = false; // a search was asked for while another was running

const stage = useStage(canvas, () => props.stream, {
  async prepare() {},
  detect(c, still) {
    if (!still) return; // the camera is only a viewfinder here: one search takes most of a second
    [bare.width, bare.height] = [c.width, c.height];
    bare.getContext('2d')!.drawImage(c, 0, 0);
    pictureNo.value++;
    find();
  },
  draw: drawBoxes,
  clear() {
    generation++;
    answer.value = null;
    followed.value = null;
    searchError.value = '';
  },
});

const phrases = computed(() => [...new Set(query.value.split(/[,\n]/).map(p => p.trim()).filter(Boolean))]);
const asked = computed(() => phrases.value.slice(0, MAX_PHRASES));
const pictured = computed(() => pictureNo.value > 0 && stage.source.value === 'photo');

/** Asks the model about the current picture and words. Runs one search at a time. */
async function find() {
  const f = finderReady.value;
  if (!f || !pictured.value || !asked.value.length) return;
  if (searching.value) return void (again = true);
  searching.value = true;
  searchError.value = '';
  const gen = generation, words = asked.value, width = bare.width, height = bare.height;
  try {
    const start = performance.now();
    const s = await search(f, bare, words);
    if (gen === generation) {
      stage.ms.value = performance.now() - start;
      answer.value = { s, width, height };
      followed.value = null;
      gridQ.value = kept.value[0]?.q ?? 0;
    }
  } catch (err) {
    searchError.value = err instanceof Error ? err.message : String(err);
  } finally {
    searching.value = false;
  }
  if (again) {
    again = false;
    await find();
  }
}

async function startLoad() {
  loadError.value = '';
  starting.value = true;
  try {
    await loadFinder();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  } finally {
    starting.value = false;
  }
}
const loading = computed(() => starting.value || !!finderProgress.value);
const mb = (bytes: number) => Math.round(bytes / 1e6);

async function takePicture() {
  stage.keepStill(await stage.snapshot());
  stopCamera(); // the still takes the camera's place
}

function useExample(words: string) {
  query.value = words;
  find();
}

const threshold = computed(() => props.params.score / 100);
const overlap = computed(() => props.params.overlap / 100);
const judged = computed(() => {
  const a = answer.value;
  return a ? judge(a.s, a.width, a.height, threshold.value, overlap.value) : [];
});
const kept = computed(() => judged.value.filter(b => b.status === 'kept'));
const duplicates = computed(() => judged.value.filter(b => b.status === 'duplicate'));
const visible = computed(() => (showDuplicates.value ? judged.value : kept.value));
const gq = computed(() => Math.min(gridQ.value, (answer.value?.s.phrases.length ?? 1) - 1));

/** The box the readout explains: the one picked by hand, else the top kept box, else the best patch for the grid's phrase */
const focus = computed<Judged | null>(() => {
  const a = answer.value;
  if (!a) return null;
  const top = kept.value[0];
  const f = followed.value ?? (top ? { patch: top.patch, q: top.q } : { patch: topPatch(a.s, gq.value), q: gq.value });
  return explain(a.s, judged.value, f.patch, f.q, a.width, a.height);
});

/** Each phrase's best patch anywhere in the picture, and how many boxes it kept */
const words = computed(() => {
  const a = answer.value;
  if (!a) return [];
  return a.s.phrases.map((phrase, q) => {
    const top = topPatch(a.s, q), best = explain(a.s, judged.value, top, q, a.width, a.height);
    const boxes = kept.value.filter(b => b.q === q).length;
    // Scored high enough, yet no box: its best patch voted for another phrase
    const lost = !boxes && best.status === 'outvoted' && best.score >= threshold.value;
    return { phrase, q, top, score: best.score, boxes, winner: lost ? a.s.phrases[bestPhrase(a.s, top)] : '' };
  });
});

function pickWord(q: number) {
  const a = answer.value;
  if (!a) return;
  gridQ.value = q;
  followed.value = { patch: topPatch(a.s, q), q };
}

function follow(b: Judged | null) {
  followed.value = b && { patch: b.patch, q: b.q };
  if (b) gridQ.value = b.q;
}

function pick(e: PointerEvent) {
  const { x, y } = stage.toCanvas(e);
  follow(boxAt(x, y, visible.value));
}

const colorOf = (q: number) => LABEL_COLORS[q % LABEL_COLORS.length];
const pct = (score: number) => `${Math.round(score * 100)}%`;

function outline(ctx: CanvasRenderingContext2D, b: Judged, width: number, color: string, dash: number[] = []) {
  ctx.setLineDash(dash);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  ctx.setLineDash([]);
}

function drawBoxes(ctx: CanvasRenderingContext2D) {
  if (!answer.value) return;
  const f = focus.value;
  if (showDuplicates.value) {
    ctx.globalAlpha = 0.75;
    for (const b of duplicates.value) outline(ctx, b, 1.5, colorOf(b.q), [6, 5]);
    ctx.globalAlpha = 1;
  }
  for (const b of kept.value) {
    outline(ctx, b, 4.5, 'rgb(255 255 255 / 0.8)'); // a white edge keeps the color readable on any background
    outline(ctx, b, 2.5, colorOf(b.q));
    if (b !== f) drawTag(ctx, `${b.label} ${pct(b.score)}`, b.x - 1.25, b.y - 21, colorOf(b.q));
  }
  if (!f) return;
  // The patch the box came from: every box belongs to one of the 576 patches
  const [row, col] = rowCol(f.patch), cw = ctx.canvas.width / GRID, ch = ctx.canvas.height / GRID;
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = colorOf(f.q);
  ctx.fillRect(col * cw, row * ch, cw, ch);
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(col * cw, row * ch, cw, ch);
  outline(ctx, f, 7, '#ffffff');
  outline(ctx, f, 4, colorOf(f.q), f.status === 'kept' ? [] : [10, 6]);
  drawTag(ctx, `${f.label} ${pct(f.score)}`, f.x - 2, f.y - 22, colorOf(f.q));
}

// The patch grid: the picture stretched to a square, as the model sees it, dimmed where a patch matches the words poorly
const CELL = 16, SIDE = GRID * CELL;

function drawGrid() {
  const g = grid.value;
  if (!g) return;
  const ctx = g.getContext('2d')!;
  ctx.clearRect(0, 0, SIDE, SIDE);
  if (!pictured.value) return;
  ctx.drawImage(bare, 0, 0, SIDE, SIDE);
  const a = answer.value;
  if (a) {
    const n = a.s.phrases.length, q = gq.value;
    // Brightness is relative to the best patch, but never lights up patches that are all far below the threshold
    let top = threshold.value;
    for (let p = 0; p < PATCHES; p++) top = Math.max(top, sigmoid(a.s.logits[p * n + q]));
    for (let p = 0; p < PATCHES; p++) {
      const [row, col] = rowCol(p), t = sigmoid(a.s.logits[p * n + q]) / top;
      ctx.fillStyle = `rgb(15 23 41 / ${0.72 * (1 - Math.sqrt(t))})`;
      ctx.fillRect(col * CELL, row * CELL, CELL, CELL);
    }
  }
  ctx.strokeStyle = 'rgb(255 255 255 / 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < GRID; i++) {
    ctx.moveTo(i * CELL + 0.5, 0);
    ctx.lineTo(i * CELL + 0.5, SIDE);
    ctx.moveTo(0, i * CELL + 0.5);
    ctx.lineTo(SIDE, i * CELL + 0.5);
  }
  ctx.stroke();
  const f = focus.value;
  if (f) {
    const [row, col] = rowCol(f.patch);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(col * CELL + 1, row * CELL + 1, CELL - 2, CELL - 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = colorOf(f.q);
    ctx.strokeRect(col * CELL + 1, row * CELL + 1, CELL - 2, CELL - 2);
  }
}

function pickPatch(e: PointerEvent) {
  const g = grid.value;
  if (!answer.value || !g) return;
  const r = g.getBoundingClientRect();
  const col = Math.floor(((e.clientX - r.left) / r.width) * GRID), row = Math.floor(((e.clientY - r.top) / r.height) * GRID);
  if (col >= 0 && col < GRID && row >= 0 && row < GRID) followed.value = { patch: row * GRID + col, q: gq.value };
}

/** Arrow keys walk the grid one patch at a time */
function stepPatch(e: KeyboardEvent) {
  const step = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, number[]>)[e.key];
  if (!step || !focus.value) return;
  e.preventDefault();
  const [row, col] = rowCol(focus.value.patch), keep = (v: number) => Math.min(GRID - 1, Math.max(0, v));
  followed.value = { patch: keep(row + step[0]) * GRID + keep(col + step[1]), q: gq.value };
}

const banner = computed(() => {
  const src = stage.source.value;
  if (!src) return '';
  if (!finderReady.value) return loading.value ? 'Downloading the model…' : 'Download the model below to search this picture.';
  if (src === 'camera') return 'Frame what you want to find, then take a picture.';
  if (searchError.value) return '';
  if (!asked.value.length) return 'Type what to look for below the picture.';
  if (searching.value) return `Looking for ${asked.value.join(', ')}…`;
  if (answer.value && !kept.value.length) return `Nothing scored ${props.params.score}% or more. Lower the threshold, or try other words.`;
  return '';
});

const headline = computed(() => {
  const n = kept.value.length;
  if (n) return `${n} ${n === 1 ? 'box' : 'boxes'}`;
  if (answer.value) return `Nothing at ${props.params.score}% or more`;
  if (searching.value) return 'Searching…';
  return pictured.value ? 'Nothing searched yet' : 'No picture yet';
});

const deviceLine = computed(() => {
  if (loadError.value) return `The word model did not load: ${loadError.value}`;
  const f = finderReady.value;
  if (f) return f.device === 'GPU' ? 'Running on your graphics card' : 'Running on your processor, which is much slower';
  const p = finderProgress.value;
  if (p) return `Downloading the word model: ${mb(p.loaded)} of ${mb(p.total)} MB`;
  return 'The word model is not downloaded yet';
});

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
/** Two decimals, or two significant figures for scores under 0.01, which would all print as 0.00 */
const score = (n: number) => (n >= 0.01 ? two(n) : n.toPrecision(2));

/** The focused box's numbers, worked through. Lines stay under about 32 characters. */
const readout = computed(() => {
  const f = focus.value, a = answer.value;
  if (!f || !a) return 'A box\'s numbers appear here after a search.';
  const [row, col] = rowCol(f.patch), e = -f.logit;
  const verdict = {
    kept: `kept: ${score(f.score)} is at least ${two(threshold.value)}`,
    duplicate: `dropped: overlaps a ${score(f.by?.score ?? 0)} box\nfor the same words by ${pct(f.overlap ?? 0)}`,
    below: `dropped: ${score(f.score)} is under ${two(threshold.value)}`,
    outvoted: `not drawn: this patch matches\n"${a.s.phrases[bestPhrase(a.s, f.patch)]}" better`,
  }[f.status];
  return `"${f.label}", score ${score(f.score)}\n${verdict}\n\n` +
    `patch    row ${row + 1}, column ${col + 1}\n` +
    `raw      ${f.logit.toFixed(2)}\n` +
    `sigmoid  1 / (1 + e^${e < 0 ? `(${e.toFixed(2)})` : e.toFixed(2)})\n` +
    `         = ${f.score >= 0.01 ? f.score.toFixed(3) : f.score.toPrecision(3)}\n\n` +
    `box, as fractions of the picture\n` +
    `center   ${two(f.cx)}, ${two(f.cy)}\n` +
    `size     ${two(f.fw)} × ${two(f.fh)}\n` +
    `in pixels of the ${a.width} × ${a.height}\n` +
    `center   ${fmt(f.cx * a.width)}, ${fmt(f.cy * a.height)}\n` +
    `size     ${fmt(f.fw * a.width)} × ${fmt(f.fh * a.height)}`;
});

watch([threshold, overlap, showDuplicates, followed, gridQ, answer], () => {
  stage.redraw();
  drawGrid();
});
watch(pictureNo, drawGrid, { flush: 'post' });
watch(finderReady, f => f && find());

onMounted(() => {
  downloadSize().then(n => (size.value = n), () => {});
  find(); // the model may already be loaded from an earlier visit to this lesson
});
</script>

<template>
  <section id="views" class="fig lab-bench my-0" aria-label="Finding what you type">
    <LabStage :source="stage.source.value" :input="stage.input" :banner="banner" ask="Show the model a picture"
      ask-text="Open a photo, or turn on your camera and take a picture. Then type what to look for."
      :device="deviceLine" :state="loadError ? 'error' : finderReady ? 'ready' : 'loading'"
      :ms="stage.ms.value" :photo-error="stage.photoError.value" @photo="stage.openPhoto">
      <canvas ref="canvas" class="size-full object-contain" :class="visible.length ? 'cursor-pointer' : ''"
        role="img" :aria-label="kept.length ? `${headline}: ${kept.map(b => b.label).join(', ')}` : 'Camera or photo view'"
        @pointerdown="pick"></canvas>
      <button v-if="stage.source.value === 'camera'" type="button"
        class="btn btn-primary absolute bottom-4 left-1/2 -translate-x-1/2 px-5 py-2.5 text-base shadow-md" @click="takePicture">
        Take a picture
      </button>
    </LabStage>

    <div v-if="!finderReady" class="grid gap-4 rounded-xl border border-line bg-white p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div>
        <p class="font-semibold">This lesson's model is large: {{ size ? `${mb(size)} MB` : 'over 150 MB' }} to download the first time.</p>
        <p class="mt-1 text-sm text-ink-soft">
          It downloads only when you ask, from this site, and runs on this device. Your browser keeps a copy for next time.
        </p>
        <div v-if="loading" class="mt-3 grid gap-1">
          <span class="relative h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Download"
            :aria-valuenow="finderProgress ? Math.round((finderProgress.loaded / finderProgress.total) * 100) : 0" aria-valuemin="0" aria-valuemax="100">
            <span class="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width]"
              :style="{ width: finderProgress ? `${(finderProgress.loaded / finderProgress.total) * 100}%` : '0%' }"></span>
          </span>
          <span class="text-sm text-ink-soft">{{ finderProgress ? `${mb(finderProgress.loaded)} of ${mb(finderProgress.total)} MB` : 'Starting…' }}</span>
        </div>
        <p v-if="loadError" role="alert" class="mt-2 font-semibold text-bad">It did not load: {{ loadError }}</p>
      </div>
      <button v-if="!loading" type="button" class="btn btn-primary justify-self-start px-4 py-2" @click="startLoad">
        {{ loadError ? 'Try again' : 'Download the model' }}
      </button>
    </div>

    <form class="grid gap-2" @submit.prevent="find">
      <label for="words" class="font-semibold">What to look for</label>
      <div class="flex gap-2">
        <input id="words" v-model="query" type="text" autocomplete="off" spellcheck="false" placeholder="a cup, a phone, a pen"
          class="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2 font-mono text-[0.95rem] focus:border-accent focus:outline-none">
        <button type="submit" class="btn btn-primary px-5 py-2" :disabled="!finderReady || !pictured || !asked.length || searching">Find</button>
      </div>
      <p class="flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
        Separate with commas. Try
        <button v-for="ex in EXAMPLES" :key="ex" type="button" class="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[0.75rem] text-ink hover:bg-accent-soft"
          @click="useExample(ex)">{{ ex }}</button>
      </p>
      <p v-if="phrases.length > MAX_PHRASES" class="text-sm font-semibold">Only the first {{ MAX_PHRASES }} are searched.</p>
      <p v-if="searchError" role="alert" class="font-semibold text-bad">The search failed: {{ searchError }}</p>
    </form>
  </section>

  <section class="fig lab-notes my-0" aria-label="What the word model found">
    <div class="grid gap-6 @xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <div class="grid content-start gap-4">
        <p aria-live="polite">
          <strong class="block text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%]">{{ headline }}</strong>
          <span v-if="duplicates.length" class="mt-1 block text-ink-soft">
            {{ duplicates.length }} {{ duplicates.length === 1 ? 'duplicate' : 'duplicates' }} merged{{ showDuplicates ? ', drawn dashed' : '' }}
          </span>
        </p>

        <table v-if="words.length" class="w-full text-sm">
          <caption class="pb-2 text-left text-ink-soft">Your words, and the best patch for each anywhere in the picture</caption>
          <thead class="sr-only"><tr><th>Words</th><th>Best patch score</th><th>Boxes kept</th></tr></thead>
          <tbody>
            <tr v-for="w in words" :key="w.q" class="cursor-pointer transition-colors hover:bg-surface"
              :class="w.q === gq ? 'bg-surface ring-1 ring-line' : ''" @click="pickWord(w.q)">
              <td class="rounded-l-lg px-2 py-1.5">
                <button type="button" class="flex items-center gap-2 text-left font-semibold" :aria-pressed="w.q === gq" @click.stop="pickWord(w.q)">
                  <i class="size-3 shrink-0 rounded-sm" :style="{ background: colorOf(w.q) }"></i>{{ w.phrase }}
                </button>
                <span v-if="w.winner" class="mt-0.5 block pl-5 text-xs text-ink-soft">its best patch voted "{{ w.winner }}"</span>
              </td>
              <td class="w-[18%] px-2 sm:w-[28%]">
                <span class="relative block h-2 rounded-full bg-surface-2" aria-hidden="true">
                  <span class="absolute inset-y-0 left-0 rounded-full" :style="{ width: `${w.score * 100}%`, background: colorOf(w.q) }"></span>
                  <span class="absolute -inset-y-1 w-0.5 bg-ink" :style="{ left: `${threshold * 100}%` }"></span>
                </span>
                <span class="sr-only">{{ two(w.score) }}</span>
              </td>
              <td class="px-2 text-right font-mono tabular-nums" aria-hidden="true">{{ two(w.score) }}</td>
              <td class="rounded-r-lg px-2 whitespace-nowrap text-ink-soft">{{ w.boxes }} {{ w.boxes === 1 ? 'box' : 'boxes' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="text-ink-soft">
          After a search, each word gets a row here with its best score. The black tick on each bar is the threshold.
        </p>

        <label class="flex items-center gap-2 text-sm font-semibold">
          <input v-model="showDuplicates" type="checkbox" class="size-4 accent-accent">
          Show the duplicates that were merged
        </label>
      </div>

      <div class="grid content-start gap-3">
        <pre class="well min-h-44 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap">{{ readout }}</pre>
        <p class="text-sm text-ink-soft">Tap a box on the picture, a word, or any patch in the grid below to see its numbers.</p>
      </div>
    </div>

    <div class="grid gap-6 border-t border-line pt-5 @2xl:grid-cols-2">
      <div>
        <h3 class="font-bold">What the model sees</h3>
        <p class="mt-2 text-[0.95rem]">
          Your picture stretched to {{ INPUT }} × {{ INPUT }} and cut into {{ GRID }} × {{ GRID }} = {{ PATCHES }} patches.
          Every patch proposes one box, and gets a score for each of your words. Bright patches match
          <b v-if="answer" class="font-semibold" :style="{ color: colorOf(gq) }">"{{ answer.s.phrases[gq] }}"</b><template v-else>your words</template>
          best.
        </p>
        <canvas ref="grid" :width="SIDE" :height="SIDE" tabindex="0"
          class="mt-3 max-w-[24rem] rounded-lg bg-surface-2 ring-1 ring-line" :class="answer ? 'cursor-crosshair' : ''"
          role="img" :aria-label="answer ? `Patch scores for ${answer.s.phrases[gq]}. Arrow keys move between patches.` : 'The patch grid, empty until a search'"
          @pointerdown="pickPatch" @keydown="stepPatch"></canvas>
        <p v-if="answer && answer.s.phrases.length > 1" class="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
          Show
          <button v-for="(p, q) in answer.s.phrases" :key="q" type="button" class="btn px-2 py-0.5 text-sm" :aria-pressed="q === gq" @click="pickWord(q)">{{ p }}</button>
        </p>
      </div>
      <div>
        <h3 class="font-bold">How it reads your words</h3>
        <p class="mt-2 text-[0.95rem]">
          EfficientDet-Lite0, in Finding objects, ends in 90 fixed label slots. OWL-ViT ends in a comparison instead, so the labels are whatever you type.
        </p>
        <ol class="mt-3 grid list-decimal gap-2 pl-5 text-[0.95rem]">
          <li>A text transformer turns each phrase into a list of 512 numbers, its embedding. Phrases are cut at 16 tokens.</li>
          <li>A vision transformer turns each of the {{ PATCHES }} patches into a box and its own list of 512 numbers.</li>
          <li>A patch's score for a phrase measures how closely their two lists point the same way, then a sigmoid squeezes it between 0 and 1.</li>
          <li>Each patch votes for the phrase it matches best. Patches above the threshold become boxes, and duplicates are merged by overlap.</li>
        </ol>
        <p class="well mt-3 px-4 py-3 font-mono text-[0.8rem] leading-relaxed">
          {{ PATCHES }} patches × {{ answer ? answer.s.phrases.length : 'your' }} {{ answer?.s.phrases.length === 1 ? 'phrase' : 'phrases' }}<template v-if="answer"><br>= {{ fmt(PATCHES * answer.s.phrases.length) }} scores per search</template>
        </p>
        <p class="mt-3 rounded-xl border border-line bg-white p-3 text-[0.95rem]">
          <strong class="font-semibold">The words matter.</strong>
          On a photo of a travel mug, <b class="font-mono text-[0.85rem]">a cup</b> scored 0.34, <b class="font-mono text-[0.85rem]">a mug</b> 0.24,
          <b class="font-mono text-[0.85rem]">a tumbler</b> 0.23, and the most exact phrase, <b class="font-mono text-[0.85rem]">a travel mug</b>, only 0.05.
          On AirPods, <b class="font-mono text-[0.85rem]">earbuds</b> scored 0.02, while <b class="font-mono text-[0.85rem]">a computer mouse</b> scored
          0.60 on the case and boxed both earbuds too. A score says how much a patch looks like pictures that came with those
          words when it learned, not whether the words are right.
        </p>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Word model:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://huggingface.co/google/owlvit-base-patch32" target="_blank" rel="noopener">OWL-ViT (ViT-B/32)</a>
      by Google, Apache License 2.0, run in the page by Transformers.js and ONNX Runtime Web. It is the smallest OWL-ViT; the
      larger ones are more accurate and slower.
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
