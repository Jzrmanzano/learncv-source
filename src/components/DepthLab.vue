<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { link } from '../router';
import { deviceText, type Loaded } from '../vision';
import { depthInput, firstMb, loadYolo, YOLO, type Yolo } from '../yolo';
import LabStage from './lab/LabStage.vue';
import { drawTag, useStage } from './lab/stage';
import { ACCENT } from './models/shared';

const props = defineProps<{ params: Record<string, number>; stream: MediaStream | null }>();

/**
 * OpenCV's JET colors, the ones Ultralytics' depth plots use: 256 steps, three
 * bytes each, from dark blue (0) through cyan, green and yellow to dark red (255).
 */
const JET = (() => {
  const lut = new Uint8ClampedArray(256 * 3);
  const ramp = (x: number, peak: number) => 255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * x - peak)));
  for (let i = 0; i < 256; i++) lut.set([ramp(i / 255, 3), ramp(i / 255, 2), ramp(i / 255, 1)], i * 3);
  return lut;
})();
const jet = (i: number) => `rgb(${JET[i * 3]} ${JET[i * 3 + 1]} ${JET[i * 3 + 2]})`;
/** The legend runs from near at the left to far at the right: JET backward, red to blue */
const GRADIENT = `linear-gradient(to right, ${Array.from({ length: 9 }, (_, k) => jet(Math.round(255 * (1 - k / 8)))).join(', ')})`;
/** Round distances, in meters, that the legend may mark between its two ends */
const NICE = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 7, 10, 15, 20, 30, 50, 100];
/**
 * The calibration inside this model file: meters = e^(L − 0.194), where L is
 * the network's own answer, the logarithm of the distance. The exported file
 * applies it already; the readout undoes it to show the step.
 */
const CALIBRATION = 0.19384765625;

const canvas = useTemplateRef('canvas');
const model = shallowRef<Loaded<Yolo> | null>(null);
const loadError = ref('');
/** The model's latest answer: meters for every pixel of its n × n copy of the picture, row by row */
let depth: Float32Array | null = null;
/**
 * The color scale for that answer, in 1 ÷ meters: `lo` is the blue end, the
 * farthest, and `hi` the red end, the nearest
 */
const scale = shallowRef<{ lo: number; hi: number } | null>(null);
const picked = ref<[number, number] | null>(null);
const pickedDepth = ref<number | null>(null);

/** How much of each shown pixel is the depth colors, from 0 to 1; the rest is the picture */
const over = computed(() => props.params.over / 100);
const n = YOLO.depth.input;

const stage = useStage(canvas, () => props.stream, {
  async prepare() {}, // the same model reads camera frames and photos
  detect(c) {
    const m = model.value?.model;
    if (!m) return;
    // Timed from preparing the picture to reading the answer, as the other labs are
    return stage.timed(() => m.run(depthInput(c)).then(([out]) => {
      depth = out.data as Float32Array;
      scale.value = scaleOf(depth);
    }));
  },
  draw: paint,
  clear() {
    depth = null;
    scale.value = null;
    pickedDepth.value = null;
  },
});

/**
 * Ultralytics' color scale for a depth map: 1 ÷ distance, from its 2nd to its
 * 98th percentile, so a few stray pixels can't squash the colors of the rest.
 * Pixels with no distance (0 or less) take no part.
 */
function scaleOf(d: Float32Array) {
  const inv = new Float32Array(Math.ceil(d.length / 7));
  let k = 0;
  for (let i = 0; i < d.length; i += 7) if (d[i] > 0) inv[k++] = 1 / d[i]; // every 7th pixel is plenty
  if (!k) return null;
  const sorted = inv.subarray(0, k).sort(), at = (q: number) => sorted[Math.floor(q * (k - 1))];
  const lo = at(0.02);
  return { lo, hi: Math.max(at(0.98), lo + 1e-6) }; // a flat picture still gets a scale
}

/** Where a distance in meters sits on the color scale: 0 is blue, the far end, and 1 red, the near end */
const onScale = (m: number, s: { lo: number; hi: number }) => (1 / m - s.lo) / (s.hi - s.lo);

const status = computed(() => ({
  device: deviceText(`${YOLO.depth.name} model`, model.value, loadError.value, firstMb('depth')),
  ready: !!model.value,
  error: loadError.value,
}));

