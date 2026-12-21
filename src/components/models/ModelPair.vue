<script setup lang="ts">
// The two models behind each of the four switchable labs, fact by fact. Every
// training fact links to where it is published, and says so where nothing is.
// Facts with no link are about this site: how its code runs the file.
import { computed, ref } from 'vue';
import { link } from '../../router';
import { YOLO, type YoloTask } from '../../yolo';

type Src = [label: string, url: string];
interface Fact { text: string; src?: Src[] }
type Row = 'data' | 'labels' | 'output' | 'browser' | 'score';
interface Side { name: string; by: string; bytes: number; license: string; facts: Record<Row, Fact> }
interface Pair { task: YoloTask; lab: string; tab: string; mp: Side; yolo: Side }

const ROWS: [Row, string][] = [
  ['data', 'Trained on'], ['labels', 'Labels'], ['output', 'Learns to output'], ['browser', 'In this site'], ['score', 'Published score'],
];

const MP_CLASSIFY: Src = ['MediaPipe guide', 'https://developers.google.com/edge/mediapipe/solutions/vision/image_classifier'];
const MP_DETECT: Src = ['MediaPipe guide', 'https://developers.google.com/edge/mediapipe/solutions/vision/object_detector'];
const MP_NMS: Src = ['MediaPipe source', 'https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/tasks/cc/components/processors/detection_postprocessing_graph.cc'];
const MP_POSE: Src = ['MediaPipe guide', 'https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker'];
const SELFIE_CARD: Src = ['model card', 'https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf'];
const POSE_CARD: Src = ['model card', 'https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf'];
const LITE_TABLE: Src = ['EfficientNet-Lite', 'https://github.com/tensorflow/tpu/tree/master/models/official/efficientnet/lite'];
const AUTOML_TABLE: Src = ['EfficientDet', 'https://github.com/google/automl/tree/master/efficientdet'];
const COCO_FORMAT: Src = ['COCO format', 'https://cocodataset.org/#format-data'];
const Y26: Src = ['YOLO26 docs', 'https://docs.ultralytics.com/models/yolo26/'];
const PAPER: Src = ['YOLO26 paper', 'https://arxiv.org/abs/2606.03748'];
const U_CLASSIFY: Src = ['label format', 'https://docs.ultralytics.com/datasets/classify/'];
const U_DETECT: Src = ['label format', 'https://docs.ultralytics.com/datasets/detect/'];
const U_SEGMENT: Src = ['label format', 'https://docs.ultralytics.com/datasets/segment/'];
const U_POSE: Src = ['label format', 'https://docs.ultralytics.com/datasets/pose/'];
const IMAGENET: Src = ['ImageNet', 'https://docs.ultralytics.com/datasets/classify/imagenet/'];
const COCO: Src = ['COCO', 'https://docs.ultralytics.com/datasets/detect/coco/'];
const COCO_POSE: Src = ['COCO-Pose', 'https://docs.ultralytics.com/datasets/pose/coco/'];
const OBJECTS365: Src = ['Objects365', 'https://docs.ultralytics.com/datasets/detect/objects365/'];

const GOOGLE = 'Google, run by MediaPipe';
const ULTRALYTICS = 'Ultralytics, run by ONNX Runtime';
const yolo = (task: YoloTask, facts: Record<Row, Fact>): Side =>
  ({ name: YOLO[task].name, by: ULTRALYTICS, bytes: YOLO[task].bytes, license: 'AGPL-3.0', facts });

