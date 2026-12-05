window.OtdelAudio = (() => {
  let ctx = null;
  let rainMaster = null;
  let rainFilter = null;
  let musicMaster = null;
  let sfxMaster = null;
  let active = false;
  let musicVol = 6;
  let rainVol = 3;
  let rainLevel = 2;
  let isHidden = false;
  let indoors = false;
  let inGame = false;

  const XFADE_SEC = 5.5;
  let musicBuf = null;
  let musicLoading = false;
  let currentDeck = null;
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
    if (fadeSec > 0.05) gain.gain.setValueCurveAtTime(FADE_IN_CURVE, startAt, fadeSec);
    else gain.gain.setValueAtTime(1.0, startAt);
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
      .catch(() => { musicLoading = false; });
  }

  function scheduleDrip() {
    setTimeout(() => {
      if (active && !isHidden && !indoors && ctx && ctx.state === 'running' && rainLevel > 0 && rainVol > 0) {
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

      rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = 16000;
      rainMaster.connect(rainFilter);
      rainFilter.connect(ctx.destination);

      musicMaster = ctx.createGain();
      musicMaster.gain.value = 0;
      musicMaster.connect(ctx.destination);

      sfxMaster = ctx.createGain();
      sfxMaster.gain.value = 0.85;
      sfxMaster.connect(ctx.destination);

      clickNoiseBuf = makeNoiseBuffer(ctx.sampleRate, 0.14, 'white');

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
    syncGains(0.5);
  }

  function syncGains(ramp = 0.25) {
    if (!ctx || !rainMaster || !musicMaster) return;
    const lvl = rainLevel === 2 ? 1.0 : rainLevel === 1 ? 0.45 : 0.0;
    const indoorMult = indoors ? 0.34 : 1.0;
    const gameMusicMult = inGame ? 0.42 : 1.0;
    const rTarget = (active && !isHidden) ? (rainVol / 8) * 0.48 * lvl * indoorMult : 0;
    const mTarget = (active && !isHidden) ? (musicVol / 8) * 0.78 * gameMusicMult : 0;
    rainMaster.gain.setTargetAtTime(rTarget, ctx.currentTime, ramp);
    musicMaster.gain.setTargetAtTime(mTarget, ctx.currentTime, ramp);
    if (rainFilter) rainFilter.frequency.setTargetAtTime(indoors ? 480 : 16000, ctx.currentTime, 0.22);
  }

  function onHide() {
    isHidden = true;
    if (ctx && ctx.state === 'running') { syncGains(0.04); ctx.suspend().catch(() => {}); }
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

  function sfx(type = 'tap') {
    try {
      if (navigator.vibrate) navigator.vibrate(type === 'stamp' ? 24 : type === 'start' ? 16 : 8);
    } catch (e) {}
    if (!active || isHidden || !ctx || ctx.state !== 'running' || !sfxMaster) return;
    const now = ctx.currentTime;

    if (type === 'tap' || type === 'back' || type === 'step') {
      const osc = ctx.createOscillator(), og = ctx.createGain();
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
    } else if (type === 'start') {
      const sub = ctx.createOscillator(), sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(115, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.28);
      sg.gain.setValueAtTime(0.18, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      sub.connect(sg); sg.connect(sfxMaster);
      sub.start(now); sub.stop(now + 0.32);
    } else if (type === 'stamp') {
      // Heavy rubber stamp thud on wooden desk
      const sub = ctx.createOscillator(), sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(150, now);
      sub.frequency.exponentialRampToValueAtTime(48, now + 0.09);
      sg.gain.setValueAtTime(0.28, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      sub.connect(sg); sg.connect(sfxMaster);
      sub.start(now); sub.stop(now + 0.12);
      if (clickNoiseBuf) {
        const ns = ctx.createBufferSource(); ns.buffer = clickNoiseBuf;
        const bp = ctx.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 950;
        const ng = ctx.createGain(); ng.gain.setValueAtTime(0.14, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        ns.connect(bp); bp.connect(ng); ng.connect(sfxMaster);
        ns.start(now); ns.stop(now + 0.06);
      }
    } else if (type === 'paper') {
      if (!clickNoiseBuf) return;
      const ns = ctx.createBufferSource(); ns.buffer = clickNoiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.8;
      const ng = ctx.createGain(); ng.gain.setValueAtTime(0.065, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      ns.connect(bp); bp.connect(ng); ng.connect(sfxMaster);
      ns.start(now); ns.stop(now + 0.10);
    } else if (type === 'breaker') {
      // Realistic double-clack Soviet bakelite toggle / mechanical spring snap (filtered noise, no synth beep)
      if (clickNoiseBuf) {
        [0, 0.026].forEach((delay, idx) => {
          const ns = ctx.createBufferSource(); ns.buffer = clickNoiseBuf;
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
          bp.frequency.value = idx === 0 ? 1150 : 2400;
          bp.Q.value = idx === 0 ? 1.8 : 2.6;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(idx === 0 ? 0.24 : 0.18, now + delay);
          ng.gain.exponentialRampToValueAtTime(0.001, now + delay + (idx === 0 ? 0.024 : 0.018));
          ns.connect(bp); bp.connect(ng); ng.connect(sfxMaster);
          ns.start(now + delay); ns.stop(now + delay + 0.03);
        });
      }
      const thud = ctx.createOscillator(), tg = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(120, now);
      thud.frequency.exponentialRampToValueAtTime(42, now + 0.04);
      tg.gain.setValueAtTime(0.16, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      thud.connect(tg); tg.connect(sfxMaster);
      thud.start(now); thud.stop(now + 0.05);
    } else if (type === 'lamp_on') {
      // Subtle fluorescent starter tick + warm 50Hz mains hum
      if (clickNoiseBuf) {
        [0.04, 0.19].forEach((dly) => {
          const ns = ctx.createBufferSource(); ns.buffer = clickNoiseBuf;
          const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3400; hp.Q.value = 3.0;
          const ng = ctx.createGain(); ng.gain.setValueAtTime(0.06, now + dly); ng.gain.exponentialRampToValueAtTime(0.001, now + dly + 0.015);
          ns.connect(hp); hp.connect(ng); ng.connect(sfxMaster);
          ns.start(now + dly); ns.stop(now + dly + 0.02);
        });
      }
      const hum = ctx.createOscillator(), hg = ctx.createGain();
      hum.type = 'sine'; hum.frequency.setValueAtTime(100, now);
      hg.gain.setValueAtTime(0.001, now);
      hg.gain.linearRampToValueAtTime(0.045, now + 0.12);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      hum.connect(hg); hg.connect(sfxMaster);
      hum.start(now); hum.stop(now + 0.68);
    } else if (type === 'flashlight') {
      const osc = ctx.createOscillator(), og = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1150, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.02);
      og.gain.setValueAtTime(0.06, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
      osc.connect(og); og.connect(sfxMaster);
      osc.start(now); osc.stop(now + 0.025);
    } else if (type === 'car_door') {
      // Heavy Soviet UAZ steel door slam (low chassis thump + metal latch clack)
      const thump = ctx.createOscillator(), tg = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(112, now);
      thump.frequency.exponentialRampToValueAtTime(34, now + 0.14);
      tg.gain.setValueAtTime(0.36, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      thump.connect(tg); tg.connect(sfxMaster);
      thump.start(now); thump.stop(now + 0.18);
      if (clickNoiseBuf) {
        const ns = ctx.createBufferSource(); ns.buffer = clickNoiseBuf;
        const lp = ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 780; lp.Q.value = 1.1;
        const ng = ctx.createGain(); ng.gain.setValueAtTime(0.24, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        ns.connect(lp); lp.connect(ng); ng.connect(sfxMaster);
        ns.start(now); ns.stop(now + 0.095);
        const latch = ctx.createBufferSource(); latch.buffer = clickNoiseBuf;
        const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2100; hp.Q.value = 2.4;
        const lg = ctx.createGain(); lg.gain.setValueAtTime(0.14, now + 0.018); lg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        latch.connect(hp); hp.connect(lg); lg.connect(sfxMaster);
        latch.start(now + 0.018); latch.stop(now + 0.05);
      }
    } else if (type === 'door') {
      const osc = ctx.createOscillator(), og = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(115, now + 0.14);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      og.gain.setValueAtTime(0.07, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(lp); lp.connect(og); og.connect(sfxMaster);
      osc.start(now); osc.stop(now + 0.18);
    } else if (type === 'phone_dial') {
      // Soviet rotary handset click + two warm line beeps
      if (clickNoiseBuf) {
        const ns = ctx.createBufferSource(); ns.buffer = clickNoiseBuf;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 2.0;
        const ng = ctx.createGain(); ng.gain.setValueAtTime(0.14, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        ns.connect(bp); bp.connect(ng); ng.connect(sfxMaster);
        ns.start(now); ns.stop(now + 0.035);
      }
      [0.08, 0.36].forEach((dly) => {
        const osc = ctx.createOscillator(), og = ctx.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(425, now + dly);
        og.gain.setValueAtTime(0.001, now + dly);
        og.gain.linearRampToValueAtTime(0.06, now + dly + 0.02);
        og.gain.setValueAtTime(0.06, now + dly + 0.18);
        og.gain.exponentialRampToValueAtTime(0.001, now + dly + 0.21);
        osc.connect(og); og.connect(sfxMaster);
        osc.start(now + dly); osc.stop(now + dly + 0.22);
      });
    } else if (type === 'phone_ring') {
      // Classic Soviet electromechanical desk phone bell trill
      for (let i = 0; i < 12; i++) {
        const dly = i * 0.055;
        const osc = ctx.createOscillator(), og = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(i % 2 === 0 ? 1180 : 1460, now + dly);
        og.gain.setValueAtTime(0.085, now + dly);
        og.gain.exponentialRampToValueAtTime(0.001, now + dly + 0.05);
        osc.connect(og); og.connect(sfxMaster);
        osc.start(now + dly); osc.stop(now + dly + 0.052);
      }
    } else if (type === 'jail_lock') {
      // Heavy steel cell bar slam + deadbolt clack
      const thud = ctx.createOscillator(), tg = ctx.createGain();
      thud.type = 'sine'; thud.frequency.setValueAtTime(140, now); thud.frequency.exponentialRampToValueAtTime(45, now + 0.16);
      tg.gain.setValueAtTime(0.30, now); tg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      thud.connect(tg); tg.connect(sfxMaster);
      thud.start(now); thud.stop(now + 0.20);
      if (clickNoiseBuf) {
        [0, 0.09].forEach((dly, idx) => {
          const ns = ctx.createBufferSource(); ns.buffer = clickNoiseBuf;
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = idx === 0 ? 1500 : 2800; bp.Q.value = 3.2;
          const ng = ctx.createGain(); ng.gain.setValueAtTime(idx === 0 ? 0.22 : 0.18, now + dly);
          ng.gain.exponentialRampToValueAtTime(0.001, now + dly + 0.07);
          ns.connect(bp); bp.connect(ng); ng.connect(sfxMaster);
          ns.start(now + dly); ns.stop(now + dly + 0.08);
        });
      }
    } else if (type === 'footstep_out' || type === 'footstep_in') {
      if (!clickNoiseBuf) return;
      const ns = ctx.createBufferSource(); ns.buffer = clickNoiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = type === 'footstep_out' ? (1600 + Math.random() * 500) : (420 + Math.random() * 140);
      flt.Q.value = type === 'footstep_out' ? 0.9 : 1.5;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(type === 'footstep_out' ? 0.045 : 0.055, now);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + (type === 'footstep_out' ? 0.06 : 0.045));
      ns.connect(flt); flt.connect(ng); ng.connect(sfxMaster);
      ns.start(now); ns.stop(now + 0.07);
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
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = indoors ? 95 : 140;
    const g = ctx.createGain(); g.gain.value = (indoors ? 0.16 : 0.28) * (rainVol / 8);
    src.connect(lp); lp.connect(g); g.connect(ctx.destination); src.start();
  }

  return {
    enable() { active = true; init(); return ctx && ctx.state === 'running'; },
    toggle() { active = !active; if (active) init(); else syncGains(0.15); return active; },
    isActive() { return active; },
    setMusicVol(v) { musicVol = Math.max(0, Math.min(8, v)); syncGains(); },
    getMusicVol() { return musicVol; },
    setRainVol(v) { rainVol = Math.max(0, Math.min(8, v)); syncGains(); },
    getRainVol() { return rainVol; },
    setRainLevel(l) { rainLevel = l; syncGains(); },
    setIndoors(val) { if (indoors !== val) { indoors = val; syncGains(0.25); } },
    setInGame(val) { if (inGame !== val) { inGame = val; if (!val) indoors = false; syncGains(0.35); } },
    click(pitch) { sfx(pitch < 450 ? 'back' : 'tap'); },
    sfx,
    thunder
  };
})();
