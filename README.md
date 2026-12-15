# LearnCV

An in-browser workshop for learning how computers see. The **Lab** lets you change numbers and watch a picture (or your camera) change, from single pixels up to real hand-tracking and object-detection models. The **Models** section explains image recognition, object detection, hand tracking and how the main model families relate, with interactive figures.

Everything runs in the browser. Camera video never leaves the device, and the site's content security policy only lets the page talk to the server it came from.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and build into dist/
```

## Credits

LearnCV is built on other people's open work. The site's own Credits page (`#/credits`) lists the same.

**Hand tracking model.** [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) by Google, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). The model file in `public/models/` is included unchanged; see [`public/models/NOTICE.txt`](public/models/NOTICE.txt) for its source and checksum. Paper: Fan Zhang, Valentin Bazarevsky, Andrey Vakunov, Andrei Tkachenka, George Sung, Chuo-Ling Chang and Matthias Grundmann, *MediaPipe Hands: On-device Real-time Hand Tracking*, CVPR Workshop on Computer Vision for AR/VR, 2020 ([arXiv:2006.10214](https://arxiv.org/abs/2006.10214)).

**Object detection model.** [EfficientDet-Lite0](https://developers.google.com/edge/mediapipe/solutions/vision/object_detector), as packaged for MediaPipe's Object Detector by Google, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0); [EfficientDet's source code](https://github.com/google/automl/tree/master/efficientdet) is also Apache 2.0. The model file in `public/models/` is included unchanged; see [`public/models/NOTICE.txt`](public/models/NOTICE.txt) for its source and checksum. Its 80 labels come from the [COCO](https://cocodataset.org) dataset (Tsung-Yi Lin et al., *Microsoft COCO: Common Objects in Context*, ECCV 2014, [arXiv:1405.0312](https://arxiv.org/abs/1405.0312)); `src/components/lab/coco.ts` is generated from the label map inside the model file. Paper: Mingxing Tan, Ruoming Pang and Quoc V. Le, *EfficientDet: Scalable and Efficient Object Detection*, CVPR 2020 ([arXiv:1911.09070](https://arxiv.org/abs/1911.09070)).

| Project | Owner | License | Used for |
| --- | --- | --- | --- |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) | Google | Apache 2.0 | Running the hand and object models in the page |
| [Vue](https://vuejs.org) | Evan You and Vue contributors | MIT | Pages and interactivity |
| [Vite](https://vite.dev) | VoidZero Inc. and Vite contributors | MIT | Bundling |
| [Tailwind CSS](https://tailwindcss.com) | Tailwind Labs | MIT | Styling |
| [Mona Sans](https://github.com/github/mona-sans) | The Mona Sans Project Authors (GitHub) | OFL 1.1 | Headings and text |
| [Geist Mono](https://github.com/vercel/geist-font) | The Geist Project Authors (Vercel) | OFL 1.1 | Numbers and readouts |
| [Fontsource](https://fontsource.org) | Fontsource contributors | MIT | Packaging the fonts |

The build copies MediaPipe's `LICENSE` and `NOTICE` files into `dist/licenses/`, as the Apache License asks.

MediaPipe 1.x tries to send usage statistics (timings and browser details, no images) to Google, and offers no setting to turn this off. LearnCV blocks those requests with its content security policy (see `vite.config.ts`).
