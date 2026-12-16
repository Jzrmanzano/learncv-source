<script setup lang="ts">
import DetectorSteps from '../../components/models/DetectorSteps.vue';
import IouDrag from '../../components/models/IouDrag.vue';
import NextLink from '../../components/models/NextLink.vue';
import QuickCheck from '../../components/models/QuickCheck.vue';
import type { Check } from '../../components/models/shared';
import { link } from '../../router';

const checks: Check[] = [
  {
    q: 'The threshold is 0.6. Which of these boxes survive: person 0.94, chair 0.57, cup 0.71?',
    options: ['Only the person', 'The person and the cup', 'All three'],
    answer: 1,
    hint: 'A box survives when its score is at or above the threshold.',
    why: '0.94 and 0.71 are above 0.6, and 0.57 is not, so the chair is dropped, even though there really is a chair.',
  },
  {
    q: 'Two person boxes overlap with an IoU of 0.72, and the overlap limit is 0.5. What does non-max suppression do?',
    options: ['Keeps both', 'Removes the lower-scoring box', 'Merges them into one bigger box'],
    answer: 1,
    hint: 'Compare 0.72 with the limit, and remember which box each round keeps.',
    why: 'The overlap is above the limit, so the boxes count as the same person. The higher score is kept and the other is removed.',
  },
];
</script>

<template>
  <h2>One pass, many guesses</h2>
  <p>
    Single-shot detectors such as SSD, YOLO and EfficientDet run the picture through a backbone like the one in
    <a :href="link('models', 'pixels-to-features')">From pixels to features</a>. The result is a grid of feature
    vectors, one for each location in the image. A small prediction head reads every grid cell and proposes a few
    boxes there, each with a position, a size and a score for every category the model knows. A model trained on
    COCO knows 80 of them, such as person, chair, cup and bottle.
  </p>
  <p>
    That produces thousands of candidate boxes for a single picture, most of them wrong or repeated.
    Turning candidates into a clean answer takes three steps. Step through them here.
  </p>
  <DetectorSteps />

  <h2>Choosing a threshold</h2>
  <p>
    There is no correct threshold, only a trade-off. A security camera that must never miss a person uses a low one
    and accepts false alarms. A photo app that labels pictures uses a high one, because a wrong label is worse than
    a missing one.
  </p>
  <p>
    You can try the trade-off on a real detector, EfficientDet-Lite0, in <a :href="link('lab', 'objects')">Lab lesson 8</a>.
    It runs on your camera, and the threshold is a slider. <a :href="link('lab', 'words')">Lesson 9</a> swaps its 80 fixed
    labels for words you type, and lets you set the overlap that counts as a duplicate as well.
  </p>

  <h2>Overlap decides what is a duplicate</h2>
  <p>
    To compare two boxes, detectors use intersection over union, or IoU: the area the boxes share, divided by the
    area they cover together. It runs from 0 (no overlap) to 1 (identical boxes).
  </p>
  <p>
    Non-max suppression uses it to decide which boxes are repeats. The same measure grades a detector during
    testing: a prediction usually counts as correct when its IoU with the true box is at least 0.5.
  </p>
  <IouDrag />

  <QuickCheck :items="checks" />

  <NextLink label="Next" title="Hand tracking" :href="link('models', 'hand-tracking')"
    summary="Why tracking a hand takes two models, and how 21 points become a gesture." />
</template>
