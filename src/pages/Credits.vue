<script setup lang="ts">
import { stepFor } from '../curriculum';
import { link } from '../router';

interface Credit {
  name: string;
  href: string;
  owner: string;
  license: string;
  licenseHref: string;
  use: string;
}

const APACHE = 'https://www.apache.org/licenses/LICENSE-2.0';
const OFL = 'https://openfontlicense.org';

const groups: { title: string; items: Credit[] }[] = [
  {
    title: 'Software',
    items: [
      {
        name: 'MediaPipe Tasks Vision', href: 'https://github.com/google-ai-edge/mediapipe', owner: 'Google',
        license: 'Apache 2.0', licenseHref: APACHE, use: 'Runs the classifying, embedding, hand, pose, object and segmentation models inside the page.',
      },
      {
        name: 'Transformers.js', href: 'https://github.com/huggingface/transformers.js', owner: 'Hugging Face',
        license: 'Apache 2.0', licenseHref: APACHE, use: 'Reads the words you type and runs OWL-ViT inside the page.',
      },
      {
        name: 'ONNX Runtime Web', href: 'https://onnxruntime.ai', owner: 'Microsoft',
        license: 'MIT', licenseHref: 'https://github.com/microsoft/onnxruntime/blob/main/LICENSE', use: 'The engine under Transformers.js, and the one that runs YOLO26, on the graphics card or the processor.',
      },
      {
        name: 'Ultralytics', href: 'https://github.com/ultralytics/ultralytics', owner: 'Ultralytics',
        license: 'AGPL-3.0', licenseHref: 'https://github.com/ultralytics/ultralytics/blob/main/LICENSE',
        use: 'Exported the YOLO26 models to ONNX, with scripts/yolo26-export.py. It runs only when the models are rebuilt, never in the page.',
      },
      {
        name: 'Vue', href: 'https://vuejs.org', owner: 'Evan You and Vue contributors',
        license: 'MIT', licenseHref: 'https://github.com/vuejs/core/blob/main/LICENSE', use: 'Builds the pages and keeps them in step with the sliders.',
      },
      {
        name: 'Vite', href: 'https://vite.dev', owner: 'VoidZero Inc. and Vite contributors',
        license: 'MIT', licenseHref: 'https://github.com/vitejs/vite/blob/main/LICENSE', use: 'Bundles the site for the browser.',
      },
      {
        name: 'Tailwind CSS', href: 'https://tailwindcss.com', owner: 'Tailwind Labs',
        license: 'MIT', licenseHref: 'https://github.com/tailwindlabs/tailwindcss/blob/main/LICENSE', use: 'Styles every page.',
      },
    ],
  },
  {
    title: 'Fonts',
    items: [
      {
        name: 'Mona Sans', href: 'https://github.com/github/mona-sans', owner: 'The Mona Sans Project Authors (GitHub)',
        license: 'OFL 1.1', licenseHref: OFL, use: 'Headings and text.',
      },
      {
        name: 'Geist Mono', href: 'https://github.com/vercel/geist-font', owner: 'The Geist Project Authors (Vercel)',
        license: 'OFL 1.1', licenseHref: OFL, use: 'Numbers, readouts and tensor shapes.',
      },
      {
        name: 'Fontsource', href: 'https://fontsource.org', owner: 'Fontsource contributors',
        license: 'MIT', licenseHref: 'https://github.com/fontsource/fontsource/blob/main/LICENSE', use: 'Packages both fonts so the site can serve them itself.',
      },
    ],
  },
];

const UNCHANGED = 'The model file is included unchanged, as Google publishes it, so it loads from this site instead of Google\'s servers.';
const APACHE_LICENSE: [string, string] = ['Apache License 2.0', APACHE];