const PAIRS: Pair[] = [
  {
    task: 'classify', lab: 'classify', tab: 'Classify',
    mp: {
      name: 'EfficientNet-Lite0', by: GOOGLE, bytes: 18_582_189, license: 'Apache-2.0', facts: {
        data: { text: 'ImageNet, to tell 1,000 categories apart. Which of its photos, and for how long, is not published.', src: [MP_CLASSIFY] },
        labels: { text: 'One category per photo. How the labels were stored is not published.' },
        output: { text: '1,000 scores, one per category, from a 224 × 224 copy of the picture.', src: [MP_CLASSIFY] },
        browser: { text: 'Google\'s .tflite file. MediaPipe\'s engine shrinks the picture and scales its colors.' },
        score: { text: '75.1% right, on a test the table does not name.', src: [LITE_TABLE] },
      },
    },
    yolo: yolo('classify', {
      data: { text: 'ImageNet\'s 1,000 categories: 1,281,167 photos to learn from, 50,000 to test on. How many passes it made is not published.', src: [Y26, IMAGENET] },
      labels: { text: 'One category per photo, given by the folder it sits in. ImageNet names its folders by WordNet ID, such as n01440764.', src: [U_CLASSIFY, IMAGENET] },
      output: { text: '1,000 scores that add up to 1, from a 224 × 224 copy.', src: [Y26] },
      browser: { text: 'Exported to ONNX by our script. Our code cuts out the middle square, shrinks it to 224 × 224 and divides every value by 255.' },
      score: { text: '71.4% top-1 on ImageNet.', src: [Y26] },
    }),
  },
  {
    task: 'detect', lab: 'objects', tab: 'Objects',
    mp: {
      name: 'EfficientDet-Lite0', by: GOOGLE, bytes: 7_254_339, license: 'Apache-2.0', facts: {
        data: { text: 'COCO: 80 kinds of object, 1.5 million of them boxed. Whether it started from other data, and for how long it trained, is not published.', src: [MP_DETECT] },
        labels: { text: 'COCO\'s boxes, each written as left, top, width and height, in pixels.', src: [COCO_FORMAT] },
        output: { text: 'Scores for 19,206 boxes on a 320 × 320 copy of the picture, often several on one object.', src: [MP_DETECT] },
        browser: { text: 'Google\'s .tflite file. MediaPipe\'s engine shrinks the picture, then removes repeated boxes with non-max suppression.', src: [MP_NMS] },
        score: { text: '26.4 mAP on COCO. The table does not say on which of its photos.', src: [AUTOML_TABLE] },
      },
    },
    yolo: yolo('detect', {
      data: { text: 'First Objects365, 365 kinds of object in about 2 million photos, for 150 passes. Then 245 passes over COCO\'s 118,287 training photos.', src: [PAPER, OBJECTS365, COCO] },
      labels: { text: 'The same COCO boxes, one text line each: class, center x, center y, width, height, as fractions of the picture.', src: [U_DETECT] },
      output: { text: 'Scores for 8,400 places on a 640 × 640 copy. In training, each real object was matched to one place only, so it learned to give each object one box.', src: [PAPER] },
      browser: { text: 'Exported to ONNX with its one-box head. Our code pads the picture to a square with gray, then keeps the rows over the threshold. No non-max suppression.', src: [Y26] },
      score: { text: '40.1 mAP on COCO with the one-box head used here, 40.9 with its other head and non-max suppression.', src: [Y26] },
    }),
  },
  {
    task: 'segment', lab: 'people', tab: 'People',
    mp: {
      name: 'Selfie Segmentation', by: GOOGLE, bytes: 249_537, license: 'Apache-2.0', facts: {
        data: { text: 'Consented photos of people, taken with phone cameras through an AR app, in everyday light and motion. How many is not published.', src: [SELFIE_CARD] },
        labels: { text: 'Not published. Its test masks were checked by having 7 people redraw them.', src: [SELFIE_CARD] },
        output: { text: 'One 256 × 256 grid of person scores from 0 to 1, for the whole picture.', src: [SELFIE_CARD] },
        browser: { text: 'Google\'s .tflite file. MediaPipe\'s engine stretches the grid back over the picture.' },
        score: { text: '0.965 IoU on average, on photos from 17 regions of the world.', src: [SELFIE_CARD] },
      },
    },
    yolo: yolo('segment', {
      data: { text: 'Starts from the detector\'s Objects365 training, then learns COCO\'s outlines of all 80 kinds of object. How many passes is not published.', src: [PAPER] },
      labels: { text: 'One outline per object: class, then x, y, x, y… around its edge, as fractions of the picture. COCO draws them as polygons.', src: [U_SEGMENT, COCO_FORMAT] },
      output: { text: 'For each object, a box and 32 numbers that mix 32 shared 160 × 160 patterns into a mask of its own.' },
      browser: { text: 'Exported to ONNX. Our code mixes each person\'s patterns and stretches the result over their box. Outside every box, no score.' },
      score: { text: '34.3 mask mAP on COCO, over all 80 kinds of object.', src: [Y26] },
    }),
  },
  {
    task: 'pose', lab: 'pose', tab: 'Pose',
    mp: {
      name: 'BlazePose lite', by: GOOGLE, bytes: 5_777_746, license: 'Apache-2.0', facts: {
        data: { text: 'Photos including 30,000 consented ones from a phone AR app. Most training photos, 85,000, show fitness poses.', src: [POSE_CARD] },
        labels: { text: '33 points per person. People marked x and y, with a best guess for hidden points. z came from fitting GHUM, a 3D body model, to them.', src: [POSE_CARD] },
        output: { text: 'For one person in a 256 × 256 crop: 33 points, each x, y, z, visibility and presence. z is not in meters.', src: [POSE_CARD] },
        browser: { text: 'Two models in one .task file: a detector finds the body at 224 × 224, then the points model reads it at 256 × 256.', src: [MP_POSE] },
        score: { text: '87.0% of points found on 1,400 phone photos from 14 regions. A point counts if it lands within 20% of the torso\'s size.', src: [POSE_CARD] },
      },
    },
    yolo: yolo('pose', {
      data: { text: 'COCO\'s photos of people: 56,599 to learn from, 2,346 to test on, 156,165 people in all. Its other settings match the detector\'s; the paper says no more.', src: [COCO_POSE, PAPER] },
      labels: { text: '17 points per person, after its class and box. Each is x, y and a flag: 0 not marked, 1 marked but hidden, 2 seen.', src: [U_POSE, COCO_FORMAT] },
      output: { text: 'For every person at once: a box, a score, and 17 points, each x, y and a confidence.' },
      browser: { text: 'Exported to ONNX. One pass over a 640 × 640 copy; our code keeps the best-scoring person.' },
      score: { text: '56.9 mAP on COCO\'s keypoint test.', src: [Y26] },
    }),
  },
];

