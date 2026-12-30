/** The site's short sounds, made in the browser: no files to load. */

let context;
/** Browsers allow sound only from a click or a tap, so this waits for one. */
export function wakeSound() {
  if (!window.AudioContext) return null;
  context ??= new AudioContext();
  if (context.state !== 'running') context.resume().catch(() => {});
  return context;
}

/** One tone that fades away, optionally sliding to another pitch. */
function tone(type, from, to, volume, seconds, delay = 0) {
  // A moment ahead, so a busy page does not clip the start.
  const start = context.currentTime + 0.02 + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + seconds);
}

/** A soft, clear ping. */
export function ping() {
  if (!wakeSound()) return;
  tone('sine', 1318, 1318, 0.16, 0.7);
  tone('sine', 2637, 2637, 0.05, 0.35);
}

/** Two faint beeps, like a signal from orbit. Quieter than the ping. */
export function signal() {
  if (!wakeSound()) return;
  tone('sine', 1760, 1760, 0.08, 0.13);
  tone('sine', 1760, 1760, 0.055, 0.2, 0.16);
}

/** The single soft chime of an aircraft's seat belt sign. Quieter than the ping. */
export function chime() {
  if (!wakeSound()) return;
  tone('sine', 587, 587, 0.075, 1.1);
  tone('sine', 1174, 1174, 0.018, 0.6);
}

/** A short tap like a key's, and a real buzz on phones that allow it. */
export function tap() {
  navigator.vibrate?.(12);
  if (!wakeSound()) return;
  tone('triangle', 210, 70, 0.5, 0.055);
  tone('square', 1900, 900, 0.05, 0.012);
}
