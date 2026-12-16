<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue';
import FinderLab from '../components/FinderLab.vue';
import HandLab from '../components/HandLab.vue';
import ImageViews from '../components/ImageViews.vue';
import KernelEditor from '../components/KernelEditor.vue';
import ObjectLab from '../components/ObjectLab.vue';
import SignLab from '../components/SignLab.vue';
import { isPixelLesson, KERNELS, LESSONS, type Lesson } from '../lessons';
import { link, route } from '../router';

const slug = (l: Lesson) => l.name.toLowerCase();
const startValues = (l: Lesson) =>
  Object.fromEntries(Object.entries(l.sliders ?? {}).map(([key, s]) => [key, s[3]]));

const lesson = computed(() => LESSONS.find(l => slug(l) === route.value.id) ?? LESSONS[0]);
const pixelLesson = computed(() => (isPixelLesson(lesson.value) ? lesson.value : null));
const modelLesson = computed(() => (isPixelLesson(lesson.value) ? null : lesson.value.model));
const params = ref(startValues(lesson.value));
const kernel = ref([...KERNELS['Do nothing']]);
const stream = shallowRef<MediaStream | null>(null);
const failed = ref(false);
const status = computed(() => {
  if (failed.value) return 'Could not open the camera. Allow camera access in the browser, then try again.';
  if (stream.value) return 'Live camera';
  return pixelLesson.value ? 'Showing the sample picture' : 'Camera off';
});

// Lessons that link to the article explaining what happens underneath
const further: Record<string, [string, string, string]> = {
  Convolution: ['Want to know how a network learns these numbers itself?', 'pixels-to-features', 'Read how kernels become features.'],
  Hands: ['Want to see what happens inside the model?', 'hand-tracking', 'Read how hand tracking works.'],
  Signs: ['Its 21 points come from the hand model in lesson 6.', 'hand-tracking', 'Read how hand tracking works.'],
  Objects: ['Want to step through what a detector does?', 'object-detection', 'Read how object detection works.'],
  Words: ['Thresholds, overlap and duplicates work as in any detector.', 'object-detection', 'Read how object detection works.'],
};

watch(lesson, l => (params.value = startValues(l)));

async function toggleCamera() {
  failed.value = false;
  if (stream.value) return stopCamera();
  try {
    // 640 × 480 gives the models enough detail; the pixel lessons scale it down
    stream.value = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  } catch {
    failed.value = true;
  }
}

function stopCamera() {
  stream.value?.getTracks().forEach(t => t.stop());
  stream.value = null;
}
onUnmounted(stopCamera);

// Tabs: arrow keys move between lessons, as people expect from a tab list
async function onKey(e: KeyboardEvent) {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  const edge = { Home: 0, End: LESSONS.length - 1 }[e.key];
  if (step === undefined && edge === undefined) return;
  e.preventDefault();
  const i = LESSONS.indexOf(lesson.value);
  const next = LESSONS[edge ?? (i + step! + LESSONS.length) % LESSONS.length];
  location.hash = link('lab', slug(next));
  await nextTick();
  document.getElementById(`tab-${slug(next)}`)?.focus();
}
</script>

<template>
  <main>
    <section class="plot-paper border-b border-line">
      <div class="mx-auto max-w-6xl px-5 pt-10 pb-8">
        <div class="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 class="text-[clamp(2.5rem,5.5vw,4rem)] leading-none font-bold tracking-[-0.04em]">Lab</h1>
            <p class="mt-4 max-w-xl text-lg text-ink-soft">
              Change a number, watch the picture change. Point at any pixel in the output to see the arithmetic behind it.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <span role="status" class="flex items-center gap-2 text-sm" :class="failed ? 'font-semibold text-bad' : 'text-ink-soft'">
              <i class="size-2 rounded-full" :class="stream ? 'bg-good' : failed ? 'bg-bad' : 'bg-ink-soft/50'"></i>{{ status }}
            </span>
            <button type="button" class="btn btn-primary px-4 py-2 text-base" @click="toggleCamera">{{ stream ? 'Stop camera' : 'Use my camera' }}</button>
          </div>
        </div>

        <div class="mt-10 inline-flex flex-wrap gap-1 rounded-xl border border-line bg-white p-1 shadow-xs" role="tablist" aria-label="Lessons" @keydown="onKey">
          <a v-for="(l, n) in LESSONS" :id="`tab-${slug(l)}`" :key="l.name" role="tab" :href="link('lab', slug(l))"
            :aria-selected="l === lesson" :tabindex="l === lesson ? 0 : -1" aria-controls="lesson"
            class="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[0.95rem] font-semibold no-underline transition-colors"
            :class="l === lesson ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface hover:text-ink'">
            <span class="font-mono text-xs" :class="l === lesson ? 'text-white/70' : 'text-ink-soft/80'">{{ n + 1 }}</span>{{ l.name }}
          </a>
        </div>
      </div>
    </section>

    <div class="mx-auto grid max-w-6xl grid-cols-1 items-start gap-10 px-5 py-12" :class="lesson.wide ? '' : 'lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]'">
      <!-- A wide lesson puts its sliders in a second column beside the text, above the figure -->
      <section id="lesson" role="tabpanel" :aria-labelledby="`tab-${slug(lesson)}`"
        :class="lesson.wide ? 'grid grid-cols-1 content-start gap-x-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] [&>p]:max-w-[65ch]' : ''">
        <h2 class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">{{ lesson.title.replace(/^\d+\.\s*/, '') }}</h2>
        <p class="mt-4">{{ lesson.text }}</p>
        <div id="controls" class="mt-6 grid content-start gap-5" :class="lesson.wide ? 'lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:mt-1' : ''">
          <label v-for="([label, min, max], key) in lesson.sliders" :key="key" class="grid gap-1.5">
            <span class="flex items-baseline justify-between gap-3 font-semibold">
              {{ label }}
              <b class="readout text-xl leading-none">{{ params[key] }}</b>
            </span>
            <input v-model.number="params[key]" type="range" :min="min" :max="max" class="w-full">
          </label>
          <KernelEditor v-if="pixelLesson?.kernel" v-model="kernel" />
        </div>
        <p class="mt-6 rounded-xl border border-line bg-surface p-4 text-[0.95rem]"><strong class="font-semibold">Try this.</strong> {{ lesson.try }}</p>
        <p v-if="further[lesson.name]" class="mt-4">
          {{ further[lesson.name][0] }}
          <a :href="link('models', further[lesson.name][1])" class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-4 hover:decoration-accent">{{ further[lesson.name][2] }}</a>
        </p>
      </section>
      <ImageViews v-if="pixelLesson" :lesson="pixelLesson" :params="params" :kernel="kernel" :stream="stream" />
      <HandLab v-else-if="modelLesson === 'hands'" :params="params" :stream="stream" @camera="toggleCamera" />
      <SignLab v-else-if="modelLesson === 'signs'" :params="params" :stream="stream" @camera="toggleCamera" />
      <ObjectLab v-else-if="modelLesson === 'objects'" :params="params" :stream="stream" @camera="toggleCamera" />
      <FinderLab v-else :params="params" :stream="stream" @camera="toggleCamera" />
    </div>
  </main>
</template>
