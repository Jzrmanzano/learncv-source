<script setup lang="ts">
import HeroPicture from '../components/HeroPicture.vue';
import { ARTICLES } from '../models';
import { LESSONS } from '../lessons';
import { link } from '../router';

const lessonTitle = (t: string) => t.replace(/^\d+\.\s*/, '');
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
            <a :href="link('lab')" class="btn btn-primary px-5 py-2.5 text-base no-underline">Open the Lab</a>
            <a :href="link('models')" class="btn px-5 py-2.5 text-base no-underline">Read about the models</a>
          </div>
        </div>
        <HeroPicture />
      </div>
    </section>

    <div class="mx-auto grid max-w-6xl gap-14 px-5 py-16 sm:py-20 md:grid-cols-2">
      <section aria-labelledby="home-lab">
        <h2 id="home-lab" class="text-3xl font-bold tracking-[-0.03em]">
          <a :href="link('lab')" class="text-ink no-underline hover:text-accent">Lab</a>
        </h2>
        <p class="mt-2 text-ink-soft">Lessons you can poke at, using your camera or a sample picture.</p>
        <ol class="mt-6 divide-y divide-line overflow-hidden rounded-xl border border-line">
          <li v-for="(l, n) in LESSONS" :key="l.name">
            <a :href="link('lab', l.name.toLowerCase())"
              class="group flex items-center gap-4 bg-white px-4 py-3 font-semibold text-ink no-underline transition-colors hover:bg-surface">
              <span class="grid size-6 place-items-center rounded-md bg-surface-2 font-mono text-xs text-ink-soft">{{ n + 1 }}</span>
              <span class="group-hover:text-accent">{{ lessonTitle(l.title) }}</span>
            </a>
          </li>
        </ol>
      </section>

      <section aria-labelledby="home-models">
        <h2 id="home-models" class="text-3xl font-bold tracking-[-0.03em]">
          <a :href="link('models')" class="text-ink no-underline hover:text-accent">Models</a>
        </h2>
        <p class="mt-2 text-ink-soft">What goes on inside the models behind detection and tracking, with figures you can move.</p>
        <ol class="mt-6 divide-y divide-line overflow-hidden rounded-xl border border-line">
          <li v-for="(a, n) in ARTICLES" :key="a.slug">
            <a :href="link('models', a.slug)" class="group flex gap-4 bg-white px-4 py-3.5 text-ink no-underline transition-colors hover:bg-surface">
              <span class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-surface-2 font-mono text-xs text-ink-soft">{{ n + 1 }}</span>
              <span>
                <b class="block font-semibold group-hover:text-accent">{{ a.title }}</b>
                <span class="mt-0.5 block text-[0.95rem] text-ink-soft">{{ a.summary }}</span>
              </span>
            </a>
          </li>
        </ol>
      </section>
    </div>
  </main>
</template>
