// Every sound is synthesised in WebAudio: short oscillator blips with an
// exponential decay envelope. No audio files, no network. The context is
// created lazily on the first sound (a user gesture), so autoplay rules
// never block it.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type ?? 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    g.gain.setValueAtTime(gain ?? 0.12, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, gain) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const now = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.setValueAtTime(gain ?? 0.1, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(g);
    g.connect(c.destination);
    src.start(now);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    start() {
      tone(523, 0.12, 'triangle', 0.12);
      setTimeout(() => tone(659, 0.12, 'triangle', 0.12), 90);
      setTimeout(() => tone(784, 0.2, 'triangle', 0.12), 180);
    },
    flipper() {
      noise(0.05, 0.08);
      tone(180, 0.06, 'square', 0.05, 320);
    },
    bumper() {
      tone(220, 0.14, 'square', 0.1, 440);
      noise(0.06, 0.06);
    },
    target() {
      tone(660, 0.1, 'triangle', 0.12, 990);
    },
    rollover() {
      tone(880, 0.12, 'sine', 0.12, 1320);
    },
    ramp() {
      tone(440, 0.3, 'sine', 0.1, 1760);
    },
    launch() {
      noise(0.25, 0.07);
      tone(140, 0.3, 'sawtooth', 0.05, 520);
    },
    drain() {
      tone(392, 0.25, 'sine', 0.12, 98);
    },
    jackpot() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.13), i * 80));
    },
    skill() {
      [784, 988, 1175].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'sine', 0.12), i * 70));
    },
    slingshot() {
      tone(300, 0.08, 'square', 0.09, 180);
    },
    spinner() {
      tone(1200, 0.08, 'sine', 0.08, 1600);
    },
    bonus() {
      [392, 523, 659].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'triangle', 0.1), i * 90));
    },
  };
}
