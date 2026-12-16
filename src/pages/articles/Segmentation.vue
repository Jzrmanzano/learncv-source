<script setup lang="ts">
import BoxOrMask from '../../components/models/BoxOrMask.vue';
import PixelScores from '../../components/models/PixelScores.vue';
import QuickCheck from '../../components/models/QuickCheck.vue';
import ShrinkGrow from '../../components/models/ShrinkGrow.vue';
import type { Check } from '../../components/models/shared';
import { link } from '../../router';

const checks: Check[] = [
  {
    q: 'A chair\'s box covers 10,000 pixels, and the chair itself 3,000 of them. Used as a mask, what IoU does the box get?',
    options: ['0.3', '0.7', '1.0'],
    answer: 0,
    hint: 'IoU is the pixels both masks share, divided by the pixels either one covers.',
    why: 'The box holds every chair pixel, so the two share 3,000 pixels and cover 10,000 together: 3,000 ÷ 10,000 = 0.3.',
  },
  {
    q: 'Why does U-Net pass feature maps across, from each step down to the step up of the same size?',
    options: ['So the network trains on fewer pictures', 'To bring back the sharp detail lost by shrinking', 'To skip over the background pixels'],
    answer: 1,
    hint: 'In the third figure, what happened to the edges and the bottle without them?',
    why: 'The bottom knows what is there, but at a fraction of the size. The maps from the way down still know exactly where the edges are.',
  },
  {
    q: 'A semantic segmentation model sees two people standing side by side. What does it return?',
    options: ['Two separate person masks', 'One person area that covers both', 'Two boxes, one per person'],
    answer: 1,
    hint: 'It gives every pixel a category. Does "person" say which person?',
    why: 'Every pixel just says "person", so touching people merge into one area. Separating them is instance segmentation, as in Mask R-CNN.',
  },
];
</script>

<template>
  <h2>A box is not an outline</h2>
  <p>
    A box is cheap to describe, four numbers, but it is a rectangle, and almost nothing is. A segmentation model answers
    with a mask instead: for every pixel, which thing it belongs to. Pick an object and compare its box with its mask.
  </p>
  <BoxOrMask />
  <p>
    The <a :href="link('models', 'object-detection')">Object detection</a> reading ended with a box that fit inside the true
    box yet scored a low IoU. A mask settles that question pixel by pixel. It is how a video call blurs the room behind
    you, and how a scan of an organ can be measured instead of just found.
  </p>

  <h2>A score for every pixel</h2>
  <p>
    The head of a segmentation model gives every pixel one score per category. A model trained on PASCAL VOC has 21: 20
    kinds of thing, plus background. Softmax turns them into probabilities that add up to 1, and each pixel takes the
    category with the highest. As with a detector's boxes, a pixel whose best score is too low can be left out.
  </p>
  <PixelScores />
  <p>
    Inside an object, one score takes nearly everything. On an edge, a pixel straddles two things and the scores split.
    That is why masks go wrong at the edges first: hair, fingers, the legs of a chair.
  </p>

  <h2>Shrink to see what, grow back to see where</h2>
  <p>
    A backbone shrinks the picture as it goes, as in <a :href="link('models', 'pixels-to-features')">From pixels to features</a>.
    By the bottom, each position sums up a large patch, enough to tell a chair from a table, but the map is now tiny.
    A segmentation model has to grow its answer back to full size, and that second half is called the decoder. Drawn out,
    the shrinking half and the growing half make a U, which is how U-Net got its name.
  </p>
  <ShrinkGrow />
  <p>
    U-Net's fix is the skip connection. Each step down hands its feature maps straight across to the step up of the same
    size, so the bottom decides what is there and the maps from the way down say exactly where its edges are. The person
    segmenter in the next lab is built the same way: Google's model card describes an encoder like MobileNetV3, followed
    by a decoder made for speed.
  </p>

  <h2>Grading a mask</h2>
  <p>
    A mask is graded with the same IoU as a box, counted in pixels: the pixels both masks share, divided by the pixels
    either one covers. Averaged over the categories, as in the figure above, it is called mean IoU, the usual score for
    segmentation.
  </p>
  <p>
    How good is good? When Google asked seven people to redraw the person masks in its test photos, their masks matched
    the originals at an IoU of 0.987. People do not agree perfectly either, mostly about hair and edges. The person segmenter
    in the next lab scores 0.965 on average, over photos from 17 regions of the world, and its model card reports the
    score for each region, so you can check that it works as well for everyone.
  </p>

  <h2>Three kinds of segmentation</h2>
  <ul>
    <li>
      <strong>Semantic segmentation</strong> gives every pixel a category, as in the figures above. Two people standing
      together become one person area. FCN and U-Net work this way, and so does the person segmenter in
      <a :href="link('lab', 'people')">Cutting out a person</a>.
    </li>
    <li>
      <strong>Instance segmentation</strong> gives each object its own mask, so two people are two masks. Mask R-CNN
      runs a detector first, then draws a mask inside each box.
    </li>
    <li>
      <strong>Interactive segmentation</strong> cuts out whatever you point at, even things that have no category. Segment
      Anything (SAM) splits the work in two: a large encoder reads the picture once, then a small decoder turns each tap
      into a mask, so after one wait every tap answers at once. Google's MagicTouch has the same two parts. You can try it
      in <a :href="link('lab', 'cutouts')">Cutting out what you tap</a>, where the browser version runs both parts again
      for every stroke.
    </li>
  </ul>

  <QuickCheck :items="checks" />
</template>
