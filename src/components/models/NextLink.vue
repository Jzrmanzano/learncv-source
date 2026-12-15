<script setup lang="ts">
defineProps<{ href: string; label: string; title: string; summary?: string }>();
</script>

<template>
  <a :href="href" class="group mt-20 grid gap-2 rounded-2xl border border-line bg-surface p-7 text-ink no-underline transition-colors hover:border-ink-soft hover:bg-white sm:p-10">
    <span class="text-sm font-semibold text-ink-soft">{{ label }}</span>
    <span class="text-3xl leading-tight font-bold tracking-[-0.03em] [font-stretch:112%] group-hover:text-accent sm:text-5xl">{{ title }}</span>
    <span v-if="summary" class="mt-1 max-w-xl text-ink-soft">{{ summary }}</span>
  </a>
</template>
