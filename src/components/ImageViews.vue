<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { CAMERA_ERROR, failed } from '../camera';
import { at, drawSample, H, W, type RGB } from '../image';
import type { PixelLesson } from '../lessons';
import CameraButton from './lab/CameraButton.vue';

const props = defineProps<{
  lesson: PixelLesson;
  params: Record<string, number>;
  kernel: number[];
  stream: MediaStream | null;
}>();

const input = useTemplateRef('input');
const output = useTemplateRef('output');
const hint = 'Point at or tap the output picture to see the numbers.';
const readout = ref(hint);
const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
let inCtx: CanvasRenderingContext2D;
let outCtx: CanvasRenderingContext2D;
let point: [number, number] | null = null;
let frame = 0;

function render() {
  const d = inCtx.getImageData(0, 0, W, H).data;
  const img = outCtx.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      img.data.set([...props.lesson.pixel(d, x, y, props.params, props.kernel), 255], at(x, y));
  outCtx.putImageData(img, 0, 0);
  if (!point) return;
  const [x, y] = point;
  const out = Array.from(img.data.slice(at(x, y), at(x, y) + 3)) as RGB;
  readout.value = props.lesson.explain(d, x, y, props.params, out, props.kernel);
  outCtx.strokeStyle = '#12a594';
  outCtx.strokeRect(x - 3, y - 3, 7, 7);
}

function inspect(e: PointerEvent) {
  const r = output.value!.getBoundingClientRect();
  const limit = (v: number, max: number) => Math.max(0, Math.min(max - 1, Math.floor(v)));
  point = [limit(((e.clientX - r.left) / r.width) * W, W), limit(((e.clientY - r.top) / r.height) * H, H)];
  render();
}

function loop() {
  if (video.readyState >= 2) {
    inCtx.save();
    inCtx.scale(-1, 1); // mirror, so it feels natural
    inCtx.drawImage(video, -W, 0, W, H);
    inCtx.restore();
    render();
  }
  frame = requestAnimationFrame(loop);
}

async function useSource(stream: MediaStream | null) {
  cancelAnimationFrame(frame);
  video.srcObject = stream;
  if (stream) {
    await video.play().catch(() => {}); // rejects if the camera is stopped meanwhile
    if (props.stream === stream) loop();
  } else {
    drawSample(inCtx);
    render();
  }
}

watch(() => props.stream, useSource);
watch(() => props.lesson, () => { point = null; readout.value = hint; });
watch(() => [props.lesson, props.params, props.kernel], render, { deep: true, flush: 'post' });

onMounted(() => {
  inCtx = input.value!.getContext('2d', { willReadFrequently: true })!;
  outCtx = output.value!.getContext('2d')!;
  useSource(props.stream);
});
onUnmounted(() => cancelAnimationFrame(frame));
</script>

<template>
  <section id="views" class="fig lab-bench my-0 grid-cols-1 sm:grid-cols-2" aria-label="Pictures">
    <div class="col-span-full flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p role="status" class="flex items-center gap-2 text-sm" :class="failed ? 'font-semibold text-bad' : 'text-ink-soft'">
        <i class="size-2 shrink-0 rounded-full" :class="stream || failed ? 'bg-bad' : 'bg-ink-soft/50'"></i>
        {{ failed ? CAMERA_ERROR : stream ? 'Live camera' : 'Showing the sample picture' }}
      </p>
      <CameraButton primary />
    </div>
    <figure>
      <canvas ref="input" :width="W" :height="H" class="rounded-lg ring-1 ring-line"></canvas>
      <figcaption class="mt-2 text-sm text-ink-soft">Input</figcaption>
    </figure>
    <figure>
      <canvas id="output" ref="output" :width="W" :height="H" class="cursor-crosshair touch-none rounded-lg ring-2 ring-accent"
        @pointermove="inspect" @pointerdown="inspect"></canvas>
      <figcaption class="mt-2 text-sm font-semibold text-accent">Output (point at a pixel)</figcaption>
    </figure>
    <pre id="inspect" class="well col-span-full min-h-24 p-4 font-mono text-[0.85rem] leading-relaxed whitespace-pre-wrap">{{ readout }}</pre>
  </section>
</template>
