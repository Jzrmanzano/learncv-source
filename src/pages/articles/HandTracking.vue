<script setup lang="ts">
import HandGestures from '../../components/models/HandGestures.vue';
import HandPipeline from '../../components/models/HandPipeline.vue';
import NextLink from '../../components/models/NextLink.vue';
import QuickCheck from '../../components/models/QuickCheck.vue';
import type { Check } from '../../components/models/shared';
import { link } from '../../router';

const checks: Check[] = [
  {
    q: 'Why does the pinch rule divide the thumb-to-index distance by the palm length?',
    options: ['To turn pixels into centimeters', 'So the rule works whether the hand is near or far', 'Because the model reports distances in palm lengths'],
    answer: 1,
    hint: 'Move your hand toward a camera. What happens to every distance in the picture?',
    why: 'A hand close to the camera looks bigger, so every distance grows. Dividing by the palm length cancels that out.',
  },
  {
    q: 'In a video where the hand moves slowly, how often does the palm detector run?',
    options: ['On every frame', 'Only at the start, and again when the hand is lost', 'Never, the landmark model finds the hand on its own'],
    answer: 1,
    hint: 'Look at step 3 of the pipeline figure. Where does the crop come from?',
    why: 'Each frame\'s points give the crop for the next one, so the slower palm detector is only needed to find the hand again.',
  },
];
</script>

<template>
  <h2>Two models, not one</h2>
  <p>
    Finding a hand anywhere in a large frame is slow. Reading the pose of a hand that is already cropped is fast.
    MediaPipe Hands splits the job between two models and lets the second one feed the first.
  </p>
  <HandPipeline />
  <p>
    Each point has x and y, as fractions of the image width and height, and a z for depth measured from the wrist.
    That depth is relative, not a distance in meters.
  </p>

  <h2>The 21 points</h2>
  <p>
    Select any point to see its name and number, or drag a fingertip to bend that finger.
    The table applies the gesture rules from the next section as you go.
  </p>
  <HandGestures />

  <h2>From points to gestures</h2>
  <p>
    A pinch is one rule: if point 4 (thumb tip) is closer to point 8 (index tip) than a quarter of the palm length,
    call it a pinch. The quarter is an example value you would tune by trying it. Dividing by palm length, the distance
    from point 0 to point 9, keeps the rule working when the hand moves toward or away from the camera.
  </p>
  <p>
    A raised finger is the same kind of rule: its tip sits farther from the wrist than its middle joint does.
    Count the raised fingers and you have a finger counter. Check which ones are raised and you can tell
    pointing from a peace sign.
  </p>

  <p>
    You can run the real model on your own camera in <a :href="link('lab', 'hands')">Lab lesson 6</a>, with these
    finger rules reading your hand. <a :href="link('lab', 'signs')">Lesson 7</a> reads the same points a different way:
    it compares them with example hands to name letters of the ASL alphabet.
  </p>

  <QuickCheck :items="checks" />

  <NextLink :href="link('models', 'model-families')" label="Next" title="Model families"
    summary="How CNN, ResNet, YOLO, U-Net and the rest are related, and how each one runs." />
</template>
