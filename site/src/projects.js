import { isMenuOpen } from './shell.js';

const track = document.querySelector('.track');
const slides = [...track.children];
const dots = [...document.querySelectorAll('.dot')];
const headings = [...document.querySelectorAll('h1 span')];
/** The card under the "Research" heading; the rest are "Projects". */
const RESEARCH = 2;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// --- Where the row is ----------------------------------------------------------

const step = () => slides[1].offsetLeft - slides[0].offsetLeft;
const position = () => track.scrollLeft / step();
const nearest = () => clamp(Math.round(position()), 0, slides.length - 1);

/** The card being moved to, until the row arrives. */
let target = null;
function goTo(index) {
  target = clamp(index, 0, slides.length - 1);
  track.scrollTo({
    left: target * step(),
    behavior: reducedMotion.matches ? 'instant' : 'smooth',
  });
}
const goBy = (cards) => goTo((target ?? nearest()) + cards);

function showPosition() {
  const at = position();
  dots.forEach((dot, i) => {
    dot.style.setProperty('--fill', clamp(at - i + 1, 0, 1));
    dot.ariaCurrent = i === nearest() ? 'true' : null;
  });
  const research = 1 - clamp(Math.abs(at - RESEARCH), 0, 1);
  headings.forEach((heading, i) => {
    const strength = i ? research : 1 - research;
    heading.style.opacity = strength;
    heading.ariaHidden = String(strength < 0.5);
  });
}
let settled;
track.addEventListener('scroll', () => {
  showPosition();
  clearTimeout(settled);
  settled = setTimeout(() => {
    target = null;
    if (!drag) track.classList.remove('dragging');
  }, 140);
});
// Keep the same card in the middle when the window changes size.
let shown = 0;
track.addEventListener('scrollend', () => (shown = nearest()));
addEventListener('resize', () => {
  track.scrollTo({ left: shown * step(), behavior: 'instant' });
  showPosition();
});

dots.forEach((dot, i) => dot.addEventListener('click', () => goTo(i)));

addEventListener('keydown', (event) => {
  const cards = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!cards || isMenuOpen()) return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  goBy(cards);
});

// --- Wheel: down and up move one card -------------------------------------------

const wheel = { at: 0, size: 0, sum: 0, steppedAt: 0, stepped: false };
addEventListener(
  'wheel',
  (event) => {
    // Sideways trackpad scrolling is the row's own; ctrl is zoom.
    if (isMenuOpen() || event.ctrlKey) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const way = Math.sign(event.deltaY);
    const next = (target ?? nearest()) + way;
    // Past either end, a window too short for the page scrolls as usual.
    if (next < 0 || next >= slides.length) return;
    event.preventDefault();

    const now = performance.now();
    const size = Math.abs(event.deltaY) * (event.deltaMode ? 40 : 1);
    if (now - wheel.at > 180 || Math.sign(wheel.sum) === -way)
      Object.assign(wheel, { sum: 0, stepped: false });
    // Steady or growing: still being turned. Shrinking: a trackpad gliding.
    else if (now - wheel.steppedAt > 420 && size >= 20 && size >= wheel.size)
      Object.assign(wheel, { sum: 0, stepped: false });
    wheel.at = now;
    wheel.size = size;
    wheel.sum += size * way;
    if (wheel.stepped || Math.abs(wheel.sum) < 20) return;
    wheel.stepped = true;
    wheel.steppedAt = now;
    goTo(next);
  },
  { passive: false },
);

// --- Dragging with a mouse (fingers scroll the row themselves) ---------------------

