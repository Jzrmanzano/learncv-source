<script setup lang="ts">
// The two models a Lab lesson can run, with each one's file size: Google's
// MediaPipe model, the default, and Ultralytics' YOLO26, which downloads only
// when picked.
import { ENGINE_BYTES, YOLO, type Engine, type YoloTask } from '../../yolo';

defineProps<{ task: YoloTask; mediapipe: [name: string, bytes: number] }>();
const engine = defineModel<Engine>({ required: true });
const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
    <div class="flex flex-wrap gap-1.5" role="group" aria-label="Model">
      <button type="button" class="btn" :aria-pressed="engine === 'mediapipe'" @click="engine = 'mediapipe'">
        {{ mediapipe[0] }} <span class="font-mono text-xs font-normal opacity-75">{{ mb(mediapipe[1]) }}</span>
      </button>
      <button type="button" class="btn" :aria-pressed="engine === 'yolo'" @click="engine = 'yolo'">
        {{ YOLO[task].name }} <span class="font-mono text-xs font-normal opacity-75">{{ mb(YOLO[task].bytes) }}</span>
      </button>
    </div>
    <p class="text-ink-soft">
      {{ engine === 'yolo'
        ? `Runs in ONNX Runtime, whose ${mb(ENGINE_BYTES)} engine also downloads the first time.`
        : 'YOLO26 downloads only if you pick it.' }}
    </p>
  </div>
</template>
