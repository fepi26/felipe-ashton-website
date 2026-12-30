import './shell.js';

const bar = document.querySelector('.progress');
const text = document.querySelector('.text');
const links = [...document.querySelectorAll('.contents a')];
const headings = links.map(({ hash }) =>
  document.getElementById(hash.slice(1)),
);
/** A section is current once its heading is this far down the screen. */
const READING_LINE = 0.3;

let waiting = false;
function show() {
  waiting = false;
  // From the top of the page to the end of the text.
  const end = text.getBoundingClientRect().bottom + scrollY - innerHeight;
  bar.style.transform = `scaleX(${end > 0 ? Math.min(1, scrollY / end) : 1})`;
  const line = innerHeight * READING_LINE;
  const current = headings.findLastIndex(
    (heading) => heading.getBoundingClientRect().top <= line,
  );
  links.forEach((link, i) => {
    if (i === current) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
}
const update = () => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(show);
};
addEventListener('scroll', update, { passive: true });
addEventListener('resize', update);
document.fonts?.ready.then(update);
update();
