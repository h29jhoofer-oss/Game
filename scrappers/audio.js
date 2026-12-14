// Synthesized sound effects (Web Audio). No audio files needed.
const SFX = (() => {
  let ctx = null, master = null, muted = localStorage.getItem('scr_mute') === '1';
  let noiseBuf = null;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
      const comp = ctx.createDynamicsCompressor(); // keep stacked explosions from clipping
      master.disconnect(); master.connect(comp); comp.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
  }
  function tone(type, f0, f1, dur, vol = 0.3, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.3, freq = 2000, q = 1, type = 'lowpass', delay = 0, f1) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
  }
  let lastShot = 0;
  const api = {
    init,
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('scr_mute', muted ? '1' : '0'); if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    shoot(big) {
      if (!ctx) return; const now = ctx.currentTime; if (now - lastShot < 0.025) return; lastShot = now;
      const p = 0.9 + Math.random() * 0.2;
      tone('square', 520 * p * (big ? 0.6 : 1), 90, 0.09, 0.13);
      noise(0.07, 0.25, 3500 * p, 0.8, 'bandpass');
    },
    hit() { tone('sine', 180, 50, 0.16, 0.45); noise(0.08, 0.3, 1200, 1); },
    hurt() { tone('sawtooth', 300, 80, 0.2, 0.18); },
    block() { tone('triangle', 1400, 1900, 0.18, 0.2); tone('sine', 2800, 2600, 0.25, 0.08, 0.02); },
    blockHit() { tone('triangle', 2200, 900, 0.15, 0.25); noise(0.05, 0.2, 6000, 2, 'highpass'); },
    jump() { tone('sine', 300, 620, 0.1, 0.12); },
    land() { noise(0.06, 0.12, 500, 1); },
    explode(s = 1) { noise(0.5 * s, 0.6, 1500, 0.7, 'lowpass', 0, 80); tone('sine', 120, 30, 0.4 * s, 0.5); },
    die() { tone('sawtooth', 600, 40, 0.6, 0.25); noise(0.6, 0.5, 2500, 0.7, 'lowpass', 0, 100); tone('sine', 90, 30, 0.5, 0.5); },
    bounce() { tone('sine', 900, 1300, 0.05, 0.06); },
    tick(n = 0) { tone('square', 880 + n * 120, 880 + n * 120, 0.06, 0.06); },
    flip() { noise(0.05, 0.15, 4000, 3, 'bandpass'); tone('triangle', 600, 900, 0.05, 0.05); },
    hover() { tone('sine', 1200, 1250, 0.04, 0.04); },
    pick() { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.16, i * 0.06)); },
    count(n) { tone('square', n > 0 ? 440 : 880, n > 0 ? 440 : 880, n > 0 ? 0.12 : 0.35, 0.12); if (n === 0) tone('sawtooth', 440, 440, 0.35, 0.06); },
    point() { [392, 523, 659].forEach((f, i) => tone('square', f, f, 0.14, 0.08, i * 0.08)); },
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone('square', f, f, 0.2, 0.1, i * 0.11)); },
    lose() { [392, 349, 311, 262].forEach((f, i) => tone('triangle', f, f * 0.98, 0.3, 0.15, i * 0.16)); },
    levelUp() { [523, 784, 1047, 1568].forEach((f, i) => tone('triangle', f, f, 0.3, 0.14, i * 0.09)); noise(0.6, 0.1, 8000, 1, 'highpass', 0.3); },
    xp() { tone('sine', 1500 + Math.random() * 400, 1800, 0.03, 0.03); },
    click() { tone('square', 700, 500, 0.04, 0.06); },
    revive() { [400, 600, 800, 1200].forEach((f, i) => tone('sine', f, f * 1.5, 0.25, 0.15, i * 0.05)); },
    shock() { tone('sine', 200, 40, 0.4, 0.5); noise(0.3, 0.4, 800, 1, 'lowpass', 0, 100); },
    blink() { tone('sine', 1800, 300, 0.15, 0.15); },
    spike() { tone('sawtooth', 900, 200, 0.12, 0.16); noise(0.08, 0.25, 5000, 2, 'highpass'); },
    zap() { tone('sawtooth', 1400, 300, 0.18, 0.12); tone('square', 2200, 900, 0.1, 0.06); },
    slam() { tone('sine', 120, 35, 0.35, 0.5); noise(0.2, 0.45, 600, 1, 'lowpass', 0, 80); },
    whoosh() { noise(0.45, 0.35, 900, 0.8, 'bandpass', 0, 2600); },
    crack() { noise(0.12, 0.25, 900, 3, 'bandpass'); tone('square', 160, 120, 0.06, 0.08, 0.05); },
    crumble() { noise(0.35, 0.35, 600, 1, 'lowpass', 0, 120); tone('triangle', 140, 60, 0.25, 0.2); },
    thunder() { noise(0.7, 0.6, 3000, 0.6, 'lowpass', 0, 60); tone('sawtooth', 90, 30, 0.5, 0.35); noise(0.06, 0.5, 8000, 1, 'highpass'); },
    hole() { tone('sine', 220, 40, 0.6, 0.3); tone('sawtooth', 110, 30, 0.6, 0.08); },
    ram() { tone('square', 140, 50, 0.2, 0.3); noise(0.15, 0.4, 1800, 1); },
    nova() { [300, 450, 600, 900].forEach((f, i) => tone('sine', f, f * 2, 0.5, 0.14, i * 0.03)); noise(0.6, 0.4, 2500, 0.7, 'lowpass', 0, 200); },
    legendary() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone('triangle', f, f, 0.35, 0.13, i * 0.07)); noise(1, 0.12, 9000, 1, 'highpass', 0.2); },
  };
  return api;
})();
