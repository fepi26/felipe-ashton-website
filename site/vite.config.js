import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createBrowserViteConfig } from '../build/vite.js';

/**
 * The personal website. It uses God's Eye View's browser build settings, and
 * none of its development server's data routes. God's Eye View's own page
 * still runs from the repository root (`npm run dev`).
 */
export default defineConfig(({ command }) => {
  const config = createBrowserViteConfig({ command, publicDir: false });
  return {
    ...config,
    root: fileURLToPath(new URL('.', import.meta.url)),
    envDir: false,
    // The shared settings pre-bundle packages only God's Eye View's page uses.
    optimizeDeps: {},
    build: { ...config.build, outDir: 'dist', emptyOutDir: true },
  };
});
