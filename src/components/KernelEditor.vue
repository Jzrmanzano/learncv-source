<script setup lang="ts">
import { ref, watch } from 'vue';
import { KERNELS } from '../lessons';

const kernel = defineModel<number[]>({ required: true });
const preset = ref('Do nothing');

watch(preset, name => (kernel.value = [...KERNELS[name]]), { immediate: true });

function setCell(n: number, event: Event) {
  const next = [...kernel.value];
  next[n] = Number((event.target as HTMLInputElement).value) || 0;
  kernel.value = next;
}
</script>

<template>
  <div class="grid gap-3">
    <select v-model="preset" aria-label="Kernel preset"
      class="w-full rounded-lg border border-line bg-white px-3 py-2 font-semibold text-ink shadow-xs hover:border-ink-soft">
      <option v-for="(_, name) in KERNELS" :key="name">{{ name }}</option>
    </select>
    <div class="grid w-fit grid-cols-3 gap-1">
      <input v-for="(v, n) in kernel" :key="`${preset}-${n}`" type="number" step="any"
        class="h-11 w-20 rounded-lg border border-line bg-white text-center font-mono text-sm font-medium text-ink tabular-nums shadow-xs hover:border-ink-soft focus:border-accent"
        :value="+v.toFixed(3)" :aria-label="`Kernel value ${n + 1}`" @input="setCell(n, $event)">
    </div>
  </div>
</template>
