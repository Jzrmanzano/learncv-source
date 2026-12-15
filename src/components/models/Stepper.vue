<script setup lang="ts">
// Numbered steps of a process; the numbers matter because the steps run in this order
defineProps<{ steps: string[]; modelValue: number }>();
defineEmits<{ 'update:modelValue': [step: number] }>();
</script>

<template>
  <div class="grid gap-1 rounded-xl border border-line bg-white p-1 shadow-xs sm:grid-cols-3" role="group" aria-label="Steps">
    <button v-for="(s, i) in steps" :key="s" type="button" :aria-pressed="modelValue === i"
      class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-left leading-tight font-semibold transition-colors"
      :class="modelValue === i ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface hover:text-ink'"
      @click="$emit('update:modelValue', i)">
      <span class="grid size-6 shrink-0 place-items-center rounded-md font-mono text-xs"
        :class="modelValue === i ? 'bg-white/15' : 'bg-surface-2'">{{ i + 1 }}</span>{{ s }}
    </button>
  </div>
</template>
