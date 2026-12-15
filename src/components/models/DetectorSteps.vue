<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import RoomScene from './RoomScene.vue';
import { CANDIDATES, SCENE_LABEL, type Candidate } from './scene';
import { CLASS_COLOR, INK, iou, tagInk, textWidth, two } from './shared';
import Stepper from './Stepper.vue';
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
          :aria-label="`${SCENE_LABEL} ${boxCount} boxes shown.`">
          <RoomScene aria-hidden="true" />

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
            A real detector such as YOLOv8 reads three grids at 640 × 640, the finest 80 × 80 cells, and proposes 8,400 boxes.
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
