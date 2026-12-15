<script setup lang="ts">
import { computed } from 'vue';
import LogoMark from './components/LogoMark.vue';
import Home from './pages/Home.vue';
import Lab from './pages/Lab.vue';
import Models from './pages/Models.vue';
import { link, route } from './router';

const section = computed(() => (route.value.section === 'lab' || route.value.section === 'models' ? route.value.section : 'home'));
const pages = { home: Home, lab: Lab, models: Models };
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
          :aria-current="section === 'lab' ? 'page' : undefined">Lab</a>
        <a :href="link('models')" class="rounded-lg px-3 py-1.5 no-underline transition-colors" :class="navLink(section === 'models')"
          :aria-current="section === 'models' ? 'page' : undefined">Models</a>
      </nav>
    </div>
  </header>
  <div id="content" tabindex="-1" class="focus:outline-none">
    <component :is="pages[section]" />
  </div>
  <footer class="border-t border-line bg-surface">
    <p class="mx-auto max-w-6xl px-5 py-8 text-sm text-ink-soft">Everything runs in your browser. Camera video never leaves this device.</p>
  </footer>
</template>
