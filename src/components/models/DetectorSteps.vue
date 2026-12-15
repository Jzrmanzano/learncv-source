<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { CLASS_COLOR, INK, iou, tagInk, textWidth, two, type Box } from './shared';
import Stepper from './Stepper.vue';

interface Candidate extends Box { id: number; label: string; score: number }

// What the prediction head proposed for the scene. A real model makes thousands; these ten
// include the usual trouble: repeated boxes, a box on part of a person, and a false alarm.
const CANDIDATES: Candidate[] = [
  { id: 1, label: 'person', score: 0.94, x: 80, y: 64, w: 80, h: 240 },
  { id: 2, label: 'person', score: 0.81, x: 72, y: 76, w: 92, h: 222 },
  { id: 3, label: 'person', score: 0.46, x: 92, y: 60, w: 62, h: 120 },
  { id: 4, label: 'chair', score: 0.78, x: 356, y: 146, w: 68, h: 156 },
  { id: 5, label: 'chair', score: 0.55, x: 348, y: 160, w: 82, h: 140 },
  { id: 6, label: 'cup', score: 0.71, x: 216, y: 170, w: 38, h: 30 },
  { id: 7, label: 'cup', score: 0.34, x: 208, y: 160, w: 56, h: 46 },
  { id: 8, label: 'bottle', score: 0.66, x: 266, y: 126, w: 28, h: 74 },
  { id: 9, label: 'bottle', score: 0.27, x: 258, y: 112, w: 44, h: 96 },
  { id: 10, label: 'tv', score: 0.23, x: 300, y: 40, w: 92, h: 66 },
];
const CELL = 80; // the scene is 480 x 320, so the grid is 6 x 4
const STEPS = ['Every cell guesses', 'Drop the weak ones', 'Remove duplicates'];

const step = ref(0);
const cutoff = ref(50);
const limit = ref(50);
const round = ref(0); // rounds of non-max suppression shown; ALL shows every round
const ALL = 99;
const active = ref<number | null>(null);

const name = (c: Candidate) => `${c.label} ${two(c.score)}`;
const strong = computed(() => CANDIDATES.filter(c => c.score * 100 >= cutoff.value));

/** Non-max suppression, one round per kept box, recording every comparison it made */
const rounds = computed(() => {
  const left = [...strong.value].sort((a, b) => b.score - a.score);
  const out: { keep: Candidate; compared: { c: Candidate; iou: number; removed: boolean }[] }[] = [];
  while (left.length) {
    const keep = left.shift()!;
    const compared = left.filter(c => c.label === keep.label)
      .map(c => ({ c, iou: iou(keep, c), removed: iou(keep, c) > limit.value / 100 }));
    compared.filter(x => x.removed).forEach(x => left.splice(left.indexOf(x.c), 1));
    out.push({ keep, compared });
  }
  return out;
});
const shown = computed(() => Math.min(round.value, rounds.value.length));
const finished = computed(() => shown.value === rounds.value.length);

// Changing a slider mid-way starts the rounds again; after the last round it shows the new result
watch([cutoff, limit], () => { if (round.value !== ALL) round.value = 0; });

type State = 'plain' | 'dropped' | 'pending' | 'kept' | 'current' | 'removed' | 'hidden';
const states = computed(() => {
  const s = new Map<number, State>();
  for (const c of CANDIDATES) {
    const weak = c.score * 100 < cutoff.value;
    s.set(c.id, step.value === 0 ? 'plain' : weak ? (step.value === 1 ? 'dropped' : 'hidden') : step.value === 1 ? 'kept' : 'pending');
  }
  if (step.value === 2)
    rounds.value.slice(0, shown.value).forEach((r, i) => {
      s.set(r.keep.id, i === shown.value - 1 && !finished.value ? 'current' : 'kept');
      r.compared.forEach(x => x.removed && s.set(x.c.id, 'removed'));
    });
  return s;
});

/** Overlap numbers to print on boxes during the latest round */
const overlapNotes = computed(() => {
  if (step.value !== 2 || !shown.value || finished.value) return new Map<number, number>();
  return new Map(rounds.value[shown.value - 1].compared.map(x => [x.c.id, x.iou]));
});

