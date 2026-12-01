window.OtdelScene = (() => {
  const cfg = { rainLevel: 2, sirens: true, headlights: true, lightning: true };
  let canvas, ctx, W = 0, H = 0;
  let zoomBoost = 1.0, targetZoom = 1.0;

  const bg = new Image();
  let bgReady = false;
  bg.onload = () => { bgReady = true; };
  bg.src = './assets/menu_bg.jpg?v=3';

  function getSurfaceHitY(nx, layer) {
    if (layer === 0) return 0.82 + (nx * 0.06);
    if (layer === 2) return 0.98;
    if (nx >= 0.595 && nx <= 0.855) {
      const t = (nx - 0.595) / (0.855 - 0.595);
      if (Math.random() < 0.60) return { y: 0.305 - t * 0.118, type: 'metal' };
    }
    if (nx >= 0.434 && nx <= 0.580) return { y: 0.496 + (nx - 0.434) * 0.035, type: 'metal' };
    if (nx >= 0.602 && nx <= 0.668) return { y: 0.606 + (nx - 0.602) * 0.16, type: 'metal' };
    if (nx >= 0.36 && nx <= 0.79) return { y: 0.83 + Math.random() * 0.13, type: 'puddle' };
    return { y: 0.78 + Math.random() * 0.18, type: 'ground' };
  }

  function spawnDrop(layer, randomY = false) {
    const nx = Math.random() * 1.25 - 0.10;
    const hit = getSurfaceHitY(nx, layer);
    const targetY = typeof hit === 'number' ? hit : hit.y;
    const hitType = typeof hit === 'number' ? 'ground' : hit.type;
    return {
      nx, ny: randomY ? Math.random() * targetY : -0.05 - Math.random() * 0.25,
      targetY, hitType, layer,
      spd: layer === 0 ? (0.48 + Math.random() * 0.15) : layer === 1 ? (0.86 + Math.random() * 0.24) : (1.35 + Math.random() * 0.35),
      len: layer === 0 ? 0.014 : layer === 1 ? 0.028 : 0.048
    };
  }

  const drops = [];
  for (let i = 0; i < 110; i++) drops.push(spawnDrop(0, true));
  for (let i = 0; i < 145; i++) drops.push(spawnDrop(1, true));
  for (let i = 0; i < 40; i++) drops.push(spawnDrop(2, true));

  const splashes = [];
  const ripples = [];
  const awningDrips = Array.from({ length: 10 }, () => ({
    nx: 0.58 + Math.random() * 0.21, ny: 0, vy: 0, falling: false, wait: Math.random() * 2.5
  }));
  const mist = Array.from({ length: 6 }, (_, i) => ({
    x: (i / 6) * 1.2 - 0.1, y: 0.52 + (i % 3) * 0.08,
    r: 0.16 + (i % 3) * 0.05, spd: 0.007 + (i % 3) * 0.003, a: 0.05 + (i % 2) * 0.025
  }));
  const lightState = {
    rightWinOn: true,
    rightWinA: 1,
    nextWinToggle: 4.5,
    lightning: 0,
    lightningX: 0.34,
    nextLightning: 10.0
  };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.fillStyle = '#05070b';
    ctx.fillRect(0, 0, W, H);

    // Living cinematic breathing camera
    zoomBoost += (targetZoom - zoomBoost) * Math.min(1, dt * 2.5);
    const breathZoom = 1.020 + Math.sin(now * 0.00028) * 0.015;
    const totalZoom = zoomBoost * breathZoom;
    const camDriftX = Math.sin(now * 0.00031) * 10.0 + Math.cos(now * 0.00017) * 4.5;
    const camDriftY = Math.cos(now * 0.00024) * 5.8;

    const ia = 1376 / 768;
    const pad = 28;
    const vw = (W + pad * 2) * totalZoom, vh = (H + pad * 2) * totalZoom;
    let dw, dh;
    if (vw / vh > ia) { dw = vw; dh = vw / ia; } else { dh = vh; dw = vh * ia; }

    const aspect = W / Math.max(1, H);
    const shiftX = aspect > 1.85 ? W * 0.04 : 0;
    const ox = (W - dw) / 2 + shiftX + camDriftX;
    const oy = (H - dh) / 2 + camDriftY;
    const tx = (n) => ox + n * dw;
    const ty = (n) => oy + n * dh;

    // 1. Background
    if (bgReady) ctx.drawImage(bg, ox, oy, dw, dh);

    // 2. Right window switching
    lightState.nextWinToggle -= dt;
    if (lightState.nextWinToggle <= 0) {
      lightState.rightWinOn = !lightState.rightWinOn;
      lightState.nextWinToggle = 5 + Math.random() * 7;
    }
    lightState.rightWinA += ((lightState.rightWinOn ? 1 : 0) - lightState.rightWinA) * Math.min(1, dt * 7);
    if (lightState.rightWinA < 0.98) {
      ctx.fillStyle = `rgba(5, 8, 14, ${0.72 * (1 - lightState.rightWinA)})`;
      ctx.fillRect(tx(0.928), ty(0.34), dw * 0.052, dh * 0.22);
    }

    // 3. Porch Bulb + Headlights + Realistic Rotating Blue Beacon
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const bulbX = tx(0.724), bulbY = ty(0.334);
    const flicker = 0.92 + Math.sin(now * 0.008) * 0.05;
    const bglow = ctx.createRadialGradient(bulbX, bulbY, 2, bulbX, bulbY, dw * 0.11);
    bglow.addColorStop(0, `rgba(255, 215, 130, ${0.34 * flicker})`);
    bglow.addColorStop(0.4, `rgba(245, 160, 45, ${0.12 * flicker})`);
    bglow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bglow; ctx.beginPath(); ctx.arc(bulbX, bulbY, dw * 0.11, 0, Math.PI * 2); ctx.fill();

    if (cfg.headlights) {
      for (const [hx, hy] of [[0.597, 0.654], [0.678, 0.646]]) {
        const x = tx(hx), y = ty(hy);
        const cg = ctx.createRadialGradient(x, y, 0, x, y, dw * 0.022);
        cg.addColorStop(0, 'rgba(255, 245, 215, 0.68)');
        cg.addColorStop(0.4, 'rgba(255, 215, 140, 0.20)');
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(x, y, dw * 0.022, 0, Math.PI * 2); ctx.fill();

        const bx = x + dw * 0.048, by = y + dh * 0.075;
        const beam = ctx.createRadialGradient(bx, by, 2, bx, by, dw * 0.11);
        beam.addColorStop(0, 'rgba(255, 232, 180, 0.13)');
        beam.addColorStop(0.45, 'rgba(255, 218, 150, 0.05)');
        beam.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.ellipse(bx, by, dw * 0.095, dh * 0.065, 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    let bluePeak = 0;
    if (cfg.sirens) {
      const rot = (now * 0.0068) % (Math.PI * 2);
      const facing = Math.max(0, Math.sin(rot));
      bluePeak = 0.16 + Math.pow(facing, 4) * 0.84;

      const bx = tx(0.5295), by = ty(0.459);

      const core = ctx.createRadialGradient(bx, by, 0, bx, by, dw * 0.032);
      core.addColorStop(0, `rgba(225, 246, 255, ${0.95 * bluePeak})`);
      core.addColorStop(0.35, `rgba(50, 155, 255, ${0.72 * bluePeak})`);
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core; ctx.beginPath(); ctx.arc(bx, by, dw * 0.032, 0, Math.PI * 2); ctx.fill();

      const halo = ctx.createRadialGradient(bx, by, 2, bx, by, dw * 0.16);
      halo.addColorStop(0, `rgba(55, 155, 255, ${0.38 * bluePeak})`);
      halo.addColorStop(0.35, `rgba(25, 95, 220, ${0.15 * bluePeak})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(bx, by, dw * 0.16, 0, Math.PI * 2); ctx.fill();

      if (bluePeak > 0.45) {
        const streakA = (bluePeak - 0.45) / 0.55;
        const fg = ctx.createLinearGradient(bx - dw * 0.085, by, bx + dw * 0.085, by);
        fg.addColorStop(0, 'rgba(55,155,255,0)');
        fg.addColorStop(0.5, `rgba(155,220,255,${0.42 * streakA})`);
        fg.addColorStop(1, 'rgba(55,155,255,0)');
        ctx.fillStyle = fg; ctx.fillRect(bx - dw * 0.085, by - 1.2, dw * 0.17, 2.4);
      }

      const px = tx(0.54), py = ty(0.87);
      const pg = ctx.createRadialGradient(px, py, 3, px, py, dw * 0.15);
      pg.addColorStop(0, `rgba(45, 130, 245, ${0.24 * bluePeak})`);
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(px, py, dw * 0.15, dh * 0.05, 0, 0, Math.PI * 2); ctx.fill();

      const wx = tx(0.57), wy = ty(0.43);
      const wg = ctx.createRadialGradient(wx, wy, 4, wx, wy, dw * 0.13);
      wg.addColorStop(0, `rgba(50, 140, 255, ${0.15 * bluePeak})`);
      wg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(wx, wy, dw * 0.13, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 4. Forest Mist
    ctx.save();
    for (const m of mist) {
      m.x += m.spd * dt; if (m.x > 1.2) m.x = -0.25;
      const mx = tx(m.x), my = ty(m.y), mr = m.r * dw;
      const g = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
      g.addColorStop(0, `rgba(155, 185, 215, ${m.a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(mx, my, mr * 1.5, mr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 5. Realistic Distant Sheet Lightning (feathered sky bloom + soft full-scene flash, ZERO hard edge)
    if (cfg.lightning && cfg.rainLevel > 0) {
      lightState.nextLightning -= dt;
      if (lightState.nextLightning <= 0) {
        lightState.lightning = 0.55;
        lightState.lightningX = 0.24 + Math.random() * 0.24; // over the dark forest sky
        lightState.nextLightning = 11 + Math.random() * 14;
        setTimeout(() => { lightState.lightning = Math.max(lightState.lightning, 0.34); }, 135);
        setTimeout(() => window.OtdelAudio.thunder(), 420);
      }
      if (lightState.lightning > 0.008) {
        const L = lightState.lightning;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        // Cloud sky bloom radiating softly from behind the trees
        const lx = W * lightState.lightningX;
        const ly = H * 0.04;
        const rad = Math.max(W, H) * 0.85;
        const sky = ctx.createRadialGradient(lx, ly, 10, lx, ly, rad);
        sky.addColorStop(0, `rgba(210, 232, 255, ${(L * 0.62).toFixed(3)})`);
        sky.addColorStop(0.28, `rgba(155, 195, 245, ${(L * 0.30).toFixed(3)})`);
        sky.addColorStop(0.65, `rgba(110, 150, 210, ${(L * 0.09).toFixed(3)})`);
        sky.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Gentle vertical ambient wash across the whole scene so ground/puddle catch the flash too
        const wash = ctx.createLinearGradient(0, 0, 0, H);
        wash.addColorStop(0, `rgba(190, 218, 255, ${(L * 0.22).toFixed(3)})`);
        wash.addColorStop(0.55, `rgba(160, 195, 240, ${(L * 0.10).toFixed(3)})`);
        wash.addColorStop(1, `rgba(120, 160, 215, ${(L * 0.05).toFixed(3)})`);
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, W, H);

        ctx.restore();
        lightState.lightning *= Math.pow(0.025, dt);
      }
    }

    // 6. Physical Rain + Roof/Hood Splashes + Puddle Ripples + Awning Drips
    if (cfg.rainLevel > 0) {
      const wind = -0.11;
      const activeCount = Math.floor(drops.length * (cfg.rainLevel === 2 ? 1.0 : 0.42));
      ctx.lineCap = 'round';
      for (let i = 0; i < activeCount; i++) {
        const d = drops[i];
        d.ny += d.spd * dt; d.nx += wind * d.spd * dt;
        if (d.ny >= d.targetY) {
          const hitX = tx(d.nx), hitY = ty(d.targetY);
          if (d.hitType === 'metal' && splashes.length < 70) {
            for (let k = 0; k < 2; k++) {
              splashes.push({ x: hitX, y: hitY, vx: (Math.random() - 0.5) * 42, vy: -22 - Math.random() * 32, life: 0.24 + Math.random() * 0.14, max: 0.36 });
            }
          } else if (d.hitType === 'puddle' && ripples.length < 42) {
            ripples.push({
              x: hitX, y: hitY, r: 1.5, maxR: 7 + Math.random() * 11, life: 1.0,
              tint: (d.nx > 0.44 && d.nx < 0.65 && bluePeak > 0.4) ? 'rgba(130,195,255,' : (d.nx > 0.66 ? 'rgba(255,215,155,' : 'rgba(186,224,255,')
            });
          }
          drops[i] = spawnDrop(d.layer, false);
          continue;
        }
        const sx = tx(d.nx), sy = ty(d.ny), ex = tx(d.nx + wind * d.len), ey = ty(d.ny + d.len);
        let col = d.layer === 0 ? 'rgba(175,205,235,0.13)' : d.layer === 1 ? 'rgba(195,224,250,0.26)' : 'rgba(210,235,255,0.36)';
        if (d.layer === 1) {
          if (Math.hypot(d.nx - 0.72, d.ny - 0.35) < 0.13 || Math.hypot(d.nx - 0.67, d.ny - 0.12) < 0.16) col = 'rgba(255,222,160,0.42)';
          else if (cfg.sirens && bluePeak > 0.45 && Math.hypot(d.nx - 0.53, d.ny - 0.46) < 0.14) col = 'rgba(130,195,255,0.48)';
        }
        ctx.strokeStyle = col;
        ctx.lineWidth = d.layer === 2 ? 1.45 : d.layer === 1 ? 1.1 : 0.85;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      }

      ctx.fillStyle = 'rgba(200, 224, 245, 0.34)';
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i]; s.x += s.vx * 0.65 * dt; s.y += s.vy * 0.65 * dt; s.vy += 155 * dt; s.life -= dt;
        if (s.life <= 0) { splashes.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, (s.life / s.max) * 0.65);
        ctx.beginPath(); ctx.arc(s.x, s.y, 0.85, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i]; r.r += dt * 24; r.life -= dt * 2.2;
        if (r.life <= 0 || r.r > r.maxR) { ripples.splice(i, 1); continue; }
        ctx.strokeStyle = `${r.tint}${(r.life * 0.40).toFixed(2)})`; ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.28, 0, 0, Math.PI * 2); ctx.stroke();
      }

      ctx.fillStyle = 'rgba(255, 224, 170, 0.52)';
      for (const dr of awningDrips) {
        if (!dr.falling) {
          dr.wait -= dt;
          if (dr.wait <= 0) {
            dr.falling = true; dr.nx = 0.58 + Math.random() * 0.20;
            dr.ny = 0.312 - ((dr.nx - 0.575) / (0.865 - 0.575)) * 0.125; dr.vy = 0.08;
          }
        } else {
          dr.vy += 1.6 * dt; dr.ny += dr.vy * dt;
          ctx.beginPath(); ctx.ellipse(tx(dr.nx), ty(dr.ny), 1.35, 3.0, 0, 0, Math.PI * 2); ctx.fill();
          if (dr.ny > 0.72) { dr.falling = false; dr.wait = 0.4 + Math.random() * 2.0; }
        }
      }
    }

    requestAnimationFrame(tick);
  }

  return {
    start(el) { canvas = el; ctx = canvas.getContext('2d'); window.addEventListener('resize', resize); resize(); requestAnimationFrame(tick); },
    zoomToDoor() { targetZoom = 1.24; },
    resetZoom() { targetZoom = 1.0; },
    cfg
  };
})();
