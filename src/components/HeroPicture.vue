<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue';
import { drawSample, H, near, W } from '../image';

const canvas = useTemplateRef('canvas');
const block = ref(8);
const hint = 'Point at the picture to read a pixel. Use the slider to change the block size.';
const readout = ref(hint);
let ctx: CanvasRenderingContext2D;
let source: Uint8ClampedArray;
let sourceImage: ImageData;
let point: [number, number] | null = null;

function draw() {
  if (block.value === 1) ctx.putImageData(sourceImage, 0, 0);
  else {
    const b = block.value;
    for (let y = 0; y < H; y += b)
      for (let x = 0; x < W; x += b) {
        const i = near(x + (b >> 1), y + (b >> 1));
        ctx.fillStyle = `rgb(${source[i]} ${source[i + 1]} ${source[i + 2]})`;
        ctx.fillRect(x, y, b, b);
      }
  }
  if (!point) return;
  const b = block.value;
  const [px, py] = point;
  ctx.strokeStyle = '#0e7c70';
  ctx.lineWidth = 2;
  ctx.strokeRect(px - (px % b) - 1, py - (py % b) - 1, b + 2, b + 2);
}

function read(e: PointerEvent) {
  const r = canvas.value!.getBoundingClientRect();
  const x = Math.max(0, Math.min(W - 1, Math.floor(((e.clientX - r.left) / r.width) * W)));
  const y = Math.max(0, Math.min(H - 1, Math.floor(((e.clientY - r.top) / r.height) * H)));
  point = [x, y];
  const b = block.value;
  const i = near(x - (x % b) + (b >> 1), y - (y % b) + (b >> 1));
  readout.value = `pixel (${x}, ${y})   red ${source[i]}   green ${source[i + 1]}   blue ${source[i + 2]}`;
  draw();
}

function leave() {
  point = null;
  readout.value = hint;
  draw();
}

function setBlock(e: Event) {
  block.value = Number((e.target as HTMLInputElement).value);
  draw();
}

onMounted(() => {
  ctx = canvas.value!.getContext('2d', { willReadFrequently: true })!;
  drawSample(ctx);
  sourceImage = ctx.getImageData(0, 0, W, H);
  source = sourceImage.data;
  draw();
});
</script>

<template>
  <figure class="fig my-0 bg-white shadow-sm">
    <canvas ref="canvas" :width="W" :height="H" role="img" class="cursor-crosshair touch-none rounded-lg ring-1 ring-line"
      aria-label="A sample picture of a red circle, a green square and a blue triangle, drawn from pixels"
      @pointermove="read" @pointerdown="read" @pointerleave="leave"></canvas>
    <figcaption class="grid gap-3">
      <label class="grid gap-1">
        <span class="flex items-baseline justify-between font-semibold">
          Block size
          <b class="readout text-2xl leading-none">{{ block }}<span class="ml-1 text-sm text-ink-soft">px</span></b>
        </span>
        <input type="range" min="1" max="48" :value="block" class="w-full" @input="setBlock">
      </label>
      <p class="min-h-12 rounded-lg bg-surface px-3 py-2 font-mono text-[0.8rem] whitespace-pre-wrap text-ink-soft">{{ readout }}</p>
    </figcaption>
  </figure>
</template>