const showTag = (c: Candidate) => {
  const st = states.value.get(c.id);
  return active.value === c.id || st === 'kept' || st === 'current';
};
const tagY = (c: Candidate) => (c.y >= 16 ? c.y - 16 : c.y);

const cellOf = (c: Candidate) => ({ col: Math.floor((c.x + c.w / 2) / CELL), row: Math.floor((c.y + c.h / 2) / CELL) });
const activeCandidate = computed(() => CANDIDATES.find(c => c.id === active.value) ?? null);
const activeCell = computed(() => (step.value === 0 && activeCandidate.value ? cellOf(activeCandidate.value) : null));

const log = computed(() => rounds.value.slice(0, shown.value).map(r => {
  const gone = r.compared.filter(x => x.removed);
  const stays = r.compared.filter(x => !x.removed);
  let text = `Kept ${name(r.keep)}.`;
  if (gone.length) text += ` Removed ${gone.map(x => `${name(x.c)} (IoU ${two(x.iou)})`).join(' and ')}.`;
  if (stays.length) text += ` ${stays.map(x => `${name(x.c)} overlaps by only ${two(x.iou)}`).join(', ')}, so it stays.`;
  if (!r.compared.length) text += ' No other box of that kind is left.';
  return text;
}));
const keptCount = computed(() => strong.value.length);
/** Boxes still in play: not dropped by the threshold and not removed as duplicates */
const boxCount = computed(() => [...states.value.values()].filter(s => s !== 'hidden' && s !== 'dropped' && s !== 'removed').length);

function choose(i: number) {
  step.value = i;
  active.value = null;
}

const MUTED = '#8a94a3';
/** How a box is drawn: dashed while waiting, thick when kept or pointed at, gray once dropped or removed */
function frameStyle(c: Candidate) {
  const st = states.value.get(c.id)!, on = active.value === c.id;
  const gone = st === 'dropped' || st === 'removed';
  const color = gone ? MUTED : CLASS_COLOR[c.label];
  return {
    stroke: color,
    fill: st === 'kept' || st === 'current' || on ? color : 'transparent',
    fillOpacity: on ? 0.22 : 0.14,
    strokeWidth: on || st === 'current' ? 4.5 : st === 'kept' ? 3 : 2,
    strokeDasharray: st === 'pending' || gone ? '7 5' : undefined,
    opacity: gone && !on ? 0.5 : st === 'pending' && !on ? 0.75 : 1,
  };
}
</script>

