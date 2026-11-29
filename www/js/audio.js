window.OtdelAudio = (() => {
  let ctx = null;
  let masterGain = null;
  let rainDeepGain = null;
  let rainMidGain = null;
  let active = false;
  let vol = 6; // 0..8
  let rainLevel = 2; // 0=off, 1=drizzle, 2=downpour
  let dripTimer = null;

  function makeNoiseBuffer(sampleRate, seconds, kind) {
    const len = Math.floor(sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      if (kind === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.055;
          b6 = w * 0.115926;
        }
      } else {
        // Warm brown noise for deep rain bed
        let last = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.032 * w) / 1.032;
          data[i] = last * 3.2;
        }
      }
    }
    return buf;
  }

  function scheduleDrip() {
    if (!active || !ctx || rainLevel === 0) {
      dripTimer = setTimeout(scheduleDrip, 600);
      return;
    }
    const now = ctx.currentTime;
    const isTinRoof = Math.random() < 0.55;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const flt = ctx.createBiquadFilter();

    if (isTinRoof) {
      // Soft metallic pat on UAZ roof / corrugated porch awning
      o.type = 'triangle';
      const f = 520 + Math.random() * 680;
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * 0.42, now + 0.032);
      flt.type = 'bandpass';
      flt.frequency.value = 1100 + Math.random() * 700;
      flt.Q.value = 2.2;
      g.gain.setValueAtTime(0.022 * (rainLevel === 2 ? 1 : 0.55), now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.038);
    } else {
      // Wet plop into asphalt puddle
      o.type = 'sine';
      const f = 340 + Math.random() * 280;
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * 1.9, now + 0.045);
      flt.type = 'lowpass';
      flt.frequency.value = 1400;
      g.gain.setValueAtTime(0.018 * (rainLevel === 2 ? 1 : 0.6), now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.05);
    }

    o.connect(flt);
    flt.connect(g);
    g.connect(masterGain);
    o.start(now);
    o.stop(now + 0.06);

    const nextMs = rainLevel === 2 ? (55 + Math.random() * 145) : (180 + Math.random() * 380);
    dripTimer = setTimeout(scheduleDrip, nextMs);
  }

  function init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();

      masterGain = ctx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(ctx.destination);

      // Layer 1: Deep enveloping stereo rain bed (no harsh TV static)
      const deepSrc = ctx.createBufferSource();
      deepSrc.buffer = makeNoiseBuffer(ctx.sampleRate, 4, 'brown');
      deepSrc.loop = true;
      const deepLp = ctx.createBiquadFilter();
      deepLp.type = 'lowpass';
      deepLp.frequency.value = 480;
      rainDeepGain = ctx.createGain();
      rainDeepGain.gain.value = 0.52;
      deepSrc.connect(deepLp);
      deepLp.connect(rainDeepGain);
      rainDeepGain.connect(masterGain);
      deepSrc.start();

      // Layer 2: Crisp stereo rain on wet asphalt & pine foliage
      const midSrc = ctx.createBufferSource();
      midSrc.buffer = makeNoiseBuffer(ctx.sampleRate, 4, 'pink');
      midSrc.loop = true;
      const midBp = ctx.createBiquadFilter();
      midBp.type = 'bandpass';
      midBp.frequency.value = 1350;
      midBp.Q.value = 0.45;
      const midShelf = ctx.createBiquadFilter();
      midShelf.type = 'highshelf';
      midShelf.frequency.value = 4200;
      midShelf.gain.value = -9;
      rainMidGain = ctx.createGain();
      rainMidGain.gain.value = 0.34;
      midSrc.connect(midBp);
      midBp.connect(midShelf);
      midShelf.connect(rainMidGain);
      rainMidGain.connect(masterGain);
      midSrc.start();

      scheduleDrip();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    syncGain();
  }

  function syncGain() {
    if (!masterGain || !ctx) return;
    const lvl = rainLevel === 2 ? 1.0 : rainLevel === 1 ? 0.44 : 0.0;
    const target = active ? (vol / 8) * 0.85 * lvl : 0;
    masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.25);
  }

  function click(pitch = 480) {
    if (!active || !ctx || vol === 0) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(pitch, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.58, ctx.currentTime + 0.045);
    g.gain.setValueAtTime(0.065 * (vol / 8), ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.055);
  }

  function thunder() {
    if (!active || !ctx || vol === 0) return;
    const dur = 3.4;
    const buf = ctx.createBuffer(2, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / ctx.sampleRate;
        const env = Math.min(1, t * 7) * Math.exp(-t * 0.85) * (0.7 + 0.3 * Math.sin(t * 9 + ch));
        const w = Math.random() * 2 - 1;
        last = (last + 0.05 * w) / 1.05;
        d[i] = last * 4.0 * env;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 145;
    const g = ctx.createGain();
    g.gain.value = 0.45 * (vol / 8);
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