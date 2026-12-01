import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode singlefile` builds one self-contained HTML file for sharing a playable preview.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'singlefile' ? [viteSingleFile()] : [],
  build: { outDir: mode === 'singlefile' ? 'dist-preview' : 'dist' },
}));
