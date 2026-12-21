<script setup lang="ts">
// The frame around a model lesson's pictures: what to do before there is a
// picture, then the input and the output side by side, as the pixel lessons
// show theirs, joined by a pipe that carries the model's time per answer, with
// a status note over the output, and the model's state below them, beside the
// button that stops the camera.
import { onMounted, ref, useTemplateRef, watch } from 'vue';
import { CAMERA_ERROR, failed } from '../../camera';
import CameraButton from './CameraButton.vue';
import type { Source } from './stage';

const props = withDefaults(defineProps<{
  source: Source;
  /** The stage's input picture, useStage's `input`; the lesson's own canvas, in the slot, is the output */
  input: HTMLCanvasElement;
  /** The output's caption */
  output?: string;
  /** A note over the picture, such as "No hand found"; empty for none */
  banner: string;
  /** Heading and line shown before there is a picture */
  ask: string;
  askText: string;
  device: string;
  state: 'loading' | 'ready' | 'error';
  ms: number;
  photoError: boolean;
}>(), { output: 'Output' });
const emit = defineEmits<{ photo: [e: Event] }>();

const inputBox = useTemplateRef('inputBox');
onMounted(() => inputBox.value!.append(props.input));

// The stage times every answer, so each new time is a new answer: send a dot down the
// pipe that takes as long to cross as the answer took, at least long enough to be seen.
// A fast model answers again before a dot is across; that answer sends none, so the
// dots stream past instead of restarting at the start of the line.
const answers = ref(0);
const crossing = ref(0);
let sent = 0;
watch(() => props.ms, ms => {
  const now = performance.now();
  if (!ms || now - sent < crossing.value * 0.8) return; // the last dot is still on its way
  crossing.value = Math.max(150, ms);
  sent = now;
  answers.value++;
});
</script>

<template>
  <div v-if="!source" class="plot-paper grid aspect-[4/3] place-content-center justify-items-center gap-3 rounded-lg p-6 text-center ring-1 ring-line">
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
  <!-- Hidden, not removed, before there is a picture: the stage draws into both canvases from the start -->
  <div v-show="source" class="panes items-center">
    <figure>
      <div ref="inputBox" class="aspect-[4/3] overflow-hidden rounded-lg bg-surface-2 ring-1 ring-line"></div>
      <figcaption class="mt-2 text-sm text-ink-soft">Input</figcaption>
    </figure>
    <!-- Level with the pictures, not their captions: the caption's height sits under it -->
    <div class="flex items-center justify-center gap-3 sm:mb-7 sm:flex-col sm:gap-1.5">
      <p class="readout order-2 text-sm leading-none sm:order-none" :class="ms ? 'text-ink' : 'invisible'">{{ Math.round(ms) }} ms</p>
      <div class="pipe-line order-1 sm:order-none">
        <i v-if="ms" :key="answers" class="pipe-dot" :style="{ animationDuration: `${crossing}ms` }"></i>
      </div>
      <p class="order-3 text-xs leading-tight text-ink-soft sm:order-none sm:text-center" :class="ms ? '' : 'invisible'">per picture</p>
    </div>
    <figure>
      <div class="relative aspect-[4/3] overflow-hidden rounded-lg bg-surface-2 ring-2 ring-accent">
        <slot />
        <p v-if="banner" role="status"
          class="absolute top-2 left-2 max-w-[calc(100%-1rem)] rounded-md bg-white/95 px-2.5 py-1 text-sm font-semibold shadow-xs ring-1 ring-line">
          {{ banner }}
        </p>
      </div>
      <figcaption class="mt-2 text-sm font-semibold text-accent">{{ output }}</figcaption>
    </figure>
  </div>

  <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
    <p class="flex items-center gap-2" :class="state === 'error' ? 'font-semibold text-bad' : 'text-ink-soft'">
      <i class="size-2 rounded-full" :class="state === 'error' ? 'bg-bad' : state === 'ready' ? 'bg-good' : 'bg-ink-soft/50'"></i>{{ device }}
    </p>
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