interface ModelCredit {
  name: string;
  by: string;
  license: [string, string];
  /** What it does, finished by links to its Lab lessons */
  does: string;
  /** The Lab lessons that use it, by slug */
  lessons: string[];
  /** How the copy this site serves relates to the original */
  copy: string;
  /** [link text, address, text after the link] */
  links: [string, string, string][];
  /** The paper behind it, or for work without one, the project or model card it came from */
  paper?: { authors: string; title: string; venue: string; arxiv: string };
  project?: { who: string; what: string; href: string; linkText: string };
  card?: { authors: string; title: string; date: string; href: string };
}

const CARD_BASE = 'https://storage.googleapis.com/mediapipe-assets/';

const models: ModelCredit[] = [
  {
    name: 'MediaPipe Hand Landmarker', by: 'Google', does: 'It finds the hands in a picture and places the 21 points in', lessons: ['hands', 'signs'], copy: UNCHANGED,
    license: APACHE_LICENSE,
    links: [
      ['Google\'s guide to the model', 'https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker', ''],
      ['Model card', 'https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Hand%20Tracking%20(Lite_Full)%20with%20Fairness%20Oct%202021.pdf', ', with its intended uses, limits and fairness results'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with its checksum'],
    ],
    paper: {
      authors: 'Fan Zhang, Valentin Bazarevsky, Andrey Vakunov, Andrei Tkachenka, George Sung, Chuo-Ling Chang and Matthias Grundmann.',
      title: 'MediaPipe Hands: On-device Real-time Hand Tracking.', venue: 'CVPR Workshop on Computer Vision for AR/VR, 2020.', arxiv: '2006.10214',
    },
  },
  {
    name: 'MediaPipe Pose Landmarker (lite)', by: 'Google', does: 'BlazePose GHUM 3D. It finds a person and places the 33 points, with a 3D guess for each, in', lessons: ['pose'], copy: UNCHANGED,
    license: APACHE_LICENSE,
    links: [
      ['Google\'s guide to the model', 'https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker', ''],
      ['Model card', 'https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf', ', with its intended uses, limits and fairness results'],
      ['Where Google publishes it', 'https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite', ', under the Apache License 2.0'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with its checksum'],
    ],
    paper: {
      authors: 'Valentin Bazarevsky, Ivan Grishchenko, Karthik Raveendran, Tyler Zhu, Fan Zhang and Matthias Grundmann.',
      title: 'BlazePose: On-device Real-time Body Pose tracking.', venue: 'CVPR Workshop on Computer Vision for AR/VR, 2020.', arxiv: '2006.10204',
    },
  },
  {
    name: 'ASLNow! fingerspelling dataset', by: 'Sidney Trzepacz',
    license: ['MIT License', 'https://github.com/sid220/asl-now/blob/ada5cd47541ed1fa2a6db42e7a2d5b6c9fc3f5c9/LICENSE'],
    does: '2,122 hands signing the letters of the ASL alphabet, recorded by several people with MediaPipe\'s Hand Landmarker. They are the examples your hand is compared with in',
    lessons: ['signs'],
    copy: 'This site serves them as the shapes the lesson compares: each hand moved to its wrist, scaled to one size and ' +
      'stored as one byte per number. Depth is left out, and the pictures are taken to be 16:9, the shape that fits the hands\' proportions best.',
    links: [
      ['The dataset', 'https://huggingface.co/datasets/sid220/asl-now-fingerspelling/tree/9b3c96ae0adb7744a2c9fc72692842e6b3e25e33', ', at the revision used here'],
      ['ASLNow! source code', 'https://github.com/sid220/asl-now', ', also MIT'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with its checksums and how it was made'],
    ],
    project: {
      who: 'Sidney Trzepacz.', what: 'ASLNow!, a web app for learning ASL fingerspelling, which recorded these hands. 2023.',
      href: 'https://github.com/sid220/asl-now', linkText: 'github.com/sid220/asl-now',
    },
  },
  {
    name: 'EfficientNet-Lite0 image classifier', by: 'Google', does: 'Packaged for MediaPipe\'s Image Classifier, it gives each of ImageNet\'s 1,000 categories a score in', lessons: ['classify'], copy: UNCHANGED,
    license: APACHE_LICENSE,
    links: [
      ['Google\'s guide to the model', 'https://developers.google.com/edge/mediapipe/solutions/vision/image_classifier', ''],
      ['Where Google publishes it', 'https://huggingface.co/litert-community/MediaPipe-ImageClassifier-EfficientNet-Lite0', ', under the Apache License 2.0'],
      ['EfficientNet-Lite source code', 'https://github.com/tensorflow/tpu/tree/master/models/official/efficientnet/lite', ', also Apache 2.0'],
      ['ImageNet', 'https://www.image-net.org', ', the photos it learned from (Deng et al., CVPR 2009)'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with its checksum'],
    ],
    paper: {
      authors: 'Mingxing Tan and Quoc V. Le.', title: 'EfficientNet: Rethinking Model Scaling for Convolutional Neural Networks.',
      venue: 'ICML 2019.', arxiv: '1905.11946',
    },
  },
  {
    name: 'MobileNetV3 Small image embedder', by: 'Google', does: 'Packaged for MediaPipe\'s Image Embedder, it turns each picture into the 1,024 numbers compared in', lessons: ['teach'], copy: UNCHANGED,
    license: APACHE_LICENSE,
    links: [
      ['Google\'s guide to the model', 'https://developers.google.com/edge/mediapipe/solutions/vision/image_embedder', ''],
      ['Where Google publishes it', 'https://huggingface.co/litert-community/MediaPipe-ImageEmbedder-MobileNet-V3-Small', ', under the Apache License 2.0'],
      ['ImageNet', 'https://www.image-net.org', ', the photos it learned from (Deng et al., CVPR 2009)'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with its checksum'],
    ],
    paper: {
      authors: 'Andrew Howard, Mark Sandler, Grace Chu, Liang-Chieh Chen, Bo Chen, Mingxing Tan, et al.', title: 'Searching for MobileNetV3.',
      venue: 'ICCV 2019.', arxiv: '1905.02244',
    },
  },
  {
    name: 'EfficientDet-Lite0', by: 'Google', does: 'Packaged for MediaPipe\'s Object Detector, it finds and names the objects in', lessons: ['objects'], copy: UNCHANGED,
    license: APACHE_LICENSE,
    links: [
      ['Google\'s guide to the model', 'https://developers.google.com/edge/mediapipe/solutions/vision/object_detector', ''],
      ['EfficientDet source code', 'https://github.com/google/automl/tree/master/efficientdet', ', also Apache 2.0'],
      ['COCO', 'https://cocodataset.org', ', the dataset it learned its 80 labels from (Lin et al., 2014, arXiv:1405.0312)'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with its checksum'],
    ],
    paper: {
      authors: 'Mingxing Tan, Ruoming Pang and Quoc V. Le.', title: 'EfficientDet: Scalable and Efficient Object Detection.',
      venue: 'CVPR 2020.', arxiv: '1911.09070',
    },
  },
  {
    name: 'MediaPipe Selfie Segmentation', by: 'Google', does: 'It gives every pixel a score for how likely it is part of a person, in', lessons: ['people'], copy: UNCHANGED,
    license: APACHE_LICENSE,
    links: [
      ['Google\'s guide to the model', 'https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter', ''],
      ['Model card', `${CARD_BASE}Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf`, ', with its intended uses, limits and fairness results'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with its checksum'],
    ],
    card: {
      authors: 'Tingbo Hou, Siargey Pisarchyk and Karthik Raveendran.', title: 'Model Card: MediaPipe Selfie Segmentation.', date: 'Google, May 2021.',
      href: `${CARD_BASE}Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf`,
    },
  },
  {
    name: 'MediaPipe MagicTouch, version 2', by: 'Google', does: 'Packaged for MediaPipe\'s Interactive Segmenter, it cuts out whatever you mark in', lessons: ['cutouts'],
    license: APACHE_LICENSE,
    copy: 'The model file is included unchanged, as Google publishes it. It is 30.5 MB, more than the site can serve as one file, ' +
      'so it is stored in two parts that the page joins back into the original.',
    links: [
      ['Google\'s guide to the model', 'https://developers.google.com/edge/mediapipe/solutions/vision/interactive_segmenter', ''],
      ['Model card', `${CARD_BASE}Model%20Card%20MagicTouch.pdf`, ', for version 1, with its intended uses, limits and fairness results'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with its checksum and parts'],
    ],
    card: {
      authors: 'Valentin Bazarevsky and Ben Hahn.', title: 'Model Card: MagicTouch.', date: 'Google, March 2023. It describes version 1.',
      href: `${CARD_BASE}Model%20Card%20MagicTouch.pdf`,
    },
  },
  {
    name: 'YOLO26n, YOLO26n-cls, YOLO26n-seg, YOLO26n-pose and YOLO26n-depth', by: 'Ultralytics',
    license: ['GNU AGPL v3.0', 'https://github.com/ultralytics/ultralytics/blob/main/LICENSE'],
    does: 'They name, find, cut out, place the points of, or guess the distance to what is in', lessons: ['classify', 'objects', 'people', 'pose', 'depth'],
    copy: 'This site serves ONNX files that scripts/yolo26-export.py made from Ultralytics\' released PyTorch weights: the same networks, ' +
      'in a form ONNX Runtime can run, keeping the head that gives each object one box. In the first four labs they are the second model, and ' +
      'download only when you switch to YOLO26; the depth model is the only one in its lab, and downloads when you open it, ' +
      'as a 16-bit copy on graphics cards that do 16-bit math.',
    links: [
      ['Ultralytics\' guide to the models', 'https://docs.ultralytics.com/models/yolo26/', ', with how they were trained'],
      ['Ultralytics\' guide to depth', 'https://docs.ultralytics.com/tasks/depth/', ', with how the depth model was trained and tested'],
      ['The released weights', 'https://github.com/ultralytics/assets/releases/tag/v8.4.0', ', assets v8.4.0'],
      ['COCO', 'https://cocodataset.org', ' and ImageNet, the photos they learned from'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with the checksums of the weights and of each exported file'],
    ],
    paper: {
      authors: 'Glenn Jocher, Jing Qiu, Mengyu Liu, Shuai Lyu, Fatih Cagatay Akyon and Muhammet Esat Kalfaoglu.',
      title: 'Ultralytics YOLO26: Unified Real-Time End-to-End Vision Models.', venue: '2026.', arxiv: '2606.03748',
    },
  },
  {
    name: 'OWL-ViT (ViT-B/32)', by: 'Google Research', does: 'It looks for the words you type, in', lessons: ['words'], license: APACHE_LICENSE,
    copy: 'This site serves Xenova\'s ONNX conversion of the model, made for Transformers.js, with one change: a step at the ' +
      'end of its scoring worked in 64-bit numbers, which ONNX Runtime in the browser cannot run, and now works in 32-bit. ' +
      'The scores that come out are identical. The file is split into five parts so the site can serve it.',
    links: [
      ['Model card', 'https://huggingface.co/google/owlvit-base-patch32', ', with its intended uses and limits'],
      ['The ONNX conversion', 'https://huggingface.co/Xenova/owlvit-base-patch32/tree/b75f4e52949639c3bb0b96546ea4149482f6e7ef', ' by Xenova, at the revision used here'],
      ['OWL-ViT source code', 'https://github.com/google-research/scenic/tree/main/scenic/projects/owl_vit', ', part of Google Research\'s Scenic, also Apache 2.0'],
      ['Where this copy came from', 'models/NOTICE.txt', ', with its checksums and the change'],
    ],
    paper: {
      authors: 'Matthias Minderer, Alexey Gritsenko, Austin Stone, Maxim Neumann, et al.',
      title: 'Simple Open-Vocabulary Object Detection with Vision Transformers.', venue: 'ECCV 2022.', arxiv: '2205.06230',
    },
  },
];

const linkClass = 'font-semibold text-accent underline decoration-accent/40 decoration-2 underline-offset-4 hover:decoration-accent';
</script>

<template>
  <main>
    <section class="plot-paper border-b border-line">
      <div class="mx-auto max-w-6xl px-5 pt-10 pb-10">
        <h1 class="text-[clamp(2.5rem,5.5vw,4rem)] leading-none font-bold tracking-[-0.04em]">Credits</h1>
        <p class="mt-4 max-w-xl text-lg text-ink-soft">
          LearnCV is built on other people's open work. Here is whose, under which license, and what each part does here.
        </p>
      </div>
    </section>

    <div class="mx-auto grid max-w-6xl gap-14 px-5 py-12">
      <section aria-labelledby="model">
        <h2 id="model" class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">Models and data</h2>
        <div v-for="m in models" :key="m.name"
          class="mt-5 grid gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div>
            <p class="text-2xl font-bold tracking-tight [font-stretch:112%]">{{ m.name }}</p>
            <p class="mt-1 text-ink-soft">By {{ m.by }}. Licensed under the
              <a :href="m.license[1]" :class="linkClass" target="_blank" rel="noopener">{{ m.license[0] }}</a>.</p>
            <p class="mt-4">
              {{ m.does }}
              <template v-for="(id, i) in m.lessons" :key="id">{{ !i ? 'the ' : i < m.lessons.length - 1 ? ', ' : ' and ' }}<a :href="link('lab', id)" :class="linkClass">{{ stepFor('lab', id)?.title }}</a></template>
              {{ m.lessons.length > 1 ? 'labs' : 'lab' }}.
              {{ m.copy }}
            </p>
            <ul class="mt-4 grid gap-1.5">
              <li v-for="[text, href, after] in m.links" :key="href">
                <a :class="linkClass" :href="href" target="_blank" :rel="href.startsWith('http') ? 'noopener' : undefined">{{ text }}</a>{{ after }}
              </li>
            </ul>
          </div>
          <figure v-if="m.project" class="well p-5">
            <figcaption class="text-sm font-semibold text-ink-soft">The project behind it</figcaption>
            <blockquote class="mt-2 text-[0.95rem] leading-relaxed">{{ m.project.who }} {{ m.project.what }}</blockquote>
            <a class="mt-3 inline-block font-mono text-sm" :class="linkClass" :href="m.project.href" target="_blank" rel="noopener">{{ m.project.linkText }}</a>
          </figure>
          <figure v-else-if="m.paper" class="well p-5">
            <figcaption class="text-sm font-semibold text-ink-soft">The paper behind it</figcaption>
            <blockquote class="mt-2 text-[0.95rem] leading-relaxed">
              {{ m.paper.authors }} <cite class="font-semibold not-italic">{{ m.paper.title }}</cite> {{ m.paper.venue }}
            </blockquote>
            <a class="mt-3 inline-block font-mono text-sm" :class="linkClass" :href="`https://arxiv.org/abs/${m.paper.arxiv}`" target="_blank" rel="noopener">arXiv:{{ m.paper.arxiv }}</a>
          </figure>
          <figure v-else-if="m.card" class="well p-5">
            <figcaption class="text-sm font-semibold text-ink-soft">No paper: the model card says how it was made and tested</figcaption>
            <blockquote class="mt-2 text-[0.95rem] leading-relaxed">
              {{ m.card.authors }} <cite class="font-semibold not-italic">{{ m.card.title }}</cite> {{ m.card.date }}
            </blockquote>
            <a class="mt-3 inline-block font-mono text-sm" :class="linkClass" :href="m.card.href" target="_blank" rel="noopener">Model card (PDF)</a>
          </figure>
        </div>
      </section>

      <section v-for="g in groups" :key="g.title" :aria-labelledby="`credits-${g.title}`">
        <h2 :id="`credits-${g.title}`" class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">{{ g.title }}</h2>
        <ul class="mt-5 divide-y divide-line rounded-2xl border border-line bg-white">
          <li v-for="c in g.items" :key="c.name" class="grid gap-x-6 gap-y-1 px-5 py-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] sm:items-baseline">
            <p>
              <a :href="c.href" class="font-semibold text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-accent" target="_blank" rel="noopener">{{ c.name }}</a>
              <span class="block text-sm text-ink-soft">{{ c.owner }}</span>
            </p>
            <p class="text-ink-soft">{{ c.use }}</p>
            <a :href="c.licenseHref" target="_blank" rel="noopener"
              class="justify-self-start rounded-md bg-surface-2 px-2 py-0.5 font-mono text-xs font-medium text-ink no-underline hover:bg-accent-soft">{{ c.license }}</a>
          </li>
        </ul>
      </section>

      <section aria-labelledby="files" class="grid gap-8 lg:grid-cols-2">
        <div>
          <h2 id="files" class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">License files</h2>
          <p class="mt-4">
            Open-source licenses ask anyone who passes the code on to include its license and notices. They ship with this site:
          </p>
          <ul class="mt-3 grid gap-1.5">
            <li><a :class="linkClass" href="licenses/mediapipe-LICENSE.txt" target="_blank">MediaPipe license</a></li>
            <li><a :class="linkClass" href="licenses/mediapipe-NOTICE.txt" target="_blank">MediaPipe notices</a>, listing the open-source parts built into its engine</li>
            <li><a :class="linkClass" href="licenses/transformers-js-LICENSE.txt" target="_blank">Transformers.js license</a>, and those of the
              <a :class="linkClass" href="licenses/huggingface-tokenizers-LICENSE.txt" target="_blank">tokenizer</a> and
              <a :class="linkClass" href="licenses/huggingface-jinja-LICENSE.txt" target="_blank">template</a> libraries it uses</li>
            <li><a :class="linkClass" href="licenses/onnxruntime-LICENSE.txt" target="_blank">ONNX Runtime license</a> and its
              <a :class="linkClass" href="licenses/onnxruntime-ThirdPartyNotices.txt" target="_blank">third-party notices</a></li>
            <li><a :class="linkClass" href="licenses/aslnow-LICENSE.txt" target="_blank">ASLNow! license</a>, for the letter examples in Reading sign language letters</li>
            <li><a :class="linkClass" href="licenses/agpl-3.0.txt" target="_blank">GNU AGPL v3.0</a>, the license of the YOLO26 models, and of LearnCV itself</li>
          </ul>
          <p class="mt-4">
            Because it serves YOLO26, LearnCV's own code is released under the AGPL v3.0 too. The other parts listed here keep
            their own licenses, which allow that.
          </p>
          <p class="mt-4">
            The source code is on GitHub, at
            <a :class="linkClass" href="https://github.com/Jzrmanzano/learncv-source">github.com/Jzrmanzano/learncv-source</a>, with the
            scripts that made each model file this site serves from its original. You may copy it, change it and run your own
            copy, under the same license.
          </p>
        </div>
        <div>
          <h2 class="text-[1.85rem] leading-tight font-bold tracking-[-0.025em]">Privacy</h2>
          <p class="mt-4">
            The camera picture and any photo you open are processed in this page and never uploaded. MediaPipe also tries to send Google usage
            statistics, such as timings and browser version, but no pictures. This site blocks those requests: its security
            policy only lets the page talk to the server it came from. The things you teach in Teach it your own things stay in
            the page and are forgotten when you leave it. The words you type in Finding what you type stay in the page too:
            Transformers.js is set never to reach Hugging Face, and the model comes from this site. The signs you teach in
            Reading sign language letters are saved in your browser only, as the numbers of each hand shape, never as pictures.
          </p>
        </div>
      </section>
    </div>
  </main>
</template>
