<script setup lang="ts">
// A 3 × 3 kernel with its weights painted in viridis, the smallest picture of what the site teaches
const CELLS = ['#440154', '#3b528b', '#21918c', '#3b528b', '#21918c', '#5ec962', '#21918c', '#5ec962', '#fde725'];
</script>

<template>
  <svg viewBox="0 0 22 22" class="size-6" aria-hidden="true">
    <rect v-for="(c, i) in CELLS" :key="i" :x="(i % 3) * 7.5" :y="Math.floor(i / 3) * 7.5" width="6.5" height="6.5" rx="1.2" :fill="c" />
  </svg>
</template>
