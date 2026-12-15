import { readFileSync } from 'node:fs';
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
 * The Apache License asks anyone who passes MediaPipe on to include its license
 * and notices, so the build copies them from the installed package. That way
 * they always match the version in use.
 */
const LICENSE_FILES: Record<string, string> = {
  'licenses/mediapipe-LICENSE.txt': 'node_modules/@mediapipe/tasks-vision/LICENSE',
  'licenses/mediapipe-NOTICE.txt': 'node_modules/@mediapipe/tasks-vision/NOTICE',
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

// Relative base so the built site works from any folder or host
export default defineConfig({
  base: './',
  plugins: [vue(), tailwindcss(), securityPolicy(), thirdPartyLicenses()],
});
