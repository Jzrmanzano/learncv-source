// The course, in order. The Lab and Models tabs, the home page's syllabus and the
// Previous and Next links at the end of every step all read from this one list,
// so moving a lesson means moving one line here.
import { lessonSlug, LESSONS } from './lessons';
import { ARTICLES } from './models';
import { link } from './router';

/** An article to read in Models, or a lesson to try in the Lab, named by its slug */
type StepRef = `read:${string}` | `lab:${string}`;

interface UnitPlan {
  id: string;
  title: string;
  summary: string;
  /** The article this unit goes deeper into. It sits inside that article's unit, so it must come after it. */
  under?: string;
  steps: StepRef[];
}

const PLAN: UnitPlan[] = [
  {
    id: 'basics',
    title: 'Image basics',
    summary: 'A picture as a grid of numbers, and the hand-written formulas that change it. No trained model yet.',
    steps: ['lab:pixels', 'lab:grayscale', 'lab:threshold', 'lab:color', 'lab:convolution', 'lab:edges', 'lab:median', 'lab:erode', 'lab:motion'],
  },
  {
    id: 'networks',
    title: 'How networks see',
    summary: 'Networks that learn their own kernels, the families of models built on top of them, a classifier that names the whole picture, and a backbone you can teach in seconds.',
    steps: ['read:pixels-to-features', 'read:model-families', 'lab:classify', 'lab:teach'],
  },
  {
    id: 'detection',
    title: 'Object detection',
    under: 'model-families',
    summary: 'The Detect head up close: what is in the picture, and where.',
    steps: ['read:object-detection', 'lab:objects', 'lab:words'],
  },
  {
    id: 'segmentation',
    title: 'Segmentation',
    under: 'model-families',
    summary: 'The Segment head up close: a category for every pixel instead of a box around each thing.',
    steps: ['read:segmentation', 'lab:people', 'lab:cutouts'],
  },
  {
    id: 'hands',
    title: 'Hand tracking',
    under: 'model-families',
    summary: 'The Find points head up close: a detector and a points model, working as a pair.',
    steps: ['read:hand-tracking', 'lab:hands', 'lab:signs'],
  },
  {
    id: 'pose',
    title: 'Body pose',
    under: 'model-families',
    summary: 'The Find points head on a whole body: 33 points, the angles between them, and a counter built from two thresholds.',
    steps: ['lab:pose'],
  },
  {
    id: 'depth',
    title: 'Depth',
    summary: 'A distance for every pixel, guessed from one ordinary camera, and why such a guess can be wrong.',
    steps: ['read:depth', 'lab:depth'],
  },
  {
    id: 'choosing',
    title: 'Choosing a model',
    summary: 'The same four jobs done by two kinds of model: what each learned from, what it answers with, and how it runs in a browser.',
    steps: ['read:mediapipe-or-yolo26'],
  },
];

export interface Unit {
  id: string;
  title: string;
  summary: string;
  /** 1 for the first unit, counting every unit in course order, nested ones included */
  number: number;
  /** The step this unit goes deeper into, when it sits inside another unit */
  under?: Step;
  steps: Step[];
}

export interface Step {
  kind: 'read' | 'lab';
  slug: string;
  /** Short name, for tabs */
  name: string;
  title: string;
  /** One line about the step. Only articles have one. */
  summary?: string;
  href: string;
  unit: Unit;
  /** 1 for the first step of its unit */
  inUnit: number;
  /** 0 for the first step of the whole course */
  index: number;
  /** The number shown beside the step in the tabs, the syllabus and the Next link */
  label: string;
}

/**
 * The number shown beside a step in the tabs, the syllabus and the Next link:
 * its unit, then its place in that unit, so 3.2 is the second step of Unit 3.
 * Units nested inside another are numbered in page order too, so the numbers
 * still read 1, 2, 3, 4 from the top of the syllabus down.
 */
function stepLabel(step: Step): string {
  return `${step.unit.number}.${step.inUnit}`;
}

function resolve(ref: StepRef): Pick<Step, 'kind' | 'slug' | 'name' | 'title' | 'summary' | 'href'> {
  const [kind, slug] = ref.split(':') as [Step['kind'], string];
  if (kind === 'read') {
    const a = ARTICLES.find(x => x.slug === slug);
    if (!a) throw new Error(`curriculum.ts: there is no article "${slug}" in models.ts`);
    return { kind, slug, name: a.title, title: a.title, summary: a.summary, href: link('models', slug) };
  }
  const l = LESSONS.find(x => lessonSlug(x) === slug);
  if (!l) throw new Error(`curriculum.ts: there is no Lab lesson "${slug}" in lessons.ts`);
  return { kind, slug, name: l.name, title: l.title, href: link('lab', slug) };
}

export const UNITS: Unit[] = [];
/** Every step of every unit, in the order the course takes them */
export const PATH: Step[] = [];

for (const plan of PLAN) {
  const unit: Unit = { id: plan.id, title: plan.title, summary: plan.summary, number: UNITS.length + 1, steps: [] };
  if (plan.under) {
    unit.under = PATH.find(s => s.kind === 'read' && s.slug === plan.under);
    if (!unit.under) throw new Error(`curriculum.ts: unit "${plan.id}" goes under "${plan.under}", which has to come before it`);
  }
  for (const ref of plan.steps) {
    const step: Step = { ...resolve(ref), unit, inUnit: unit.steps.length + 1, index: PATH.length, label: '' };
    unit.steps.push(step);
    PATH.push(step);
  }
  UNITS.push(unit);
}

// A lesson or article left out of the course would have no tab and no way in
const left = [
  ...ARTICLES.filter(a => !PATH.some(s => s.kind === 'read' && s.slug === a.slug)).map(a => a.title),
  ...LESSONS.filter(l => !PATH.some(s => s.kind === 'lab' && s.slug === lessonSlug(l))).map(l => l.name),
];
if (left.length) throw new Error(`curriculum.ts: these are not in the course: ${left.join(', ')}`);
if (new Set(PATH.map(s => s.href)).size !== PATH.length) throw new Error('curriculum.ts: a step is in the course twice');

// Numbered last, so a label can look at the whole course
for (const step of PATH) step.label = stepLabel(step);

/** Units that are not inside another one */
export const TOP_UNITS = UNITS.filter(u => !u.under);
/** Units that go deeper into a step, shown inside its unit */
export const unitsUnder = (step: Step) => UNITS.filter(u => u.under === step);
export const stepFor = (kind: Step['kind'], slug: string) => PATH.find(s => s.kind === kind && s.slug === slug);
/** Where a unit sits, such as "Model families › Object detection" */
export const unitPath = (unit: Unit) => (unit.under ? `${unit.under.title} › ${unit.title}` : unit.title);
export const neighbors = (step: Step) => ({ prev: PATH[step.index - 1], next: PATH[step.index + 1] });
