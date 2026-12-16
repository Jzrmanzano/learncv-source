<script setup lang="ts">
import StepKind from '../components/course/StepKind.vue';
import UnitSteps from '../components/course/UnitSteps.vue';
import HeroPicture from '../components/HeroPicture.vue';
import { PATH, TOP_UNITS, type Step } from '../curriculum';
import { link } from '../router';

const count = (kind: Step['kind']) => PATH.filter(s => s.kind === kind).length;
</script>

<template>
  <main>
    <section class="plot-paper border-b border-line">
      <div class="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-14 pb-16 sm:pb-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div>
          <h1 class="text-[clamp(2.75rem,6.5vw,5rem)] leading-[1.02] font-bold tracking-[-0.04em]">Learn how computers see</h1>
          <p class="mt-6 max-w-xl text-xl leading-relaxed text-ink-soft">
            A small workshop for learning the basics of computer vision. It starts with how a picture
            becomes a grid of numbers, and works up to how models find objects and track hands.
          </p>
          <div class="mt-8 flex flex-wrap gap-2.5">
            <a :href="PATH[0].href" class="btn btn-primary px-5 py-2.5 text-base no-underline">Start the course</a>
            <a :href="link('models')" class="btn px-5 py-2.5 text-base no-underline">Read about the models</a>
          </div>
        </div>
        <HeroPicture />
      </div>
    </section>

    <section aria-labelledby="home-course" class="mx-auto max-w-6xl px-5 py-16 sm:py-20">
      <div class="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div>
          <h2 id="home-course" class="text-3xl font-bold tracking-[-0.03em]">The course</h2>
          <p class="mt-2 max-w-2xl text-ink-soft">
            {{ count('lab') }} labs and {{ count('read') }} readings, in order. Every step ends with a link to the next one.
          </p>
        </div>
        <dl class="grid gap-1.5 text-sm text-ink-soft">
          <div class="flex items-center gap-2.5"><dt><StepKind kind="lab" /></dt><dd>Try it on your camera or a sample picture</dd></div>
          <div class="flex items-center gap-2.5"><dt><StepKind kind="read" /></dt><dd>A reading with figures you can move</dd></div>
        </dl>
      </div>

      <ol class="mt-10 grid gap-12">
        <li v-for="u in TOP_UNITS" :key="u.id" class="grid items-start gap-5 border-t border-line pt-8 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:gap-12">
          <div>
            <p class="font-mono text-sm text-ink-soft">Unit {{ u.number }}</p>
            <h3 class="mt-1 text-2xl leading-tight font-bold tracking-[-0.02em]">{{ u.title }}</h3>
            <p class="mt-2 text-[0.95rem] text-ink-soft">{{ u.summary }}</p>
          </div>
          <div class="overflow-hidden rounded-xl border border-line bg-white">
            <UnitSteps :unit="u" />
          </div>
        </li>
      </ol>
    </section>
  </main>
</template>
