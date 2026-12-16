// The picture the model lessons share: the camera, mirrored, or an opened photo,
// drawn into a canvas that the model then reads and the lesson draws over.
import { computed, onMounted, onUnmounted, ref, shallowRef, watch, type ShallowRef } from 'vue';
import { INK } from '../models/shared';

const WIDTH = 640; // canvas width; the height follows the picture's shape

export type Source = 'camera' | 'photo' | null;

export interface StageHooks {
  /** Gets the model ready for a camera (`still` false) or a photo (`still` true) */
  prepare(still: boolean): Promise<void>;
  /** Runs the model on the canvas and keeps the results */
  detect(canvas: HTMLCanvasElement, still: boolean): void;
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
  let ctx: CanvasRenderingContext2D;
  let frame = 0;
  let lastTime = -1;

  // Canvas size is set by hand, not by Vue, because resizing a canvas clears it
  // and a Vue update would land after this frame has been drawn.
  function fitTo(w: number, h: number) {
    const c = canvas.value!, height = Math.round((WIDTH * h) / w);
    if (c.width !== WIDTH || c.height !== height) [c.width, c.height] = [WIDTH, height];
  }

  function drawPicture() {
    const { width: w, height: h } = canvas.value!;
    ctx.save();
    if (source.value === 'camera') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1); // mirror, so it feels natural
      ctx.drawImage(video, 0, 0, w, h);
    } else if (photo.value) ctx.drawImage(photo.value, 0, 0, w, h);
    else ctx.clearRect(0, 0, w, h);
    ctx.restore();
  }

  /** Runs `run` and folds its time into the running average shown under the picture */
  function timed<T>(run: () => T): T {
    const start = performance.now(), out = run(), took = performance.now() - start;
    ms.value = ms.value ? ms.value * 0.9 + took * 0.1 : took;
    return out;
  }

  function loop() {
    frame = requestAnimationFrame(loop);
    if (video.readyState < 2 || video.currentTime === lastTime) return; // no new frame yet
    lastTime = video.currentTime;
    fitTo(video.videoWidth, video.videoHeight);
    drawPicture();
    hooks.detect(canvas.value!, false);
    hooks.draw(ctx);
  }

  /** Runs the model on the photo, again if a setting changed */
  async function showPhoto() {
    if (!photo.value) return;
    await hooks.prepare(true);
    const img = photo.value;
    if (!img) return; // the camera took over meanwhile
    // Drawn after the wait, so the model reads the bare photo, not an older overlay
    fitTo(img.width, img.height);
    drawPicture();
    hooks.detect(canvas.value!, true);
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
    else drawPicture();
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

  /** The picture as it is on the canvas now, mirrored if it came from the camera */
  const snapshot = () => createImageBitmap(canvas.value!);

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

  return { source, photoError, ms, timed, openPhoto, showPhoto, redraw, toCanvas, snapshot, keepStill };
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
