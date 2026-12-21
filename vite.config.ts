/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';

/**
 * A content security policy that lets the page talk only to the server it came
 * from. MediaPipe sends usage statistics to Google with no setting to turn that
 * off, so this is what keeps the footer's promise. WebAssembly needs
 * 'wasm-unsafe-eval'; Vue's style bindings need inline styles.
 */
function securityPolicy(): Plugin {
  let dev = false;
  return {
    name: 'learncv-security-policy',
    configResolved: config => void (dev = config.command === 'serve'),
    transformIndexHtml: () => [{
      tag: 'meta',
      injectTo: 'head-prepend',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: [
          "default-src 'self'",
          "script-src 'self' 'wasm-unsafe-eval'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self' data:",
          `connect-src 'self'${dev ? ' ws:' : ''}`, // the dev server reloads over a websocket
          "worker-src 'self' blob:",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'none'",
        ].join('; '),
      },
    }],
  };
}

/**
 * Open-source licenses ask anyone who passes the code on to include the license
 * and notices, so the build copies them from the installed packages. That way
 * they always match the version in use. onnxruntime-web ships without its own,
 * so those come from third_party/onnxruntime, and the sign letters lesson's examples
 * are data, not a package, so theirs is in third_party/aslnow (see the READMEs there).
 * The AGPL-3.0 text in LICENSE covers both this site and the YOLO26 models it serves.
 */
const LICENSE_FILES: Record<string, string> = {
  'licenses/mediapipe-LICENSE.txt': 'node_modules/@mediapipe/tasks-vision/LICENSE',
  'licenses/mediapipe-NOTICE.txt': 'node_modules/@mediapipe/tasks-vision/NOTICE',
  'licenses/transformers-js-LICENSE.txt': 'node_modules/@huggingface/transformers/LICENSE',
  'licenses/huggingface-tokenizers-LICENSE.txt': 'node_modules/@huggingface/tokenizers/LICENSE',
  'licenses/huggingface-jinja-LICENSE.txt': 'node_modules/@huggingface/jinja/LICENSE',
  'licenses/onnxruntime-LICENSE.txt': 'third_party/onnxruntime/LICENSE',
  'licenses/onnxruntime-ThirdPartyNotices.txt': 'third_party/onnxruntime/ThirdPartyNotices.txt',
  'licenses/aslnow-LICENSE.txt': 'third_party/aslnow/LICENSE',
  'licenses/agpl-3.0.txt': 'LICENSE',
};

function thirdPartyLicenses(): Plugin {
  return {
    name: 'learncv-third-party-licenses',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = LICENSE_FILES[(req.url ?? '').split('?')[0].replace(/^\//, '')];
        if (!file) return next();
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [fileName, file] of Object.entries(LICENSE_FILES))
        this.emitFile({ type: 'asset', fileName, source: readFileSync(file) });
    },
  };
}

/**
 * Cloudflare serves files of up to 25 MiB, and ONNX Runtime's WebGPU engine is
 * bigger, so the build ships it in parts that the page joins (see finder.ts).
 * The parts come from the installed package and carry a hash of its contents,
 * so they can be cached for a year like the rest of assets/. The page learns
 * their names from the module `virtual:split-files`.
 */
const SPLIT_FILES = {
  ortWasm: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm',
};
const CLOUDFLARE_LIMIT = 25 * 1024 * 1024;
const PART_SIZE = 24 * 1024 * 1024;

/** Every file under `dir` with its size, so the build can refuse any file Cloudflare would */
function* filesIn(dir: string): Generator<[string, number]> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* filesIn(path);
    else yield [path, statSync(path).size];
  }
}

function splitLargeFiles(): Plugin {
  const id = 'virtual:split-files', resolved = `\0${id}`;
  let root = '', outDir = '';
  const files = Object.entries(SPLIT_FILES).map(([key, path]) => {
    const data = readFileSync(path);
    const name = `${basename(path).replace(/\.wasm$/, '')}-${createHash('sha256').update(data).digest('hex').slice(0, 10)}`;
    const parts = Array.from({ length: Math.ceil(data.length / PART_SIZE) }, (_, i) => ({
      fileName: `assets/${name}.part-${i + 1}.bin`,
      source: data.subarray(i * PART_SIZE, (i + 1) * PART_SIZE),
    }));
    return { key, size: data.length, parts };
  });
  const byUrl = new Map(files.flatMap(f => f.parts.map(p => [`/${p.fileName}`, p.source])));
  const whole = new Set(Object.values(SPLIT_FILES));
  return {
    name: 'learncv-split-files',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    resolveId: source => (source === id ? resolved : undefined),
    load: source => source === resolved
      ? `export default ${JSON.stringify(Object.fromEntries(files.map(f => [f.key, { size: f.size, parts: f.parts.map(p => p.fileName) }])))};`
      : undefined,
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const source = byUrl.get((req.url ?? '').split('?')[0]);
        if (!source) return next();
        res.setHeader('Content-Type', 'application/octet-stream');
        res.end(source);
      });
    },
    generateBundle(_, bundle) {
      // ONNX Runtime names its engine with new URL(…, import.meta.url), so Vite copies the
      // whole file as well. The page never asks for that copy, since it hands ONNX Runtime
      // the joined parts, and the copy is over the limit, so it is left out.
      for (const [fileName, out] of Object.entries(bundle)) {
        const from = out.type === 'asset' ? out.originalFileNames.map(f => relative(root, resolve(root, f)).replaceAll('\\', '/')) : [];
        if (from.some(f => whole.has(f))) delete bundle[fileName];
      }
      for (const f of files) for (const p of f.parts) this.emitFile({ type: 'asset', fileName: p.fileName, source: p.source });
    },
    closeBundle() {
      const tooBig = [...filesIn(outDir)].filter(([, size]) => size > CLOUDFLARE_LIMIT);
      if (tooBig.length) {
        this.error(`Cloudflare serves files of up to 25 MiB, and these are bigger:\n${tooBig.map(([path, size]) => `  ${relative(root, path)} (${(size / 1048576).toFixed(1)} MiB)`).join('\n')}`);
      }
    },
  };
}

// Relative base so the built site works from any folder or host
export default defineConfig({
  base: './',
  plugins: [vue(), tailwindcss(), securityPolicy(), thirdPartyLicenses(), splitLargeFiles()],
  // npm test: the arithmetic in src/*.ts, checked in Node without a browser
  test: { include: ['src/**/*.test.ts'] },
});
