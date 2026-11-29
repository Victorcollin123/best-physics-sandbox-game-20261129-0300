// Tumbleworks — synthesised sound: every thud, click, pop and fanfare
// is made by WebAudio oscillators and noise, so the game ships no audio
// files and makes no network request. Silent until the first gesture.

export function createSoundBank() {
  const bank = {
    ctx: null,
    muted: false,
    enabled: true,
  };

  bank.ensure = function ensure() {
    if (bank.ctx) {
      if (bank.ctx.state === 'suspended') bank.ctx.resume().catch(() => {});
      return bank.ctx;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      bank.ctx = new Ctor();
    } catch {
      bank.ctx = null;
    }
    return bank.ctx;
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (bank.muted || !bank.enabled) return;
    const ctx = bank.ensure();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
      gain.gain.setValueAtTime(vol || 0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.02);
    } catch {
      // Audio is decoration; a failure never breaks the game.
    }
  }

  function noise(dur, vol, lowpass) {
    if (bank.muted || !bank.enabled) return;
    const ctx = bank.ensure();
    if (!ctx) return;
    try {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass || 1200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol || 0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start();
    } catch {
      // Decoration only.
    }
  }

  // Impact thud, scaled by how hard the hit was (0..1).
  bank.thud = function thud(strength) {
    const s = Math.min(1, Math.max(0.08, strength));
    tone(90 + 60 * (1 - s), 0.12, 'sine', 0.1 + 0.25 * s, 45);
    noise(0.08, 0.08 * s, 500);
  };

  bank.click = function click() {
    tone(660, 0.05, 'square', 0.06, 520);
  };

  bank.place = function place() {
    tone(300, 0.09, 'triangle', 0.14, 180);
    noise(0.05, 0.08, 900);
  };

  bank.snap = function snap() {
    tone(520, 0.06, 'triangle', 0.12, 760);
  };

  bank.pop = function pop() {
    tone(420, 0.1, 'sine', 0.16, 900);
    noise(0.06, 0.1, 2400);
  };

  bank.shatter = function shatter() {
    noise(0.25, 0.22, 3800);
    tone(1400, 0.18, 'triangle', 0.07, 500);
  };

  bank.boom = function boom() {
    tone(70, 0.5, 'sine', 0.3, 28);
    noise(0.4, 0.28, 700);
  };

  bank.boing = function boing() {
    tone(180, 0.22, 'sine', 0.16, 620);
  };

  bank.star = function star() {
    tone(880, 0.12, 'sine', 0.14);
    setTimeout(() => tone(1174, 0.14, 'sine', 0.14), 110);
    setTimeout(() => tone(1568, 0.28, 'sine', 0.16), 230);
  };

  bank.fanfare = function fanfare() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => setTimeout(() => tone(n, 0.22, 'triangle', 0.15), i * 130));
    setTimeout(() => tone(1318, 0.5, 'triangle', 0.16), 540);
  };

  bank.whoosh = function whoosh() {
    noise(0.3, 0.1, 1600);
  };

  return bank;
}
