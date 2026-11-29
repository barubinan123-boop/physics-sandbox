// audio.js — every sound is synthesized with WebAudio: no audio files ship
// with the game, so the dossier stays small and nothing loads over the net.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.enabled = false;
  }
  unlock() {
    if (this.enabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.enabled = true;
    } catch { /* audio stays off; the game plays on silently */ }
  }
  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
    if (!this.enabled || this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, gain = 0.15, low = 400) {
    if (!this.enabled || this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = low;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.ctx.destination);
    src.start(t);
  }
  thud(strength) { // strength 0..1
    this.noise(0.12, 0.05 + strength * 0.2, 300 + strength * 400);
    this.tone(90 - strength * 30, 0.14, 'sine', 0.1 + strength * 0.15, 45);
  }
  snap() { this.noise(0.08, 0.18, 1800); this.tone(320, 0.07, 'square', 0.06, 140); }
  pop() { this.tone(520, 0.09, 'sine', 0.14, 900); }
  boom() {
    this.noise(0.6, 0.4, 900);
    this.tone(70, 0.5, 'sine', 0.35, 28);
    this.tone(140, 0.3, 'sawtooth', 0.08, 40);
  }
  place() { this.tone(440, 0.06, 'triangle', 0.09, 660); }
  coin() { this.tone(880, 0.08, 'sine', 0.12); setTimeout(() => this.tone(1320, 0.12, 'sine', 0.12), 70); }
  win() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'triangle', 0.14), i * 110));
  }
  quake() { this.noise(0.4, 0.12, 220); }
}
