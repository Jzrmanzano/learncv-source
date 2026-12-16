// The model family tree. Years are when each paper first appeared (arXiv's
// date where there is one), and every paper link was checked by hand.
import { link } from '../../router';

export const LANES = ['Recognize', 'Detect', 'Segment', 'Find points'] as const;
export type Lane = (typeof LANES)[number];

export interface ModelInfo {
  id: string;
  name: string;
  /** Shorter name for the tree when the full one doesn't fit */
  short?: string;
  year: number;
  who: string;
  lane: Lane;
  /** Position in the tree: columns run roughly oldest to newest, rows sit inside the lane */
  col: number;
  row: number;
  /** Uses attention, the transformer's main step, instead of only convolutions */
  attention?: boolean;
  idea: string;
  /** How it runs, from input to output */
  runs: string[];
  size?: string;
  /** What it took from earlier models: [model id, what it took] */
  from: [string, string][];
  paper: { href: string; label: string };
  /** Where LearnCV covers it */
  here?: [string, string][];
}

const arxiv = (id: string) => ({ href: `https://arxiv.org/abs/${id}`, label: `arXiv:${id}` });
const CNN_ARTICLE: [string, string] = ['From pixels to features', link('models', 'pixels-to-features')];
const DETECTION_ARTICLE: [string, string] = ['Object detection', link('models', 'object-detection')];
const SEGMENTATION_ARTICLE: [string, string] = ['Segmentation', link('models', 'segmentation')];

