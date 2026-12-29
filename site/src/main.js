import { createGlobe } from './globe.js';

// Temporary, for reviewing stage 1: `/?look=night` shows the night look the
// menu will switch on. Remove it when the menu is built (stage 4).
const night = new URLSearchParams(location.search).get('look') === 'night';
if (night) document.documentElement.dataset.look = 'night';

createGlobe({
  container: document.querySelector('#globe'),
  creditContainer: document.querySelector('#cesium-credits'),
  night,
});
