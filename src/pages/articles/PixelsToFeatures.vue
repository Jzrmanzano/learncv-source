<script setup lang="ts">
import KernelQuestions from '../../components/models/KernelQuestions.vue';
import LayerStack from '../../components/models/LayerStack.vue';
import NextLink from '../../components/models/NextLink.vue';
import QuickCheck from '../../components/models/QuickCheck.vue';
import ReluPool from '../../components/models/ReluPool.vue';
import TrainKernel from '../../components/models/TrainKernel.vue';
import type { Check } from '../../components/models/shared';
import { link } from '../../router';

const checks: Check[] = [
  {
    q: 'A first layer has 32 kernels, each 3 × 3 across red, green and blue. How many feature maps does it make?',
    options: ['3', '27', '32', '864'],
    answer: 2,
    hint: 'Each kernel asks one question about the whole picture, and each question gets its own answer picture.',
    why: 'One feature map per kernel, so 32. Each kernel has 27 weights, so the layer has 32 × 27 = 864 weights, plus 32 biases.',
  },
  {
    q: 'Where do the kernel numbers in a trained network come from?',
    options: ['An engineer types them in', 'They start random and training adjusts them', 'They are copied from the Sobel method'],
    answer: 1,
    hint: 'Think back to the training figure. What did the nine numbers look like before you pressed Train?',
    why: 'Training starts from random numbers and nudges them, one small step at a time, so the answers get less wrong.',
  },
];
</script>

<template>
  <h2>A kernel is a question</h2>
  <p>
    A kernel asks one question at every pixel. The Sobel kernel from the
    <a :href="link('lab', 'edges')">Finding edges lesson</a> asks: is brightness rising from left to right here?
    The answer is a new picture where strong values mean yes. That picture is called a feature map.
  </p>
  <p>
    A convolutional layer asks many questions at once. Each kernel is 3 × 3 across red, green and blue, so it has
    27 weights. Here are eight kernels a first layer might have, all looking at the same picture.
  </p>
  <KernelQuestions />
  <p>
    A typical first layer has 64 kernels. With 27 weights plus one bias each, that is 1,792 numbers,
    and the layer produces 64 feature maps.
  </p>

  <h2>Where the numbers come from</h2>
  <p>
    Training starts with random kernels. The network sees a photo, makes a guess, and a loss function measures how
    wrong the guess was. Backpropagation then nudges every kernel value a tiny amount in the direction that would
    have made the guess less wrong.
  </p>
  <p>
    Below, that process is shrunk to a single kernel. It sees pictures of random shapes along with the answer we
    want, and adjusts its nine numbers after each one. We then test it on the sample picture, which it never trained on.
  </p>
  <TrainKernel />
  <p>
    A real network learns from labels such as "cat", not from answer pictures, and its kernels have to serve every
    layer after them. Even so, after millions of photos the first-layer kernels usually end up as edge and color
    detectors, much like the ones you made by hand.
  </p>

  <h2>Stacking layers</h2>
  <p>
    Each layer looks at the feature maps of the one before it. A kernel in layer two cannot see pixels, only where
    layer one found edges, so it can learn to respond to a corner or a curve. Layer three combines those, and so on.
    Between layers, two small steps keep the stack useful:
  </p>
  <ul>
    <li><strong>ReLU</strong> replaces negative values with zero. Without it, stacked kernels would collapse into one big kernel.</li>
    <li><strong>Pooling</strong> or striding shrinks the map, keeping the strongest response in each small patch. Later layers then look at larger areas, and there is less work to do.</li>
  </ul>
  <ReluPool />

  <h2>The whole stack</h2>
  <p>
    Put together, a classifier keeps shrinking the picture while asking more questions about each position.
    By the end, each position summarizes a large part of the image.
  </p>
  <LayerStack />

  <h2>Why this matters for detection and tracking</h2>
  <p>
    Object detectors and hand trackers reuse this idea. They keep the stack of layers, called the backbone, and
    replace the final "which category" step with something else: boxes with scores for detection, or coordinates
    of 21 points for a hand. The next two articles show what they put on top.
  </p>

  <QuickCheck :items="checks" />

  <NextLink :href="link('models', 'object-detection')" label="Next" title="Object detection"
    summary="How a model answers what is in the picture and where, and how overlapping guesses get cleaned up." />
</template>
