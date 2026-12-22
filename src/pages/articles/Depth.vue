<script setup lang="ts">
import FloorDistance from '../../components/models/FloorDistance.vue';
import QuickCheck from '../../components/models/QuickCheck.vue';
import SamePixels from '../../components/models/SamePixels.vue';
import type { Check } from '../../components/models/shared';
import TwoViews from '../../components/models/TwoViews.vue';
import { link } from '../../router';

const EIGEN = 'https://arxiv.org/abs/1406.2283';
const MIDAS = 'https://arxiv.org/abs/1907.01341';
const NYU = 'https://cs.nyu.edu/~fergus/datasets/nyu_depth_v2.html';
const KITTI = 'https://www.cvlibs.net/datasets/kitti/';

const checks: Check[] = [
  {
    q: 'Two cameras see a ball shift 20 pixels between their views. The ball moves until the shift is 10 pixels. How far away is it now?',
    options: ['Half as far as before', 'Twice as far as before', '10 m farther than before'],
    answer: 1,
    hint: 'The shift is focal length × gap ÷ distance. Which way does the distance go when the shift halves?',
    why: 'The shift falls as 1 ÷ distance, so half the shift means twice the distance. It is also why far away is hard: the shifts left to measure are tiny.',
  },
  {
    q: 'A photo shows a car exactly as big as in the second figure, on a plain background. Could a 1:25 toy car have made the same photo?',
    options: ['No, its pixels would look different', 'Yes, 25 times nearer the camera', 'Only through a different lens'],
    answer: 1,
    hint: 'A camera records the direction light comes from. What does a thing 25 times smaller and 25 times nearer cover?',
    why: 'It covers exactly the same directions, so the same pixels. Only what is around it, such as a table or a road, could tell the two apart.',
  },
  {
    q: 'A depth model expects photos taken about 1.5 m up, and you crouch and take one from 1 m up. What happens to its distances?',
    options: ['Only the far ones are off', 'All are 1.5 times too far, and the shape stays right', 'Nothing: the camera height does not matter'],
    answer: 1,
    hint: 'In the third figure, change where the camera really was. Which points did that change?',
    why: 'Every distance scales by the same factor, 1.5 ÷ 1. The room keeps its shape and only its size is wrong, which is the part a rescaled benchmark forgives.',
  },
];
</script>

