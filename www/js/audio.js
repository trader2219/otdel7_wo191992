window.OtdelAudio = (() => {
  let ctx = null;
  let rainGain = null;
  let active = false;
  let vol = 5; // 0..8 discrete steps
  let rainLevel = 2;

  function init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        data[i] = (last + 0.04 * w) / 1.04;
        last = data[i];
        data[i] *= 2.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1120;
      flt.Q.value = 0.65;
      rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      src.connect(flt);
      flt.connect(rainGain);
      rainGain.connect(ctx.destination);
      src.start();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    syncGain();
  }

  function syncGain() {
    if (!rainGain || !ctx) return;
    const base = rainLevel === 2 ? 0.22 : rainLevel === 1 ? 0.1 : 0.015;
    const target = active ? base * (vol / 8) : 0;
    rainGain.gain.setTargetAtTime(target, ctx.currentTime, 0.2);
  }

  function click(pitch = 480) {
    if (!active || !ctx || vol === 0) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(pitch, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.58, ctx.currentTime + 0.045);
    g.gain.setValueAtTime(0.07 * (vol / 8), ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.055);
  }

  function thunder() {
    if (!active || !ctx || vol === 0) return;
    const dur = 2.2;
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.65));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 135;
    const g = ctx.createGain();
    g.gain.value = 0.2 * (vol / 8);
    src.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    src.start();
  }

  return {
    toggle() { active = !active; if (active) init(); else syncGain(); return active; },
    isActive() { return active; },
    setVolume(v) { vol = Math.max(0, Math.min(8, v)); syncGain(); },
    getVolume() { return vol; },
    setRainLevel(l) { rainLevel = l; syncGain(); },
    click,
    thunder
  };
})();