export const MODELS: ModelInfo[] = [
  // Recognize: one label for the whole picture. These networks also become the backbones of everything else.
  {
    id: 'lenet', name: 'LeNet-5', year: 1998, who: 'Yann LeCun et al., AT&T Labs', lane: 'Recognize', col: 0, row: 0,
    idea: 'Showed that convolution and pooling layers can learn their own kernels from examples. It read handwritten digits, including on bank cheques.',
    runs: ['Digit, 32 × 32, gray', 'Two rounds of convolution and pooling', 'Three fully connected layers', '10 scores, one per digit'],
    size: 'About 60 thousand weights', from: [],
    paper: { href: 'https://doi.org/10.1109/5.726791', label: 'Proceedings of the IEEE, 1998' },
  },
  {
    id: 'alexnet', name: 'AlexNet', year: 2012, who: 'Alex Krizhevsky, Ilya Sutskever and Geoffrey Hinton, University of Toronto', lane: 'Recognize', col: 1, row: 0,
    idea: 'A far bigger CNN, trained on two GPUs with ReLU and dropout. It won the 2012 ImageNet challenge with 15.3% top-5 error against 26.2% for the runner-up, and deep learning took over computer vision.',
    runs: ['Picture, 224 × 224 × 3', 'Five convolution layers, some followed by pooling', 'Three fully connected layers', '1,000 scores'],
    size: 'About 60 million weights',
    from: [['lenet', 'The same plan of convolution, pooling and a classifier, made much bigger']],
    paper: { href: 'https://doi.org/10.1145/3065386', label: 'NeurIPS 2012, reprinted in Communications of the ACM' },
    here: [CNN_ARTICLE],
  },
  {
    id: 'vgg', name: 'VGG-16', year: 2014, who: 'Karen Simonyan and Andrew Zisserman, University of Oxford', lane: 'Recognize', col: 2, row: 0,
    idea: 'Used only small 3 × 3 kernels, stacked 16 to 19 layers deep. The plain, regular design made it a favorite backbone for later models.',
    runs: ['Picture, 224 × 224 × 3', '13 convolution layers of 3 × 3 kernels, in 5 blocks', 'Three fully connected layers', '1,000 scores'],
    size: 'About 138 million weights',
    from: [['alexnet', 'A much deeper version of the same idea']],
    paper: arxiv('1409.1556'), here: [CNN_ARTICLE],
  },
  {
    id: 'googlenet', name: 'GoogLeNet', year: 2014, who: 'Christian Szegedy et al., Google', lane: 'Recognize', col: 2, row: 1,
    idea: 'Its Inception blocks run 1 × 1, 3 × 3 and 5 × 5 kernels side by side and join the results. It won the 2014 ImageNet challenge with about 12 times fewer weights than AlexNet.',
    runs: ['Picture, 224 × 224 × 3', 'A few convolution layers', 'Nine Inception blocks', 'Average pool, then 1,000 scores'],
    size: 'About 7 million weights',
    from: [['alexnet', 'Learned kernels and the ImageNet challenge']],
    paper: arxiv('1409.4842'),
  },
  {
    id: 'resnet', name: 'ResNet', year: 2015, who: 'Kaiming He et al., Microsoft Research', lane: 'Recognize', col: 3, row: 0,
    idea: 'Skip connections add each block\'s input to its output, so a block only has to learn a correction. That made networks of 50, 101 and even 152 layers trainable. It won the 2015 ImageNet challenge, and is still a common backbone.',
    runs: ['Picture, 224 × 224 × 3', 'One 7 × 7 convolution and a pool', '16 residual blocks (ResNet-50)', 'Average pool, then 1,000 scores'],
    size: 'ResNet-50: about 25.6 million weights',
    from: [['vgg', 'Stacks of 3 × 3 convolutions, made far deeper']],
    paper: arxiv('1512.03385'), here: [CNN_ARTICLE],
  },
  {
    id: 'mobilenet', name: 'MobileNet', year: 2017, who: 'Andrew Howard et al., Google', lane: 'Recognize', col: 5, row: 1,
    idea: 'Splits each convolution into a cheap filter per channel and a 1 × 1 mix, called a depthwise separable convolution. That cuts the work 8 to 9 times, enough to run on a phone.',
    runs: ['Picture, 224 × 224 × 3', 'One convolution, then 13 depthwise separable layers', 'Average pool, then 1,000 scores'],
    size: 'About 4.2 million weights',
    from: [['googlenet', 'Splitting convolutions into cheaper parts, as Inception began to']],
    paper: arxiv('1704.04861'),
  },
  {
    id: 'efficientnet', name: 'EfficientNet', year: 2019, who: 'Mingxing Tan and Quoc Le, Google', lane: 'Recognize', col: 6, row: 1,
    idea: 'Grows a network\'s depth, width and picture size together by a fixed rule, instead of one at a time. Its smallest version, B0, beat ResNet-50 with about a fifth of the weights.',
    runs: ['Picture, 224 × 224 × 3 (B0)', '16 mobile bottleneck blocks', 'Average pool, then 1,000 scores'],
    size: 'B0: about 5.3 million weights',
    from: [['mobilenet', 'Its building block, the depthwise separable convolution']],
    paper: arxiv('1905.11946'),
  },
  {
    id: 'vit', name: 'Vision Transformer', short: 'ViT', year: 2020, who: 'Alexey Dosovitskiy et al., Google', lane: 'Recognize', col: 7, row: 0, attention: true,
    idea: 'Borrowed the transformer from language models. The picture is cut into 16 × 16 patches that are treated like words, and attention lets every patch look at every other patch from the first layer on. A CNN only sees small neighborhoods at first.',
    runs: ['Picture, 224 × 224 × 3', '196 patches of 16 × 16, each turned into a vector', '12 transformer layers (ViT-Base)', '1,000 scores'],
    size: 'ViT-Base: about 86 million weights', from: [],
    paper: arxiv('2010.11929'),
  },
  {
    id: 'convnext', name: 'ConvNeXt', year: 2022, who: 'Zhuang Liu et al., Meta AI and UC Berkeley', lane: 'Recognize', col: 8, row: 0,
    idea: 'Took a ResNet and updated it step by step with design choices from transformers, such as large 7 × 7 kernels and fewer activation layers. The result is a pure CNN that matches transformers of the same size.',
    runs: ['Picture, 224 × 224 × 3', 'Four stages of blocks with 7 × 7 depthwise kernels', 'Average pool, then 1,000 scores'],
    size: 'ConvNeXt-T: about 28 million weights',
    from: [['resnet', 'Its starting point, rebuilt step by step'], ['vit', 'The transformer design choices it copied']],
    paper: arxiv('2201.03545'),
  },

  // Detect: what is in the picture, and where
  {
    id: 'rcnn', name: 'R-CNN', year: 2013, who: 'Ross Girshick et al., UC Berkeley', lane: 'Detect', col: 2, row: 2,
    idea: 'The first detector to use a CNN. An older method proposes about 2,000 regions, and a CNN classifies each one separately. Accurate, but slow, because the CNN runs 2,000 times per picture.',
    runs: ['Picture', 'About 2,000 region proposals (selective search)', 'Each region resized to 227 × 227 and run through AlexNet', 'A score per category for each region'],
    from: [['alexnet', 'The CNN that classifies each region']],
    paper: arxiv('1311.2524'),
  },
  {
    id: 'fasterrcnn', name: 'Faster R-CNN', year: 2015, who: 'Shaoqing Ren et al., Microsoft Research', lane: 'Detect', col: 3, row: 2,
    idea: 'Runs the backbone once for the whole picture, and adds a region proposal network that learns where objects might be. With Fast R-CNN before it, this took detection from several seconds per picture to about 5 pictures a second.',
    runs: ['Picture', 'Backbone (VGG-16 in the paper)', 'Region proposal network: about 300 likely regions', 'Each region cut from the feature maps and classified'],
    from: [['rcnn', 'Region proposals plus a classifier, made much faster by way of Fast R-CNN'], ['vgg', 'Its backbone in the paper']],
    paper: arxiv('1506.01497'),
  },
  {
    id: 'yolo', name: 'YOLO', year: 2015, who: 'Joseph Redmon et al., University of Washington', lane: 'Detect', col: 3, row: 3,
    idea: 'You Only Look Once: one network looks at the whole picture once and predicts every box at the same time, from a 7 × 7 grid. Less accurate than Faster R-CNN at first, but fast enough for live video, at 45 pictures a second.',
    runs: ['Picture, 448 × 448 × 3', '24 convolution layers', '7 × 7 grid, each cell predicting 2 boxes and 20 category scores', 'Non-max suppression'],
    from: [['googlenet', 'Its network design, simplified']],
    paper: arxiv('1506.02640'), here: [DETECTION_ARTICLE],
  },
  {
    id: 'ssd', name: 'SSD', year: 2015, who: 'Wei Liu et al., UNC Chapel Hill', lane: 'Detect', col: 4, row: 3,
    idea: 'Single Shot MultiBox Detector: also one pass, but it predicts boxes on feature maps of several sizes. Large maps catch small objects and small maps catch large ones.',
    runs: ['Picture, 300 × 300 × 3', 'VGG-16 backbone plus extra layers', 'Boxes predicted on 6 maps, from 38 × 38 down to 1 × 1', 'Non-max suppression'],
    from: [['vgg', 'Its backbone']],
    paper: arxiv('1512.02325'), here: [DETECTION_ARTICLE],
  },
  {
    id: 'yolov3', name: 'YOLOv3', year: 2018, who: 'Joseph Redmon and Ali Farhadi, University of Washington', lane: 'Detect', col: 5, row: 3,
    idea: 'Predicts on three grid sizes, on a deeper backbone with ResNet-style skip connections called Darknet-53. The finest grid catches small objects.',
    runs: ['Picture, 416 × 416 × 3', 'Darknet-53 backbone', 'Grids of 13 × 13, 26 × 26 and 52 × 52, 3 boxes per cell', '10,647 boxes, then non-max suppression'],
    size: 'About 62 million weights',
    from: [['yolo', 'The one-pass grid, by way of YOLOv2'], ['resnet', 'Skip connections in its backbone']],
    paper: arxiv('1804.02767'),
  },
  {
    id: 'yolov8', name: 'YOLOv8', year: 2023, who: 'Ultralytics', lane: 'Detect', col: 8, row: 3,
    idea: 'Drops the preset box shapes, called anchors: each grid cell predicts its box directly. Ultralytics packaged it so that training on your own photos takes a few lines of code, which made it very popular. Ultralytics has released newer versions since, such as YOLO26.',
    runs: ['Picture, 640 × 640 × 3', 'CSP backbone and neck', 'Grids of 80 × 80, 40 × 40 and 20 × 20: 8,400 cells', '4 box numbers and 80 category scores per cell, then non-max suppression'],
    size: 'YOLOv8n: about 3.2 million weights',
    from: [['yolov3', 'The three-grid, one-pass plan, by way of YOLOv4 and YOLOv5']],
    paper: { href: 'https://docs.ultralytics.com/models/yolov8/', label: 'Ultralytics documentation' }, here: [DETECTION_ARTICLE],
  },
  {
    id: 'efficientdet', name: 'EfficientDet', year: 2019, who: 'Mingxing Tan, Ruoming Pang and Quoc Le, Google', lane: 'Detect', col: 7, row: 3,
    idea: 'An EfficientNet backbone plus BiFPN, a layer that passes features between maps of five sizes, up and down, several times over. One scaling rule grows the backbone, BiFPN, heads and picture size together, from D0 to D7.',
    runs: ['Picture, 320 × 320 × 3 (Lite0, the mobile version)', 'EfficientNet-Lite0 backbone', 'BiFPN over grids of 40², 20², 10², 5² and 3²', '19,206 boxes, each with 90 category slots, then non-max suppression'],
    size: 'Lite0: about 3.2 million weights; D0: about 3.9 million',
    from: [['efficientnet', 'Its backbone, and the rule for scaling up'], ['ssd', 'One pass that predicts boxes on maps of several sizes, by way of RetinaNet']],
    paper: arxiv('1911.09070'), here: [DETECTION_ARTICLE, ['Lab: Finding objects', link('lab', 'objects')]],
  },
  {
    id: 'owlvit', name: 'OWL-ViT', year: 2022, who: 'Matthias Minderer et al., Google Research', lane: 'Detect', col: 8, row: 2, attention: true,
    idea: 'Starts from a ViT and a text transformer trained together to match pictures with their captions, then gives every output patch a box. Your words go through the text side, so the labels are whatever you type instead of a fixed list.',
    runs: ['Picture, stretched to 768 × 768 × 3, plus your words', '576 patches of 32 × 32 through 12 transformer layers (ViT-B/32); each phrase through a text transformer', 'Each patch gets a box and a vector, compared with each phrase\'s vector', '576 boxes, each with one score per phrase'],
    from: [['vit', 'Its image side: the picture cut into patches and read by a transformer'], ['detr', 'Its training: each real object is matched to exactly one predicted box, as in DETR, but without DETR\'s decoder']],
    paper: arxiv('2205.06230'), here: [['Lab: Finding what you type', link('lab', 'words')]],
  },
  {
    id: 'detr', name: 'DETR', year: 2020, who: 'Nicolas Carion et al., Facebook AI', lane: 'Detect', col: 7, row: 2, attention: true,
    idea: 'DEtection TRansformer: a transformer reads the CNN\'s feature maps and outputs a fixed set of 100 box slots, trained so each object gets exactly one. No grid of guesses and no non-max suppression.',
    runs: ['Picture', 'ResNet-50 backbone', 'Transformer encoder and decoder', '100 slots, each a box with a label or "no object"'],
    size: 'About 41 million weights',
    from: [['resnet', 'Its backbone']],
    paper: arxiv('2005.12872'),
  },

  // Segment: a category for every pixel
  {
    id: 'fcn', name: 'FCN', year: 2014, who: 'Jonathan Long, Evan Shelhamer and Trevor Darrell, UC Berkeley', lane: 'Segment', col: 3, row: 4,
    idea: 'Fully convolutional network: replaced a classifier\'s final layers with convolutions, so instead of one label it outputs a label for every pixel. The start of segmentation with CNNs.',
    runs: ['Picture, any size', 'VGG-16 layers, without the fully connected ones', 'Scores grown back to the picture size', 'A category for every pixel'],
    from: [['vgg', 'Its backbone, turned into a pixel labeller']],
    paper: arxiv('1411.4038'), here: [SEGMENTATION_ARTICLE],
  },
  {
    id: 'unet', name: 'U-Net', year: 2015, who: 'Olaf Ronneberger, Philipp Fischer and Thomas Brox, University of Freiburg', lane: 'Segment', col: 4, row: 4,
    idea: 'A shrinking half finds what is there and a growing half finds exactly where, with skip connections carrying sharp detail across. Drawn out, the two halves make a U. Made for medical images, where training examples are few.',
    runs: ['Picture (572 × 572 in the paper)', 'Four steps down: convolution and pooling', 'Four steps up, each joined with the matching step down', 'A category for every pixel'],
    from: [['fcn', 'Labelling every pixel with convolutions']],
    paper: arxiv('1505.04597'), here: [SEGMENTATION_ARTICLE],
  },
  {
    id: 'maskrcnn', name: 'Mask R-CNN', year: 2017, who: 'Kaiming He et al., Facebook AI Research', lane: 'Segment', col: 5, row: 4,
    idea: 'Faster R-CNN plus one more small head that draws a mask inside each box. Two people become two separate masks, which is called instance segmentation.',
    runs: ['Picture', 'ResNet backbone with a feature pyramid', 'Region proposals, as in Faster R-CNN', 'For each region: a category, a box and a 28 × 28 mask'],
    from: [['fasterrcnn', 'The whole detector, with a mask head added'], ['resnet', 'Its backbone']],
    paper: arxiv('1703.06870'), here: [SEGMENTATION_ARTICLE],
  },
  {
    id: 'sam', name: 'Segment Anything', short: 'SAM', year: 2023, who: 'Alexander Kirillov et al., Meta AI', lane: 'Segment', col: 8, row: 4, attention: true,
    idea: 'Cuts out whatever you point at, even kinds of objects it never saw in training: a click or a box is the prompt. Trained on over a billion masks.',
    runs: ['Picture, 1,024 × 1,024 × 3', 'ViT image encoder, run once per picture', 'Your click or box, turned into a prompt', 'A light decoder draws the mask for that prompt'],
    size: 'Largest version: over 600 million weights',
    from: [['vit', 'Its image encoder']],
    paper: arxiv('2304.02643'), here: [SEGMENTATION_ARTICLE],
  },

  // Find points: where the joints are
  {
    id: 'openpose', name: 'OpenPose', year: 2016, who: 'Zhe Cao et al., Carnegie Mellon University', lane: 'Find points', col: 4, row: 5,
    idea: 'Finds the body points of everyone in the picture at once, then links them into skeletons using part affinity fields: maps of which way each limb points. Fast enough for groups of people in real time.',
    runs: ['Picture', 'First 10 layers of VGG-19', 'Heatmaps for body points, plus maps of limb directions', 'Points joined into one skeleton per person'],
    from: [['vgg', 'Its first layers']],
    paper: arxiv('1611.08050'),
  },
  {
    id: 'mediapipe', name: 'MediaPipe Hands', year: 2020, who: 'Fan Zhang et al., Google', lane: 'Find points', col: 7, row: 5,
    idea: 'Two small models: a palm detector finds the hand, then a landmark model places 21 points in the crop, and the crop is reused while the hand stays in view. Light enough for a phone, and for this site\'s Lab.',
    runs: ['Camera frame', 'Palm detector, a single-shot detector', 'Crop around the hand, 224 × 224', '21 points, each x, y and z'],
    size: 'Both models together: a 7.8 MB file',
    from: [['ssd', 'Its palm detector is a single-shot detector'], ['mobilenet', 'Light, phone-friendly layers']],
    paper: arxiv('2006.10214'),
    here: [['Hand tracking', link('models', 'hand-tracking')], ['Lab: Tracking a hand', link('lab', 'hands')], ['Lab: Reading sign language letters', link('lab', 'signs')]],
  },
];

export const byId = Object.fromEntries(MODELS.map(m => [m.id, m])) as Record<string, ModelInfo>;
