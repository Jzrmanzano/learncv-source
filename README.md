# LearnCV

An in-browser workshop for learning how computers see, laid out as a short course. It starts in the **Lab** with image basics: change a number and watch a picture (or your camera) change. The **Models** readings then explain how networks learn their own features and how the main model families relate, with interactive figures. Two of those families, object detection and hand tracking, each get a reading followed by labs that run a real model on your camera, including one that reads sign language letters and one that looks for whatever words you type. The order of the whole course lives in `src/curriculum.ts`.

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

**Sign language letters.** The [ASLNow! fingerspelling dataset](https://huggingface.co/datasets/sid220/asl-now-fingerspelling) by Sidney Trzepacz, under the MIT License (its card says so; the license text is the one in [ASLNow!'s source code](https://github.com/sid220/asl-now) and ships as `third_party/aslnow/LICENSE`). Its 2,122 hands, recorded with MediaPipe's Hand Landmarker, are the examples the sign language letters lesson compares your hand with. They are **changed**: `scripts/asl-letters.mjs` turns each hand into the shape the lesson compares (wrist at 0, 0, scaled to one size, without depth) and stores it as one byte per number in `public/models/asl-letters/`. [`public/models/NOTICE.txt`](public/models/NOTICE.txt) gives the pinned revision and checksums.

**Object detection model.** [EfficientDet-Lite0](https://developers.google.com/edge/mediapipe/solutions/vision/object_detector), as packaged for MediaPipe's Object Detector by Google, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0); [EfficientDet's source code](https://github.com/google/automl/tree/master/efficientdet) is also Apache 2.0. The model file in `public/models/` is included unchanged; see [`public/models/NOTICE.txt`](public/models/NOTICE.txt) for its source and checksum. Its 80 labels come from the [COCO](https://cocodataset.org) dataset (Tsung-Yi Lin et al., *Microsoft COCO: Common Objects in Context*, ECCV 2014, [arXiv:1405.0312](https://arxiv.org/abs/1405.0312)); `src/components/lab/coco.ts` is generated from the label map inside the model file. Paper: Mingxing Tan, Ruoming Pang and Quoc V. Le, *EfficientDet: Scalable and Efficient Object Detection*, CVPR 2020 ([arXiv:1911.09070](https://arxiv.org/abs/1911.09070)).

**Word-searching model.** [OWL-ViT (ViT-B/32)](https://huggingface.co/google/owlvit-base-patch32) by Google Research, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0); [its source code](https://github.com/google-research/scenic/tree/main/scenic/projects/owl_vit) is also Apache 2.0. The files in `public/models/owlvit-base-patch32/` come from [Xenova's ONNX conversion](https://huggingface.co/Xenova/owlvit-base-patch32/tree/b75f4e52949639c3bb0b96546ea4149482f6e7ef) at a pinned revision. The configuration and tokenizer files are unchanged. The model file is **changed**: one step that used 64-bit floats, which ONNX Runtime Web cannot run, now uses 32-bit floats, with identical results. It is also split into five parts, because Cloudflare serves files of up to 25 MiB. `scripts/owlvit-model.mjs` makes both changes from the original, and [`public/models/NOTICE.txt`](public/models/NOTICE.txt) lists the checksums. Paper: Matthias Minderer, Alexey Gritsenko, Austin Stone, Maxim Neumann et al., *Simple Open-Vocabulary Object Detection with Vision Transformers*, ECCV 2022 ([arXiv:2205.06230](https://arxiv.org/abs/2205.06230)).

| Project | Owner | License | Used for |
| --- | --- | --- | --- |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) | Google | Apache 2.0 | Running the hand and object models in the page |
| [Transformers.js](https://github.com/huggingface/transformers.js) | Hugging Face | Apache 2.0 | Reading typed words and running OWL-ViT in the page |
| [ONNX Runtime Web](https://onnxruntime.ai) | Microsoft | MIT | The engine under Transformers.js |
| [Vue](https://vuejs.org) | Evan You and Vue contributors | MIT | Pages and interactivity |
| [Vite](https://vite.dev) | VoidZero Inc. and Vite contributors | MIT | Bundling |
| [Tailwind CSS](https://tailwindcss.com) | Tailwind Labs | MIT | Styling |
| [Mona Sans](https://github.com/github/mona-sans) | The Mona Sans Project Authors (GitHub) | OFL 1.1 | Headings and text |
| [Geist Mono](https://github.com/vercel/geist-font) | The Geist Project Authors (Vercel) | OFL 1.1 | Numbers and readouts |
| [Fontsource](https://fontsource.org) | Fontsource contributors | MIT | Packaging the fonts |

The build copies the license and notice files of MediaPipe, Transformers.js (with its tokenizer and Jinja libraries), ONNX Runtime and ASLNow! into `dist/licenses/`, as their licenses ask. The `onnxruntime-web` package ships without its own, so those come from `third_party/onnxruntime/`, and the ASLNow! license is in `third_party/aslnow/`.

ONNX Runtime's engine (25.6 MiB) is also over Cloudflare's limit, so the build ships it in two parts that the page joins (see `vite.config.ts`). The build fails if any file in `dist/` is over 25 MiB. The Cloudflare build sets the build variable `ONNXRUNTIME_NODE_INSTALL=skip` (in the dashboard, under Settings → Build), which stops `onnxruntime-node`, a dependency of Transformers.js that the site never uses, from downloading GPU libraries.

MediaPipe 1.x tries to send usage statistics (timings and browser details, no images) to Google, and offers no setting to turn this off. LearnCV blocks those requests with its content security policy (see `vite.config.ts`).