/** The model's distance at a picture pixel, blended from the four nearest pixels of its n × n answer */
function depthAt(x: number, y: number, w: number, h: number) {
  const d = depth!, clamp = (v: number) => Math.min(n - 1, Math.max(0, v));
  const u = clamp(((x + 0.5) * n) / w - 0.5), v = clamp(((y + 0.5) * n) / h - 0.5);
  const u0 = Math.floor(u), v0 = Math.floor(v), u1 = Math.min(n - 1, u0 + 1), v1 = Math.min(n - 1, v0 + 1), tu = u - u0, tv = v - v0;
  return (d[v0 * n + u0] * (1 - tu) + d[v0 * n + u1] * tu) * (1 - tv) + (d[v1 * n + u0] * (1 - tu) + d[v1 * n + u1] * tu) * tv;
}

const map = document.createElement('canvas');

/**
 * Colors the model's answer, then stretches it over the picture and mixes the
 * two, in that order, as Ultralytics does: the smoothing happens to colors, so
 * an edge between red and blue passes through yellow, green and cyan
 */
function paint(ctx: CanvasRenderingContext2D) {
  const s = scale.value;
  if (!depth || !s) return;
  const { width: w, height: h } = ctx.canvas;
  if (map.width !== n || map.height !== n) [map.width, map.height] = [n, n];
  const g = map.getContext('2d')!, img = g.createImageData(n, n), px = img.data; // starts black
  for (let i = 0; i < n * n; i++) {
    const d = depth[i], o = i * 4;
    px[o + 3] = 255;
    if (!(d > 0)) continue; // no distance: left black, as Ultralytics leaves it
    const k = Math.floor(Math.min(1, Math.max(0, onScale(d, s))) * 255) * 3; // past either end, that end's color
    px[o] = JET[k];
    px[o + 1] = JET[k + 1];
    px[o + 2] = JET[k + 2];
  }
  g.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalAlpha = over.value; // shown = over × color + (1 − over) × picture
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(map, 0, 0, w, h);
  ctx.restore();

  if (!picked.value) return;
  const [x, y] = picked.value;
  pickedDepth.value = depthAt(x, y, w, h);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(x - 5, y - 5, 11, 11);
  ctx.lineWidth = 2;
  ctx.strokeStyle = ACCENT;
  ctx.strokeRect(x - 5, y - 5, 11, 11);
  drawTag(ctx, `about ${meters(pickedDepth.value)}`, x + 12, y - 26);
}

function pick(e: PointerEvent) {
  const { x, y } = stage.toCanvas(e), c = canvas.value!;
  picked.value = [Math.min(c.width - 1, Math.max(0, Math.floor(x))), Math.min(c.height - 1, Math.max(0, Math.floor(y)))];
  stage.redraw();
}

/** A distance as a student would say it: no more digits than an estimate deserves */
const meters = (d: number) => `${d < 10 ? d.toFixed(1) : Math.round(d)} m`;

/** A legend number: meters without the unit, the heading gives it, and enough digits to sit apart from the round marks */
const num = (d: number) => (d < 1 ? d.toFixed(2) : d < 10 ? d.toFixed(1) : String(Math.round(d)));

/**
 * The legend's marks between its two ends: round distances, placed where they
 * fall on the 1 ÷ distance scale, so they crowd toward the far end
 */
const ticks = computed(() => {
  const s = scale.value, marks: { m: number; left: number }[] = [];
  if (!s) return marks;
  for (const m of NICE) {
    const left = 1 - onScale(m, s); // near is at the left
    if (left > 0.15 && left < 0.85 && marks.every(t => left - t.left > 0.12)) marks.push({ m, left }); // clear of the end labels and each other
  }
  return marks;
});

