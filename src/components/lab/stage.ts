// The pictures the model lessons share, side by side as LabStage lays them out:
// the input, the camera (mirrored) or an opened photo as it comes, every frame;
// and the output, the frame the model read with the lesson's drawing over it,
// shown once the model has answered for it. A slow model slows the output only.
import { computed, onMounted, onUnmounted, ref, shallowRef, watch, type ShallowRef } from 'vue';
import { INK } from '../models/shared';

const WIDTH = 640; // canvas width; the height follows the picture's shape

export type Source = 'camera' | 'photo' | null;

export interface StageHooks {
  /** Gets the model ready for a camera (`still` false) or a photo (`still` true) */
  prepare(still: boolean): Promise<void>;
  /**
   * Runs the model on the canvas and keeps the results. A model that answers
   * later (ONNX Runtime's do) returns a promise: the results are drawn once it
   * settles, over the frame it read, and the model skips camera frames meanwhile
   * while the input goes on showing every one.
   */
  detect(canvas: HTMLCanvasElement, still: boolean): void | Promise<void>;
  /** Draws the results over the picture */
  draw(ctx: CanvasRenderingContext2D): void;
  /** Forgets the results, because the picture is changing */
  clear(): void;
}

export function useStage(
  canvas: Readonly<ShallowRef<HTMLCanvasElement | null>>,
  stream: () => MediaStream | null,
  hooks: StageHooks,
) {
  const photo = shallowRef<ImageBitmap | null>(null);
  const photoError = ref(false);
  const ms = ref(0);
  const source = computed<Source>(() => (stream() ? 'camera' : photo.value ? 'photo' : null));
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
  /** The input picture, for LabStage to show beside the output: every camera frame, with nothing drawn over it */
  const input = Object.assign(document.createElement('canvas'), { className: 'size-full object-contain' });
  input.setAttribute('role', 'img');
  input.setAttribute('aria-label', 'Input: the picture as it comes, before the model reads it');
  const inputCtx = input.getContext('2d')!;
  // The camera frame the model reads, kept off screen: the output goes on showing
  // the last frame and its results until the model has answered for this one
  const reading = document.createElement('canvas');
  const readingCtx = reading.getContext('2d')!;
  let ctx: CanvasRenderingContext2D;
  let frame = 0;
  let lastTime = -1;
  let waiting = false; // a model that answers later is still reading a camera frame

  // Canvas size is set by hand, not by Vue, because resizing a canvas clears it
  // and a Vue update would land after this frame has been drawn.
  function fitTo(w: number, h: number) {
    const height = Math.round((WIDTH * h) / w);
    for (const c of [canvas.value!, input]) if (c.width !== WIDTH || c.height !== height) [c.width, c.height] = [WIDTH, height];
  }

  function drawPicture(g = ctx) {
    const { width: w, height: h } = g.canvas;
    g.save();
    if (source.value === 'camera') {
      g.translate(w, 0);
      g.scale(-1, 1); // mirror, so it feels natural
      g.drawImage(video, 0, 0, w, h);
    } else if (photo.value) g.drawImage(photo.value, 0, 0, w, h);
    else g.clearRect(0, 0, w, h);
    g.restore();
  }

  /** Runs `run` and folds its time, until it answers, into the running average shown under the picture */
  function timed<T>(run: () => T): T {
    const start = performance.now(), out = run();
    const done = () => {
      const took = performance.now() - start;
      ms.value = ms.value ? ms.value * 0.9 + took * 0.1 : took;
    };
    if (out instanceof Promise) out.then(done, () => {});
    else done();
    return out;
  }

  function loop() {
    frame = requestAnimationFrame(loop);
    if (video.readyState < 2 || video.currentTime === lastTime) return; // no new frame yet
    lastTime = video.currentTime;
    fitTo(video.videoWidth, video.videoHeight);
    drawPicture(inputCtx); // the input shows every frame, even while the model is busy
    if (waiting) return;
    if (reading.width !== input.width || reading.height !== input.height) [reading.width, reading.height] = [input.width, input.height];
    readingCtx.drawImage(input, 0, 0); // the model reads exactly what the input showed
    const answer = hooks.detect(reading, false);
    // The frame and its results reach the output together, so no frame shows there without them
    const show = () => {
      ctx.drawImage(reading, 0, 0);
      hooks.draw(ctx);
    };
    if (!answer) return show();
    waiting = true;
    const s = stream();
    answer
      .then(() => stream() === s && show())
      .catch(err => console.error(err))
      .finally(() => (waiting = false));
  }

  /** Runs the model on the photo, again if a setting changed */
  async function showPhoto() {
    if (!photo.value) return;
    await hooks.prepare(true);
    const img = photo.value;
    if (!img) return; // the camera took over meanwhile
    // Drawn after the wait, so the model reads the bare photo, not an older overlay
    fitTo(img.width, img.height);
    drawPicture(inputCtx);
    drawPicture();
    const answer = hooks.detect(canvas.value!, true);
    if (answer) {
      await answer;
      if (photo.value !== img) return; // another photo or the camera took over meanwhile
      drawPicture(); // in case a redraw drew the old results while the model worked
    }
    hooks.draw(ctx);
  }

  /** Redraws a photo and its results, after something other than the picture changed */
  function redraw() {
    if (source.value !== 'photo') return; // the camera redraws on its next frame anyway
    drawPicture();
    hooks.draw(ctx);
  }

  async function useSource() {
    cancelAnimationFrame(frame);
    hooks.clear();
    ms.value = 0;
    const s = stream();
    video.srcObject = s;
    if (s) {
      photo.value?.close();
      photo.value = null;
      await hooks.prepare(false);
      await video.play().catch(() => {}); // rejects if the camera is stopped meanwhile
      lastTime = -1;
      if (stream() === s) loop();
    } else if (photo.value) await showPhoto();
    else {
      drawPicture();
      drawPicture(inputCtx);
    }
  }

  async function openPhoto(e: Event) {
    const input = e.target as HTMLInputElement, file = input.files?.[0];
    input.value = ''; // so choosing the same file again still counts as a change
    if (!file) return;
    photoError.value = false;
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) return (photoError.value = true);
    photo.value?.close();
    photo.value = img;
    hooks.clear();
    ms.value = 0;
    await showPhoto();
  }

  /** A still taken from the camera. It shows once the camera stops; until then the camera wins. */
  function keepStill(img: ImageBitmap) {
    photo.value?.close();
    photo.value = img;
  }

  /** The input picture as it is now, mirrored if it came from the camera, with nothing drawn over it */
  const snapshot = () => createImageBitmap(input);

  /** Where the pointer is in canvas pixels, and `k`, screen pixels per canvas pixel */
  function toCanvas(e: PointerEvent) {
    const c = canvas.value!, r = c.getBoundingClientRect();
    const k = Math.min(r.width / c.width, r.height / c.height); // the canvas is scaled with object-contain
    return {
      x: (e.clientX - r.left - (r.width - c.width * k) / 2) / k,
      y: (e.clientY - r.top - (r.height - c.height * k) / 2) / k,
      k,
    };
  }

  watch(stream, useSource);

  onMounted(() => {
    ctx = canvas.value!.getContext('2d')!;
    fitTo(4, 3);
    useSource();
  });

  onUnmounted(() => {
    cancelAnimationFrame(frame);
    video.srcObject = null;
    photo.value?.close();
  });

  return { source, photoError, ms, input, timed, openPhoto, showPhoto, redraw, toCanvas, snapshot, keepStill };
}

/** A label on a solid background, kept inside the canvas */
export function drawTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill = INK, ink = '#ffffff') {
  ctx.font = '650 13px "Mona Sans Variable", system-ui, sans-serif';
  const w = ctx.measureText(text).width + 12, c = ctx.canvas;
  const left = Math.min(Math.max(2, x), c.width - w - 2), top = Math.min(Math.max(2, y), c.height - 22);
  ctx.fillStyle = fill;
  ctx.fillRect(left, top, w, 20);
  ctx.fillStyle = ink;
  ctx.fillText(text, left + 6, top + 14.5);
}
