<script setup lang="ts">
// Previous and Next at the end of every step, following the course from lab to reading and back
import { computed } from 'vue';
import { neighbors, unitPath, type Step } from '../../curriculum';
import { link } from '../../router';
import StepKind from './StepKind.vue';

const props = defineProps<{ step: Step }>();
const around = computed(() => neighbors(props.step));

// These links sit at the bottom of the page, and the router keeps your place between
// Lab lessons, so start the next step at its top. A link opened in a new tab moves nothing here.
function toTop(e: MouseEvent) {
  if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) scrollTo(0, 0);
}
</script>

<template>
  <nav aria-label="Course" class="grid items-stretch gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
    <a v-if="around.prev" :href="around.prev.href" class="group order-2 grid content-center gap-1.5 rounded-2xl border border-line p-6 text-ink no-underline transition-colors hover:border-ink-soft md:order-1"
      @click="toTop">
      <span class="text-sm font-semibold text-ink-soft">Previous</span>
      <span class="flex items-baseline gap-2.5 font-semibold group-hover:text-accent">
        <span class="font-mono text-xs text-ink-soft">{{ around.prev.label }}</span>{{ around.prev.title }}
      </span>
    </a>
    <span v-else class="hidden md:order-1 md:block"></span>

    <a v-if="around.next" :href="around.next.href" class="group order-1 grid gap-2 rounded-2xl border border-line bg-surface p-7 text-ink no-underline transition-colors hover:border-ink-soft hover:bg-white sm:p-10 md:order-2"
      @click="toTop">
      <span class="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
        Next<StepKind :kind="around.next.kind" /><span class="font-mono text-xs">{{ around.next.label }}</span>· {{ unitPath(around.next.unit) }}
      </span>
      <span class="text-3xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%] group-hover:text-accent sm:text-5xl">{{ around.next.title }}</span>
      <span v-if="around.next.summary" class="mt-1 max-w-xl text-ink-soft">{{ around.next.summary }}</span>
    </a>
    <a v-else :href="link()" class="group order-1 grid gap-2 rounded-2xl border border-line bg-surface p-7 text-ink no-underline transition-colors hover:border-ink-soft hover:bg-white sm:p-10 md:order-2">
      <span class="text-sm font-semibold text-ink-soft">That was the last step</span>
      <span class="text-3xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%] group-hover:text-accent sm:text-5xl">Back to the course</span>
      <span class="mt-1 max-w-xl text-ink-soft">Every unit, with the labs and readings in order.</span>
    </a>
  </nav>
</template>