<template>
  <figure class="fig">
    <Stepper :steps="STEPS" :model-value="step" @update:model-value="choose" />

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div class="relative">
        <svg viewBox="0 0 480 320" class="block h-auto w-full rounded-xl ring-1 ring-line" role="group"
          :aria-label="`A room with a person, a table with a cup and a bottle, a chair and a framed picture. ${boxCount} boxes shown.`">
          <g aria-hidden="true">
            <rect width="480" height="252" fill="#e9e5df" />
            <rect y="252" width="480" height="68" fill="#cbb9a3" />
            <rect y="248" width="480" height="5" fill="#d9d2c7" />
            <!-- window light on the wall -->
            <path d="M20 0 L120 0 L60 252 L-40 252 Z" fill="#ffffff" opacity="0.45" />
            <!-- picture frame, the false alarm -->
            <rect x="304" y="44" width="84" height="58" fill="#3a3d44" />
            <rect x="310" y="50" width="72" height="46" fill="#a9c4dd" />
            <path d="M310 96 L332 70 L346 84 L360 64 L382 96 Z" fill="#6f8fb0" />
            <circle cx="368" cy="60" r="5" fill="#f7d774" />
            <!-- table with a cup and a bottle -->
            <rect x="188" y="206" width="8" height="96" fill="#7b5a43" />
            <rect x="316" y="206" width="8" height="96" fill="#7b5a43" />
            <rect x="180" y="198" width="152" height="10" rx="2" fill="#94704f" />
            <path d="M246 180 q11 1 0 13" fill="none" stroke="#9aa3ad" stroke-width="3" />
            <rect x="220" y="174" width="26" height="24" rx="3" fill="#ffffff" stroke="#9aa3ad" stroke-width="1.5" />
            <rect x="274" y="128" width="12" height="6" rx="1" fill="#1d4f42" />
            <rect x="275" y="133" width="10" height="20" fill="#2f8a70" />
            <rect x="270" y="150" width="20" height="48" rx="5" fill="#2f8a70" />
            <rect x="273" y="160" width="4" height="30" rx="2" fill="#ffffff" opacity="0.25" />
            <!-- chair -->
            <rect x="412" y="148" width="9" height="154" rx="2" fill="#7b5a43" />
            <rect x="358" y="232" width="63" height="10" rx="2" fill="#94704f" />
            <rect x="361" y="242" width="8" height="60" fill="#7b5a43" />
            <rect x="404" y="160" width="10" height="56" rx="2" fill="#94704f" />
            <!-- person -->
            <path d="M91 207 L149 207 L146 298 L125 298 L120 238 L115 298 L94 298 Z" fill="#2a3145" />
            <ellipse cx="104" cy="300" rx="12" ry="5" fill="#151a26" />
            <ellipse cx="136" cy="300" rx="12" ry="5" fill="#151a26" />
            <path d="M93 128 L84 198 M147 128 L157 196" stroke="#3f8f9c" stroke-width="14" stroke-linecap="round" />
            <circle cx="84" cy="202" r="7" fill="#c99a7c" />
            <circle cx="157" cy="200" r="7" fill="#c99a7c" />
            <path d="M92 126 Q120 116 148 126 L152 210 L88 210 Z" fill="#4aa3b0" />
            <rect x="113" y="106" width="14" height="14" fill="#c99a7c" />
            <circle cx="120" cy="90" r="22" fill="#c99a7c" />
            <path d="M98 88 Q100 64 122 66 Q144 68 142 88 Q132 76 112 80 Z" fill="#2a211f" />
          </g>

          <g v-if="step === 0" aria-hidden="true">
            <rect v-if="activeCell" :x="activeCell.col * CELL" :y="activeCell.row * CELL" :width="CELL" :height="CELL"
              fill="#0e7c70" fill-opacity="0.18" stroke="#0e7c70" stroke-width="2" />
            <g stroke="#0f1729" stroke-opacity="0.28" stroke-dasharray="3 4">
              <line v-for="n in 5" :key="`v${n}`" :x1="n * CELL" y1="0" :x2="n * CELL" y2="320" />
              <line v-for="n in 3" :key="`h${n}`" x1="0" :y1="n * CELL" x2="480" :y2="n * CELL" />
            </g>
          </g>

          <g v-for="c in CANDIDATES" v-show="states.get(c.id) !== 'hidden'" :key="c.id" class="outline-none"
            :tabindex="step === 0 ? 0 : undefined" :role="step === 0 ? 'img' : undefined"
            :aria-label="step === 0 ? `${name(c)}, proposed by the cell in row ${cellOf(c).row + 1}, column ${cellOf(c).col + 1}` : undefined"
            @pointerenter="active = c.id" @pointerleave="active = null" @focus="active = c.id" @blur="active = null">
            <rect :x="c.x" :y="c.y" :width="c.w" :height="c.h" fill="transparent" />
            <rect :x="c.x" :y="c.y" :width="c.w" :height="c.h" :style="frameStyle(c)" class="pointer-events-none" />
            <g v-if="showTag(c)" class="tag">
              <rect :x="c.x - 1" :y="tagY(c)" :width="textWidth(name(c))" height="16" :fill="CLASS_COLOR[c.label]" />
              <text :x="c.x + 3" :y="tagY(c) + 12" :fill="tagInk(c.label)">{{ name(c) }}</text>
            </g>
            <g v-if="overlapNotes.has(c.id)" class="tag">
              <rect :x="c.x + 2" :y="c.y + c.h - 18" :width="textWidth(`IoU ${two(overlapNotes.get(c.id)!)}`)" height="16" :fill="INK" />
              <text :x="c.x + 6" :y="c.y + c.h - 6" fill="#ffffff">IoU {{ two(overlapNotes.get(c.id)!) }}</text>
            </g>
          </g>
        </svg>
        <p class="pointer-events-none absolute top-2 left-2 rounded-lg bg-white/90 px-2.5 py-1.5 shadow-xs ring-1 ring-line" aria-hidden="true">
          <span class="readout text-2xl leading-none">{{ boxCount }}</span>
          <span class="block text-xs text-ink-soft">{{ boxCount === 1 ? 'box left' : 'boxes left' }}</span>
        </p>
      </div>

      <div class="grid gap-4">
        <template v-if="step === 0">
          <p>
            The prediction head reads each cell of a 6 × 4 grid and proposes boxes there, each with a label and a score.
            A real detector reads several grids, the finest about 52 × 52 cells, and proposes around 10,000 boxes.
          </p>
          <p class="well min-h-14 p-3" aria-live="polite">
            <template v-if="activeCandidate">
              <b class="font-semibold" :style="{ color: activeCandidate.label === 'cup' ? '#9a6200' : CLASS_COLOR[activeCandidate.label] }">{{ name(activeCandidate) }}</b>, proposed by the cell in row {{ cellOf(activeCandidate).row + 1 }},
              column {{ cellOf(activeCandidate).col + 1 }}.
            </template>
            <span v-else class="text-ink-soft">Point at a box to see its label, its score and the cell that proposed it.</span>
          </p>
        </template>

        <template v-else-if="step === 1">
          <label class="grid gap-2">
            <span class="flex items-baseline justify-between gap-3 font-semibold">
              Confidence threshold
              <b class="readout text-3xl leading-none">{{ two(cutoff / 100) }}</b>
            </span>
            <span class="relative block h-3" aria-hidden="true">
              <i v-for="c in CANDIDATES" :key="c.id"
                class="absolute top-0 size-3 -translate-x-1/2 rounded-full ring-2 ring-surface transition-opacity"
                :class="c.score * 100 < cutoff ? 'opacity-25' : ''"
                :style="{ left: `${c.score * 100}%`, background: CLASS_COLOR[c.label] }"></i>
            </span>
            <input v-model.number="cutoff" type="range" min="0" max="100" class="w-full">
          </label>
          <p aria-live="polite">
            <b class="font-semibold">{{ keptCount }} kept, {{ CANDIDATES.length - keptCount }} dropped.</b>
            A low threshold finds more objects but lets false alarms through. A high one is cleaner but misses things.
          </p>
        </template>

        <template v-else>
          <label class="grid gap-2">
            <span class="flex items-baseline justify-between gap-3 font-semibold">
              Overlap limit (IoU)
              <b class="readout text-3xl leading-none">{{ two(limit / 100) }}</b>
            </span>
            <input v-model.number="limit" type="range" min="10" max="90" class="w-full">
          </label>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-primary" :disabled="finished" @click="round = shown + 1">Run the next round</button>
            <button type="button" class="btn" :disabled="finished" @click="round = ALL">Run every round</button>
            <button type="button" class="btn" :disabled="!shown" @click="round = 0">Start over</button>
          </div>
          <ol v-if="log.length" class="grid list-decimal gap-1.5 pl-6 text-[0.9rem] marker:font-mono marker:text-ink-soft" aria-live="polite">
            <li v-for="line in log" :key="line">{{ line }}</li>
          </ol>
          <p v-else>
            Each round keeps the highest-scoring box left and removes boxes of the same kind that overlap it by more than the limit.
            {{ strong.length }} boxes passed the threshold.
          </p>
          <p v-if="finished && shown" class="font-semibold text-good">Done: {{ rounds.length }} objects found.</p>
        </template>
      </div>
    </div>
    <figcaption class="try">
      <strong>Try this.</strong>{{ ' ' }}
      <template v-if="step === 0">Find the box that only covers the top half of the person. Which cell proposed it?</template>
      <template v-else-if="step === 1">Find a threshold that keeps the bottle but drops the picture frame, which the model mistook for a TV.</template>
      <template v-else>Lower the threshold in step 2 to 0.30, then come back and run every round. Which repeated cup survives, and what limit removes it?</template>
    </figcaption>
  </figure>
</template>
