<script setup lang="ts">
import { reactive } from 'vue';
import type { Check } from './shared';

defineProps<{ items: Check[] }>();
const picked = reactive<Record<number, number>>({});

function answerClass(c: Check, n: number, i: number) {
  if (picked[n] !== i) return 'border-line bg-white text-ink hover:border-ink-soft';
  return i === c.answer ? 'border-good bg-good text-white' : 'border-bad/40 bg-[#fef3f2] text-bad line-through';
}
</script>

<template>
  <section class="mt-20 max-w-3xl rounded-2xl border border-line bg-surface p-6 sm:p-8" aria-labelledby="check-title">
    <h2 id="check-title" class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">Check yourself</h2>
    <div v-for="(c, n) in items" :key="c.q" class="mt-7">
      <p class="flex gap-3 font-semibold">
        <span class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-ink font-mono text-xs text-white" aria-hidden="true">{{ n + 1 }}</span>
        <span>{{ c.q }}</span>
      </p>
      <div class="mt-3 flex flex-wrap gap-2 sm:pl-9" role="group" :aria-label="c.q">
        <button v-for="(option, i) in c.options" :key="option" type="button" :aria-pressed="picked[n] === i"
          class="rounded-lg border px-3.5 py-2 text-left text-[0.95rem] font-semibold shadow-xs transition-colors"
          :class="answerClass(c, n, i)" @click="picked[n] = i">{{ option }}</button>
      </div>
      <p class="mt-3 min-h-6 text-[0.95rem] sm:pl-9" aria-live="polite">
        <template v-if="picked[n] === c.answer"><strong class="text-good">Right.</strong> {{ c.why }}</template>
        <template v-else-if="picked[n] !== undefined"><strong class="text-bad">Not quite.</strong> {{ c.hint }}</template>
      </p>
    </div>
  </section>
</template>
