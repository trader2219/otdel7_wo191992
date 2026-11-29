window.OtdelScene = (() => {
  const cfg = { rainLevel: 2, sirens: true, lightning: true };
  let canvas, ctx, W = 0, H = 0;

  const bg = new Image();
  let bgReady = false;
  bg.onload = () => { bgReady = true; };
  bg.src = './assets/menu_bg.jpg';

  // Physical collision surfaces in normalized image coordinates (matched to menu_bg.jpg!)
  // Each raindrop in mid-layer checks if it hits the UAZ roof, hood, porch awning, or ground puddles!
  function getSurfaceHitY(nx, layer) {
    if (layer === 0) return 0.82 + (nx * 0.06); // far forest ground
    if (layer === 2) return 0.98; // close foreground ground
    // Mid-scene physical surfaces:
    // 1. Corrugated porch awning (sloped)
    if (nx >= 0.575 && nx <= 0.865) {
      const t = (nx - 0.575) / (0.865 - 0.575);
      const awningY = 0.312 - t * 0.125;
      if (Math.random() < 0.65) return { y: awningY, type: 'metal' };
    }
    // 2. UAZ 'Bobik' roof
    if (nx >= 0.405 && nx <= 0.590) {
      return { y: 0.494 + (nx - 0.405) * 0.04, type: 'metal' };
    }
    // 3. UAZ 'Bobik' hood
    if (nx >= 0.590 && nx <= 0.678) {
      return { y: 0.598 + (nx - 0.590) * 0.18, type: 'metal' };
    }
    // 4. Wet asphalt & puddles
    return { y: 0.77 + Math.random() * 0.20, type: 'puddle' };
  }

  function spawnDrop(layer, randomY = false) {
    const nx = Math.random() * 1.25 - 0.10;
    const hit = getSurfaceHitY(nx, layer);
    const targetY = typeof hit === 'number' ? hit : hit.y;
    const hitType = typeof hit === 'number' ? 'ground' : hit.type;
    return {
      nx,
      ny: randomY ? Math.random() * targetY : -0.05 - Math.random() * 0.25,
      targetY,
      hitType,
      layer,
      spd: layer === 0 ? (0.48 + Math.random() * 0.15) : layer === 1 ? (0.86 + Math.random() * 0.24) : (1.35 + Math.random() * 0.35),
      len: layer === 0 ? 0.014 : layer === 1 ? 0.028 : 0.048
    };
  }

  const drops = [];
  for (let i = 0; i < 110; i++) drops.push(spawnDrop(0, true));
  for (let i = 0; i < 145; i++) drops.push(spawnDrop(1, true));
  for (let i = 0; i < 40; i++) drops.push(spawnDrop(2, true));

  // Micro-splashes bouncing off UAZ roof, hood & porch metal!
  const splashes = [];
  // Concentric water ripples on wet puddles
  const ripples = [];
  // Heavy drops dripping off the rusted porch awning edge
  const awningDrips = Array.from({ length: 10 }, () => ({
    t: Math.random(),
    nx: 0.58 + Math.random() * 0.21,
    ny: 0,
    vy: 0,
    falling: false,
    wait: Math.random() * 2.5
  }));

  // Drifting forest mist
  const mist = Array.from({ length: 6 }, (_, i) => ({
    x: (i / 6) * 1.2 - 0.1,
    y: 0.52 + (i % 3) * 0.08,
    r: 0.16 + (i % 3) * 0.05,
    spd: 0.007 + (i % 3) * 0.003,
    a: 0.05 + (i % 2) * 0.025
  }));

  const lightState = {
    rightWinOn: true,
    rightWinA: 1,
    nextWinToggle: 4.0,
    lightning: 0,
    nextLightning: 9.0
  };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, W, H);

    // Subtle living handheld camera breath (removes static-picture feel)
    const camDriftX = Math.sin(now * 0.00045) * 6;
    const camDriftY = Math.cos(now * 0.00032) * 3.5;

    const ia = 1376 / 768;
    const pad = 16;
    const vw = W + pad * 2, vh = H + pad * 2;
    let dw, dh;
    if (vw / vh > ia) { dw = vw; dh = vw / ia; } else { dh = vh; dw = vh * ia; }
    const ox = (W - dw) / 2 + camDriftX;
    const oy = (H - dh) / 2 + camDriftY;
    const tx = (n) => ox + n * dw;
    const ty = (n) => oy + n * dh;

    // 1. Crisp 4K-style Outpost & UAZ Background
    if (bgReady) ctx.drawImage(bg, ox, oy, dw, dh);

    // 2. Dynamic Right Window Light (clicks ON / OFF like someone inside)
    lightState.nextWinToggle -= dt;
    if (lightState.nextWinToggle <= 0) {
      lightState.rightWinOn = !lightState.rightWinOn;
      lightState.nextWinToggle = 4.5 + Math.random() * 6.5;
    }
    lightState.rightWinA += ((lightState.rightWinOn ? 1 : 0) - lightState.rightWinA) * Math.min(1, dt * 8);
    if (lightState.rightWinA < 0.98) {
      // Dim right window when turned off
      ctx.fillStyle = `rgba(6, 10, 16, ${0.72 * (1 - lightState.rightWinA)})`;
      ctx.fillRect(tx(0.928), ty(0.34), dw * 0.052, dh * 0.22);
    }

    // 3. Porch Bulb Breathing Glow & Volumetric Cone
    const bulbX = tx(0.724), bulbY = ty(0.334);
    const flicker = 0.90 + Math.sin(now * 0.008) * 0.05 + (Math.sin(now * 0.047) > 0.97 ? -0.16 : 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bglow = ctx.createRadialGradient(bulbX, bulbY, 2, bulbX, bulbY, dw * 0.11);
    bglow.addColorStop(0, `rgba(255, 215, 130, ${0.38 * flicker})`);
    bglow.addColorStop(0.4, `rgba(245, 160, 45, ${0.14 * flicker})`);
    bglow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bglow;
    ctx.beginPath(); ctx.arc(bulbX, bulbY, dw * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 4. UAZ 'Bobik' Flashing Red & Blue Sirens + Realistic Puddle Reflections
    let redOn = 0, blueOn = 0;
    if (cfg.sirens) {
      const cyc = (now % 920) / 920;
      redOn = (cyc < 0.13 || (cyc > 0.21 && cyc < 0.34)) ? 1 : 0.08;
      blueOn = ((cyc > 0.50 && cyc < 0.63) || (cyc > 0.71 && cyc < 0.84)) ? 1 : 0.08;

      const rx = tx(0.494), ry = ty(0.486);
      const bx = tx(0.530), by = ty(0.489);

      // Pure optical volumetric siren bloom + anamorphic flare + wet hood/wall/puddle bounce (zero flat 2D boxes!)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (redOn > 0.2) {
        // Hot optical core + atmospheric mist bloom
        const g = ctx.createRadialGradient(rx, ry, 0, rx, ry, dw * 0.17);
        g.addColorStop(0, `rgba(255, 225, 220, ${0.85 * redOn})`);
        g.addColorStop(0.06, `rgba(255, 58, 48, ${0.65 * redOn})`);
        g.addColorStop(0.26, `rgba(210, 32, 32, ${0.20 * redOn})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(rx, ry, dw * 0.17, 0, Math.PI * 2); ctx.fill();

        // Subtle anamorphic cinema lens streak
        const fg = ctx.createLinearGradient(rx - dw * 0.09, ry, rx + dw * 0.09, ry);
        fg.addColorStop(0, 'rgba(255,50,50,0)');
        fg.addColorStop(0.5, `rgba(255,120,110,${0.38 * redOn})`);
        fg.addColorStop(1, 'rgba(255,50,50,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(rx - dw * 0.09, ry - 1.5, dw * 0.18, 3);

        // Bounce light onto wet UAZ hood & puddle
        const hg = ctx.createRadialGradient(tx(0.61), ty(0.61), 2, tx(0.61), ty(0.61), dw * 0.08);
        hg.addColorStop(0, `rgba(255, 70, 60, ${0.18 * redOn})`); hg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(tx(0.61), ty(0.61), dw * 0.08, dh * 0.03, 0.1, 0, Math.PI * 2); ctx.fill();

        const pg = ctx.createRadialGradient(tx(0.49), ty(0.87), 3, tx(0.49), ty(0.87), dw * 0.16);
        pg.addColorStop(0, `rgba(239, 68, 68, ${0.22 * redOn})`); pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(tx(0.49), ty(0.87), dw * 0.16, dh * 0.055, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (blueOn > 0.2) {
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, dw * 0.18);
        g.addColorStop(0, `rgba(225, 242, 255, ${0.88 * blueOn})`);
        g.addColorStop(0.06, `rgba(60, 155, 255, ${0.68 * blueOn})`);
        g.addColorStop(0.28, `rgba(30, 95, 230, ${0.22 * blueOn})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(bx, by, dw * 0.18, 0, Math.PI * 2); ctx.fill();

        const fg = ctx.createLinearGradient(bx - dw * 0.095, by, bx + dw * 0.095, by);
        fg.addColorStop(0, 'rgba(60,155,255,0)');
        fg.addColorStop(0.5, `rgba(130,205,255,${0.42 * blueOn})`);
        fg.addColorStop(1, 'rgba(60,155,255,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(bx - dw * 0.095, by - 1.5, dw * 0.19, 3);

        // Bounce light onto wet brick wall & puddle
        const wg = ctx.createRadialGradient(tx(0.56), ty(0.42), 4, tx(0.56), ty(0.42), dw * 0.11);
        wg.addColorStop(0, `rgba(60, 150, 255, ${0.14 * blueOn})`); wg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(tx(0.56), ty(0.42), dw * 0.11, 0, Math.PI * 2); ctx.fill();

        const pg = ctx.createRadialGradient(tx(0.58), ty(0.88), 3, tx(0.58), ty(0.88), dw * 0.16);
        pg.addColorStop(0, `rgba(59, 130, 246, ${0.25 * blueOn})`); pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(tx(0.58), ty(0.88), dw * 0.16, dh * 0.055, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 5. Drifting Forest Mist
    ctx.save();
    for (const m of mist) {
      m.x += m.spd * dt;
      if (m.x > 1.2) m.x = -0.25;
      const mx = tx(m.x), my = ty(m.y), mr = m.r * dw;
      const g = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
      g.addColorStop(0, `rgba(155, 185, 215, ${m.a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(mx, my, mr * 1.5, mr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 6. Distant Lightning
    if (cfg.lightning && cfg.rainLevel > 0) {
      lightState.nextLightning -= dt;
      if (lightState.nextLightning <= 0) {
        lightState.lightning = 0.48;
        lightState.nextLightning = 10 + Math.random() * 14;
        setTimeout(() => { lightState.lightning = Math.max(lightState.lightning, 0.3); }, 130);
        setTimeout(() => window.OtdelAudio.thunder(), 420);
      }
      if (lightState.lightning > 0.01) {
        ctx.fillStyle = `rgba(195, 222, 255, ${lightState.lightning})`;
        ctx.fillRect(0, 0, W, H * 0.58);
        lightState.lightning *= Math.pow(0.025, dt);
      }
    }

    // 7. Physical 3D-Perspective Rain + Roof/Hood Splashes + Puddle Ripples + Awning Drips
    if (cfg.rainLevel > 0) {
      const wind = -0.11;
      const ratio = cfg.rainLevel === 2 ? 1.0 : 0.42;
      const activeCount = Math.floor(drops.length * ratio);
      ctx.lineCap = 'round';

      for (let i = 0; i < activeCount; i++) {
        const d = drops[i];
        d.ny += d.spd * dt;
        d.nx += wind * d.spd * dt;

        // Check surface impact!
        if (d.ny >= d.targetY) {
          const hitX = tx(d.nx), hitY = ty(d.targetY);
          if (d.hitType === 'metal' && splashes.length < 70) {
            // 2-3 micro-droplets bouncing off the UAZ roof, hood, or tin awning!
            for (let k = 0; k < 2; k++) {
              splashes.push({
                x: hitX, y: hitY,
                vx: (Math.random() - 0.5) * 42,
                vy: -22 - Math.random() * 34,
                life: 0.24 + Math.random() * 0.14,
                max: 0.36
              });
            }
          } else if (d.hitType === 'puddle' && ripples.length < 42) {
            ripples.push({
              x: hitX, y: hitY,
              r: 1.5, maxR: 7 + Math.random() * 11,
              life: 1.0,
              tint: (d.nx > 0.42 && d.nx < 0.66 && cfg.sirens)
                ? (redOn > 0.5 ? 'rgba(255,150,150,' : blueOn > 0.5 ? 'rgba(140,195,255,' : 'rgba(186,224,255,')
                : (d.nx > 0.65 ? 'rgba(255,215,155,' : 'rgba(186,224,255,')
            });
          }
          // Respawn raindrop
          drops[i] = spawnDrop(d.layer, false);
          continue;
        }

        // Dynamic light illumination on raindrop!
        const sx = tx(d.nx), sy = ty(d.ny);
        const ex = tx(d.nx + wind * d.len), ey = ty(d.ny + d.len);
        let col = d.layer === 0 ? 'rgba(175, 205, 235, 0.14)' : d.layer === 1 ? 'rgba(195, 224, 250, 0.28)' : 'rgba(210, 235, 255, 0.38)';

        // Raindrops passing near porch lamp or overhead streetlight catch warm golden glow!
        if (d.layer === 1) {
          const distBulb = Math.hypot(d.nx - 0.72, d.ny - 0.35);
          const distStreet = Math.hypot(d.nx - 0.67, d.ny - 0.12);
          if (distBulb < 0.13 || distStreet < 0.16) {
            col = 'rgba(255, 222, 160, 0.44)';
          } else if (cfg.sirens && Math.hypot(d.nx - 0.51, d.ny - 0.49) < 0.14) {
            if (redOn > 0.5) col = 'rgba(255, 130, 130, 0.48)';
            else if (blueOn > 0.5) col = 'rgba(130, 195, 255, 0.48)';
          }
        }

        ctx.strokeStyle = col;
        ctx.lineWidth = d.layer === 2 ? 1.5 : d.layer === 1 ? 1.15 : 0.85;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      }

      // Update & draw bouncing roof/hood splash droplets
      ctx.fillStyle = 'rgba(215, 238, 255, 0.65)';
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 170 * dt; // gravity
        s.life -= dt;
        if (s.life <= 0) { splashes.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, s.life / s.max);
        ctx.beginPath(); ctx.arc(s.x, s.y, 1.35, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Update & draw perspective puddle ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.r += dt * 24;
        r.life -= dt * 2.2;
        if (r.life <= 0 || r.r > r.maxR) { ripples.splice(i, 1); continue; }
        ctx.strokeStyle = `${r.tint}${(r.life * 0.42).toFixed(2)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.r, r.r * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Heavy drops dripping off the corrugated porch awning edge
      ctx.fillStyle = 'rgba(255, 224, 170, 0.55)';
      for (const dr of awningDrips) {
        if (!dr.falling) {
          dr.wait -= dt;
          if (dr.wait <= 0) {
            dr.falling = true;
            dr.nx = 0.58 + Math.random() * 0.20;
            const frac = (dr.nx - 0.575) / (0.865 - 0.575);
            dr.ny = 0.312 - frac * 0.125;
            dr.vy = 0.08;
          }
        } else {
          dr.vy += 1.6 * dt;
          dr.ny += dr.vy * dt;
          const x = tx(dr.nx), y = ty(dr.ny);
          ctx.beginPath(); ctx.ellipse(x, y, 1.4, 3.2, 0, 0, Math.PI * 2); ctx.fill();
          if (dr.ny > 0.72) {
            dr.falling = false;
            dr.wait = 0.4 + Math.random() * 2.0;
          }
        }
      }
    }

    requestAnimationFrame(tick);
  }

  return {
    start(canvasEl) {
      canvas = canvasEl; ctx = canvas.getContext('2d');
      window.addEventListener('resize', resize);
      resize();
      requestAnimationFrame(tick);
    },
    cfg
  };
})();