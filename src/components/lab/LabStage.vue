<script setup lang="ts">
// The frame around a model lesson's canvas: what to do before there is a
// picture, a status note over it, and the model's state and speed below it,
// beside the button that stops the camera.
import { CAMERA_ERROR, failed } from '../../camera';
import CameraButton from './CameraButton.vue';
import type { Source } from './stage';

defineProps<{
  source: Source;
  /** A note over the picture, such as "No hand found"; empty for none */
  banner: string;
  /** Heading and line shown before there is a picture */
  ask: string;
  askText: string;
  device: string;
  state: 'loading' | 'ready' | 'error';
  ms: number;
  photoError: boolean;
}>();
const emit = defineEmits<{ photo: [e: Event] }>();
</script>

<template>
  <div class="relative aspect-[4/3] overflow-hidden rounded-lg bg-surface-2 ring-1 ring-line">
    <slot />

    <div v-if="!source" class="plot-paper absolute inset-0 grid place-content-center justify-items-center gap-3 p-6 text-center">
      <p class="text-xl font-bold tracking-tight">{{ ask }}</p>
      <p class="max-w-sm text-ink-soft">{{ askText }} Both stay on this device.</p>
      <div class="mt-2 flex flex-wrap justify-center gap-2">
        <CameraButton primary />
        <label class="btn cursor-pointer px-4 py-2 focus-within:ring-2 focus-within:ring-accent">
          Open a photo<input type="file" accept="image/*" class="sr-only" @change="emit('photo', $event)">
        </label>
      </div>
      <p v-if="failed" role="alert" class="max-w-sm text-sm font-semibold text-bad">{{ CAMERA_ERROR }}</p>
    </div>
    <p v-else-if="banner" role="status"
      class="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] rounded-lg bg-white/95 px-3 py-1.5 text-sm font-semibold shadow-xs ring-1 ring-line">
      {{ banner }}
    </p>
  </div>

  <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
    <p class="flex items-center gap-2" :class="state === 'error' ? 'font-semibold text-bad' : 'text-ink-soft'">
      <i class="size-2 rounded-full" :class="state === 'error' ? 'bg-bad' : state === 'ready' ? 'bg-good' : 'bg-ink-soft/50'"></i>{{ device }}
    </p>
    <p v-if="ms" class="text-ink-soft"><b class="readout text-base text-ink">{{ Math.round(ms) }} ms</b> per picture</p>
    <div v-if="source" class="ml-auto flex flex-wrap gap-2">
      <label v-if="source === 'photo'" class="btn cursor-pointer px-3 py-1.5 focus-within:ring-2 focus-within:ring-accent">
        Open another photo<input type="file" accept="image/*" class="sr-only" @change="emit('photo', $event)">
      </label>
      <CameraButton />
    </div>
    <p v-if="failed && source" role="alert" class="w-full font-semibold text-bad">{{ CAMERA_ERROR }}</p>
    <p v-if="photoError" role="alert" class="w-full font-semibold text-bad">That file could not be opened as a picture. Try a JPEG or PNG.</p>
  </div>
</template>
