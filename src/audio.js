// Generated 8-bit style sound effects with WebAudio. Off by default; the
// AudioContext is created on the first enable (which comes from a user click).
export function createAudio() {
  let ac = null, master = null, on = false, noiseBuf = null, lastHit = 0;

  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return true; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  // one oscillator note with a short attack and exponential release
  function tone(freq, start, dur, type = 'square', vol = 0.12, slideTo) {
    const t = ac.currentTime + start;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(start, dur, vol = 0.2, freq = 1200, freqTo = 200) {
    const t = ac.currentTime + start;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.02);
  }

  const play = {
    hit(crit, auto) {
      const now = ac.currentTime;
      if (auto && now - lastHit < 0.06) return; // keep fast auto attacks from buzzing
      lastHit = now;
      if (crit) { tone(520, 0, 0.09, 'square', 0.09, 180); noise(0, 0.07, 0.12, 4000, 800); }
      else tone(auto ? 260 : 330, 0, 0.05, 'square', auto ? 0.035 : 0.06, 120);
    },
    kill(isBoss) {
      if (isBoss) {
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.1, i === 5 ? 0.5 : 0.12, 'square', 0.1));
        [262, 330, 392, 523].forEach((f, i) => tone(f, i * 0.15, 0.2, 'triangle', 0.12));
      } else { tone(988, 0, 0.06, 'square', 0.05); tone(1319, 0.06, 0.12, 'square', 0.05); }
    },
    success(lv) {
      const base = 262 * Math.pow(2, Math.min(lv, 25) / 18);
      const n = Math.min(8, 3 + Math.floor(lv / 4));
      const steps = [0, 4, 7, 12, 16, 19, 24, 28];
      for (let i = 0; i < n; i++) tone(base * Math.pow(2, steps[i] / 12), i * 0.055, i === n - 1 ? 0.35 : 0.1, 'square', 0.08);
      if (lv >= 15) tone(base * 4, n * 0.055, 0.5, 'triangle', 0.08);
    },
    down() { tone(330, 0, 0.12, 'sawtooth', 0.06, 220); tone(220, 0.12, 0.22, 'sawtooth', 0.06, 140); },
    destroy() {
      noise(0, 0.5, 0.35, 3000, 100);
      tone(140, 0, 0.45, 'sawtooth', 0.12, 40);
      noise(0.08, 0.3, 0.2, 6000, 600);
    },
    protect() { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, i * 0.04, 0.25, 'sine', 0.07)); },
    bossFail() { [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.12, 0.15, 'triangle', 0.1)); },
    boss() { tone(110, 0, 0.4, 'sawtooth', 0.1, 90); tone(165, 0.15, 0.4, 'sawtooth', 0.08, 130); },
    buy() { tone(784, 0, 0.05, 'square', 0.05); tone(1175, 0.05, 0.08, 'square', 0.05); },
    stage() { tone(523, 0, 0.08, 'triangle', 0.08); tone(784, 0.08, 0.14, 'triangle', 0.08); },
    ending() { [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => tone(f, i * 0.12, i === 6 ? 0.8 : 0.14, 'square', 0.08)); },
  };

  return {
    get on() { return on; },
    toggle() { on = !on; if (on && !ensure()) on = false; return on; },
    // sfx('hit', crit, auto) etc.; silent while off
    sfx(name, ...args) {
      if (!on || !ac || !play[name]) return;
      try { play[name](...args); } catch { /* audio is best-effort */ }
    },
  };
}
