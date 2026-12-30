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
/** A chosen page's line slips into its city while the others fade. */
const LEAVING_MS = 620;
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
      from: 0,
      // 'rest', 'reach', 'hold' or 'release', and since when; once a page is
      // chosen, 'leave' for its line and 'fade' for the others.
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
  /** Once a page is chosen. */
  let leaving = false;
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
  /**
   * Draws `share` of the way to the line's city, or its stub at rest, without
   * the first `gone` of it.
   */
  function draw(line, share, strength, gone = 0) {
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
      const length = Math.max(0, shown - gone);
      path.setAttribute('stroke-dasharray', `${length.toFixed(4)} 2`);
      path.setAttribute('stroke-dashoffset', (-gone).toFixed(4));
    }
    line.group.style.opacity = strength.toFixed(3);
    const tail = gone
      ? line.path.getPointAtLength(gone * line.path.getTotalLength())
      : line;
    line.start.setAttribute('cx', tail.x);
    line.start.setAttribute('cy', tail.y);
    const landed = Boolean(at) && ['hold', 'leave'].includes(line.state);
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
    } else if (line.state === 'leave') {
      const left = clamp(passed / LEAVING_MS, 0, 1);
      // It reaches the city first if it had not, and is gone at the end.
      const share = line.from + (1 - line.from) * Math.min(1, left * 2);
      draw(line, share, clamp((1 - left) * 5, 0, 1), ease(left));
    } else if (line.state === 'fade') {
      const left = clamp(passed / RELEASE_MS, 0, 1);
      draw(line, line.from * (1 - ease(left)), RESTING * (1 - left));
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

  /** The city nearest the Earth's middle, when no line has one. */
  function nearest() {
    let best = null;
    let most = -Infinity;
    for (const city of globe.places) {
      const { edge } = globe.locate(city.ground);
      if (edge > most) [best, most] = [city, edge];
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
      if (leaving) continue;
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
    if (leaving) {
      // Nothing more to choose.
    } else if (reducedMotion.matches) {
      for (const line of lines)
        if (!line.city && reach(line, now)) set(line, 'hold', now);
    } else if (now >= freeAt && now >= nextLook) {
      const parting = lines
        .filter(
          (line) =>
            line.state === 'hold' &&
            (line.at.edge < RELEASE_EDGE ||
              line.at.y < 8 ||
              line.at.y > innerHeight - 8),
        )
        .sort((a, b) => a.at.edge - b.at.edge)[0];
      if (parting) {
        set(parting, 'release', now);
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
      leaving = false;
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
    /**
     * A page was chosen: its line slips into its city, the others fade.
     * @returns {object|null} The city's place on the ground, for the globe.
     */
    leave(index) {
      const now = performance.now();
      const chosen = lines[index];
      leaving = true;
      for (const line of lines) {
        const passed = now - line.since;
        // How much of it was drawn at this moment.
        line.from =
          { hold: 1, reach: ease(clamp(passed / REACH_MS, 0, 1)) }[
            line.state
          ] ?? 0;
        if (line === chosen && globe && !line.city) {
          const found = choose(line);
          if (found) Object.assign(line, { city: found.city, at: found.at });
        }
        set(line, line === chosen && line.city ? 'leave' : 'fade', now);
      }
      if (globe) return (chosen.city ?? nearest())?.ground ?? null;
      // No globe to draw frames here.
      const tick = (time) => {
        for (const line of lines) drawAt(line, time);
        if (leaving && time - now < RELEASE_MS) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      return null;
    },
  };
}