const picked = ref<YoloTask>('detect');
const pair = computed(() => PAIRS.find(p => p.task === picked.value)!);
const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;
</script>

<template>
  <figure class="fig">
    <div class="flex flex-wrap gap-2" role="group" aria-label="Lab">
      <button v-for="p in PAIRS" :key="p.task" type="button" class="btn" :aria-pressed="picked === p.task" @click="picked = p.task">{{ p.tab }}</button>
    </div>

    <div class="grid grid-cols-2 gap-x-4 sm:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)]">
      <div class="hidden sm:block"></div>
      <div v-for="side in [pair.mp, pair.yolo]" :key="side.name" class="well mb-2 p-3">
        <strong class="block">{{ side.name }}</strong>
        <span class="block text-xs text-ink-soft">{{ side.by }}</span>
        <span class="font-mono text-xs">{{ mb(side.bytes) }} · {{ side.license }}</span>
      </div>
      <template v-for="[row, label] in ROWS" :key="row">
        <p class="col-span-2 mt-3 text-sm font-semibold text-ink-soft sm:col-span-1 sm:mt-0 sm:border-t sm:border-line sm:py-3">{{ label }}</p>
        <p v-for="side in [pair.mp, pair.yolo]" :key="side.name" class="border-t border-line py-3 text-[0.9rem]">
          {{ side.facts[row].text }}
          <template v-for="([name, url], j) in side.facts[row].src ?? []" :key="url">
            {{ j ? ' · ' : ' ' }}<a :href="url" target="_blank" rel="noopener" class="text-xs font-semibold whitespace-nowrap text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">{{ name }}</a>
          </template>
        </p>
      </template>
    </div>

    <figcaption class="try">
      <strong>Try this.</strong> Read one row across all four tabs. Google publishes far less about how its models were
      trained than the YOLO26 paper does. Then open <a :href="link('lab', pair.lab)" class="font-semibold text-accent underline">the
      {{ pair.tab }} lab</a> and switch between the two models on the same photo.
    </figcaption>
  </figure>
</template>
