import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// Relative base so the built site works from any folder or host
export default defineConfig({ base: './', plugins: [vue(), tailwindcss()] });