let drag = null;
let dragged = false;
track.addEventListener('pointerdown', (event) => {
  dragged = false;
  if (event.pointerType !== 'mouse' || event.button) return;
  drag = {
    startX: event.clientX,
    startLeft: track.scrollLeft,
    from: nearest(),
    x: event.clientX,
    at: event.timeStamp,
    speed: 0,
  };
});
addEventListener('pointermove', (event) => {
  if (!drag || event.pointerType !== 'mouse') return;
  const moved = event.clientX - drag.startX;
  if (!dragged && Math.abs(moved) < 6) return;
  if (!dragged) {
    dragged = true;
    target = null;
    track.classList.add('dragging');
  }
  const elapsed = Math.max(1, event.timeStamp - drag.at);
  drag.speed = (event.clientX - drag.x) / elapsed;
  drag.x = event.clientX;
  drag.at = event.timeStamp;
  track.scrollTo({ left: drag.startLeft - moved, behavior: 'instant' });
});
function endDrag(event) {
  if (!drag) return;
  const { from, speed, at } = drag;
  drag = null;
  if (!dragged) return;
  const flick = event.timeStamp - at < 80 && Math.abs(speed) > 0.35;
  const left = track.scrollLeft;
  goTo(flick && nearest() === from ? from - Math.sign(speed) : nearest());
  // Already in place: no scroll will come to turn snapping back on.
  if (Math.abs(left - target * step()) < 1) {
    target = null;
    track.classList.remove('dragging');
  }
}
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);
// The click at the end of a drag does not open the link.
track.addEventListener(
  'click',
  (event) => {
    if (dragged) event.preventDefault();
    dragged = false;
  },
  { capture: true },
);
track.addEventListener('dragstart', (event) => event.preventDefault());

// --- The weight on the card --------------------------------------------------------

const MAX_TILT = 12;
/** A slightly underdamped spring: it lags, arrives and settles. */
const STIFFNESS = 95;
const DAMPING = 13;
const STEP_SECONDS = 1 / 240;

for (const slide of slides) {
  const stand = slide.firstElementChild;
  // x, y: where the weight rests; press: how much of it is on the card.
  const now = { x: 0, y: 0, press: 0 };
  const speed = { x: 0, y: 0, press: 0 };
  const goal = { x: 0, y: 0, press: 0 };
  let frame = 0;
  let last = 0;

  function draw(time) {
    const elapsed = Math.min(0.05, (time - last) / 1000);
    last = time;
    for (let t = 0; t < elapsed; t += STEP_SECONDS)
      for (const key in now) {
        speed[key] +=
          ((goal[key] - now[key]) * STIFFNESS - speed[key] * DAMPING) *
          STEP_SECONDS;
        now[key] += speed[key] * STEP_SECONDS;
      }
    const resting =
      !goal.press &&
      Object.keys(now).every(
        (key) => Math.abs(now[key]) < 0.002 && Math.abs(speed[key]) < 0.01,
      );
    if (resting) Object.assign(now, goal);

    // The whole lean never passes MAX_TILT, corners and overshoot included.
    const length = Math.max(1, Math.hypot(now.x, now.y));
    const x = now.x / length;
    const y = now.y / length;
    stand.classList.toggle('leaning', !resting && !reducedMotion.matches);
    stand.style.setProperty('--x', x.toFixed(4));
    stand.style.setProperty('--y', y.toFixed(4));
    stand.style.setProperty('--press', clamp(now.press, 0, 1).toFixed(4));
    // The side under the weight turns away from the viewer.
    stand.style.setProperty('--rx', `${(-y * MAX_TILT).toFixed(3)}deg`);
    stand.style.setProperty('--ry', `${(x * MAX_TILT).toFixed(3)}deg`);
    frame = resting ? 0 : requestAnimationFrame(draw);
  }
  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }
  function rest(event) {
    const still = reducedMotion.matches;
    // The stand itself never moves, so the lean cannot feed back on itself.
    const box = stand.getBoundingClientRect();
    const at = (value, start, size) =>
      still ? 0 : clamp(((value - start) / size) * 2 - 1, -1, 1);
    goal.x = at(event.clientX, box.left, box.width);
    goal.y = at(event.clientY, box.top, box.height);
    goal.press = 1;
    wake();
  }
  function lift() {
    Object.assign(goal, { x: 0, y: 0, press: 0 });
    wake();
  }

  let pressed = false;
  stand.addEventListener('pointerdown', (event) => {
    pressed = true;
    rest(event);
  });
  stand.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' || pressed) rest(event);
  });
  const release = (event) => {
    pressed = false;
    if (event.pointerType !== 'mouse' || event.type !== 'pointerup') lift();
  };
  // When a finger's press becomes a swipe the browser cancels the pointer.
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'])
    stand.addEventListener(type, release);
}

showPosition();
