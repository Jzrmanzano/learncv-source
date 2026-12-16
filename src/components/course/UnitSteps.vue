<script setup lang="ts">
// A unit's steps in the syllabus. A unit that goes deeper into a step, such as Object
// detection inside Model families, is listed inside that step's row.
import { unitsUnder, type Unit } from '../../curriculum';
import StepKind from './StepKind.vue';

defineProps<{ unit: Unit }>();
</script>

<template>
  <ol class="divide-y divide-line">
    <li v-for="s in unit.steps" :key="s.href">
      <a :href="s.href" class="group flex items-center gap-3 px-4 py-3 text-ink no-underline transition-colors hover:bg-surface">
        <span class="w-8 shrink-0 font-mono text-xs text-ink-soft">{{ s.label }}</span>
        <StepKind :kind="s.kind" class="shrink-0" />
        <span class="font-semibold group-hover:text-accent">{{ s.title }}</span>
      </a>
      <div v-if="unitsUnder(s).length" class="grid gap-5 border-t border-line bg-surface p-4 sm:pl-15">
        <section v-for="v in unitsUnder(s)" :key="v.id" :aria-label="v.title">
          <p class="font-semibold"><span class="mr-2 font-mono text-xs font-normal text-ink-soft">Unit {{ v.number }}</span>{{ v.title }}</p>
          <p class="text-[0.95rem] text-ink-soft">{{ v.summary }}</p>
          <div class="mt-2.5 overflow-hidden rounded-xl border border-line bg-white">
            <UnitSteps :unit="v" />
          </div>
        </section>
      </div>
    </li>
  </ol>
</template>
