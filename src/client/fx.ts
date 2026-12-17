import confetti from 'canvas-confetti';

let effectsOn = localStorage.getItem('mfm_fx') !== '0';
export const effectsEnabled = () => effectsOn && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && document.visibilityState === 'visible';
export function setEffects(on: boolean) {
  effectsOn = on;
  localStorage.setItem('mfm_fx', on ? '1' : '0');
  document.documentElement.classList.toggle('reduce-motion', !on);
}
document.documentElement.classList.toggle('reduce-motion', !effectsOn);
export const effectsPref = () => effectsOn;

const COLORS = ['#7454E8', '#58C7F3', '#FFD66B', '#6ED6A7', '#FF8C78'];

/** Ganjaran jawapan betul: ~1 saat, tidak menutup soalan. */
export function smallCelebrate(origin = { x: 0.5, y: 0.75 }) {
  if (!effectsEnabled()) return;
  void confetti({ particleCount: 60, spread: 70, startVelocity: 35, origin, colors: COLORS, ticks: 120, scalar: 0.9, disableForReducedMotion: true });
}

/** Tamat level: bunga api kartun + confetti pelbagai bentuk (tiada kelipan pantas). */
export function bigCelebrate() {
  if (!effectsEnabled()) return;
  const end = Date.now() + 1500;
  const shapes = ['square', 'circle', 'star'] as confetti.Shape[];
  const burst = (x: number, y: number) =>
    confetti({ particleCount: 45, spread: 360, startVelocity: 26, gravity: 0.8, ticks: 140, origin: { x, y }, colors: COLORS, shapes, scalar: 1.1, disableForReducedMotion: true });
  void burst(0.25, 0.3);
  setTimeout(() => void burst(0.75, 0.25), 350);
  setTimeout(() => void burst(0.5, 0.18), 700);
  (function frame() {
    void confetti({ particleCount: 3, angle: 60, spread: 55, origin: { x: 0, y: 0.8 }, colors: COLORS, shapes, disableForReducedMotion: true });
    void confetti({ particleCount: 3, angle: 120, spread: 55, origin: { x: 1, y: 0.8 }, colors: COLORS, shapes, disableForReducedMotion: true });
    if (Date.now() < end && document.visibilityState === 'visible') requestAnimationFrame(frame);
  })();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') confetti.reset();
});
