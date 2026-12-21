import { around, at, clamp, convolve, erodeDilate, gray, H, hue, hueGap, near, smoothed, speckAt, W, type RGB } from './image';

interface LessonBase {
  name: string;
  title: string;
  text: string;
  try: string;
  /** key: [label, min, max, start value] */
  sliders?: Record<string, [string, number, number, number]>;
}

/**
 * A lesson that computes every output pixel with a formula. `before` is an
 * earlier frame, for a lesson that sets `frames`: how many frames back it looks.
 */
export interface PixelLesson extends LessonBase {
  kernel?: boolean;
  frames?: (p: Record<string, number>) => number;
  pixel(d: Uint8ClampedArray, x: number, y: number, p: Record<string, number>, k: number[], before?: Uint8ClampedArray): RGB;
  explain(d: Uint8ClampedArray, x: number, y: number, p: Record<string, number>, out: RGB, k: number[], before?: Uint8ClampedArray): string;
}

/** A lesson where a trained model reads the picture instead of a formula */
export interface ModelLesson extends LessonBase {
  model: 'hands' | 'signs' | 'objects' | 'words' | 'people' | 'cutouts' | 'teach' | 'classify' | 'pose' | 'depth';
}

export type Lesson = PixelLesson | ModelLesson;
export const isPixelLesson = (l: Lesson): l is PixelLesson => 'pixel' in l;
/** The lesson's part of its Lab address, #/lab/<slug> */
export const lessonSlug = (l: Lesson) => l.name.toLowerCase();

const SOBEL_X = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
const SOBEL_Y = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
const fmt = (n: number) => String(Math.round(n)).padStart(4);
const grid = (fn: (i: number, j: number) => string) => [-1, 0, 1].map(j => [-1, 0, 1].map(i => fn(i, j)).join(' ')).join('\n');

// Colors for what a step changed, from the readings' diverging scale: orange taken away, blue added
const REMOVED: RGB = [224, 98, 16];
const ADDED: RGB = [33, 102, 172];
/** The line between the average and the median in the Median lesson, in the course's accent */
const DIVIDE: RGB = [14, 124, 112];

/** Whether the Color lesson keeps a pixel: colorful enough, and its hue near the one picked */
const keepsHue = (c: ReturnType<typeof hue>, p: Record<string, number>) =>
  (c.c / 255) * 100 >= p.color && hueGap(c.h, p.hue) <= p.width;

