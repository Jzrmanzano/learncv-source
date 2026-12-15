<script setup lang="ts">
import { computed, ref } from 'vue';
import { byId, LANES, MODELS, type ModelInfo } from './family';
import { ACCENT, INK } from './shared';

const NODE_W = 100, NODE_H = 40, COL_W = 108, LEFT = 20;
const laneIndex = (m: ModelInfo) => LANES.indexOf(m.lane);
const nx = (m: ModelInfo) => LEFT + m.col * COL_W;
const ny = (m: ModelInfo) => 30 + m.row * 52 + laneIndex(m) * 30;

/** One band per lane, from its first row to its last */
const bands = LANES.map((lane, i) => {
  const ys = MODELS.filter(m => m.lane === lane).map(ny);
  const top = Math.min(...ys) - 26;
  return { lane, top, height: Math.max(...ys) + NODE_H + 8 - top, shade: i % 2 === 0 };
});
const HEIGHT = Math.max(...bands.map(b => b.top + b.height)) + 4;

const EDGES = MODELS.flatMap(c => c.from.map(([p]) => ({ p: byId[p], c })));
/** A curve from the right side of a parent to the left side of its child */
function edgePath({ p, c }: { p: ModelInfo; c: ModelInfo }) {
  const x1 = nx(p) + NODE_W, y1 = ny(p) + NODE_H / 2, x2 = nx(c), y2 = ny(c) + NODE_H / 2;
  // On the same row, arc over the models in between instead of running behind them
  if (y1 === y2 && c.col - p.col > 1) return `M${x1} ${y1} C${x1 + 30} ${y1 - 34} ${x2 - 30} ${y2 - 34} ${x2} ${y2}`;
  const mx = (x1 + x2) / 2;
  return `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
}

const selected = ref('resnet');
const model = computed(() => byId[selected.value]);

/** Every model reachable from `start` by repeatedly following `next` */
function walk(start: string, next: (id: string) => string[]) {
  const seen = new Set<string>(), todo = [start];
  while (todo.length) {
    for (const n of next(todo.pop()!)) {
      if (seen.has(n)) continue;
      seen.add(n);
      todo.push(n);
    }
  }
  return seen;
}
const parentsOf = (id: string) => byId[id].from.map(([p]) => p);
const childrenOf = (id: string) => MODELS.filter(m => m.from.some(([p]) => p === id)).map(m => m.id);
const ancestors = computed(() => walk(selected.value, parentsOf));
const descendants = computed(() => walk(selected.value, childrenOf));
const related = (id: string) => id === selected.value || ancestors.value.has(id) || descendants.value.has(id);
/** Edges on the selected model's line: up through its ancestors, down through its descendants */
const onLine = ({ p, c }: { p: ModelInfo; c: ModelInfo }) =>
  (ancestors.value.has(p.id) && (c.id === selected.value || ancestors.value.has(c.id))) ||
  (descendants.value.has(c.id) && (p.id === selected.value || descendants.value.has(p.id)));

const children = computed(() => childrenOf(selected.value).map(id => byId[id]));
const linkClass = 'font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-4 hover:decoration-accent';

function onKey(e: KeyboardEvent, id: string) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  selected.value = id;
}
</script>

<template>
  <figure class="fig">
    <p class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink-soft">
      <span>Left to right is roughly oldest to newest. Lines join each model to what it built on.</span>
      <span class="flex items-center gap-2">
        <svg width="26" height="14" aria-hidden="true"><rect x="1" y="1" width="24" height="12" rx="3" fill="#fff" :stroke="INK" stroke-dasharray="4 2.5" /></svg>
        Uses attention, the transformer's main step
      </span>
    </p>

    <div class="well overflow-x-auto">
      <svg :viewBox="`0 0 1000 ${HEIGHT}`" class="block h-auto w-full min-w-[760px]" role="group" aria-label="Family tree of vision models">
        <g aria-hidden="true">
          <g v-for="b in bands" :key="b.lane">
            <rect x="0" :y="b.top" width="1000" :height="b.height" :fill="b.shade ? '#f4f6f9' : 'transparent'" />
            <text :x="LEFT" :y="b.top + 17" class="text-[12px] font-semibold" fill="#566173">{{ b.lane }}</text>
          </g>
          <path v-for="(e, i) in EDGES" :key="`e${i}`" :d="edgePath(e)" fill="none" stroke="#c4ccd8" stroke-width="1.5" />
          <path v-for="(e, i) in EDGES.filter(onLine)" :key="`h${i}`" :d="edgePath(e)" fill="none" :stroke="ACCENT" stroke-width="2.5" />
        </g>
        <g v-for="m in MODELS" :key="m.id" class="node cursor-pointer outline-none" tabindex="0" role="button"
          :aria-pressed="selected === m.id" :aria-label="`${m.name}, ${m.year}`"
          :opacity="related(m.id) ? 1 : 0.45" @click="selected = m.id" @keydown="onKey($event, m.id)">
          <rect class="box" :x="nx(m)" :y="ny(m)" :width="NODE_W" :height="NODE_H" rx="8"
            :fill="selected === m.id ? INK : '#ffffff'"
            :stroke="selected === m.id ? INK : related(m.id) ? ACCENT : '#c4ccd8'"
            :stroke-width="related(m.id) && selected !== m.id ? 2 : 1.5"
            :stroke-dasharray="m.attention ? '5 3' : undefined" />
          <text :x="nx(m) + 10" :y="ny(m) + 17" class="text-[12.5px] font-semibold" :fill="selected === m.id ? '#ffffff' : INK">{{ m.short ?? m.name }}</text>
          <text :x="nx(m) + 10" :y="ny(m) + 31" class="font-mono text-[10.5px]" :fill="selected === m.id ? '#ffffffb3' : '#566173'">{{ m.year }}</text>
        </g>
      </svg>
    </div>
    <p class="-mt-2 text-sm text-ink-soft sm:hidden">Scroll sideways to see the whole tree.</p>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]" aria-live="polite">
      <div>
        <p class="text-3xl font-bold tracking-[-0.03em] [font-stretch:112%]">{{ model.name }}</p>
        <p class="mt-1 text-ink-soft">{{ model.year }}, {{ model.who }}</p>
        <p class="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
          <span class="rounded-md bg-surface-2 px-2 py-0.5">{{ model.lane }}</span>
          <span v-if="model.attention" class="rounded-md border border-dashed border-ink px-2 py-0.5">Transformer</span>
        </p>
        <p class="mt-4">{{ model.idea }}</p>
        <div class="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <p class="text-sm font-semibold text-ink-soft">Built on</p>
            <ul v-if="model.from.length" class="mt-1.5 grid gap-1.5">
              <li v-for="[id, why] in model.from" :key="id" class="text-[0.95rem]">
                <button type="button" :class="linkClass" @click="selected = id">{{ byId[id].name }}</button>: {{ why.charAt(0).toLowerCase() + why.slice(1) }}
              </li>
            </ul>
            <p v-else class="mt-1.5 text-[0.95rem] text-ink-soft">{{ model.id === 'lenet' ? 'The oldest model here.' : 'Nothing in this tree. It came from outside computer vision.' }}</p>
          </div>
          <div>
            <p class="text-sm font-semibold text-ink-soft">Led to</p>
            <ul v-if="children.length" class="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
              <li v-for="c in children" :key="c.id"><button type="button" :class="linkClass" @click="selected = c.id">{{ c.name }}</button></li>
            </ul>
            <p v-else class="mt-1.5 text-[0.95rem] text-ink-soft">Nothing in this tree yet.</p>
          </div>
        </div>
      </div>

      <div class="well p-4">
        <p class="text-sm font-semibold text-ink-soft">How it runs</p>
        <ol class="mt-2 grid gap-1">
          <li v-for="(s, i) in model.runs" :key="i" class="grid gap-1">
            <span class="rounded-lg bg-surface px-3 py-1.5 text-[0.9rem]">{{ s }}</span>
            <span v-if="i < model.runs.length - 1" class="text-center text-xs leading-none text-ink-soft" aria-hidden="true">↓</span>
          </li>
        </ol>
        <p v-if="model.size" class="mt-3 text-sm"><span class="text-ink-soft">Size:</span> {{ model.size }}</p>
        <p class="mt-3 text-sm">
          <span class="mr-1 text-ink-soft">Paper:</span>
          <a :href="model.paper.href" target="_blank" rel="noopener" :class="linkClass">{{ model.paper.label }}</a>
        </p>
        <p v-if="model.here" class="mt-1.5 text-sm">
          <span class="mr-1 text-ink-soft">On this site:</span>
          <template v-for="([label, href], i) in model.here" :key="href">
            <template v-if="i">, </template><a :href="href" :class="linkClass">{{ label }}</a>
          </template>
        </p>
      </div>
    </div>

    <figcaption class="try">
      <strong>Try this.</strong> Pick AlexNet and follow the highlighted lines: almost everything after 2012 traces back to
      it. Then pick SAM and see which branch it grew from.
    </figcaption>
  </figure>
</template>

<style scoped>
.node:focus-visible .box {
  stroke: #0e7c70;
  stroke-width: 3.5;
}
</style>
