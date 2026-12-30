import { createCard } from './card.js';
import { createGlobe } from './globe.js';
import { startLiveLayers } from './live.js';
import { currentTheme, isMenuOpen, onMenu, onTheme } from './shell.js';
import { chime, ping, signal } from './sounds.js';

/** What clicking each kind of marker sounds like; the others are silent. */
const MARKER_SOUNDS = { news: ping, satellites: signal, flights: chime };

const EMAIL = 'felipeashton11@gmail.com';

// --- Globe and card ------------------------------------------------------------

let latestNews = null;
/** What the card shows: the latest news, a clicked marker, or nothing. */
let showing = 'news';

const container = document.querySelector('#globe');
const pageColor = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--page').trim();

const globe = createGlobe({
  container,
  creditContainer: document.querySelector('#cesium-credits'),
  share: 1 / Number(getComputedStyle(container).getPropertyValue('--room')),
  theme: currentTheme(),
  background: pageColor(),
  onPick(record) {
    if (record) {
      MARKER_SOUNDS[record.kind]?.();
      showing = 'marker';
      card.show(record);
    } else if (showing === 'marker') showNews();
  },
});
const card = createCard(document.querySelector('#card'), {
  onClose() {
    showing = 'nothing';
    globe.clearSelection();
    card.hide();
  },
});

// Opening a story from the card sounds the same as clicking it on the globe.
document.querySelector('#card').addEventListener('click', (event) => {
  if (event.currentTarget.dataset.kind === 'news' && event.target.closest('a'))
    ping();
});

function showNews() {
  showing = 'news';
  if (latestNews) card.show({ kind: 'news', ...latestNews });
  else card.hide();
}

onTheme((theme) => globe.setTheme(theme, pageColor()));
onMenu((open) => globe.setMenuOpen(open));

const flightCount = document.querySelector('#flight-count');
startLiveLayers(globe, {
  onNews(record) {
    latestNews = record;
    if (showing === 'news') showNews();
  },
  onFlights(flights) {
    flightCount.hidden = !flights;
    if (!flights) return;
    const source = document.createElement('a');
    source.href =
      flights.source === 'OpenSky'
        ? 'https://opensky-network.org/'
        : 'https://www.adsb.lol/';
    source.target = '_blank';
    source.rel = 'noopener';
    source.textContent = flights.source;
    flightCount.replaceChildren(
      // adsb.lol is asked about the busiest regions only, not the whole world.
      `${flights.count.toLocaleString('en-US')} flights ${flights.source === 'OpenSky' ? 'in the air' : 'on the globe'}, live from `,
      source,
    );
  },
});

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
