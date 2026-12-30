/**
 * The menu's three lines. Each runs from a page's name to a city on the
 * globe, follows it as the Earth turns, lets go just before the Earth's edge
 * and draws out to another. Without a globe they rest as short stubs.
 */
const SVG = 'http://www.w3.org/2000/svg';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const RELEASE_MS = 380;
const REACH_MS = 640;
/** Quiet time between one line's change and the next. */
const PAUSE_MS = 350;
const PULSE_MS = 900;
/** The menu slides in before the first line moves. */
const OPENING_MS = 420;
/** Where a line lets go: a sliver short of the Earth's edge. */
const RELEASE_EDGE = 0.2;
/** A new city must stay in view this many seconds. */
const MIN_SECONDS = 5;
/** How far down the screen each line would like its city, 0 to 1. */
const HEIGHTS = [0.16, 0.42, 0.76];

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const make = (name, parent, className) => {
  const element = document.createElementNS(SVG, name);
  if (className) element.setAttribute('class', className);
  parent.append(element);
  return element;
};

/** @param {HTMLAnchorElement[]} links The pages' names, top to bottom. */
export function createMenuLines(links) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'menu-lines');
  svg.setAttribute('aria-hidden', 'true');
  document.body.append(svg);

  const lines = links.map((link, index) => {
    const group = make('g', svg);
    const line = {
      index,
      link,
      group,
      glow: make('path', group, 'glow'),
      path: make('path', group, 'line'),
      pulse: make('circle', group, 'pulse'),
      end: make('circle', group, 'end'),
      start: make('circle', group, 'start'),
      x: 0,
      y: 0,
      stub: 0,
      // 'rest', 'reach', 'hold' or 'release', and since when.
      state: 'rest',
      since: 0,
      city: null,
      at: null,
    };
    line.start.setAttribute('r', 3.5);
    for (const path of [line.glow, line.path])
      path.setAttribute('pathLength', 1);
    const light = (on) => () => group.classList.toggle('lit', on);
    link.addEventListener('pointerenter', light(true));
    link.addEventListener('pointerleave', light(false));
    link.addEventListener('focus', light(true));
    link.addEventListener('blur', light(false));
    return line;
  });

  let globe = null;
  let open = false;
  /** No line may start a change before this time. */
  let freeAt = 0;
  let nextLook = 0;

  function measure() {
    // Not from the names themselves, which lean and slide.
    const gap = clamp(innerWidth * 0.06, 14, 90);
    for (const line of lines) {
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = line.link;
      const list = line.link.closest('ol').getBoundingClientRect();
      const menu = line.link.closest('#menu').getBoundingClientRect();
      line.x = list.left - menu.left + offsetLeft + offsetWidth + gap;
      line.y = list.top + offsetTop + offsetHeight / 2;
      line.stub = clamp(innerWidth * 0.035, 14, 48);
    }
  }

  // --- Drawing ---
  /** Draws `share` of the way to the line's city, or its stub at rest. */
  function draw(line, share, strength) {
    const { x, y, at, stub } = line;
    let d = `M${x} ${y}h${stub}`;
    let shown = 1;
    if (at) {
      const half = (at.x - x) / 2;
      d = `M${x} ${y}C${x + half} ${y} ${at.x - half} ${at.y} ${at.x} ${at.y}`;
      const rest = Math.min(1, stub / Math.hypot(at.x - x, at.y - y));
      shown = rest + (1 - rest) * share;
    }
    for (const path of [line.glow, line.path]) {
      path.setAttribute('d', d);
      path.setAttribute('stroke-dasharray', `${shown.toFixed(4)} 2`);
    }
    line.group.style.opacity = strength.toFixed(3);
    line.start.setAttribute('cx', x);
    line.start.setAttribute('cy', y);
    const landed = Boolean(at) && line.state === 'hold';
    line.end.setAttribute('r', landed ? 4 : 0);
    if (!landed) line.pulse.setAttribute('r', 0);
    if (at)
      for (const circle of [line.end, line.pulse]) {
        circle.setAttribute('cx', at.x);
        circle.setAttribute('cy', at.y);
      }
  }
  const RESTING = 0.5;

  function drawAt(line, now) {
    const passed = now - line.since;
    if (line.state === 'reach') {
      const share = ease(clamp(passed / REACH_MS, 0, 1));
      draw(line, share, RESTING + (1 - RESTING) * share);
    } else if (line.state === 'release') {
      const share = 1 - ease(clamp(passed / RELEASE_MS, 0, 1));
      draw(line, share, RESTING + (1 - RESTING) * share);
    } else if (line.state === 'hold') {
      draw(line, 1, 1);
      const beat = passed / PULSE_MS;
      const beating = beat < 1 && !reducedMotion.matches;
      line.pulse.setAttribute(
        'r',
        beating ? 4 + 14 * (1 - (1 - beat) ** 2) : 0,
      );
      line.pulse.style.opacity = beating ? 0.7 * (1 - beat) : 0;
    } else draw(line, 0, RESTING);
  }

  // --- Choosing cities ---
  function set(line, state, now, city = line.city) {
    Object.assign(line, { state, since: now, city });
    if (state === 'rest') Object.assign(line, { city: null, at: null });
  }

  /** The best city in plain view for a line, or null. */
  function choose(line) {
    const others = lines.filter((other) => other !== line && other.city);
    let best = null;
    let most = -Infinity;
    for (const city of globe.places) {
      if (others.some((other) => other.city === city)) continue;
      const at = globe.locate(city.ground, RELEASE_EDGE);
      if (at.edge < RELEASE_EDGE + 0.04 || at.seconds < MIN_SECONDS) continue;
      if (at.x > innerWidth - 24 || at.x < line.x + line.stub * 2) continue;
      if (at.y < 24 || at.y > innerHeight - 24) continue;
      // Farther right lasts longer; near its own height keeps lines apart.
      let score =
        Math.min(at.seconds, 16) -
        (Math.abs(at.y - innerHeight * HEIGHTS[line.index]) / innerHeight) * 48;
      for (const other of others) {
        const above = other.index < line.index;
        // Crossing lines are a last resort.
        if (above ? at.y < other.at.y + 40 : at.y > other.at.y - 40)
          score -= 40;
        // Letting go together would only make one of them wait.
        if (Math.abs(at.seconds - other.at.seconds) < 3) score -= 6;
      }
      if (score > most) [best, most] = [{ city, at }, score];
    }
    return best;
  }

  function reach(line, now) {
    const found = choose(line);
    if (!found) return false;
    line.at = found.at;
    set(line, 'reach', now, found.city);
    freeAt = now + REACH_MS + PAUSE_MS;
    return true;
  }

  /** Called with each frame of the globe while the menu is open. */
  function frame(now) {
    if (!open) return;
    for (const line of lines) {
      if (!line.city) continue;
      line.at = globe.locate(line.city.ground, RELEASE_EDGE);
      const passed = now - line.since;
      // Out of sight, after a pause for instance: let go at once.
      if (line.at.edge < 0.015) set(line, 'rest', now);
      else if (line.state === 'reach' && passed >= REACH_MS)
        set(line, 'hold', now);
      else if (line.state === 'release' && passed >= RELEASE_MS) {
        set(line, 'rest', now);
        reach(line, now);
      }
    }
    if (reducedMotion.matches) {
      for (const line of lines)
        if (!line.city && reach(line, now)) set(line, 'hold', now);
    } else if (now >= freeAt && now >= nextLook) {
      const leaving = lines
        .filter(
          (line) =>
            line.state === 'hold' &&
            (line.at.edge < RELEASE_EDGE ||
              line.at.y < 8 ||
              line.at.y > innerHeight - 8),
        )
        .sort((a, b) => a.at.edge - b.at.edge)[0];
      if (leaving) {
        set(leaving, 'release', now);
        freeAt = now + RELEASE_MS + PAUSE_MS;
      } else if (
        !lines.some((line) => line.state === 'rest' && reach(line, now))
      )
        nextLook = now + 200;
    }
    for (const line of lines) drawAt(line, now);
  }

  const redraw = () => {
    if (!open) return;
    measure();
    for (const line of lines) drawAt(line, performance.now());
  };
  addEventListener('resize', redraw);
  document.fonts?.ready.then(redraw);

  return {
    setOpen(next) {
      open = next;
      const now = performance.now();
      if (!open) return;
      for (const line of lines) set(line, 'rest', now);
      freeAt = now + (reducedMotion.matches ? 0 : OPENING_MS);
      nextLook = 0;
      redraw();
    },
    /** @param {{places: object[], locate: Function}} next */
    setGlobe(next) {
      globe = next;
    },
    frame,
  };
}
