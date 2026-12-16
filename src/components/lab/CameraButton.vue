<script setup lang="ts">
// Turns the camera on and off. It sits beside the picture the camera fills, so
// the way to stop it is in view the whole time it is on.
import { stream, toggleCamera } from '../../camera';

/** `primary` draws "Use my camera" as the page's main button */
defineProps<{ primary?: boolean }>();
</script>

<template>
  <button type="button" class="btn px-3.5 py-1.5" :class="primary && !stream ? 'btn-primary' : ''" @click="toggleCamera">
    <template v-if="stream"><i class="size-2 rounded-full bg-bad" aria-hidden="true"></i>Stop camera</template>
    <template v-else>Use my camera</template>
  </button>
</template>
