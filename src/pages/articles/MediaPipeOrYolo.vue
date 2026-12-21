<script setup lang="ts">
import LabelFormats from '../../components/models/LabelFormats.vue';
import ModelPair from '../../components/models/ModelPair.vue';
import QuickCheck from '../../components/models/QuickCheck.vue';
import type { Check } from '../../components/models/shared';
import { link } from '../../router';

const PAPER = 'https://arxiv.org/abs/2606.03748';
const Y26 = 'https://docs.ultralytics.com/models/yolo26/';
const POSE_CARD = 'https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf';
const SELFIE_CARD = 'https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf';

const checks: Check[] = [
  {
    q: 'YOLO26n gives a bus one box, with no non-max suppression afterward. Why?',
    options: ['It looks at only one place in the picture', 'In training, each object was matched to one place only', 'Its threshold is set higher than EfficientDet\'s'],
    answer: 1,
    hint: 'What did its one-to-one head learn to do with the second-best place?',
    why: 'Every object had exactly one right place during training, so the model learned to score the places next to it low instead of giving them a second box.',
  },
  {
    q: 'A YOLO label reads 0 0.5 0.5 0.2 0.4 on a photo 640 pixels wide and 480 high. How wide is the box?',
    options: ['0.2 pixels', '96 pixels', '128 pixels'],
    answer: 2,
    hint: 'The fourth number is the width, as a fraction of the photo\'s width.',
    why: '0.2 × 640 = 128 pixels. Its height is 0.4 × 480 = 192 pixels, and the 0 at the front means person, the first of COCO\'s 80.',
  },
  {
    q: 'Where did BlazePose\'s depth, z, come from while it trained?',
    options: ['People measured it at the photo shoot', 'A 3D body model, fitted to the points people marked', 'A depth camera beside the phone'],
    answer: 1,
    hint: 'Its model card calls the depth synthetic.',
    why: 'Google fitted GHUM, a 3D model of the human body, to the 2D points. That is why the card says z is not in meters, only in proportion.',
  },
];
</script>

<template>
  <h2>Same job, two models</h2>
  <p>
    Four labs have a switch. Classify, Objects, People and Pose can each run a Google MediaPipe model or an Ultralytics
    YOLO26 model on the same photo. Both answer the same question. They differ in what they learned from, what their answer
    looks like, and how they get to run in your browser. Pick a lab and read across.
  </p>
  <ModelPair />
  <p>
    Be careful with the last row. Each score comes from its own test, with different photos and sometimes a different way of
    counting, and two of Google's tables do not even say which photos. Only YOLO26n's two numbers, two heads of one model on
    one test, can be set side by side for sure.
  </p>

  <h2>What a label looks like</h2>
  <p>
    A model learns from photos that people have labeled, and while it trains it is graded against those labels. So the shape
    of the label decides the shape of the answer. Ultralytics documents its label files, one text file per photo. Here is
    one line of each kind, for a drawn room.
  </p>
  <LabelFormats />
  <p>
    The numbers are fractions of the picture, not pixels, so a label still fits when the photo is resized. Underneath,
    both detectors learned from the same COCO photos: COCO writes each box as left, top, width and height in pixels, and
    Ultralytics rewrites it as a center and a size. Google does not publish the label files behind its four models. Its
    <a :href="POSE_CARD" target="_blank" rel="noopener">BlazePose model card</a> does describe one label no person drew:
    the depth, z, comes from fitting GHUM, a 3D model of the human body, to the 2D points people marked. That is why the
    card warns that z is not in meters.
  </p>

  <h2>One box per object</h2>
  <p>
    A detector proposes far more boxes than there are objects. EfficientDet-Lite0 scores 19,206 and often puts several on
    one bus, so MediaPipe's engine runs non-max suppression afterward to keep the best of each cluster, as in the
    <a :href="link('models', 'object-detection')">Object detection</a> reading.
  </p>
  <p>
    YOLO26 is built to skip that step. <a :href="PAPER" target="_blank" rel="noopener">Its paper</a> describes two heads,
    trained side by side. The one-to-many head matches each real object to several places, the usual way, and needs non-max
    suppression afterward. The one-to-one head matches each object to exactly one place, so it learns to give the
    second-best place a low score instead of a second box. Exporting with <code>nms=False</code> keeps the one-to-one head,
    which is the one this site runs: at most 1,000 boxes, best first, ready to use.
    <a :href="Y26" target="_blank" rel="noopener">Ultralytics' table</a> gives it 40.1 mAP against the other head's 40.9,
    a little accuracy traded for one step fewer.
  </p>

  <h2>From a training file to your browser</h2>
  <p>
    Google hands out finished model files: <code>.tflite</code>, or <code>.task</code> for a bundle of two. MediaPipe's
    engine, 14.8 MB of WebAssembly, does everything around the model: shrinking the picture, scaling its colors, removing
    repeated boxes, stretching a mask back over the photo. A lab asks it a question and gets an answer.
  </p>
  <p>
    Ultralytics hands out PyTorch weights, a <code>.pt</code> file for training in Python. This site turns each one into
    ONNX, a format many runtimes can load, with <code>scripts/yolo26-export.py</code>. It runs them with ONNX Runtime Web:
    on your graphics card through WebGPU if the browser has it, on the processor if not. That engine is 26.9 MB, and it runs
    only the network. Everything around it is this site's own code, in <code>src/yolo.ts</code>: the gray padding, turning
    rows of numbers into boxes, mixing the mask patterns.
  </p>
  <p>
    That code has to prepare the picture the way training did, and small differences show. We gave YOLO26n-cls one photo of
    a bus, with the same file each time and only the shrinking changed. Ultralytics' own Python code scored it minibus 0.50.
    Six other ways of shrinking it in Python gave between 0.52 and 0.73, and the Classify lab, shrinking with the browser,
    shows 0.75. Same model, same photo: the score moved by a quarter, only because of how the pixels were averaged.
  </p>

  <h2>When to pick which</h2>
  <ul>
    <li>
      <strong>What the answer has to say.</strong> One person near the camera, cut out smoothly or measured in 3D: MediaPipe.
      Its <a :href="SELFIE_CARD" target="_blank" rel="noopener">selfie</a> and
      <a :href="POSE_CARD" target="_blank" rel="noopener">pose</a> cards were written for that, and list several people,
      or anyone farther than 4 meters away, as out of scope. Every person in the picture, each with a mask or points of
      their own: YOLO26, in one pass.
    </li>
    <li>
      <strong>The download.</strong> MediaPipe's engine is 14.8 MB and its models are small: the selfie segmenter is a
      quarter of a megabyte. YOLO26's nano models are 10 to 12 MB each, and ONNX Runtime adds 26.9 MB the first time.
    </li>
    <li>
      <strong>Speed.</strong> Measure it on the machine that will run it. On our laptop in Chrome, YOLO26n took about
      180 ms per photo and EfficientDet-Lite0 about 70 ms. Each lab shows its time per picture, so try yours.
    </li>
    <li>
      <strong>Your own photos.</strong> To train on labels of your own, Ultralytics documents a format for each task, as
      in the figure above, and trains all four with the same tool.
    </li>
    <li>
      <strong>The license.</strong> Google's four models are Apache-2.0: you can use them in any app, with credit. YOLO26 is
      AGPL-3.0. <a :href="Y26" target="_blank" rel="noopener">Ultralytics' page</a> says that means open-sourcing your whole
      project under AGPL-3.0, or buying an Enterprise license. That is why this site's code is AGPL-3.0 too.
    </li>
  </ul>

  <QuickCheck :items="checks" />
</template>