const pointText = computed(() => {
  const d = pickedDepth.value, p = picked.value, c = canvas.value, s = scale.value;
  if (d === null || !p || !c || !s) return 'Tap the output to see the distance the model guessed for that pixel, and its color, worked out.';
  const L = Math.log(d) + CALIBRATION, inv = 1 / d, f = onScale(d, s);
  const at = (v: number, size: number) => (((v + 0.5) * n) / size - 0.5).toFixed(1);
  const shown = f.toFixed(3), end = +shown > 1 ? ', past the red end: red' : +shown < 0 ? ', past the blue end: blue' : '';
  return `pixel (${p[0]}, ${p[1]}) of ${c.width} × ${c.height}\n` +
    `in the model's ${n} × ${n} copy: (${at(p[0], c.width)}, ${at(p[1], c.height)})\n\n` +
    `network's answer   L = ${L.toFixed(2)}\n` +
    `calibration        L − ${CALIBRATION.toFixed(3)} = ${(L - CALIBRATION).toFixed(2)}\n` +
    `distance           e^${(L - CALIBRATION).toFixed(2)} = ${d.toFixed(2)} m\n\n` +
    `1 ÷ distance       1 ÷ ${d.toFixed(2)} = ${inv.toFixed(3)}\n` +
    `color scale        ${s.lo.toFixed(3)} blue to ${s.hi.toFixed(3)} red\n` +
    `on the scale       ${shown}${end}`;
});

const banner = computed(() => {
  if (!stage.source.value || loadError.value) return '';
  return status.value.ready ? '' : `Loading ${YOLO.depth.name}…`;
});

// The mix is applied here, not by the model, so a change shows at once
watch(over, stage.redraw);