/** The hue formula for whichever of red, green and blue is largest, with this pixel's numbers in it */
function hueSum(r: number, g: number, b: number) {
  const c = hue(r, g, b);
  if (!c.c) return 'red, green and blue are equal: a gray has no hue';
  const [a, z, plus] = c.top === 'red' ? [g, b, 0] : c.top === 'green' ? [b, r, 120] : [r, g, 240];
  const names = c.top === 'red' ? '(green − blue)' : c.top === 'green' ? '(blue − red)' : '(red − green)';
  const wrap = c.top === 'red' && a < z ? ' + 360' : plus ? ` + ${plus}` : '';
  return `${c.top} is largest, so hue = 60 × ${names} ÷ ${c.c}${plus ? ` + ${plus}` : ''}\n` +
    `    = 60 × (${a} − ${z}) ÷ ${c.c}${wrap} = ${Math.round(c.h)}°`;
}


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
    name: 'Color',
    title: 'Picking by color',
    text: 'Brightness cannot tell red from green: the two can be equally bright. Hue can. It is a color\'s angle on the color wheel, 0° red, 120° green, 240° blue, however light or dark the color is. Keep the pixels whose hue is near the one you pick and you have separated a thing by its color, with no model at all.',
    try: 'Keep red, then slide the hue to 145 for the green square and 220 for the blue triangle. Set the colorfulness to 0: the paper and the letters join in, because a gray has no real hue. Then turn on the camera, hold up something brightly colored and find its hue. Red sits at both ends of the wheel, so 350° is as red as 0°.',
    sliders: {
      hue: ['Hue to keep, degrees', 0, 359, 0],
      width: ['How far from it, ± degrees', 5, 90, 20],
      color: ['Lowest colorfulness, %', 0, 100, 25],
    },
    pixel: (d, x, y, p) => {
      const i = at(x, y);
      if (keepsHue(hue(d[i], d[i + 1], d[i + 2]), p)) return [d[i], d[i + 1], d[i + 2]];
      const v = clamp(166 + gray(d, i) * 0.35); // the rest fades to light gray, so what is kept stands out
      return [v, v, v];
    },
    explain: (d, x, y, p) => {
      const i = at(x, y), [r, g, b] = [d[i], d[i + 1], d[i + 2]], c = hue(r, g, b);
      const pct = Math.round((c.c / 255) * 100), gap = Math.round(hueGap(c.h, p.hue));
      const colorful = pct >= p.color, near = gap <= p.width;
      const verdict = !colorful
        ? `${pct}% < ${p.color}%: too gray for its hue to count\n->  faded`
        : `${pct}% ≥ ${p.color}%, and ${Math.round(c.h)}° is ${gap}° from ${p.hue}°, ${near ? 'within' : 'outside'} ±${p.width}\n->  ${near ? 'kept' : 'faded'}`;
      return `red ${r}   green ${g}   blue ${b}\ncolorfulness = ${c.max} − ${c.min} = ${c.c}, ${pct}% of 255\n${hueSum(r, g, b)}\n\n${verdict}`;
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
    name: 'Median',
    title: 'Median: wiping out specks',
    text: 'Blur, in Convolution, takes the average of the nine neighbors. One white speck pulls that average up, so instead of going away it spreads into a gray smudge. The median takes the middle instead: sort the nine numbers and keep the fifth. A speck lands at one end of the sorted list and never reaches the middle, so it simply disappears. Here a share of the pixels are pure white or black, as a faulty camera leaves them, with the average left of the divide and the median right of it.',
    try: 'Set the neighborhood to 0 to see the specks, then back to 1. Point at a speck on each side of the divide: in the sorted list it sits at one end, so the median skips it, while the average lets it pull. Drag the divide across the triangle: the average softens its edges, the median keeps them sharp. Then set the neighborhood to 3: the median rounds off the square\'s corners and the triangle\'s tip, because at a corner most of the neighbors are background. Last, push the specks to 40%: where most of a neighborhood is specks, they reach the middle and get through.',
    sliders: {
      specks: ['Specks, % of pixels', 0, 40, 10],
      size: ['Neighborhood, pixels each way', 0, 3, 1],
      split: ['Divide: average left, median right', 0, W, W / 2],
    },
    pixel: (d, x, y, p) => {
      if (x === p.split) return DIVIDE;
      const s = smoothed(d, p.specks / 100, p.size), m = x < p.split ? s.average : s.median, i = at(x, y);
      return [m[i], m[i + 1], m[i + 2]];
    },
    explain: (d, x, y, p, o) => {
      const r = p.size, amount = p.specks / 100, here = speckAt(x, y, amount);
      if (!r) return `pixel (${x}, ${y}), neighborhood 0: no filter\nred ${o[0]}${here ? `, a ${here} speck` : ''}`;
      const side = 2 * r + 1, n = side * side, mid = n >> 1, values = around(d, x, y, r, amount, 0);
      const isSpeck = (k: number) => speckAt(Math.max(0, Math.min(W - 1, x + (k % side) - r)), Math.max(0, Math.min(H - 1, y + Math.floor(k / side) - r)), amount);
      const rows = Array.from({ length: side }, (_, j) =>
        values.slice(j * side, (j + 1) * side).map((v, i) => fmt(v) + (isSpeck(j * side + i) ? '*' : ' ')).join('')).join('\n');
      const sorted = [...values].sort((a, b) => a - b), sum = values.reduce((a, b) => a + b, 0);
      // All nine fit on a line; of 25 or 49, the two ends and the middle, so the readout stays short
      const marked = sorted.map((v, k) => (k === mid ? `[${v}]` : String(v)));
      const list = n <= 9 ? marked : [...marked.slice(0, 3), '…', ...marked.slice(mid - 2, mid + 3), '…', ...marked.slice(-3)];
      const verdict = x === p.split ? 'on the divide itself'
        : x < p.split ? `left of the divide: the average  ->  red ${o[0]}` : `right of the divide: the median  ->  red ${o[0]}`;
      return `red around (${x}, ${y}), ${side} × ${side}, * is a speck:\n${rows}\n\n` +
        `sorted${n > 9 ? ', ends and middle' : ''}: ${list.join(' ')}\n` +
        `median, the ${mid + 1}th of ${n} = ${sorted[mid]}\n` +
        `average = ${sum.toLocaleString('en-US')} ÷ ${n} = ${Math.round(sum / n)}\n\n${verdict}`;
    },
  },
  {
    name: 'Erode',
    title: 'Erode and dilate: cleaning a mask',
    text: 'A threshold leaves specks and holes. Erode sorts the same 3 × 3 neighbors as the median, but keeps the smallest instead of the middle: a pixel stays white only if all nine are white. Dilate takes the largest. Here the dark shapes are the white part of the mask, and a few pixels are flipped at random, as camera noise would.',
    try: 'Set Erode to 1: the white specks vanish, but every shape loses a pixel all round, and orange shows what went. Then Dilate 1 grows the shapes back, and the specks stay gone, because nothing is left of them to grow. This pair is called opening. The black holes inside the shapes come back too: filling them takes the other order, dilate first, called closing.',
    sliders: {
      t: ['Darker than this counts', 0, 255, 128],
      specks: ['Specks, % of pixels', 0, 20, 3],
      erode: ['Erode, times', 0, 3, 0],
      dilate: ['Then dilate, times', 0, 3, 0],
    },
    pixel: (d, x, y, p) => {
      const s = erodeDilate(d, p.t, p.specks / 100, p.erode, p.dilate), i = y * W + x;
      if (s.raw[i] === s.out[i]) return s.out[i] ? [255, 255, 255] : [0, 0, 0];
      return s.out[i] ? ADDED : REMOVED;
    },
    explain: (d, x, y, p) => {
      const s = erodeDilate(d, p.t, p.specks / 100, p.erode, p.dilate), i = y * W + x;
      const at3 = (m: Uint8Array) => (dx: number, dy: number) => String(m[Math.max(0, Math.min(H - 1, y + dy)) * W + Math.max(0, Math.min(W - 1, x + dx))]);
      const side = (n: number) => `${2 * n + 1} × ${2 * n + 1}`;
      const lines = [`mask around (${x}, ${y}), 1 is white:\n${grid(at3(s.raw))}`];
      if (p.erode) lines.push(`erode ${p.erode}: smallest of the ${side(p.erode)}  ->  ${s.eroded[i]}`);
      if (p.dilate) lines.push(`dilate ${p.dilate}: largest of the ${side(p.dilate)}${p.erode ? ' after eroding' : ''}  ->  ${s.out[i]}`);
      const was = s.raw[i], now = s.out[i];
      lines.push(was === now ? `->  ${now ? 'white' : 'black'}, as before` : now ? '->  white, filled in (blue)' : '->  black, taken away (orange)');
      return lines.join('\n');
    },
  },
  {
    name: 'Motion',
    title: 'Spotting motion',
    text: 'Every lesson so far looked at one picture. To find what moved, compare two: take each pixel\'s brightness a few frames ago away from its brightness now. A still pixel gives almost 0 and a moving edge a large number, and a threshold decides which count. Without the camera, a ball crosses the sample picture.',
    try: 'Watch the ball: only its front and back light up. Its middle stays dark, because a plain color sliding over itself does not change. Set Frames apart to 10: once the ball moves more than its own width between the two frames, you see it twice, where it is and where it was. With the camera, hold still and raise the smallest change until the camera\'s own flicker is gone, then wave.',
    sliders: {
      t: ['Smallest change that counts', 0, 255, 25],
      gap: ['Frames apart', 1, 15, 2],
    },
    frames: p => p.gap,
    pixel: (d, x, y, p, _k, before) => {
      const i = at(x, y), now = Math.round(gray(d, i));
      if (before && Math.abs(now - Math.round(gray(before, i))) >= p.t) return REMOVED;
      const v = clamp(110 + now * 0.45); // the picture itself, faded
      return [v, v, v];
    },
    explain: (d, x, y, p, _o, _k, before) => {
      const i = at(x, y), now = Math.round(gray(d, i));
      if (!before) return `brightness now ${now}\nWaiting for a frame ${p.gap} back to compare with.`;
      const then = Math.round(gray(before, i)), change = Math.abs(now - then);
      return `brightness now ${now}\nbrightness ${p.gap} ${p.gap === 1 ? 'frame' : 'frames'} ago ${then}\n` +
        `change = |${now} − ${then}| = ${change}\n${change} ${change >= p.t ? '≥' : '<'} ${p.t}  ->  ${change >= p.t ? 'moved' : 'still'}`;
    },
  },
  {
    name: 'Classify',
    title: 'Naming the whole picture',
    text: 'A whole trained network this time, backbone and head: the Classify head from Model families, for real. EfficientNet-Lite0 learned from about 1.3 million ImageNet photos. It reads a 224 × 224 copy of the picture and gives each of 1,000 categories a score. The scores add up to 1, and the answer is simply the biggest. There is no box: it names the whole picture, not where anything is.',
    try: 'Show it a mug, a keyboard or a banana, then your own face: ImageNet has no category for a person, so see what it calls you. Tap the thing to cover it with a gray square and watch its score fall, then cover the background instead. Last, open a photo or take a still, and press Map where it looks. Then switch to YOLO26n-cls and map it again: it reads only the middle square of the picture.',
    sliders: {
      score: ['Lowest score that counts as an answer, %', 1, 99, 30],
      top: ['Categories listed', 1, 10, 5],
      cover: ['Cover size, % of the picture\'s width', 10, 50, 25],
    },
    model: 'classify',
  },
  {
    name: 'Teach',
    title: 'Teach it your own things',
    text: 'A backbone without a head. MobileNetV3, trained on ImageNet photos, turns every camera frame into 1,024 numbers, its features, and names nothing. You show it a few examples of your own things, and each new frame gets the name of the examples whose numbers are most like its own. There is no training to wait for.',
    try: 'Teach it two things, such as a mug and a pen, then a third called Nothing, with neither in view. Move the mug around the picture and turn it: does the guess hold? Then switch Compare by to Pixels, the same 1,024-number arithmetic on the picture itself, and move the mug again. Watch the map: which way keeps your things in separate clusters?',
    sliders: {
      k: ['Nearest examples that vote', 1, 9, 3],
      floor: ['Lowest similarity that still votes, %', 0, 100, 50],
    },
    model: 'teach',
  },
  {
    name: 'Objects',
    title: 'Finding objects',
    text: 'No formula this time. A trained model, EfficientDet-Lite0, looks at the whole picture once and returns boxes, each with one of 80 labels and a score. The Object detection article shows the steps inside. Here you set the threshold that decides which boxes count.',
    try: 'Hold a cup, a phone or a book up to the camera and lower the threshold slowly: dashed boxes turn solid, and some of them sit on nothing at all. Then show it something that is not one of its 80 labels, such as earbuds, a tumbler or a pen, and see what it calls it instead. Last, switch to YOLO26n: compare its boxes, and its time per picture, with EfficientDet-Lite0\'s.',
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
    name: 'People',
    title: 'Cutting out a person',
    text: 'A segmentation model gives every pixel a score: how sure it is that the pixel is part of a person. This one, Google\'s person segmenter, is a 250 KB file and runs on every camera frame. A score is not yet a decision. As in the Threshold lesson, you choose the cut-off.',
    try: 'Pick Scores to see the model\'s own answer: white is sure, black is sure not, and the green line is your threshold. Spread your fingers and tap between them. Then go back to Cut out and slide the threshold from 50 to 95: which parts of you go first? Raise Edge softness to fade the cut instead of snapping it. Then switch to YOLO26n-seg: each person gets a mask of their own, and outside their boxes there is no score at all.',
    sliders: {
      score: ['Lowest score that counts as person, %', 1, 99, 50],
      soft: ['Edge softness, %', 0, 25, 0],
    },
    model: 'people',
  },
  {
    name: 'Cutouts',
    title: 'Cutting out what you tap',
    text: 'The person segmenter knows one category. MagicTouch knows none: it cuts out whatever you tap, such as a cup, a plant or a shoe. It works in two parts: a large encoder reads the picture, then a small decoder turns your taps into a mask.',
    try: 'Open a photo and tap one thing. Drag a Keep stroke over a part it missed, then a Remove stroke over a part it took by mistake. Watch the box\'s numbers: the dashed box is what a detector would give. Then switch to Cut out and lower the threshold until the edges grow ragged.',
    sliders: {
      score: ['Lowest score to keep, %', 1, 99, 50],
    },
    model: 'cutouts',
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
    model: 'signs',
  },
  {
    name: 'Pose',
    title: 'Tracking a body',
    text: 'The idea from Tracking a hand, on a whole body: a detector finds the person, then a second model places 33 points from the nose to the toes, each with a guess at its depth. Points are only the start. Three of them make an angle, and an angle with two thresholds makes a counter, the idea behind apps that count your exercise reps.',
    try: 'Pick Left elbow and bend your arm slowly: the readout works the angle out from three points. Do five curls and watch the count. Then set both thresholds to 120 and hold your arm near 120°: the shaking alone adds reps, which is why a counter needs two thresholds with a gap between. Last, reach straight toward the camera. In the picture your arm looks short and the flat angle is far off; the 3D angle, from the model\'s depth guess, usually comes closer. Check the side view to see what it guessed, and remember it is a guess: it can be wrong the other way too. Switch to YOLO26n-pose to compare: it gives 17 points and no depth, so every angle is flat.',
    sliders: {
      down: ['Bent: an angle under this, degrees', 20, 180, 90],
      up: ['Straight: an angle over this, degrees', 20, 180, 150],
      vis: ['Lowest visibility that counts, %', 0, 100, 50],
    },
    model: 'pose',
  },
  {
    name: 'Depth',
    title: 'Guessing distance from one camera',
    text: 'Two eyes judge distance by comparing two views. A depth model has one camera, and guesses anyway: YOLO26n-depth gives every pixel a distance in meters, learned from millions of photos where the distances were measured. Red is near and blue is far, in the colors Ultralytics draws. Treat every number as an estimate: from one picture, a small thing up close and a big thing far away can look the same.',
    try: 'Point the camera down a hallway or across a room and watch the colors run from red to blue. Tap the floor at your feet, then the far wall, and compare with what you know. Hold your hand close to the camera: it turns red, and the rest of the room shifts toward blue, because the colors stretch to fit each picture while the meters stay put. Then open a photo of a toy or a model, a dollhouse or a small car: the model may guess full-size distances. Slide the colors to 100% to see the depth alone, or to 0% for the bare picture.',
    sliders: {
      over: ['Colors over the picture, %', 0, 100, 60],
    },
    model: 'depth',
  },
];
