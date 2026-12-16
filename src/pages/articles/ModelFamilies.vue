<script setup lang="ts">
import HeadSwap from '../../components/models/HeadSwap.vue';
import ModelTree from '../../components/models/ModelTree.vue';
import QuickCheck from '../../components/models/QuickCheck.vue';
import type { Check } from '../../components/models/shared';
import { link } from '../../router';

const checks: Check[] = [
  {
    q: 'Which of these names is a way of building networks, rather than one particular model?',
    options: ['ResNet-50', 'CNN', 'YOLOv8'],
    answer: 1,
    hint: 'One of them describes thousands of different networks.',
    why: 'Any network built mainly from convolution layers is a CNN. ResNet-50 and YOLOv8 are particular designs, and both of them are CNNs.',
  },
  {
    q: 'A classifier trained on ImageNet sees a photo of a person. Why can it not answer "person"?',
    options: ['People are too hard to recognize', '"Person" is not one of its 1,000 categories', 'It only works on objects'],
    answer: 1,
    hint: 'Look at the note under the Classify output.',
    why: 'A model can only answer with the categories it was trained on. ImageNet\'s 1,000 categories happen to include no "person".',
  },
  {
    q: 'You want a detector for your own products. Which part do you usually reuse instead of training from scratch?',
    options: ['The backbone', 'The non-max suppression step', 'The final boxes'],
    answer: 0,
    hint: 'Which row stayed the same in every head?',
    why: 'A backbone trained on millions of photos already knows edges, textures and shapes. You keep it and train a head on your own, much smaller set of photos.',
  },
];
</script>

<template>
  <h2>Three kinds of names</h2>
  <p>
    A <strong>CNN</strong>, or convolutional neural network, is any network built mainly from the convolution layers in
    <a :href="link('models', 'pixels-to-features')">From pixels to features</a>. It is a way of building, the way "car"
    is a kind of vehicle.
  </p>
  <p>
    <strong>ResNet</strong>, <strong>YOLO</strong> and <strong>U-Net</strong> are particular designs, each a family with
    several sizes and versions, the way a car has a model name. YOLO is built from a CNN, so it is not an alternative to
    one. Finally, a <strong>trained model</strong> is one file of learned numbers, such as the 7.8 MB hand model the
    <a :href="link('lab', 'hands')">Lab</a> runs.
  </p>

  <h2>Same backbone, different heads</h2>
  <p>
    Most vision models come in two parts. The <strong>backbone</strong> is a CNN that turns the picture into feature
    maps, like the layer stack you have already seen. The <strong>head</strong> reads those maps and produces the
    answer. Keep the backbone and change the head, and the same network can label, box, outline or pin points on what
    it sees. Pick a head and watch it run.
  </p>
  <HeadSwap />
  <p>
    This is why training a model for a new job is not as hard as it sounds. The backbone is usually trained first on
    millions of photos, and it already knows edges, textures and shapes. A new head can then learn its job from a few
    thousand labeled pictures. This is called transfer learning. The lab after this reading,
    <a :href="link('lab', 'teach')">Teach it your own things</a>, goes further and keeps a backbone with no trained head
    at all: a handful of your own examples does the head's job.
  </p>

  <h2>The family tree</h2>
  <p>
    Every design borrowed from earlier ones. Pick a model to see what was new about it, how it runs and what it built on.
  </p>
  <ModelTree />
  <p>
    Three turns stand out. In 2012, AlexNet showed that a large CNN trained on GPUs beats hand-written features. In
    2015, ResNet's skip connections made very deep networks trainable, and its blocks are still inside many of the
    models after it. From 2020, transformers such as ViT, DETR and SAM began replacing some convolutions with
    attention, in which every part of the picture can look at every other part. CNNs did not disappear: ConvNeXt and
    YOLO show they are still competitive.
  </p>

  <h2>Three heads, up close</h2>
  <p>
    The next three readings each open up one head from the figure above, and each ends in labs where a real model runs
    on your camera. <a :href="link('models', 'object-detection')">Object detection</a> follows the Detect head from
    feature maps to a clean list of boxes. <a :href="link('models', 'segmentation')">Segmentation</a> trades each box for
    a category on every pixel, and shows why its model shrinks the picture and grows it back.
    <a :href="link('models', 'hand-tracking')">Hand tracking</a> then pairs a detector with a Find points model, so it
    builds on Object detection.
  </p>

  <QuickCheck :items="checks" />
</template>
