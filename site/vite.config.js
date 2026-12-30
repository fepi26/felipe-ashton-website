import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { createBrowserViteConfig } from '../build/vite.js';
import { articles } from './articles.js';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

/** Answers `/api/*` with the Vercel Functions while working locally. */
function localFunctions() {
  const use = ({ middlewares }) => {
    middlewares.use('/api', async (request, response, next) => {
      const name = /^\/([a-z]+)(?:\?|$)/.exec(request.url)?.[1];
      if (!name) return next();
      try {
        const file = await import(
          new URL(`../api/${name}.js`, import.meta.url)
        );
        await file.default(request, response);
      } catch (error) {
        next(error);
      }
    });
  };
  return {
    name: 'local-functions',
    configureServer: use,
    configurePreviewServer: use,
  };
}

/**
 * Cesium only on the home page, fetched early but started by main.js, so that
 * the page's text and buttons never wait for it.
 */
const withoutWidgets = (html) =>
  html.replace(/\s*<link rel="stylesheet" href="[^"]*widgets\.css">/, '');
const cesiumOnHomeOnly = {
  name: 'cesium-on-home-only',
  transformIndexHtml: {
    order: 'post',
    handler: (html, { path: page }) =>
      page === '/index.html'
        ? withoutWidgets(html).replace(
            /<script src="([^"]*Cesium\.js)"><\/script>/,
            '<link rel="preload" as="script" fetchpriority="low" href="$1">',
          )
        : withoutWidgets(html).replace(
            /\s*<script src="[^"]*Cesium\.js"><\/script>/,
            '',
          ),
  },
};

/**
 * The personal website. It uses God's Eye View's browser build settings, and
 * none of its development server's data routes. God's Eye View's own page
 * still runs from the repository root (`npm run dev`).
 */
export default defineConfig(({ command, mode }) => {
  Object.assign(process.env, {
    ...loadEnv(mode, path('..'), ''),
    ...process.env,
  });
  const config = createBrowserViteConfig({ command });
  const writing = articles({ command });
  return {
    ...config,
    plugins: [
      ...config.plugins,
      localFunctions(),
      cesiumOnHomeOnly,
      writing.plugin,
    ],
    root: path('.'),
    envDir: false,
    // The shared settings pre-bundle packages only God's Eye View's page uses.
    optimizeDeps: {},
    build: {
      ...config.build,
      // The first version whose CSS and scripts this site's pages need.
      target: ['es2022', 'chrome111', 'edge111', 'firefox113', 'safari16.4'],
      outDir: 'dist',
      emptyOutDir: true,
      rolldownOptions: {
        input: ['index.html', 'projects/index.html', 'writing/index.html']
          .map((page) => path(page))
          .concat(writing.inputs),
      },
    },
  };
});
