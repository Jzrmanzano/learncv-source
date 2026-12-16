<script setup lang="ts">
// A page's steps as tabs, one labeled group per unit, so the bar reads like the syllabus
import { useId } from 'vue';
import type { Step } from '../../curriculum';

export interface StepGroup {
  title: string;
  steps: Step[];
}

defineProps<{ label: string; groups: StepGroup[]; current: Step }>();
const uid = useId();
</script>

<template>
  <nav :aria-label="label" class="flex flex-wrap items-end gap-x-3 gap-y-4">
    <div v-for="(g, i) in groups" :key="g.title" class="grid gap-1.5">
      <p :id="`${uid}-${i}`" class="px-1 text-sm font-semibold text-ink-soft">{{ g.title }}</p>
      <ol :aria-labelledby="`${uid}-${i}`" class="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-white p-1 shadow-xs">
        <li v-for="s in g.steps" :key="s.href">
          <a :href="s.href" :aria-current="s === current ? 'page' : undefined"
            class="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[0.95rem] font-semibold no-underline transition-colors"
            :class="s === current ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface hover:text-ink'">
            <span class="font-mono text-xs" :class="s === current ? 'text-white/70' : 'text-ink-soft/80'">{{ s.label }}</span>{{ s.name }}
          </a>
        </li>
      </ol>
    </div>
  </nav>
</template>
