import { at, clamp, convolve, gray, near, type RGB } from './image';

interface LessonBase {
  name: string;
  title: string;
  text: string;
  try: string;
  /** key: [label, min, max, start value] */
  sliders?: Record<string, [string, number, number, number]>;
  /** The figure takes the page's full width, with the lesson text and sliders above it */
  wide?: boolean;
}

/** A lesson that computes every output pixel with a formula */
export interface PixelLesson extends LessonBase {
  kernel?: boolean;
  pixel(d: Uint8ClampedArray, x: number, y: number, p: Record<string, number>, k: number[]): RGB;
  explain(d: Uint8ClampedArray, x: number, y: number, p: Record<string, number>, out: RGB, k: number[]): string;
}

/** A lesson where a trained model reads the picture instead of a formula */
export interface ModelLesson extends LessonBase {
  model: 'hands' | 'signs' | 'objects' | 'words';
}

export type Lesson = PixelLesson | ModelLesson;
export const isPixelLesson = (l: Lesson): l is PixelLesson => 'pixel' in l;
/** The lesson's part of its Lab address, #/lab/<slug> */
export const lessonSlug = (l: Lesson) => l.name.toLowerCase();

const SOBEL_X = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
const SOBEL_Y = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
const fmt = (n: number) => String(Math.round(n)).padStart(4);
const grid = (fn: (i: number, j: number) => string) => [-1, 0, 1].map(j => [-1, 0, 1].map(i => fn(i, j)).join(' ')).join('\n');


export const KERNELS: Record<string, number[]> = {
  'Do nothing': [0, 0, 0, 0, 1, 0, 0, 0, 0],
  'Blur': [1, 1, 1, 1, 1, 1, 1, 1, 1].map(v => v / 9),
  'Sharpen': [0, -1, 0, -1, 5, -1, 0, -1, 0],
  'Outline': [-1, -1, -1, -1, 8, -1, -1, -1, -1],
  'Emboss': [-2, -1, 0, -1, 1, 1, 0, 1, 2],
};

