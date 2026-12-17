// Bunyi asli dijana dengan Web Audio (tiada fail audio berlesen) + suara BM melalui TTS peranti (pilihan).
let ctx: AudioContext | null = null;
let muted = localStorage.getItem('mfm_mute') === '1';
let voiceOn = localStorage.getItem('mfm_voice') !== '0';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('mfm_mute', m ? '1' : '0');
  if (m) stopAll();
}
export const isVoiceOn = () => voiceOn;
export function setVoiceOn(v: boolean) {
  voiceOn = v;
  localStorage.setItem('mfm_voice', v ? '1' : '0');
  if (!v) window.speechSynthesis?.cancel();
}

function ac(): AudioContext | null {
  if (muted) return null;
  // Hanya selepas gerak isyarat pengguna (dipanggil daripada pengendali klik)
  if (!ctx) {
    const C = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

export const sfx = {
  tap: () => tone(660, 0, 0.08, 'triangle', 0.08),
  drop: () => tone(520, 0, 0.1, 'triangle', 0.1),
  correct: () => {
    tone(784, 0, 0.15);
    tone(988, 0.1, 0.15);
    tone(1319, 0.2, 0.3);
  },
  // lembut, tidak menakutkan
  tryAgain: () => {
    tone(440, 0, 0.18, 'sine', 0.08);
    tone(392, 0.15, 0.25, 'sine', 0.07);
  },
  cheer: () => {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.12));
  },
  clap: () => {
    const c = ac();
    if (!c) return;
    for (let i = 0; i < 8; i++) {
      const buf = c.createBuffer(1, 2205, 44100);
      const d = buf.getChannelData(0);
      for (let j = 0; j < d.length; j++) d[j] = (Math.random() * 2 - 1) * (1 - j / d.length) ** 3;
      const s = c.createBufferSource();
      const g = c.createGain();
      g.gain.value = 0.18;
      s.buffer = buf;
      s.connect(g).connect(c.destination);
      s.start(c.currentTime + i * 0.11 + Math.random() * 0.03);
    }
  },
};

export function speak(text: string) {
  if (muted || !voiceOn || !('speechSynthesis' in window)) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/−/g, ' tolak ').replace(/×/g, ' darab ').replace(/÷/g, ' bahagi ').replace(/=/g, ' sama dengan ').replace(/\bRM(\d+)\.(\d{2})/g, '$1 ringgit $2 sen').replace(/\bRM(\d+)/g, '$1 ringgit'));
  u.lang = 'ms-MY';
  const v = synth.getVoices().find((x) => x.lang.toLowerCase().startsWith('ms'));
  if (v) u.voice = v;
  u.rate = 0.92;
  synth.speak(u);
  return true;
}

export function hasMalayVoice(): boolean {
  return 'speechSynthesis' in window && window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith('ms'));
}

export function stopAll() {
  window.speechSynthesis?.cancel();
  if (ctx && ctx.state === 'running') void ctx.suspend();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') stopAll();
});
