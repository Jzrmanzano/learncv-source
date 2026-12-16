// The sign language letters lesson's examples: the ASL letters that ship with the site, made from the
// ASLNow! dataset (MIT License; see the Credits page) by scripts/asl-letters.mjs,
// and the signs a visitor teaches, which stay in their own browser.
import { SIZE } from './components/lab/nearest';

export interface Letters {
  /** The letter of each example */
  labels: string[];
  /** SIZE numbers per example, one example after another */
  shapes: Float32Array;
  letters: string[];
  /** Examples of each letter */
  counts: number[];
  /** The most typical example of each letter */
  typical: number[];
  /** accuracy[k]: the share of examples that k neighbours name right, each hidden in turn */
  accuracy: number[];
}

interface Manifest {
  step: number;
  letters: string[];
  counts: number[];
  typical: number[];
  accuracy: number[];
}

const dir = `${import.meta.env.BASE_URL}models/asl-letters/`;

async function fetchOk(name: string) {
  const r = await fetch(dir + name);
  if (!r.ok) throw new Error(`${name} answered ${r.status}`);
  return r;
}

let loading: Promise<Letters> | null = null;

/** Loads once per visit (about 90 KB), and later calls share it. After a failure the next call tries again. */
export function loadLetters(): Promise<Letters> {
  if (!loading) {
    loading = (async () => {
      const [m, bin]: [Manifest, ArrayBuffer] = await Promise.all([
        fetchOk('letters.json').then(r => r.json()),
        fetchOk('letters.bin').then(r => r.arrayBuffer()),
      ]);
      const bytes = new Int8Array(bin);
      if (bytes.length !== m.counts.reduce((a, b) => a + b, 0) * SIZE) throw new Error('letters.bin does not match letters.json');
      return {
        labels: m.letters.flatMap((letter, n) => Array<string>(m.counts[n]).fill(letter)),
        shapes: Float32Array.from(bytes, b => b * m.step),
        letters: m.letters,
        counts: m.counts,
        typical: m.typical,
        accuracy: m.accuracy,
      };
    })();
    loading.catch(() => (loading = null));
  }
  return loading;
}

/** A sign the visitor taught, with the shapes recorded for it */
export interface Taught {
  label: string;
  shapes: number[][];
}

const KEY = 'learncv-taught-signs';

/** The signs taught on an earlier visit; none if storage is blocked or holds something else */
export function loadTaught(): Taught[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter((t): t is Taught => typeof t?.label === 'string' && Array.isArray(t.shapes) &&
      t.shapes.every((s: unknown) => Array.isArray(s) && s.length === SIZE && s.every(v => typeof v === 'number')));
  } catch {
    return [];
  }
}

/** Keeps the taught signs in this browser for next time. False if the browser refused. */
export function saveTaught(signs: Taught[]): boolean {
  try {
    if (signs.length) localStorage.setItem(KEY, JSON.stringify(signs));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}
