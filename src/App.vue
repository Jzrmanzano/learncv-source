<script setup lang="ts">
import { computed } from 'vue';
import LogoMark from './components/LogoMark.vue';
import Credits from './pages/Credits.vue';
import Home from './pages/Home.vue';
import Lab from './pages/Lab.vue';
import Models from './pages/Models.vue';
import { link, route } from './router';

const pages = { home: Home, lab: Lab, models: Models, credits: Credits };
const section = computed(() => (Object.hasOwn(pages, route.value.section) ? route.value.section : 'home') as keyof typeof pages);
// A plain #content link would change the route, so move focus by hand
const skip = () => document.getElementById('content')?.focus();
const navLink = (on: boolean) => (on ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface-2 hover:text-ink');
</script>

<template>
  <a class="sr-only rounded-lg bg-ink px-3 py-2 font-semibold text-white focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20"
    :href="link()" @click.prevent="skip">Skip to content</a>
  <header class="sticky top-0 z-10 border-b border-line bg-white/85 backdrop-blur">
    <div class="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
      <a class="flex items-center gap-2.5 text-lg font-bold tracking-tight text-ink no-underline [font-stretch:115%]" :href="link()">
        <LogoMark />LearnCV
      </a>
      <nav aria-label="Main" class="flex gap-1 text-[0.95rem] font-semibold">
        <a :href="link('lab')" class="rounded-lg px-3 py-1.5 no-underline transition-colors" :class="navLink(section === 'lab')"
          :aria-current="section === 'lab' ? 'page' : undefined">Laboratory</a>
        <a :href="link('models')" class="rounded-lg px-3 py-1.5 no-underline transition-colors" :class="navLink(section === 'models')"
          :aria-current="section === 'models' ? 'page' : undefined">Models</a>
      </nav>
    </div>
  </header>
  <div id="content" tabindex="-1" class="focus:outline-none">
    <component :is="pages[section]" />
  </div>
  <footer class="border-t border-line bg-surface">
    <div class="mx-auto flex max-w-6xl flex-wrap items-baseline justify-between gap-x-6 gap-y-2 px-5 py-8 text-sm text-ink-soft">
      <p>Everything runs in your browser. Camera video never leaves this device.</p>
      <nav aria-label="About this site" class="flex flex-wrap gap-x-6 gap-y-2">
        <a :href="link('credits')" class="font-semibold text-ink-soft underline decoration-line decoration-2 underline-offset-4 hover:text-ink hover:decoration-accent">Credits and licenses</a>
        <!-- The AGPL v3.0 asks a site that runs AGPL code to offer its visitors the source -->
        <a href="https://github.com/Jzrmanzano/learncv-source" class="font-semibold text-ink-soft underline decoration-line decoration-2 underline-offset-4 hover:text-ink hover:decoration-accent">Source code</a>
      </nav>
    </div>
  </footer>
</template>
