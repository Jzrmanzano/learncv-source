<div align="center">

<img src="docs/logo.svg" width="56" height="56" alt="">

# LearnCV

**Learn how computers see, by changing the numbers yourself.**

A short computer vision course that runs in your browser. It starts with a picture as a grid of numbers and works up to real models that find objects and track your hand, live on your camera.

[**Open the course →**](https://learncv.jstarmanzano.workers.dev) &nbsp;·&nbsp; [Run it locally](#run-it-locally) &nbsp;·&nbsp; [How it fits together](#how-it-fits-together) &nbsp;·&nbsp; [Credits](#credits) &nbsp;·&nbsp; [License](#license)

<br>

<img src="docs/hero.png" width="880" alt="The LearnCV home page: the title Learn how computers see, beside a pixelated picture of a circle, a square, a triangle and the letters CV, with a Block size slider">

</div>

## The course

Twenty-six steps in eight units, taken in order. <kbd>Lab</kbd> steps run on your camera or a sample picture. <kbd>Read</kbd> steps are short readings with figures you can drag and step through. Every step ends with a link to the next one.

| | Step | | What happens |
| :-- | :-- | :-- | :-- |
| **Unit 1** | **Image basics** | | *A picture as a grid of numbers, and the hand-written formulas that change it* |
| 1.1 | [A picture is a grid of numbers](https://learncv.jstarmanzano.workers.dev/#/lab/pixels) | <kbd>Lab</kbd> | Every pixel is three numbers: red, green and blue |
| 1.2 | [From color to grayscale](https://learncv.jstarmanzano.workers.dev/#/lab/grayscale) | <kbd>Lab</kbd> | Three numbers become one brightness |
| 1.3 | [Threshold: making a decision](https://learncv.jstarmanzano.workers.dev/#/lab/threshold) | <kbd>Lab</kbd> | Brighter than a cut-off turns white, the rest black |
| 1.4 | [Picking by color](https://learncv.jstarmanzano.workers.dev/#/lab/color) | <kbd>Lab</kbd> | Keep the pixels whose hue, their angle on the color wheel, is near the one you pick |
| 1.5 | [Convolution: looking at neighbors](https://learncv.jstarmanzano.workers.dev/#/lab/convolution) | <kbd>Lab</kbd> | Slide a 3 × 3 grid of weights over every pixel |
| 1.6 | [Finding edges](https://learncv.jstarmanzano.workers.dev/#/lab/edges) | <kbd>Lab</kbd> | Two Sobel kernels find where brightness changes |
| 1.7 | [Median: wiping out specks](https://learncv.jstarmanzano.workers.dev/#/lab/median) | <kbd>Lab</kbd> | The middle of the sorted neighbors removes specks that an average only smears |
| 1.8 | [Erode and dilate: cleaning a mask](https://learncv.jstarmanzano.workers.dev/#/lab/erode) | <kbd>Lab</kbd> | The smallest or largest of the 3 × 3 neighbors, to remove specks and fill holes |
| 1.9 | [Spotting motion](https://learncv.jstarmanzano.workers.dev/#/lab/motion) | <kbd>Lab</kbd> | Each pixel's change since a few frames ago, then a threshold |
| **Unit 2** | **How networks see** | | *Networks that learn their own kernels, the model families built on them, a classifier that names the whole picture, and a backbone you can teach* |
| 2.1 | [From pixels to features](https://learncv.jstarmanzano.workers.dev/#/models/pixels-to-features) | <kbd>Read</kbd> | Kernels a network learns instead of being given |
| 2.2 | [Model families](https://learncv.jstarmanzano.workers.dev/#/models/model-families) | <kbd>Read</kbd> | How CNN, ResNet, YOLO, U-Net and the rest are related |
| 2.3 | [Naming the whole picture](https://learncv.jstarmanzano.workers.dev/#/lab/classify) | <kbd>Lab</kbd> | EfficientNet-Lite0 or YOLO26n-cls scores 1,000 categories; cover parts of the picture to map where it looks |
| 2.4 | [Teach it your own things](https://learncv.jstarmanzano.workers.dev/#/lab/teach) | <kbd>Lab</kbd> | A backbone with no head: your examples and a vote, by features or by pixels |
| **Unit 3** | **Object detection**, inside Model families | | *What is in the picture, and where* |
| 3.1 | [Object detection](https://learncv.jstarmanzano.workers.dev/#/models/object-detection) | <kbd>Read</kbd> | Every cell guesses, weak guesses drop, duplicates go |
| 3.2 | [Finding objects](https://learncv.jstarmanzano.workers.dev/#/lab/objects) | <kbd>Lab</kbd> | EfficientDet-Lite0 or YOLO26n boxes 80 kinds of thing |
| 3.3 | [Finding what you type](https://learncv.jstarmanzano.workers.dev/#/lab/words) | <kbd>Lab</kbd> | OWL-ViT looks for whatever words you type |
| **Unit 4** | **Segmentation**, inside Model families | | *A category for every pixel, instead of a box around each thing* |
| 4.1 | [Segmentation](https://learncv.jstarmanzano.workers.dev/#/models/segmentation) | <kbd>Read</kbd> | Scores for every pixel, and why a segmenter shrinks the picture then grows it back |
| 4.2 | [Cutting out a person](https://learncv.jstarmanzano.workers.dev/#/lab/people) | <kbd>Lab</kbd> | Google's person segmenter scores every pixel, or YOLO26n-seg gives each person a mask; you pick the cut-off |
| 4.3 | [Cutting out what you tap](https://learncv.jstarmanzano.workers.dev/#/lab/cutouts) | <kbd>Lab</kbd> | MagicTouch cuts out whatever you mark, with no list of categories |
| **Unit 5** | **Hand tracking**, inside Model families | | *A detector and a points model, working as a pair* |
| 5.1 | [Hand tracking](https://learncv.jstarmanzano.workers.dev/#/models/hand-tracking) | <kbd>Read</kbd> | Why a hand takes two models, and how 21 points become a gesture |
| 5.2 | [Tracking a hand](https://learncv.jstarmanzano.workers.dev/#/lab/hands) | <kbd>Lab</kbd> | MediaPipe places 21 points on your hand |
| 5.3 | [Reading sign language letters](https://learncv.jstarmanzano.workers.dev/#/lab/signs) | <kbd>Lab</kbd> | Your hand, matched against 2,122 example hands |
| **Unit 6** | **Body pose**, inside Model families | | *The Find points head on a whole body* |
| 6.1 | [Tracking a body](https://learncv.jstarmanzano.workers.dev/#/lab/pose) | <kbd>Lab</kbd> | 33 points, the angle at a joint worked out in 3D, and a rep counter with two thresholds; or YOLO26n-pose's 17, in 2D |
| **Unit 7** | **Depth** | | *A distance for every pixel, from one ordinary camera* |
| 7.1 | [Depth](https://learncv.jstarmanzano.workers.dev/#/models/depth) | <kbd>Read</kbd> | Two cameras measure distance and one has to guess: the clues in a single picture, and why the scale is the weak part |
| 7.2 | [Guessing distance from one camera](https://learncv.jstarmanzano.workers.dev/#/lab/depth) | <kbd>Lab</kbd> | YOLO26n-depth gives every pixel a distance in meters; tap one, and see why it is only an estimate |
| **Unit 8** | **Choosing a model** | | *The same four jobs done by two kinds of model* |
| 8.1 | [MediaPipe or YOLO26](https://learncv.jstarmanzano.workers.dev/#/models/mediapipe-or-yolo26) | <kbd>Read</kbd> | How each pair was trained, what it outputs and how it runs here, with a source for every training fact |

### Inside a step

<img src="docs/lab.png" width="880" alt="The Convolution lab with the Outline kernel: the input picture, the outlined output, and the arithmetic for one pixel on the square's edge">

**Lab: Convolution.** Pick the Outline kernel and point at a pixel on the square's edge. The readout shows the red values of its nine neighbors, the kernel, and the weighted sum: 633, clipped to 255.

<img src="docs/reading.png" width="880" alt="The first figure of the Object detection reading: a drawn room with a person, a cup, a bottle, a picture and a chair, each with overlapping boxes proposed by a grid of cells">

**Read: Object detection.** Each cell of a grid proposes boxes, each with a label and a score. The next two steps drop the weak boxes and remove the duplicates, the same steps a real detector takes.

## Private by design

- **Nothing is uploaded.** Every model runs in the page, so camera video and photos never leave the device.
- **Nothing comes from anyone else.** Models, engines and fonts are served by the site itself, not by a CDN, Google or Hugging Face.
- **The page can only talk to its own server.** Its content security policy (see `vite.config.ts`) enforces that. It also blocks the usage statistics MediaPipe 1.x tries to send to Google (timings and browser details, no images), which MediaPipe offers no setting to turn off.
- **Your signs stay yours.** Signs you teach the sign language lesson are kept in your browser's storage. Things you teach the embedding lesson are kept only until you leave the page.

## Run it locally

You need Node.js 20.19 or newer (Vite 8 asks for `^20.19.0 || >=22.12.0`).

```sh
npm install
npm run dev       # starts at the address it prints, usually http://localhost:5173
npm test          # checks the pixel math, depth colors and YOLO26 decoding in Node
npm run build     # type-checks, runs the tests, then builds the site into dist/
npm run preview   # serves dist/, to check the build
```

A failing test stops `npm run build` before it builds anything, so a change that breaks the arithmetic never reaches the live site: Cloudflare keeps serving the last version that passed.

Browsers only allow the camera on secure pages, and `localhost` counts as one.

## How it fits together

The order of the course lives in one file, `src/curriculum.ts`. Everything that shows the order reads from it.

```mermaid
flowchart LR
  lessons["lessons.ts<br/>Lab lessons"] --> curriculum
  models["models.ts<br/>readings"] --> curriculum
  curriculum["curriculum.ts<br/>units, order, numbers"] --> home["Home<br/>syllabus"]
  curriculum --> lab["Lab<br/>tabs"]
  curriculum --> read["Models<br/>tabs"]
  curriculum --> nav["Previous and<br/>Next links"]
  classDef core fill:#d9f0ec,stroke:#0e7c70,color:#0f1729
  class curriculum core
```

It also checks itself when the page loads. A lesson or reading left out of the course, a step listed twice, or a unit placed inside a reading that comes after it stops the page with an error that names the problem.

```text
src/
├─ curriculum.ts     the course: units, order, step numbers, Previous and Next
├─ lessons.ts        Lab lessons: text, sliders, and the formula for each pixel
├─ models.ts         the readings; each one is a Vue file in pages/articles/
├─ image.ts          pixel math shared by the formula lessons
├─ vision.ts         loads the MediaPipe embedding, hand, object and segmentation models
├─ yolo.ts           loads the YOLO26 models into ONNX Runtime Web, and reads their answers
├─ finder.ts         loads OWL-ViT through Transformers.js
├─ parts.ts          joins a model stored in parts back into one file
├─ signs.ts          the ASL example hands, and the signs you teach
├─ router.ts         hash routes such as #/lab/edges
├─ pages/            Home, Lab, Models and Credits
└─ components/
   ├─ course/        tabs, syllabus and Previous/Next, shared by Lab and Models
   ├─ lab/           drawing and geometry for the Lab
   └─ models/        the interactive figures in the readings
public/models/       model files served with the site, with NOTICE.txt
scripts/             rebuild the changed, split and exported model files from their originals
third_party/         license files the build copies into dist/licenses/
```

### Add a step

1. **Write it.** A formula lesson is one entry in `LESSONS` in `src/lessons.ts`: a title, text, sliders and a `pixel()` function. One that compares frames, such as Spotting motion, also sets `frames`, and `pixel()` then gets the earlier frame too. A reading is a Vue file in `src/pages/articles/` plus an entry in `ARTICLES` in `src/models.ts`.
2. **Place it.** Add `'lab:<name>'` or `'read:<slug>'` to a unit's `steps` in `PLAN` in `src/curriculum.ts`.

The tabs, the syllabus, the step numbers and the Next links all follow.

## Deploying

Cloudflare Workers Builds deploys from GitHub, with the settings in `wrangler.jsonc`.

| Branch | Cloudflare runs | Result |
| :-- | :-- | :-- |
| `main` | `npm run build`, then `npx wrangler deploy` | The live site |
| any other, such as `dev` | `npm run build`, then `npx wrangler preview` | A preview address for that branch |

### Two repositories

The code lives in two GitHub repositories with the same history:

| Repository | What it is for |
| :-- | :-- |
| A private one | Cloudflare deploys from it: its `main` is the live site |
| [learncv-source](https://github.com/Jzrmanzano/learncv-source), public | The source the site's footer and Credits page link to, which the AGPL asks a site to offer its visitors |

The local `origin` remote has both as push addresses (`git remote set-url --add --push origin <address>`, once for each), so one `git push origin dev` updates `dev` in both. Each repository merges `dev` into `main` with its own pull request, so a release takes two merges: one in the private repository, which deploys it, and one in learncv-source, so the published source matches the live site. A local `git push origin main` fails, because the two `main` branches have different merge commits.

Two limits shape the build:

- **Cloudflare serves files of up to 25 MiB.** OWL-ViT's model is stored in five parts and MagicTouch's in two, and the build splits ONNX Runtime's engine (25.6 MiB) in two; the page joins them (see `vite.config.ts` and `src/parts.ts`). The build fails if any file in `dist/` is over 25 MiB.
- **`onnxruntime-node` downloads GPU libraries it does not need.** It is a dependency of Transformers.js that the site never uses. The Cloudflare build sets the build variable `ONNXRUNTIME_NODE_INSTALL=skip` (in the dashboard, under Settings → Build) to stop the download.

## Credits

LearnCV is built on other people's open work. The site's own [Credits page](https://learncv.jstarmanzano.workers.dev/#/credits) lists the same.

### Models and data

| | By | License | Used in | Files here |
| :-- | :-- | :-- | :-- | :-- |
| [EfficientNet-Lite0 image classifier](https://developers.google.com/edge/mediapipe/solutions/vision/image_classifier) | Google | Apache 2.0 | 2.3 | Unchanged |
| [MobileNetV3 Small image embedder](https://developers.google.com/edge/mediapipe/solutions/vision/image_embedder) | Google | Apache 2.0 | 2.4 | Unchanged |
| [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) | Google | Apache 2.0 | 5.2, 5.3 | Unchanged |
| [MediaPipe Pose Landmarker (lite)](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) | Google | Apache 2.0 | 6.1 | Unchanged |
| [EfficientDet-Lite0](https://developers.google.com/edge/mediapipe/solutions/vision/object_detector) | Google | Apache 2.0 | 3.2 | Unchanged |
| [OWL-ViT (ViT-B/32)](https://huggingface.co/google/owlvit-base-patch32) | Google Research | Apache 2.0 | 3.3 | **Changed**: one step in 32-bit floats, split in five parts |
| [MediaPipe Selfie Segmentation](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) | Google | Apache 2.0 | 4.2 | Unchanged |
| [MediaPipe MagicTouch v2](https://developers.google.com/edge/mediapipe/solutions/vision/interactive_segmenter) | Google | Apache 2.0 | 4.3 | Unchanged, split in two parts |
| [YOLO26n, YOLO26n-cls, -seg, -pose and -depth](https://docs.ultralytics.com/models/yolo26/) | Ultralytics | AGPL-3.0 | 2.3, 3.2, 4.2, 6.1, 7.2 | **Changed**: exported from PyTorch to ONNX |
| [ASLNow! fingerspelling](https://huggingface.co/datasets/sid220/asl-now-fingerspelling) | Sidney Trzepacz | MIT | 5.3 | **Changed**: reduced to the hand shapes the lesson compares |

[`public/models/NOTICE.txt`](public/models/NOTICE.txt) gives the source, pinned revision and checksum of every file.

<details>
<summary><b>Sources, changes and papers</b></summary>

<br>

**Hand tracking model.** [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) by Google, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). The model file in `public/models/` is included unchanged; see [`public/models/NOTICE.txt`](public/models/NOTICE.txt) for its source and checksum. Paper: Fan Zhang, Valentin Bazarevsky, Andrey Vakunov, Andrei Tkachenka, George Sung, Chuo-Ling Chang and Matthias Grundmann, *MediaPipe Hands: On-device Real-time Hand Tracking*, CVPR Workshop on Computer Vision for AR/VR, 2020 ([arXiv:2006.10214](https://arxiv.org/abs/2006.10214)).

**Body pose model.** [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker), the lite version of BlazePose GHUM 3D, by Google, which [publishes it under the Apache License 2.0](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite). The model file in `public/models/` is included unchanged; see [`public/models/NOTICE.txt`](public/models/NOTICE.txt) for its source and checksum, and the [model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf) for its intended uses, limits and fairness results. Paper: Valentin Bazarevsky, Ivan Grishchenko, Karthik Raveendran, Tyler Zhu, Fan Zhang and Matthias Grundmann, *BlazePose: On-device Real-time Body Pose tracking*, CVPR Workshop on Computer Vision for AR/VR, 2020 ([arXiv:2006.10204](https://arxiv.org/abs/2006.10204)).

**Sign language letters.** The [ASLNow! fingerspelling dataset](https://huggingface.co/datasets/sid220/asl-now-fingerspelling) by Sidney Trzepacz, under the MIT License (its card says so; the license text is the one in [ASLNow!'s source code](https://github.com/sid220/asl-now) and ships as `third_party/aslnow/LICENSE`). Its 2,122 hands, recorded with MediaPipe's Hand Landmarker, are the examples the sign language letters lesson compares your hand with. They are **changed**: `scripts/asl-letters.mjs` turns each hand into the shape the lesson compares (wrist at 0, 0, scaled to one size, without depth) and stores it as one byte per number in `public/models/asl-letters/`. [`public/models/NOTICE.txt`](public/models/NOTICE.txt) gives the pinned revision and checksums.

**Object detection model.** [EfficientDet-Lite0](https://developers.google.com/edge/mediapipe/solutions/vision/object_detector), as packaged for MediaPipe's Object Detector by Google, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0); [EfficientDet's source code](https://github.com/google/automl/tree/master/efficientdet) is also Apache 2.0. The model file in `public/models/` is included unchanged; see [`public/models/NOTICE.txt`](public/models/NOTICE.txt) for its source and checksum. Its 80 labels come from the [COCO](https://cocodataset.org) dataset (Tsung-Yi Lin et al., *Microsoft COCO: Common Objects in Context*, ECCV 2014, [arXiv:1405.0312](https://arxiv.org/abs/1405.0312)); `src/components/lab/coco.ts` is generated from the label map inside the model file. Paper: Mingxing Tan, Ruoming Pang and Quoc V. Le, *EfficientDet: Scalable and Efficient Object Detection*, CVPR 2020 ([arXiv:1911.09070](https://arxiv.org/abs/1911.09070)).

**Word-searching model.** [OWL-ViT (ViT-B/32)](https://huggingface.co/google/owlvit-base-patch32) by Google Research, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0); [its source code](https://github.com/google-research/scenic/tree/main/scenic/projects/owl_vit) is also Apache 2.0. The files in `public/models/owlvit-base-patch32/` come from [Xenova's ONNX conversion](https://huggingface.co/Xenova/owlvit-base-patch32/tree/b75f4e52949639c3bb0b96546ea4149482f6e7ef) at a pinned revision. The configuration and tokenizer files are unchanged. The model file is **changed**: one step that used 64-bit floats, which ONNX Runtime Web cannot run, now uses 32-bit floats, with identical results. It is also split into five parts, because Cloudflare serves files of up to 25 MiB. `scripts/owlvit-model.mjs` makes both changes from the original, and [`public/models/NOTICE.txt`](public/models/NOTICE.txt) lists the checksums. Paper: Matthias Minderer, Alexey Gritsenko, Austin Stone, Maxim Neumann et al., *Simple Open-Vocabulary Object Detection with Vision Transformers*, ECCV 2022 ([arXiv:2205.06230](https://arxiv.org/abs/2205.06230)).

**Image classification model.** [EfficientNet-Lite0](https://developers.google.com/edge/mediapipe/solutions/vision/image_classifier), as packaged for MediaPipe's Image Classifier by Google, which [publishes it under the Apache License 2.0](https://huggingface.co/litert-community/MediaPipe-ImageClassifier-EfficientNet-Lite0); [EfficientNet-Lite's source code](https://github.com/tensorflow/tpu/tree/master/models/official/efficientnet/lite) is also Apache 2.0. The model file in `public/models/` is the 32-bit one, included unchanged; see [`public/models/NOTICE.txt`](public/models/NOTICE.txt) for its source and checksum. `src/components/lab/imagenet.ts` is generated from the 1,000 labels packed inside it. It was trained on [ImageNet](https://www.image-net.org). Paper: Mingxing Tan and Quoc V. Le, *EfficientNet: Rethinking Model Scaling for Convolutional Neural Networks*, ICML 2019 ([arXiv:1905.11946](https://arxiv.org/abs/1905.11946)).

**Image embedding model.** [MobileNetV3 Small](https://developers.google.com/edge/mediapipe/solutions/vision/image_embedder), as packaged for MediaPipe's Image Embedder by Google, which [publishes it under the Apache License 2.0](https://huggingface.co/litert-community/MediaPipe-ImageEmbedder-MobileNet-V3-Small). The model file in `public/models/` is included unchanged; see [`public/models/NOTICE.txt`](public/models/NOTICE.txt) for its source and checksum. It was trained on [ImageNet](https://www.image-net.org) (Jia Deng et al., *ImageNet: A Large-Scale Hierarchical Image Database*, CVPR 2009). Paper: Andrew Howard, Mark Sandler, Grace Chu et al., *Searching for MobileNetV3*, ICCV 2019 ([arXiv:1905.02244](https://arxiv.org/abs/1905.02244)).

**Person segmentation model.** [MediaPipe Selfie Segmentation](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter), the square 256 × 256 model, by Google, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). The model file in `public/models/` is included unchanged; see [`public/models/NOTICE.txt`](public/models/NOTICE.txt) for its source and checksum. There is no paper; its [model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf) (Tingbo Hou, Siargey Pisarchyk and Karthik Raveendran, May 2021) describes how it was built and its fairness results, which the Segmentation reading quotes.

**YOLO26 models.** [YOLO26n, YOLO26n-cls, YOLO26n-seg, YOLO26n-pose](https://docs.ultralytics.com/models/yolo26/) and [YOLO26n-depth](https://docs.ultralytics.com/tasks/depth/) by Ultralytics, under the [GNU Affero General Public License v3.0](https://github.com/ultralytics/ultralytics/blob/main/LICENSE) (AGPL-3.0). The files in `public/models/yolo26/` are **changed**: `scripts/yolo26-export.py` exports Ultralytics' released PyTorch weights ([assets v8.4.0](https://github.com/ultralytics/assets/releases/tag/v8.4.0)) to ONNX with the Ultralytics Python package, also AGPL-3.0, keeping the end-to-end head that needs no non-max suppression. The depth model is exported at 512 × 512 instead of the 768 it was trained at: the script's header gives the measurements behind that. The script also converts it to a 16-bit copy, which graphics cards that do 16-bit math download instead. [`public/models/NOTICE.txt`](public/models/NOTICE.txt) gives the sources and checksums. The classifier's 1,000 labels are ImageNet's, in the same order as `src/components/lab/imagenet.ts`, and the other three use COCO's 80, in the same order as `src/components/lab/coco.ts`. Ultralytics trained them on [COCO](https://docs.ultralytics.com/datasets/detect/coco/), after [Objects365](https://docs.ultralytics.com/datasets/detect/objects365/) for the detector, and on [ImageNet](https://docs.ultralytics.com/datasets/classify/imagenet/) for the classifier. The depth model was trained on a mix of about 2.19 million indoor and outdoor images, which Ultralytics does not list. Paper: Glenn Jocher, Jing Qiu, Mengyu Liu, Shuai Lyu, Fatih Cagatay Akyon and Muhammet Esat Kalfaoglu, *Ultralytics YOLO26: Unified Real-Time End-to-End Vision Models*, 2026 ([arXiv:2606.03748](https://arxiv.org/abs/2606.03748)).

**Interactive segmentation model.** [MediaPipe MagicTouch, version 2](https://developers.google.com/edge/mediapipe/solutions/vision/interactive_segmenter), by Google, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). The file is unchanged, but at 30.5 MB it is over Cloudflare's 25 MiB limit, so `scripts/magic-touch.mjs` checks its checksum and cuts it into two parts in `public/models/magic-touch/`, which the page joins. [`public/models/NOTICE.txt`](public/models/NOTICE.txt) gives the source and checksums. There is no paper; the [model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MagicTouch.pdf) (Valentin Bazarevsky and Ben Hahn, March 2023) describes version 1.

</details>

### Libraries and fonts

| Project | Owner | License | Used for |
| :-- | :-- | :-- | :-- |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) | Google | Apache 2.0 | Running the classifying, embedding, hand, pose, object and segmentation models in the page |
| [Transformers.js](https://github.com/huggingface/transformers.js) | Hugging Face | Apache 2.0 | Reading typed words and running OWL-ViT in the page |
| [ONNX Runtime Web](https://onnxruntime.ai) | Microsoft | MIT | The engine under Transformers.js, and the one that runs YOLO26 |
| [Vue](https://vuejs.org) | Evan You and Vue contributors | MIT | Pages and interactivity |
| [Vite](https://vite.dev) | VoidZero Inc. and Vite contributors | MIT | Bundling |
| [Tailwind CSS](https://tailwindcss.com) | Tailwind Labs | MIT | Styling |
| [Mona Sans](https://github.com/github/mona-sans) | The Mona Sans Project Authors (GitHub) | OFL 1.1 | Headings and text |
| [Geist Mono](https://github.com/vercel/geist-font) | The Geist Project Authors (Vercel) | OFL 1.1 | Numbers and readouts |
| [Fontsource](https://fontsource.org) | Fontsource contributors | MIT | Packaging the fonts |

The build copies the license and notice files of MediaPipe, Transformers.js (with its tokenizer and Jinja libraries), ONNX Runtime and ASLNow! into `dist/licenses/`, as their licenses ask. The `onnxruntime-web` package ships without its own, so those come from `third_party/onnxruntime/`, and the ASLNow! license is in `third_party/aslnow/`.

## License

LearnCV is released under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0), because it ships Ultralytics' YOLO26 models, which are under that license. If you run a changed copy of the site for other people, the AGPL asks you to offer them its source code too.

The models, data, libraries and fonts listed under [Credits](#credits) keep their own licenses: Apache 2.0, MIT and OFL 1.1, all of which allow them to be shipped together with AGPL-3.0 code.
