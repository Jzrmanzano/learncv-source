<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { stopCamera, stream } from '../camera';
import CourseNav from '../components/course/CourseNav.vue';
import StepTabs, { type StepGroup } from '../components/course/StepTabs.vue';
import FinderLab from '../components/FinderLab.vue';
import HandLab from '../components/HandLab.vue';
import ClassifyLab from '../components/ClassifyLab.vue';
import CutoutLab from '../components/CutoutLab.vue';
import DepthLab from '../components/DepthLab.vue';
import ImageViews from '../components/ImageViews.vue';
import KernelEditor from '../components/KernelEditor.vue';
import ObjectLab from '../components/ObjectLab.vue';
import PersonLab from '../components/PersonLab.vue';
import PoseLab from '../components/PoseLab.vue';
import SignLab from '../components/SignLab.vue';
import TeachLab from '../components/TeachLab.vue';
import { stepFor, UNITS, unitPath } from '../curriculum';
import { isPixelLesson, KERNELS, lessonSlug, LESSONS, type Lesson } from '../lessons';
import { link, route } from '../router';

const startValues = (l: Lesson) =>
  Object.fromEntries(Object.entries(l.sliders ?? {}).map(([key, s]) => [key, s[3]]));

// The Lab's tabs, grouped by the unit each lesson belongs to
const groups: StepGroup[] = UNITS
  .map(u => ({ title: u.title, steps: u.steps.filter(s => s.kind === 'lab') }))
  .filter(g => g.steps.length);

const lesson = computed(() => LESSONS.find(l => lessonSlug(l) === route.value.id) ?? LESSONS[0]);
const step = computed(() => stepFor('lab', lessonSlug(lesson.value))!);
const pixelLesson = computed(() => (isPixelLesson(lesson.value) ? lesson.value : null));
const modelLesson = computed(() => (isPixelLesson(lesson.value) ? null : lesson.value.model));
const params = ref(startValues(lesson.value));
const kernel = ref([...KERNELS['Do nothing']]);

// Lessons that link to the article explaining what happens underneath
const further: Record<string, [string, string, string]> = {
  Convolution: ['Want to know how a network learns these numbers itself?', 'pixels-to-features', 'Read how kernels become features.'],
  Color: ['A model can learn a mask too, from far more than color.', 'segmentation', 'Read how segmentation works.'],
  Erode: ['The largest of a neighborhood is also how networks shrink their maps.', 'pixels-to-features', 'Read about pooling in networks.'],
  Classify: ['The same backbone takes other heads, for boxes, masks or points.', 'model-families', 'Read how backbones and heads fit together.'],
  Teach: ['The 1,024 numbers are what a backbone hands to its head.', 'model-families', 'Read how backbones and heads fit together.'],
  Hands: ['Want to see what happens inside the model?', 'hand-tracking', 'Read how hand tracking works.'],
  Signs: ['Its 21 points come from the hand model in Tracking a hand.', 'hand-tracking', 'Read how hand tracking works.'],
  Pose: ['It is built like the hand model: a detector, then a points model.', 'hand-tracking', 'Read how hand tracking works.'],
  Objects: ['Want to step through what a detector does?', 'object-detection', 'Read how object detection works.'],
  Words: ['Thresholds, overlap and duplicates work as in any detector.', 'object-detection', 'Read how object detection works.'],
  People: ['Want to see how a model scores every pixel?', 'segmentation', 'Read how segmentation works.'],
  Cutouts: ['A mask is graded and thresholded like any other.', 'segmentation', 'Read how segmentation works.'],
  Depth: ['Why does one camera have to guess the scale?', 'depth', 'Read how depth from one picture works.'],
};

watch(lesson, l => (params.value = startValues(l)));

// The camera's on and off button sits beside each lesson's picture (CameraButton)
onUnmounted(stopCamera);
</script>

<template>
  <main>
    <section class="plot-paper border-b border-line">
      <div class="mx-auto max-w-6xl px-5 pt-10 pb-8">
        <h1 class="text-[clamp(2.5rem,5.5vw,4rem)] leading-none font-bold tracking-[-0.04em]">Laboratory</h1>
        <p class="mt-4 max-w-xl text-lg text-ink-soft">
          Change a number, watch the picture change. Point at any pixel in the output to see the arithmetic behind it.
        </p>

        <StepTabs class="mt-10" label="Lab lessons" :groups="groups" :current="step" />
      </div>
    </section>

    <!-- The lesson, then each lab's two halves at full width: its bench (the input and output
         pictures) and its notes (the results and how they were made). The lesson reads in two
         columns, what it is and what to do, so the controls sit just above the pictures they change. -->
    <div class="mx-auto grid max-w-6xl grid-cols-1 gap-y-8 px-5 py-12">
      <section :aria-labelledby="`title-${step.slug}`" class="grid items-start gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div class="max-w-[62ch]">
          <header>
            <p class="text-sm font-semibold text-ink-soft"><span class="font-mono text-xs">{{ step.label }}</span> · {{ unitPath(step.unit) }}</p>
            <h2 :id="`title-${step.slug}`" class="mt-1 text-[clamp(1.85rem,3.4vw,2.6rem)] leading-[1.08] font-bold tracking-[-0.03em] [font-stretch:118%]">{{ lesson.title }}</h2>
          </header>
          <p class="mt-4">{{ lesson.text }}</p>
          <p v-if="further[lesson.name]" class="mt-4">
            {{ further[lesson.name][0] }}
            <a :href="link('models', further[lesson.name][1])" class="font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-4 hover:decoration-accent">{{ further[lesson.name][2] }}</a>
          </p>
        </div>
        <div class="grid content-start gap-5">
          <div v-if="lesson.sliders || pixelLesson?.kernel" id="controls" class="grid content-start gap-5">
            <label v-for="([label, min, max], key) in lesson.sliders" :key="key" class="grid gap-1.5">
              <span class="flex items-baseline justify-between gap-3 font-semibold">
                {{ label }}
                <b class="readout text-xl leading-none">{{ params[key] }}</b>
              </span>
              <input v-model.number="params[key]" type="range" :min="min" :max="max" class="w-full">
            </label>
            <KernelEditor v-if="pixelLesson?.kernel" v-model="kernel" />
          </div>
          <p class="rounded-xl border border-line bg-surface p-4 text-[0.95rem]"><strong class="font-semibold">Try this.</strong> {{ lesson.try }}</p>
        </div>
      </section>
      <ImageViews v-if="pixelLesson" :lesson="pixelLesson" :params="params" :kernel="kernel" :stream="stream" />
      <HandLab v-else-if="modelLesson === 'hands'" :params="params" :stream="stream" />
      <SignLab v-else-if="modelLesson === 'signs'" :params="params" :stream="stream" />
      <ObjectLab v-else-if="modelLesson === 'objects'" :params="params" :stream="stream" />
      <PersonLab v-else-if="modelLesson === 'people'" :params="params" :stream="stream" />
      <CutoutLab v-else-if="modelLesson === 'cutouts'" :params="params" :stream="stream" />
      <TeachLab v-else-if="modelLesson === 'teach'" :params="params" :stream="stream" />
      <ClassifyLab v-else-if="modelLesson === 'classify'" :params="params" :stream="stream" />
      <PoseLab v-else-if="modelLesson === 'pose'" :params="params" :stream="stream" />
      <DepthLab v-else-if="modelLesson === 'depth'" :params="params" :stream="stream" />
      <FinderLab v-else :params="params" :stream="stream" />
    </div>
    <div class="mx-auto max-w-6xl px-5 pt-8 pb-16">
      <CourseNav :step="step" />
    </div>
  </main>
</template>
