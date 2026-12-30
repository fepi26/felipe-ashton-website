import { isMenuOpen } from './shell.js';

const EMAIL = 'felipeashton11@gmail.com';

// --- The globe, once the page itself is up -----------------------------------------

const CESIUM = '/cesium/';
const loaded = (element) =>
  new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = () => reject(new Error(`${element.src} did not load`));
    document.head.append(element);
  });

async function startGlobe() {
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = `${CESIUM}Widgets/widgets.css`;
  const parts = [loaded(style)];
  // While developing, Vite brings Cesium in with the module instead.
  if (import.meta.env.PROD) {
    const script = document.createElement('script');
    script.src = `${CESIUM}Cesium.js`;
    parts.push(loaded(script));
  }
  await Promise.all(parts);
  await import('./home.js');
  document.querySelector('#globe').classList.add('ready');
}
// After the first paint: starting the engine keeps the browser busy a while.
requestAnimationFrame(() =>
  setTimeout(() =>
    startGlobe().catch((error) =>
      console.info(`Globe not shown: ${error.message}`),
    ),
  ),
);

// --- Copy my email ---------------------------------------------------------------

const status = document.querySelector('#copy-status');
let statusTimer;
async function copyEmail() {
  try {
    await navigator.clipboard.writeText(EMAIL);
    status.textContent = 'Copied';
  } catch {
    status.textContent = EMAIL;
  }
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (status.textContent = ''), 4000);
}
document.querySelector('#copy-email').addEventListener('click', copyEmail);
addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'c' || event.repeat || isMenuOpen()) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  // Not offered on phones.
  if (!document.querySelector('#copy-email').offsetParent) return;
  copyEmail();
});