onMounted(async () => {
  try {
    model.value = await loadYolo('depth');
    await stage.showPhoto();
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
});
</script>

<template>
  <section id="views" class="fig lab-bench my-0" aria-label="Guessing distance from one camera">
    <LabStage :source="stage.source.value" :input="stage.input" :banner="banner" ask="Show the model a scene"
      ask-text="Turn on your camera, or open a photo of a room, a hallway or a street."
      :device="status.device" :state="status.error ? 'error' : status.ready ? 'ready' : 'loading'"
      :ms="stage.ms.value" :photo-error="stage.photoError.value" @photo="stage.openPhoto">
      <canvas ref="canvas" class="size-full cursor-crosshair object-contain" role="img"
        :aria-label="scale ? `Depth map in colors, red near and blue far: most of the picture is between ${meters(1 / scale.hi)} and ${meters(1 / scale.lo)} away` : 'Camera or photo view'"
        @pointerdown="pick" @pointermove="e => e.buttons && pick(e)"></canvas>
    </LabStage>

    <div class="grid gap-1.5">
      <p class="flex flex-wrap justify-between gap-x-4 text-sm">
        <span class="font-semibold">Distance from the camera, meters</span>
        <span class="text-ink-soft">red: the nearest in this picture, blue: the farthest</span>
      </p>
      <div class="h-3 rounded-sm ring-1 ring-line" :style="{ background: GRADIENT }" role="img"
        :aria-label="scale ? `Color scale: red is ${meters(1 / scale.hi)} from the camera or nearer, blue is ${meters(1 / scale.lo)} or farther` : 'Color scale: red is near the camera, blue is far'"></div>
      <div class="relative h-4 font-mono text-xs text-ink-soft" aria-hidden="true">
        <template v-if="scale">
          <span class="absolute left-0">{{ num(1 / scale.hi) }}</span>
          <span v-for="t in ticks" :key="t.m" class="absolute -translate-x-1/2" :style="{ left: `${t.left * 100}%` }">{{ t.m }}</span>
          <span class="absolute right-0">{{ num(1 / scale.lo) }}</span>
        </template>
      </div>
    </div>
    <div v-if="stage.source.value" class="panes items-start">
      <p class="text-sm text-ink-soft">Tap or drag on the output. Try the floor at your feet, then a wall, then a window.</p>
      <pre class="well min-h-36 p-4 font-mono text-[0.8rem] leading-relaxed whitespace-pre-wrap sm:col-start-3" aria-live="polite">{{ pointText }}</pre>
    </div>
    <p class="rounded-lg border border-line bg-white px-3 py-2 text-sm">
      <strong>Estimates, not measurements.</strong> These distances are guesses from a single camera, and they can be
      wrong, sometimes by a lot. Do not use them to measure anything that matters.
    </p>
  </section>

  <section class="fig lab-notes my-0" aria-label="What the depth model guessed">
    <div class="grid gap-6">
      <div class="grid content-start gap-x-10 gap-y-4 @2xl:grid-cols-2">
        <p class="col-span-full" aria-live="polite">
          <strong class="block text-4xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%]">
            {{ pickedDepth !== null ? `About ${meters(pickedDepth)}` : scale ? `${meters(1 / scale.hi)} to ${meters(1 / scale.lo)}` : 'No picture yet' }}
          </strong>
          <span v-if="pickedDepth !== null" class="mt-1 block text-ink-soft">from the camera, at the point you tapped, by the model's guess</span>
          <span v-else-if="scale" class="mt-1 block text-ink-soft">from red to blue in this picture, by the model's guess. Tap a point for its own distance.</span>
        </p>
        <div>
          <h3 class="font-bold">One distance for every pixel</h3>
          <p class="mt-2 text-[0.95rem]">
            YOLO26n-depth reads a {{ n }} × {{ n }} copy of the picture, stretched to a square with nothing cut off. Its
            network answers at a quarter of that size, with the logarithm of each distance, and the answer is stretched
            back to {{ n }} × {{ n }}. One calibration step, two numbers that Ultralytics fitted after training, turns the
            logarithms into meters. Like the person scores in
            <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('lab', 'people')">Cutting out a person</a>,
            it is one number per pixel, but a distance instead of a probability.
          </p>
        </div>
        <div>
          <h3 class="font-bold">Colors that stretch to fit each picture</h3>
          <p class="mt-2 text-[0.95rem]">
            The colors are the ones Ultralytics draws: OpenCV's JET scale, red for near and blue for far. They follow
            1 ÷ distance, not the distance itself, which gives nearby things more of the colors: 0.5 m to 1 m takes as
            much of the scale as 1 m out to infinity. Each picture gets its own scale, from its 2nd to its 98th
            percentile, so a few stray pixels can't squash the rest. That is why the room turns bluer when your hand
            comes close: red now means your hand. Last, each pixel you see is mixed, {{ params.over }}% color and
            {{ 100 - params.over }}% picture. Ultralytics mixes 60%.
          </p>
        </div>
      </div>

    </div>

    <div class="grid gap-5 border-t border-line pt-5 @2xl:grid-cols-2">
      <div>
        <h3 class="font-bold">Why one camera can be wrong</h3>
        <p class="mt-2 text-[0.95rem]">
          One picture cannot tell a small thing up close from a big thing far away: a toy car at arm's length and a real
          car down the street can fill the same pixels. The model guesses from what it saw in training, about 2.19 million
          indoor and outdoor photos, where things usually are and how big they usually are. Ultralytics' own guide says
          to check its scale against distances you know, because one calibration serves every kind of scene.
        </p>
      </div>
      <div>
        <h3 class="font-bold">How far off, measured</h3>
        <p class="mt-2 text-[0.95rem]">
          We ran this model file on the 654 indoor test photos of NYU Depth V2, whose true distances were measured.
          58% of its pixels came within a quarter of the true distance, and its guesses were typically 14% too far.
          Ultralytics' own benchmark first rescales each map to the right overall distance; done that way, 79% come
          within a quarter. So the shape of the room is mostly right, and the scale is the weak part.
        </p>
        <p class="mt-2 text-[0.95rem]">
          It trained on 768 × 768 copies. This page gives it {{ n }} × {{ n }}, which scored as well in less than half the
          work. Smaller still, the scale broke first: at 256 × 256 the distances came out about twice too far, because
          things that cover fewer pixels look farther away.
        </p>
        <p class="mt-2 text-[0.95rem]">
          Graphics cards that do 16-bit math get a 16-bit copy of the model: half the download, and on our test laptop
          30% less time per picture. On our test picture its distances were typically 0.6% from the full copy's and at most
          5%, far less than either is off from the truth.
        </p>
      </div>
    </div>

    <p class="border-t border-line pt-4 text-sm text-ink-soft">
      Depth model:
      <a class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-2 hover:decoration-accent"
        href="https://docs.ultralytics.com/tasks/depth/" target="_blank" rel="noopener">YOLO26n-depth</a>,
      by Ultralytics, AGPL-3.0, run by ONNX Runtime Web.
      <a class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-2 hover:decoration-accent" :href="link('credits')">All credits and licenses</a>
    </p>
  </section>
</template>
