// effects-audio.js — game feel: floating damage numbers, shakes, faction
// spark bursts, the win-screen ember rain, and WebAudio oscillator sound.
// No audio files, no images: everything is synthesized in the browser.

let audioCtx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
  return muted;
}

export function isMuted() {
  return muted;
}

function ensureAudio() {
  if (!audioCtx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, seconds, type = 'sine', volume = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

export const sfx = {
  click() { tone(660, 0.06, 'triangle', 0.06); },
  deal() { tone(320, 0.09, 'triangle', 0.07, 520); },
  playCard() { tone(180, 0.16, 'sine', 0.16, 90); tone(540, 0.1, 'triangle', 0.08, null, 0.03); },
  kindle() { [523, 659, 784].forEach((f, i) => tone(f, 0.14, 'triangle', 0.1, null, i * 0.06)); },
  attack() { tone(140, 0.18, 'sawtooth', 0.1, 60); },
  hit() { tone(90, 0.22, 'square', 0.1, 45); },
  heal() { [392, 523, 659].forEach((f, i) => tone(f, 0.2, 'sine', 0.09, null, i * 0.07)); },
  draw() { tone(440, 0.1, 'triangle', 0.07, 700); },
  error() { tone(160, 0.14, 'square', 0.07, 120); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.12, null, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'sine', 0.11, null, i * 0.18)); },
};

function fxLayer() {
  return document.getElementById('fx-layer');
}

// Big readable number that rises off the thing that just got hurt/healed.
export function spawnFloatingText(anchor, text, className = 'dmg') {
  if (!anchor) return;
  const rect = anchor.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `float-text ${className}`;
  el.textContent = text;
  el.style.left = `${rect.left + rect.width / 2}px`;
  el.style.top = `${rect.top + rect.height / 3}px`;
  fxLayer().appendChild(el);
  el.animate(
    [
      { transform: 'translate(-50%, 0) scale(0.7)', opacity: 0 },
      { transform: 'translate(-50%, -26px) scale(1.25)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%, -72px) scale(1)', opacity: 0 },
    ],
    { duration: 950, easing: 'ease-out' },
  ).onfinish = () => el.remove();
}

export function shakeElement(el) {
  if (!el) return;
  el.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-7px) rotate(-1.2deg)' },
      { transform: 'translateX(6px) rotate(1deg)' },
      { transform: 'translateX(-4px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 320, easing: 'ease-in-out' },
  );
}

export function lungeElement(el, towardUp = true) {
  if (!el) return;
  const dy = towardUp ? -34 : 34;
  el.animate(
    [
      { transform: 'translateY(0) scale(1)', zIndex: 5 },
      { transform: `translateY(${dy}px) scale(1.12)`, zIndex: 5 },
      { transform: 'translateY(0) scale(1)', zIndex: 5 },
    ],
    { duration: 340, easing: 'ease-in-out' },
  );
}

// Faction-coloured sparks when a Kindled card lands or a creature dies.
export function burstSparks(anchor, color, count = 14) {
  if (!anchor) return;
  const rect = anchor.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    const spark = document.createElement('div');
    spark.className = 'spark';
    spark.style.background = color;
    spark.style.left = `${rect.left + rect.width / 2}px`;
    spark.style.top = `${rect.top + rect.height / 2}px`;
    fxLayer().appendChild(spark);
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const dist = 46 + Math.random() * 54;
    spark.animate(
      [
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        {
          transform: `translate(${Math.cos(angle) * dist - 3}px, ${Math.sin(angle) * dist - 3}px) scale(0.2)`,
          opacity: 0,
        },
      ],
      { duration: 520 + Math.random() * 260, easing: 'cubic-bezier(.17,.67,.35,1)' },
    ).onfinish = () => spark.remove();
  }
}

// The win flourish: a slow rain of glowing embers over the whole table.
export function emberConfetti(count = 70) {
  const layer = fxLayer();
  const colors = ['#ffb347', '#ff7a1a', '#ffd97a', '#ff5722', '#fff3c4'];
  for (let i = 0; i < count; i++) {
    const ember = document.createElement('div');
    ember.className = 'ember-particle';
    const size = 4 + Math.random() * 8;
    ember.style.width = `${size}px`;
    ember.style.height = `${size}px`;
    ember.style.left = `${Math.random() * window.innerWidth}px`;
    ember.style.background = colors[i % colors.length];
    layer.appendChild(ember);
    ember.animate(
      [
        { transform: 'translateY(-30px) rotate(0deg)', opacity: 0 },
        { opacity: 1, offset: 0.12 },
        {
          transform: `translateY(${window.innerHeight + 40}px) translateX(${(Math.random() - 0.5) * 160}px) rotate(${Math.random() * 540}deg)`,
          opacity: 0.9,
        },
      ],
      { duration: 2600 + Math.random() * 2200, delay: Math.random() * 900, easing: 'linear' },
    ).onfinish = () => ember.remove();
  }
}
