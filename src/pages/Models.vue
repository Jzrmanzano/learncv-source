<script setup lang="ts">
import { computed } from 'vue';
import CourseNav from '../components/course/CourseNav.vue';
import StepTabs, { type StepGroup } from '../components/course/StepTabs.vue';
import { stepFor, TOP_UNITS, unitPath, unitsUnder, type Unit } from '../curriculum';
import { ARTICLES } from '../models';
import { route } from '../router';

// One group per unit's readings. A unit that goes deeper into an article, such as
// Object detection inside Model families, joins a group of its own right after it.
const reads = (u: Unit) => u.steps.filter(s => s.kind === 'read');
const groups: StepGroup[] = TOP_UNITS.flatMap(u => [
  { title: u.title, steps: reads(u) },
  ...reads(u).map(s => ({ title: `Inside ${s.title}`, steps: unitsUnder(s).flatMap(reads) })),
]).filter(g => g.steps.length);

const article = computed(() => ARTICLES.find(a => a.slug === route.value.id) ?? ARTICLES[0]);
const step = computed(() => stepFor('read', article.value.slug)!);
const signature = computed(() => [
  ['Input', article.value.io.input],
  ['Inside', article.value.io.inside],
  ['Output', article.value.io.output],
]);
</script>

<template>
  <main>
    <section class="plot-paper border-b border-line">
      <div class="mx-auto max-w-6xl px-5 pt-8 pb-14 sm:pb-20">
        <StepTabs label="Readings" :groups="groups" :current="step" />

        <div class="mt-12 grid items-end gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div>
            <p class="text-sm font-semibold text-ink-soft"><span class="font-mono text-xs">{{ step.label }}</span> · {{ unitPath(step.unit) }}</p>
            <h1 class="mt-2 text-[clamp(2.6rem,6.4vw,4.75rem)] leading-[1.02] font-bold tracking-[-0.035em]">{{ article.title }}</h1>
            <p class="mt-6 max-w-2xl text-xl leading-relaxed text-ink-soft">{{ article.lede }}</p>
          </div>
          <dl class="overflow-hidden rounded-xl border border-line bg-white text-sm shadow-xs" aria-label="What the model takes in and returns">
            <div class="colorbar h-1"></div>
            <div v-for="([label, value], i) in signature" :key="label" class="grid grid-cols-[4.5rem_1fr] gap-3 px-4 py-2.5"
              :class="{ 'border-t border-line': i > 0 }">
              <dt class="text-ink-soft">{{ label }}</dt>
              <dd class="font-mono text-[0.8rem] leading-snug font-medium">{{ value }}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>

    <article :key="article.slug" class="mx-auto max-w-6xl px-5 pt-14
      [&>h2]:mt-20 [&>h2]:max-w-[38rem] [&>h2]:text-[1.85rem] [&>h2]:leading-tight [&>h2]:font-bold [&>h2]:tracking-[-0.025em]
      [&>h2:first-child]:mt-0
      [&>p]:mt-5 [&>p]:max-w-[38rem]
      [&>p_a]:font-semibold [&>p_a]:text-accent [&>p_a]:underline [&>p_a]:decoration-accent/40 [&>p_a]:decoration-2 [&>p_a]:underline-offset-4 [&>p_a:hover]:decoration-accent
      [&>ul]:mt-5 [&>ul]:max-w-[38rem] [&>ul]:list-disc [&>ul]:pl-6 [&>ul>li]:mt-2 [&>ul>li]:marker:text-accent">
      <component :is="article.body" />
    </article>
    <div class="mx-auto max-w-6xl px-5 pt-20 pb-20">
      <CourseNav :step="step" />
    </div>
  </main>
</template>
