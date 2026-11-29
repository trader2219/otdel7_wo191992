window.OtdelAudio = (() => {
  let ctx = null;
  let rainMaster = null;
  let musicMaster = null;
  let delayNode = null;
  let active = false;
  let musicVol = 6; // 0..8
  let rainVol = 3;  // 0..8 (soft background by default!)
  let rainLevel = 2;
  let isHidden = false;

  function makeNoiseBuffer(sr, sec, kind) {
    const len = Math.floor(sr * sec);
    const buf = ctx.createBuffer(2, len, sr);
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
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.05;
          b6 = w * 0.115926;
        }
      } else {
        let last = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.032 * w) / 1.032;
          data[i] = last * 3.0;
        }
      }
    }
    return buf;
  }

  // Dark atmospheric detective pad (D minor 9th breathing drone)
  function startAmbientMusic() {
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 360;
    padFilter.Q.value = 0.8;

    // Slow LFO breathing on the pad filter
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start();

    const padGain = ctx.createGain();
    padGain.gain.value = 0.24;
    padFilter.connect(padGain);
    padGain.connect(musicMaster);

    // Warm slightly detuned D minor chord voices (D2, A2, F3, E4)
    const freqs = [73.42, 73.78, 110.0, 174.61, 329.63];
    freqs.forEach((f, idx) => {
      const o = ctx.createOscillator();
      o.type = idx < 2 ? 'sawtooth' : 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = idx < 2 ? 0.16 : idx === 4 ? 0.08 : 0.14;
      o.connect(g);
      g.connect(padFilter);
      o.start();
    });

    // Echo delay for lonely melancholic piano notes
    delayNode = ctx.createDelay(1.2);
    delayNode.delayTime.value = 0.48;
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 1100;
    delayNode.connect(dlp);
    dlp.connect(fb);
    fb.connect(delayNode);
    dlp.connect(musicMaster);

    scheduleMelancholyNote();
  }

  const SCALE = [293.66, 329.63, 349.23, 440.0, 523.25, 587.33, 659.25]; // D minor 9
  let lastNote = -1;
  function scheduleMelancholyNote() {
    setTimeout(() => {
      if (active && !isHidden && ctx && ctx.state === 'running' && musicVol > 0) {
        let idx;
        do { idx = Math.floor(Math.random() * SCALE.length); } while (idx === lastNote);
        lastNote = idx;
        const freq = SCALE[idx];
        const now = ctx.currentTime;

        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        o1.type = 'sine';
        o2.type = 'triangle';
        o1.frequency.value = freq;
        o2.frequency.value = freq * 2.002;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0004, now + 3.4);

        const g2 = ctx.createGain();
        g2.gain.value = 0.16;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, now);
        lp.frequency.exponentialRampToValueAtTime(420, now + 3.0);

        o1.connect(lp);
        o2.connect(g2);
        g2.connect(lp);
        lp.connect(g);
        g.connect(musicMaster);
        if (delayNode) g.connect(delayNode);

        o1.start(now); o2.start(now);
        o1.stop(now + 3.5); o2.stop(now + 3.5);
      }
      scheduleMelancholyNote();
    }, 3200 + Math.random() * 4400);
  }

  function scheduleDrip() {
    setTimeout(() => {
      if (active && !isHidden && ctx && ctx.state === 'running' && rainLevel > 0 && rainVol > 0) {
        const now = ctx.currentTime;
        const o = ctx.createOscillator(), g = ctx.createGain(), flt = ctx.createBiquadFilter();
        o.type = Math.random() < 0.5 ? 'triangle' : 'sine';
        const f = 420 + Math.random() * 520;
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(f * 0.52, now + 0.032);
        flt.type = 'bandpass'; flt.frequency.value = 1050; flt.Q.value = 1.8;
        g.gain.setValueAtTime(0.014, now);
        g.gain.exponentialRampToValueAtTime(0.0004, now + 0.038);
        o.connect(flt); flt.connect(g); g.connect(rainMaster);
        o.start(now); o.stop(now + 0.045);
      }
      scheduleDrip();
    }, rainLevel === 2 ? (110 + Math.random() * 200) : (260 + Math.random() * 420));
  }

  function init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();

      rainMaster = ctx.createGain();
      rainMaster.gain.value = 0;
      rainMaster.connect(ctx.destination);

      musicMaster = ctx.createGain();
      musicMaster.gain.value = 0;
      musicMaster.connect(ctx.destination);

      const deepSrc = ctx.createBufferSource();
      deepSrc.buffer = makeNoiseBuffer(ctx.sampleRate, 4, 'brown'); deepSrc.loop = true;
      const deepLp = ctx.createBiquadFilter(); deepLp.type = 'lowpass'; deepLp.frequency.value = 440;
      const dg = ctx.createGain(); dg.gain.value = 0.45;
      deepSrc.connect(deepLp); deepLp.connect(dg); dg.connect(rainMaster); deepSrc.start();

      const midSrc = ctx.createBufferSource();
      midSrc.buffer = makeNoiseBuffer(ctx.sampleRate, 4, 'pink'); midSrc.loop = true;
      const midBp = ctx.createBiquadFilter(); midBp.type = 'bandpass'; midBp.frequency.value = 1280; midBp.Q.value = 0.45;
      const midSh = ctx.createBiquadFilter(); midSh.type = 'highshelf'; midSh.frequency.value = 3800; midSh.gain.value = -10;
      const mg = ctx.createGain(); mg.gain.value = 0.28;
      midSrc.connect(midBp); midBp.connect(midSh); midSh.connect(mg); mg.connect(rainMaster); midSrc.start();

      startAmbientMusic();
      scheduleDrip();
    }
    if (ctx.state === 'suspended' && !isHidden) ctx.resume().catch(() => {});
    syncGains(0.8);
  }

  function syncGains(ramp = 0.25) {
    if (!ctx || !rainMaster || !musicMaster) return;
    const lvl = rainLevel === 2 ? 1.0 : rainLevel === 1 ? 0.45 : 0.0;
    const rTarget = (active && !isHidden) ? (rainVol / 8) * 0.48 * lvl : 0;
    const mTarget = (active && !isHidden) ? (musicVol / 8) * 0.72 : 0;
    rainMaster.gain.setTargetAtTime(rTarget, ctx.currentTime, ramp);
    musicMaster.gain.setTargetAtTime(mTarget, ctx.currentTime, ramp);
  }

  // Immediately silence audio when user presses Home / switches apps!
  function onHide() {
    isHidden = true;
    if (ctx && ctx.state === 'running') {
      syncGains(0.05);
      ctx.suspend().catch(() => {});
    }
  }
  function onShow() {
    isHidden = false;
    if (active && ctx) {
      ctx.resume().catch(() => {});
      syncGains(0.4);
    }
  }
  document.addEventListener('visibilitychange', () => { document.hidden ? onHide() : onShow(); });
  window.addEventListener('blur', onHide);
  window.addEventListener('pagehide', onHide);
  window.addEventListener('focus', onShow);

  function click(pitch = 480) {
    if (!active || isHidden || !ctx || ctx.state !== 'running') return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(pitch, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.58, ctx.currentTime + 0.045);
    g.gain.setValueAtTime(0.055, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.055);
  }

  function thunder() {
    if (!active || isHidden || !ctx || ctx.state !== 'running' || rainVol === 0) return;
    const dur = 3.2;
    const buf = ctx.createBuffer(2, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / ctx.sampleRate;
        const env = Math.min(1, t * 7) * Math.exp(-t * 0.85);
        const w = Math.random() * 2 - 1;
        last = (last + 0.05 * w) / 1.05;
        d[i] = last * 3.6 * env;
      }
    }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140;
    const g = ctx.createGain(); g.gain.value = 0.28 * (rainVol / 8);
    src.connect(lp); lp.connect(g); g.connect(ctx.destination); src.start();
  }

  return {
    enable() {
      active = true;
      init();
      return ctx && ctx.state === 'running';
    },
    toggle() {
      active = !active;
      if (active) init(); else syncGains(0.15);
      return active;
    },
    isActive() { return active; },
    setMusicVol(v) { musicVol = Math.max(0, Math.min(8, v)); syncGains(); },
    getMusicVol() { return musicVol; },
    setRainVol(v) { rainVol = Math.max(0, Math.min(8, v)); syncGains(); },
    getRainVol() { return rainVol; },
    setRainLevel(l) { rainLevel = l; syncGains(); },
    click,
    thunder
  };
})();