<template>
  <h2>Two views measure distance</h2>
  <p>
    Hold up a finger at arm's length and look at it with one eye, then the other. It jumps sideways against the
    background, and it jumps further when you bring it closer. Each eye sees from a slightly different place, and the
    size of that jump, the disparity, tells your brain how far away the finger is. Two cameras side by side can do the
    same arithmetic.
  </p>
  <TwoViews />
  <p>
    The shift falls as 1 ÷ distance: twice as far, half the shift. Close up, a pixel of shift is worth centimeters. Far
    away it is worth meters, and past some distance the shift is under a pixel and the two views look the same. That is
    why the stereo cameras on a car sit far apart, and why depth is often stored and drawn as 1 ÷ distance, the quantity
    a stereo pair actually measures. The colors in <a :href="link('lab', 'depth')">Guessing distance from one camera</a>
    follow it too.
  </p>

  <h2>One camera, many worlds</h2>
  <p>
    A single camera has no second view to compare. Each pixel records light that arrived from one direction, but not how
    far along that direction it started. So a picture fixes the direction to every point and leaves every distance open.
  </p>
  <SamePixels />
  <p>
    Geometry alone cannot choose between these worlds, so a model chooses the likely one. It has seen thousands of cars,
    nearly all about 1.5 m tall, so for this picture it answers 10 m. On a street that is right. On a table of toy cars,
    in a dollhouse or in a photo of a poster, the same reasoning is wrong, and just as confident.
  </p>

  <h2>Clues in a single picture</h2>
  <p>
    Close one eye and the room still has depth, because a single picture is full of clues. A depth model learns the same
    clues from its training photos, without anyone listing them:
  </p>
  <ul>
    <li><strong>Familiar size.</strong> Cars, doors and people come in usual sizes, as in the figure above.</li>
    <li><strong>Height in the picture.</strong> On a flat floor, the farther a thing stands, the nearer it sits to the horizon.</li>
    <li><strong>Lines that meet.</strong> The edges of a road or a hallway close in on one point, and how fast they close in shows depth.</li>
    <li><strong>Texture that gets finer.</strong> Tiles, bricks and grass shrink and crowd together with distance.</li>
    <li><strong>Haze.</strong> Far hills look paler and bluer than near ones.</li>
    <li><strong>Overlap.</strong> Whatever covers something else is in front of it.</li>
  </ul>
  <p>
    Height in the picture is more than a hint. On a flat floor it is exact geometry, as long as you know one number: how
    high the camera was.
  </p>
  <FloorDistance />
  <p>
    That number is the one a picture never gives. A model can only expect the usual height of a person holding a phone,
    so a photo taken low down or from a balcony comes out too far or too near, everywhere at once. The lens hides a
    second number: a photo taken at 2× zoom shows everything twice as big, so a model expecting an ordinary lens guesses
    everything twice as near.
  </p>

  <h2>How a network learns it</h2>
  <p>
    A depth model is built much like a segmentation model. A backbone shrinks the picture to recognize what is in it, and
    the rest of the network brings the answer back up to a map with one number for each pixel. In
    <a :href="link('models', 'segmentation')">Segmentation</a> that number is a score for each category. Here it is a
    distance. YOLO26n-depth's map is a quarter of the size of its input, stretched to full size at the end.
  </p>
  <p>
    To learn, it needs photos whose distances were measured. Indoors that means a depth camera, like the Microsoft Kinect
    that recorded the rooms of <a :href="NYU" target="_blank" rel="noopener">NYU Depth V2</a>. Outdoors it can be a laser
    scanner on a car, as for <a :href="KITTI" target="_blank" rel="noopener">KITTI</a>, or a stereo pair, as in the first
    figure. Ultralytics trained YOLO26n-depth on about 2.19 million indoor and outdoor photos.
  </p>
  <p>
    Models usually learn the logarithm of each distance rather than the distance itself. A 10 cm miss is a lot at 1 m and
    nothing at 30 m, and in logarithms a miss counts by its share of the distance, so the near end and the far end of a
    room matter equally. <a :href="EIGEN" target="_blank" rel="noopener">One of the first networks to learn depth from a
    single picture</a>, by David Eigen, Christian Puhrsch and Rob Fergus in 2014, also used a scale-invariant error, which
    looks at how the depths relate to each other rather than at their overall size. YOLO26n-depth answers in logarithms
    too, and the lab turns them back into meters.
  </p>

  <h2>Shape is easy, scale is hard</h2>
  <p>
    All three figures point the same way: one picture holds the shape of a scene well and its size poorly. Some models
    give up on meters. <a :href="MIDAS" target="_blank" rel="noopener">MiDaS</a>, by René Ranftl and others in 2019, was
    trained to ignore the scale and range of depth, so it says which parts are nearer and by how much compared with each
    other, with no meters attached. That let it learn from many datasets at once, even ones measured in different ways.
  </p>
  <p>
    YOLO26n-depth answers in meters, so it has to guess the scale, and that is where it goes wrong most. On the 654 test
    photos of NYU Depth V2, 58% of its pixels came within a quarter of the true distance, and 79% once each map was
    rescaled to the right overall size. The gap between the two is the scale. In
    <a :href="link('lab', 'depth')">Guessing distance from one camera</a>, tap a spot whose distance you know, such as the
    floor a meter in front of you, and see how far off the scale is in your own room.
  </p>

  <QuickCheck :items="checks" />
</template>
