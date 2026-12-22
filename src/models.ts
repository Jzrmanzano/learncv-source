import type { Component } from 'vue';
import Depth from './pages/articles/Depth.vue';
import Detection from './pages/articles/Detection.vue';
import HandTracking from './pages/articles/HandTracking.vue';
import MediaPipeOrYolo from './pages/articles/MediaPipeOrYolo.vue';
import ModelFamilies from './pages/articles/ModelFamilies.vue';
import PixelsToFeatures from './pages/articles/PixelsToFeatures.vue';
import Segmentation from './pages/articles/Segmentation.vue';

export interface Article {
  slug: string;
  title: string;
  summary: string;
  /** Opening paragraph, shown large in the page's title band */
  lede: string;
  /** What the model takes in, what it returns and what it is made of, like the signature on a model card */
  io: { input: string; output: string; inside: string };
  body: Component;
}

export const ARTICLES: Article[] = [
  {
    slug: 'pixels-to-features',
    title: 'From pixels to features',
    summary: 'How a stack of small kernels, learned instead of hand-written, turns numbers into shapes.',
    lede: 'In the Convolution lesson you typed nine numbers and got a blur or an outline. An image-recognition network does the same thing, except nobody types the numbers. It learns them.',
    io: { input: 'Image, 224 × 224 × 3', output: '1,000 class scores', inside: 'Convolution, ReLU and pooling, repeated' },
    body: PixelsToFeatures,
  },
  {
    slug: 'model-families',
    title: 'Model families',
    summary: 'How CNN, ResNet, YOLO, U-Net and the rest are related, and how each one runs.',
    lede: 'CNN, ResNet, YOLO, U-Net, MediaPipe Hands. Some of these names are a way of building a network, some are a family of models, and one is a single trained file. Most of them share the same first half.',
    io: { input: 'A picture', output: 'A label, boxes, a mask or points', inside: 'A shared backbone, then a head for the task' },
    body: ModelFamilies,
  },
  {
    slug: 'object-detection',
    title: 'Object detection',
    summary: 'How a model answers what is in the picture and where, and how overlapping guesses get cleaned up.',
    lede: 'A classifier answers "what is in this picture?" with one label. A detector answers "what is here, and where?" with a list of boxes, each with a label and a confidence score.',
    io: { input: 'Image, 640 × 640 × 3', output: 'Boxes, each with a label and a score', inside: 'Backbone, prediction head, non-max suppression' },
    body: Detection,
  },
  {
    slug: 'segmentation',
    title: 'Segmentation',
    summary: 'How a model labels every pixel instead of drawing a box, and why it shrinks the picture and grows it back.',
    lede: 'A detector draws a box around each thing. A segmentation model decides, for every pixel, which thing that pixel belongs to. The answer is a mask: the exact shape of each thing, not a rectangle around it.',
    io: { input: 'Image, 256 × 256 × 3', output: 'A score for every pixel, for each category', inside: 'Encoder that shrinks, decoder that grows back' },
    body: Segmentation,
  },
  {
    slug: 'hand-tracking',
    title: 'Hand tracking',
    summary: 'Why tracking a hand takes two models, and how 21 points become a gesture.',
    lede: 'A hand tracker turns a camera frame into 21 points: the wrist plus four joints on each finger. Everything else, such as counting fingers, drawing in the air or a pinch to click, is arithmetic on those points.',
    io: { input: 'Camera frame', output: '21 points per hand, each x, y and z', inside: 'Palm detector, then landmark model' },
    body: HandTracking,
  },
  {
    slug: 'depth',
    title: 'Depth',
    summary: 'Why two cameras can measure distance and one has to guess, which clues a single picture gives, and why the scale is the weak part.',
    lede: 'A depth map gives every pixel one number: how far it is from the camera. Two cameras can measure that by comparing their views. One camera has to guess it from clues, and the clues have a blind spot: the size of the whole scene.',
    io: { input: 'Image, 512 × 512 × 3', output: 'A distance in meters for every pixel', inside: 'Backbone, then a map of log distances' },
    body: Depth,
  },
  {
    slug: 'mediapipe-or-yolo26',
    title: 'MediaPipe or YOLO26',
    summary: 'How the two models behind each switchable lab were trained, what they output, how they run here, and when to pick which.',
    lede: 'Four labs can switch between a Google MediaPipe model and an Ultralytics YOLO26 model. They answer the same questions, but they learned from different photos, with labels of a different shape, and they reach your browser in different ways.',
    io: { input: 'The same photo', output: 'A label, boxes, masks or points', inside: 'A MediaPipe model, or a YOLO26 one' },
    body: MediaPipeOrYolo,
  },
];
