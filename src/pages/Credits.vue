<script setup lang="ts">
import { link } from '../router';

interface Credit {
  name: string;
  href: string;
  owner: string;
  license: string;
  licenseHref: string;
  use: string;
}

const APACHE = 'https://www.apache.org/licenses/LICENSE-2.0';
const OFL = 'https://openfontlicense.org';

const groups: { title: string; items: Credit[] }[] = [
  {
    title: 'Software',
    items: [
      {
        name: 'MediaPipe Tasks Vision', href: 'https://github.com/google-ai-edge/mediapipe', owner: 'Google',
        license: 'Apache 2.0', licenseHref: APACHE, use: 'Runs the hand model inside the page.',
      },
      {
        name: 'Vue', href: 'https://vuejs.org', owner: 'Evan You and Vue contributors',
        license: 'MIT', licenseHref: 'https://github.com/vuejs/core/blob/main/LICENSE', use: 'Builds the pages and keeps them in step with the sliders.',
      },
      {
        name: 'Vite', href: 'https://vite.dev', owner: 'VoidZero Inc. and Vite contributors',
        license: 'MIT', licenseHref: 'https://github.com/vitejs/vite/blob/main/LICENSE', use: 'Bundles the site for the browser.',
      },
      {
        name: 'Tailwind CSS', href: 'https://tailwindcss.com', owner: 'Tailwind Labs',
        license: 'MIT', licenseHref: 'https://github.com/tailwindlabs/tailwindcss/blob/main/LICENSE', use: 'Styles every page.',
      },
    ],
  },
  {
    title: 'Fonts',
    items: [
      {
        name: 'Mona Sans', href: 'https://github.com/github/mona-sans', owner: 'The Mona Sans Project Authors (GitHub)',
        license: 'OFL 1.1', licenseHref: OFL, use: 'Headings and text.',
      },
      {
        name: 'Geist Mono', href: 'https://github.com/vercel/geist-font', owner: 'The Geist Project Authors (Vercel)',
        license: 'OFL 1.1', licenseHref: OFL, use: 'Numbers, readouts and tensor shapes.',
      },
      {
        name: 'Fontsource', href: 'https://fontsource.org', owner: 'Fontsource contributors',
        license: 'MIT', licenseHref: 'https://github.com/fontsource/fontsource/blob/main/LICENSE', use: 'Packages both fonts so the site can serve them itself.',
      },
    ],
  },
];

const linkClass = 'font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-4 hover:decoration-accent';
</script>

<template>
  <main>
    <section class="plot-paper border-b border-line">
      <div class="mx-auto max-w-6xl px-5 pt-10 pb-10">
        <h1 class="text-[clamp(2.5rem,5.5vw,4rem)] leading-none font-bold tracking-[-0.04em]">Credits</h1>
        <p class="mt-4 max-w-xl text-lg text-ink-soft">
          LearnCV is built on other people's open work. Here is whose, under which license, and what each part does here.
        </p>
      </div>
    </section>

    <div class="mx-auto grid max-w-6xl gap-14 px-5 py-12">
      <section aria-labelledby="model">
        <h2 id="model" class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">Hand tracking model</h2>
        <div class="mt-5 grid gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div>
            <p class="text-2xl font-bold tracking-tight [font-stretch:112%]">MediaPipe Hand Landmarker</p>
            <p class="mt-1 text-ink-soft">By Google. Licensed under the
              <a :href="APACHE" :class="linkClass" target="_blank" rel="noopener">Apache License 2.0</a>.</p>
            <p class="mt-4">
              It finds the hands in a picture and places the 21 points in
              <a :href="link('lab', 'hands')" :class="linkClass">Lab lesson 6</a>. The model file is included unchanged, as
              Google publishes it, so it loads from this site instead of Google's servers.
            </p>
            <ul class="mt-4 grid gap-1.5">
              <li><a :class="linkClass" href="https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker" target="_blank" rel="noopener">Google's guide to the model</a></li>
              <li><a :class="linkClass" href="https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Hand%20Tracking%20(Lite_Full)%20with%20Fairness%20Oct%202021.pdf" target="_blank" rel="noopener">Model card</a>, with its intended uses, limits and fairness results</li>
              <li><a :class="linkClass" href="models/NOTICE.txt" target="_blank">Where this copy came from</a>, with its checksum</li>
            </ul>
          </div>
          <figure class="well p-5">
            <figcaption class="text-sm font-semibold text-ink-soft">The paper behind it</figcaption>
            <blockquote class="mt-2 text-[0.95rem] leading-relaxed">
              Fan Zhang, Valentin Bazarevsky, Andrey Vakunov, Andrei Tkachenka, George Sung, Chuo-Ling Chang and
              Matthias Grundmann. <cite class="font-semibold not-italic">MediaPipe Hands: On-device Real-time Hand Tracking.</cite>
              CVPR Workshop on Computer Vision for AR/VR, 2020.
            </blockquote>
            <a class="mt-3 inline-block font-mono text-sm" :class="linkClass" href="https://arxiv.org/abs/2006.10214" target="_blank" rel="noopener">arXiv:2006.10214</a>
          </figure>
        </div>
      </section>

      <section v-for="g in groups" :key="g.title" :aria-labelledby="`credits-${g.title}`">
        <h2 :id="`credits-${g.title}`" class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">{{ g.title }}</h2>
        <ul class="mt-5 divide-y divide-line rounded-2xl border border-line bg-white">
          <li v-for="c in g.items" :key="c.name" class="grid gap-x-6 gap-y-1 px-5 py-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] sm:items-baseline">
            <p>
              <a :href="c.href" class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-accent" target="_blank" rel="noopener">{{ c.name }}</a>
              <span class="block text-sm text-ink-soft">{{ c.owner }}</span>
            </p>
            <p class="text-ink-soft">{{ c.use }}</p>
            <a :href="c.licenseHref" target="_blank" rel="noopener"
              class="justify-self-start rounded-md bg-surface-2 px-2 py-0.5 font-mono text-xs font-medium text-ink no-underline hover:bg-accent-soft">{{ c.license }}</a>
          </li>
        </ul>
      </section>

      <section aria-labelledby="files" class="grid gap-8 lg:grid-cols-2">
        <div>
          <h2 id="files" class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">License files</h2>
          <p class="mt-4">
            The Apache License asks anyone who passes MediaPipe on to include its license and notices. They ship with this site:
          </p>
          <ul class="mt-3 grid gap-1.5">
            <li><a :class="linkClass" href="licenses/mediapipe-LICENSE.txt" target="_blank">MediaPipe license</a></li>
            <li><a :class="linkClass" href="licenses/mediapipe-NOTICE.txt" target="_blank">MediaPipe notices</a>, listing the open-source parts built into its engine</li>
          </ul>
        </div>
        <div>
          <h2 class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">Privacy</h2>
          <p class="mt-4">
            The camera picture is processed in this page and never uploaded. MediaPipe also tries to send Google usage
            statistics, such as timings and browser version, but no pictures. This site blocks those requests: its security
            policy only lets the page talk to the server it came from.
          </p>
        </div>
      </section>
    </div>
  </main>
</template>
