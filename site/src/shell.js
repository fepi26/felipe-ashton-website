/** The parts every page shares: the theme switch, the credits and the menu. */
import { createMenuLines } from './menuLines.js';
import { tap, wakeSound } from './sounds.js';

const icon = (paths) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
export const CLOSE_ICON = icon('<path d="M5 5l14 14M19 5 5 19" />');
const MENU_ICON = icon('<path d="M4 6.5h16M4 12h16M4 17.5h16" />');
const SUN_ICON = icon(
  '<circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />',
);
const MOON_ICON = icon(
  '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />',
);

const PAGES = [
  ['Start', '/'],
  ['Projects', '/projects/'],
  ['Writing', '/writing/'],
];

const link = (label, url) =>
  `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
const CREDITS = `
  <p>Globe built with ${link('God’s Eye View', 'https://github.com/bilawalsidhu/gods-eye-view')}, © 2026 Bilawal Sidhu, ${link('MIT License', 'https://github.com/bilawalsidhu/gods-eye-view/blob/main/LICENSE')}. God’s Eye View™ is a trademark of Metaversity LLC. Drawn with ${link('CesiumJS', 'https://cesium.com/platform/cesiumjs/')}.</p>
  <p>Coastlines, land and cities: made with ${link('Natural Earth', 'https://www.naturalearthdata.com/')}. News: ${link('GDELT Project', 'https://www.gdeltproject.org/')}, conflict events only. Flights: ${link('OpenSky Network', 'https://opensky-network.org/')} or ${link('adsb.lol', 'https://www.adsb.lol/')} (ODbL). Satellites: ${link('CelesTrak', 'https://celestrak.org/')}. Radar: ${link('NOAA nowCOAST', 'https://nowcoast.noaa.gov/')}. Fires: ${link('NASA FIRMS', 'https://earthdata.nasa.gov/firms')}.</p>`;

const root = document.documentElement;
const here = location.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');

const header = document.createElement('header');
header.className = 'controls';
header.innerHTML = `
  <details class="credits"><summary class="icon-button" aria-label="Credits"><span aria-hidden="true">i</span></summary><div class="credits-panel">${CREDITS}</div></details>
  <button type="button" class="icon-button" id="theme"></button>
  <button type="button" class="icon-button" id="open-menu" aria-label="Open menu" aria-expanded="false" aria-controls="menu">${MENU_ICON}</button>`;

const menu = document.createElement('div');
menu.id = 'menu';
menu.inert = true;
menu.innerHTML = `
  <button type="button" class="icon-button close" aria-label="Close menu">${CLOSE_ICON}</button>
  <nav aria-label="Pages"><ol>${PAGES.map(
    ([label, url], i) =>
      `<li><a href="${url}"${here === url ? ' aria-current="page"' : ''}><span>0${i + 1}</span>${label}</a></li>`,
  ).join('')}</ol></nav>`;
document.body.prepend(header, menu);

const cesiumCredits = document.querySelector('#cesium-credits');
if (cesiumCredits) {
  cesiumCredits.hidden = false;
  header.querySelector('.credits-panel').append(cesiumCredits);
}

// --- Theme -------------------------------------------------------------------

const themeButton = header.querySelector('#theme');
const themeListeners = [];
export const currentTheme = () => root.dataset.theme;
/** Calls back now and at each change of theme. */
export function onTheme(listener) {
  themeListeners.push(listener);
  listener(currentTheme());
}
onTheme((theme) => {
  themeButton.innerHTML = theme === 'dark' ? SUN_ICON : MOON_ICON;
  themeButton.ariaLabel = `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`;
});
themeButton.addEventListener('click', () => {
  root.dataset.theme = currentTheme() === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem('theme', currentTheme());
  } catch {
    // Private browsing: the choice lasts for this page.
  }
  for (const listener of themeListeners) listener(currentTheme());
});

// --- Menu --------------------------------------------------------------------

const openButton = header.querySelector('#open-menu');
const closeButton = menu.querySelector('.close');
const main = document.querySelector('main');
const footer = document.querySelector('footer');
const menuListeners = [];
export const onMenu = (listener) => menuListeners.push(listener);
export const isMenuOpen = () => !menu.inert;
/** The lines from the pages' names to cities; the home page gives the globe. */
export const menuLines = createMenuLines([...menu.querySelectorAll('a')]);

function setMenu(open) {
  if (open === isMenuOpen()) return;
  menu.inert = !open;
  if (main) main.inert = open;
  if (footer) footer.inert = open;
  root.classList.toggle('menu-open', open);
  openButton.ariaExpanded = String(open);
  menuLines.setOpen(open);
  for (const listener of menuListeners) listener(open);
  (open ? closeButton : openButton).focus({ preventScroll: true });
}
openButton.addEventListener('click', () => {
  wakeSound();
  setMenu(!isMenuOpen());
});
closeButton.addEventListener('click', () => setMenu(false));
/** Long enough to hear the tap before the page changes. */
const TAP_MS = 130;
menu.querySelector('ol').addEventListener('click', (event) => {
  const page = event.target.closest('a');
  if (!page) return;
  tap();
  // Opening it in a new tab leaves this page, and its sound, alone.
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  setTimeout(() => location.assign(page.href), TAP_MS);
});
addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setMenu(false);
});
