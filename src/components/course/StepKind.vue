<script setup lang="ts">
// Whether a step is an article to read or a lesson to try, as a small tag
defineProps<{ kind: 'read' | 'lab' }>();
</script>

<template>
  <span class="inline-block min-w-11 rounded-md px-1.5 py-px text-center text-xs leading-5 font-semibold"
    :class="kind === 'lab' ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-ink-soft'">{{ kind === 'lab' ? 'Lab' : 'Read' }}</span>
</template>