export const LESSONS: Lesson[] = [
  {
    name: 'Pixels',
    title: 'A picture is a grid of numbers',
    text: 'A computer sees no shapes or faces, only a grid of pixels. Each pixel holds three numbers from 0 to 255: red, green and blue.',
    try: 'Make the blocks large. At what size can you no longer tell what the picture shows?',
    sliders: { size: ['Block size', 1, 32, 8] },
    pixel: (d, x, y, p) => {
      const i = near(x - x % p.size + (p.size >> 1), y - y % p.size + (p.size >> 1));
      return [d[i], d[i + 1], d[i + 2]];
    },
    explain: (_d, x, y, _p, o) => `pixel (${x}, ${y})\nred ${o[0]}   green ${o[1]}   blue ${o[2]}`,
  },
  {
    name: 'Grayscale',
    title: 'From color to grayscale',
    text: 'Many methods only need brightness, so three numbers become one. Green counts most because our eyes are most sensitive to it.',
    try: 'Set red and blue to 0. Then try green alone at 0. Which change hurts the picture more?',
    sliders: { r: ['Red weight %', 0, 100, 30], g: ['Green weight %', 0, 100, 59], b: ['Blue weight %', 0, 100, 11] },
    pixel: (d, x, y, p) => {
      const i = at(x, y), total = p.r + p.g + p.b || 1;
      const v = clamp((d[i] * p.r + d[i + 1] * p.g + d[i + 2] * p.b) / total);
      return [v, v, v];
    },
    explain: (d, x, y, p, o) => {
      const i = at(x, y);
      return `(${d[i]} x ${p.r} + ${d[i + 1]} x ${p.g} + ${d[i + 2]} x ${p.b}) / ${p.r + p.g + p.b || 1} = ${o[0]}`;
    },
  },
  {
    name: 'Threshold',
    title: 'Threshold: making a decision',
    text: 'If a pixel is brighter than the threshold it becomes white, otherwise black. This is the simplest way to separate an object from its background.',
    try: 'Find the value that best separates the dark shapes from the paper.',
    sliders: { t: ['Threshold', 0, 255, 128] },
    pixel: (d, x, y, p) => { const v = gray(d, at(x, y)) > p.t ? 255 : 0; return [v, v, v]; },
    explain: (d, x, y, p, o) => {
      const g = Math.round(gray(d, at(x, y)));
      return `brightness ${g} ${o[0] ? '>' : '<='} ${p.t}  ->  ${o[0] ? 'white' : 'black'}`;
    },
  },
  {
    name: 'Convolution',
    title: 'Convolution: looking at neighbors',
    text: 'A kernel is a small grid of weights. Slide it over every pixel, multiply each neighbor by its weight, and add the results. Neural networks for images are built from this same step.',
    try: 'Pick Blur, then Sharpen. Then type your own nine numbers.',
    kernel: true,
    pixel: (d, x, y, _p, k) => [0, 1, 2].map(c => clamp(convolve(d, x, y, k, c))) as RGB,
    explain: (d, x, y, _p, o, k) =>
      `red channel around (${x}, ${y}):\n${grid((i, j) => fmt(d[near(x + i, y + j)]))}\n\n` +
      `kernel:\n${grid((i, j) => String(+k[(j + 1) * 3 + i + 1].toFixed(2)).padStart(5))}\n\n` +
      `weighted sum = ${convolve(d, x, y, k, 0).toFixed(1)}  ->  output red ${o[0]}`,
  },
  {
    name: 'Edges',
    title: 'Finding edges',
    text: 'An edge is where brightness changes quickly. The Sobel method uses two kernels, one for left to right change and one for top to bottom change, then combines them.',
    try: 'Raise the minimum strength until only the important outlines remain.',
    sliders: { min: ['Minimum edge strength', 0, 255, 40] },
    pixel: (d, x, y, p) => {
      const s = clamp(Math.hypot(convolve(d, x, y, SOBEL_X), convolve(d, x, y, SOBEL_Y)));
      const v = s >= p.min ? s : 0;
      return [v, v, v];
    },
    explain: (d, x, y, _p, o) => {
      const gx = convolve(d, x, y, SOBEL_X), gy = convolve(d, x, y, SOBEL_Y);
      return `left-right change gx = ${Math.round(gx)}\ntop-bottom change gy = ${Math.round(gy)}\n` +
        `strength = sqrt(gx*gx + gy*gy) = ${Math.round(Math.hypot(gx, gy))}  ->  output ${o[0]}`;
    },
  },
  {
    name: 'Objects',
    title: 'Finding objects',
    text: 'No formula this time. A trained model, EfficientDet-Lite0, looks at the whole picture once and returns boxes, each with one of 80 labels and a score. The Object detection article shows the steps inside. Here you set the threshold that decides which boxes count.',
    try: 'Hold a cup, a phone or a book up to the camera and lower the threshold slowly: dashed boxes turn solid, and some of them sit on nothing at all. Then show it something that is not one of its 80 labels, such as earbuds, a tumbler or a pen, and see what it calls it instead.',
    sliders: {
      score: ['Lowest score, %', 5, 95, 50],
      max: ['Most boxes', 1, 20, 10],
    },
    model: 'objects',
  },
  {
    name: 'Words',
    title: 'Finding what you type',
    text: 'EfficientDet-Lite0, in Finding objects, only knows 80 labels. OWL-ViT reads words instead: you type what to look for, and it compares every patch of the picture with each phrase. Nothing is fixed in advance, so it can look for a tumbler, earbuds or a red pen.',
    try: 'Type a cup, a mug, a tumbler and search a photo of one thing: the same object gets a different score for each word. Then tap patches in the grid. Every one of the 576 proposes a box, even the ones over empty table. Set the overlap to 100 to see every duplicate box at once.',
    sliders: {
      score: ['Lowest score, %', 1, 60, 10],
      overlap: ['Overlap that makes a duplicate, %', 10, 100, 30],
    },
    model: 'words',
  },
  {
    name: 'Hands',
    title: 'Tracking a hand',
    text: 'A different kind of answer: instead of boxes, a trained model places 21 points on your hand. It is really two models, a palm detector and a landmark model, the pair the Hand tracking article takes apart. The finger rules from that article then turn the points into a gesture.',
    try: 'Make a peace sign, then slowly fold your middle finger and watch its row flip to down. Then set Smoothing to 0 and hold still: the points shake. Turn it up and they settle, yet still keep up when you wave, because smoothing backs off for fast moves.',
    sliders: {
      hands: ['Hands to find', 1, 2, 1],
      score: ['Lowest palm score, %', 10, 90, 50],
      smooth: ['Smoothing', 0, 9, 5],
    },
    model: 'hands',
  },
  {
    name: 'Signs',
    title: 'Reading sign language letters',
    text: 'The 21 points from Tracking a hand, read as letters of the American Sign Language alphabet. No network learns anything this time: the model is 2,122 example hands, each signing one letter, and your hand gets the letter of the examples nearest to it.',
    try: 'Make A, then S: only the thumb moves, from beside the fist to across the fingers, and the nearest examples change letter with it. Set the farthest distance to 5% and most of them stop voting. Then teach it a sign of your own, such as one from Filipino Sign Language, and watch it join the chart.',
    sliders: {
      k: ['Nearest examples that vote', 1, 15, 3],
      limit: ['Farthest that still votes, % of hand size', 5, 50, 20],
    },
    // The camera, the letter chart and the message are used together, so they sit side by side
    wide: true,
    model: 'signs',
  },
];
