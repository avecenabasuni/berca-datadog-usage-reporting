import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import tailwind from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [tailwind(), viteSingleFile({ removeViteModuleLoader: true })],
  build: { assetsInlineLimit: 1000000, target: ['chrome111', 'safari16.4'], modulePreload:false },
});
