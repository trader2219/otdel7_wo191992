window.OtdelAudio = (() => {
  let ctx = null;
  let rainMaster = null;
  let musicMaster = null;
  let sfxMaster = null;
  let active = false;
  let musicVol = 6; // 0..8
  let rainVol = 3;  // 0..8 (soft rain under soundtrack)
  let rainLevel = 2;
  let isHidden = false;

  // Seamless dual-deck crossfade loop state
  const XFADE_SEC = 5.5;
  let musicBuf = null;
  let musicLoading = false;
  let currentDeck = null; // { src, gain }
  let nextXfadeAt = 0;
  let loopMonitor = null;
  let clickNoiseBuf = null;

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
      } else if (kind === 'white') {
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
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

  function makeFadeCurve(fadeIn) {
    const n = 64;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = i / (n - 1);
      // Equal-power sine/cosine curve so volume never dips or spikes during crossfade
      curve[i] = fadeIn ? Math.sin(p * Math.PI * 0.5) : Math.cos(p * Math.PI * 0.5);
    }
    return curve;
  }

  const FADE_IN_CURVE = makeFadeCurve(true);
  const FADE_OUT_CURVE = makeFadeCurve(false);

  function launchDeck(startAt, fadeSec) {
    if (!ctx || !musicBuf || !musicMaster) return;
    const src = ctx.createBufferSource();
    src.buffer = musicBuf;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startAt);
    if (fadeSec > 0.05) {
      gain.gain.setValueCurveAtTime(FADE_IN_CURVE, startAt, fadeSec);
    } else {
      gain.gain.setValueAtTime(1.0, startAt);
    }
    src.connect(gain);
    gain.connect(musicMaster);
    src.start(startAt, 0);

    if (currentDeck) {
      const prev = currentDeck;
      try {
        prev.gain.gain.cancelScheduledValues(startAt);
        prev.gain.gain.setValueAtTime(1.0, startAt);
        prev.gain.gain.setValueCurveAtTime(FADE_OUT_CURVE, startAt, XFADE_SEC);
        prev.src.stop(startAt + XFADE_SEC + 0.15);
      } catch (e) {}
    }

    currentDeck = { src, gain };
    nextXfadeAt = startAt + Math.max(8, musicBuf.duration - XFADE_SEC);
  }

  function startMusicLoopIfReady() {
    if (!ctx || !musicBuf || currentDeck || isHidden) return;
    const now = ctx.currentTime + 0.03;
    launchDeck(now, 1.5);
    if (!loopMonitor) {
      loopMonitor = setInterval(() => {
        if (!ctx || !musicBuf || !currentDeck || isHidden || ctx.state !== 'running') return;
        if (ctx.currentTime >= nextXfadeAt - 0.35) {
          const t = Math.max(ctx.currentTime + 0.02, nextXfadeAt);
          launchDeck(t, XFADE_SEC);
        }
      }, 250);
    }
  }

  function loadMusicTrack() {
    if (musicBuf || musicLoading || !ctx) return;
    musicLoading = true;
    fetch('./assets/menu_theme.mp3?v=6', { cache: 'force-cache' })
      .then((r) => r.arrayBuffer())
      .then((ab) => ctx.decodeAudioData(ab))
      .then((decoded) => {
        musicBuf = decoded;
        musicLoading = false;
        if (active && !isHidden) startMusicLoopIfReady();
      })
      .catch(() => {
        musicLoading = false;
      });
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

      sfxMaster = ctx.createGain();
      sfxMaster.gain.value = 0.85;
      sfxMaster.connect(ctx.destination);

      clickNoiseBuf = makeNoiseBuffer(ctx.sampleRate, 0.08, 'white');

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

      loadMusicTrack();
      scheduleDrip();
    } else if (!musicBuf && !musicLoading) {
      loadMusicTrack();
    }

    if (ctx.state === 'suspended' && !isHidden) ctx.resume().catch(() => {});
    if (musicBuf && !currentDeck && !isHidden) startMusicLoopIfReady();
    syncGains(0.6);
  }

  function syncGains(ramp = 0.25) {
    if (!ctx || !rainMaster || !musicMaster) return;
    const lvl = rainLevel === 2 ? 1.0 : rainLevel === 1 ? 0.45 : 0.0;
    const rTarget = (active && !isHidden) ? (rainVol / 8) * 0.44 * lvl : 0;
    const mTarget = (active && !isHidden) ? (musicVol / 8) * 0.78 : 0;
    rainMaster.gain.setTargetAtTime(rTarget, ctx.currentTime, ramp);
    musicMaster.gain.setTargetAtTime(mTarget, ctx.currentTime, ramp);
  }

  function onHide() {
    isHidden = true;
    if (ctx && ctx.state === 'running') {
      syncGains(0.04);
      ctx.suspend().catch(() => {});
    }
  }
  function onShow() {
    isHidden = false;
    if (active && ctx) {
      ctx.resume().catch(() => {});
      if (musicBuf && !currentDeck) startMusicLoopIfReady();
      syncGains(0.35);
    }
  }
  document.addEventListener('visibilitychange', () => { document.hidden ? onHide() : onShow(); });
  window.addEventListener('blur', onHide);
  window.addEventListener('pagehide', onHide);
  window.addEventListener('focus', onShow);

  // Tactile noir UI SFX (mechanical radio switch / folder tap)
  function sfx(type = 'tap') {
    try {
      if (navigator.vibrate) navigator.vibrate(type === 'start' ? 16 : 8);
    } catch (e) {}
    if (!active || isHidden || !ctx || ctx.state !== 'running' || !sfxMaster) return;
    const now = ctx.currentTime;

    if (type === 'tap' || type === 'back' || type === 'step') {
      // Dry mechanical click body
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      const f0 = type === 'step' ? 540 : type === 'back' ? 210 : 280;
      const f1 = type === 'step' ? 320 : type === 'back' ? 95 : 118;
      const dur = type === 'step' ? 0.022 : 0.036;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
      og.gain.setValueAtTime(type === 'step' ? 0.055 : 0.08, now);
      og.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(og); og.connect(sfxMaster);
      osc.start(now); osc.stop(now + dur + 0.005);

      // Subtle tactile transient tick (filtered noise)
      if (clickNoiseBuf) {
        const ns = ctx.createBufferSource();
        ns.buffer = clickNoiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = type === 'step' ? 2400 : type === 'back' ? 1200 : 1850;
        bp.Q.value = 1.6;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(type === 'step' ? 0.04 : 0.06, now);
        ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.018);
        ns.connect(bp); bp.connect(ng); ng.connect(sfxMaster);
        ns.start(now); ns.stop(now + 0.022);
      }
    } else if (type === 'start') {
      // Deep atmospheric confirm thud + short radio squelch
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(115, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.28);
      sg.gain.setValueAtTime(0.18, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      sub.connect(sg); sg.connect(sfxMaster);
      sub.start(now); sub.stop(now + 0.32);

      if (clickNoiseBuf) {
        const ns = ctx.createBufferSource();
        ns.buffer = clickNoiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 1600; bp.Q.value = 2.4;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.08, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        ns.connect(bp); bp.connect(ng); ng.connect(sfxMaster);
        ns.start(now); ns.stop(now + 0.07);
      }
    }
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
    click(pitch) { sfx(pitch < 450 ? 'back' : 'tap'); },
    sfx,
    thunder
  };
})();
