window.OtdelScene = (() => {
  const cfg = { rainLevel: 2, sirens: true, lightning: true };
  let canvas, ctx, W = 0, H = 0;
  const bg = new Image();
  let bgReady = false;
  bg.onload = () => { bgReady = true; };
  bg.src = './assets/menu_bg.jpg';

  const drops = Array.from({ length: 230 }, (_, i) => {
    const l = i < 105 ? 0 : i < 180 ? 1 : 2;
    return { x: Math.random() * 1.3 - 0.15, y: Math.random(), l, len: l === 0 ? 10 : l === 1 ? 18 : 26, spd: l === 0 ? 0.55 : l === 1 ? 0.92 : 1.32, a: l === 0 ? 0.14 : l === 1 ? 0.24 : 0.4 };
  });
  const splashes = [];
  const win = { on: false, a: 0, timer: 2.5, lgt: 0, nextL: 8.5 };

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
    ctx.fillStyle = '#090c10';
    ctx.fillRect(0, 0, W, H);

    const ia = 1280 / 720, va = W / H;
    let dw, dh;
    if (va > ia) { dw = W; dh = W / ia; } else { dh = H; dw = H * ia; }
    const ox = (W - dw) / 2, oy = (H - dh) / 2;
    const tx = (n) => ox + n * dw, ty = (n) => oy + n * dh;

    if (bgReady) ctx.drawImage(bg, ox, oy, dw, dh);

    // Outpost window light switching
    win.timer -= dt;
    if (win.timer <= 0) { win.on = !win.on; win.timer = 4 + Math.random() * 5.5; }
    win.a += ((win.on ? 1 : 0) - win.a) * Math.min(1, dt * 6);
    if (win.a > 0.02) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const wx = tx(0.583), wy = ty(0.568);
      ctx.fillStyle = `rgba(255,190,92,${0.42 * win.a})`;
      ctx.fillRect(wx - dw * 0.015, wy - dh * 0.044, dw * 0.03, dh * 0.088);
      const g = ctx.createRadialGradient(wx, wy, 3, wx, wy, dw * 0.08);
      g.addColorStop(0, `rgba(255,185,80,${0.34 * win.a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(wx, wy, dw * 0.08, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // UAZ Sirens + puddle reflections
    if (cfg.sirens) {
      const cyc = (now % 900) / 900;
      const rI = (cyc < 0.14 || (cyc > 0.22 && cyc < 0.36)) ? 1 : 0.12;
      const bI = ((cyc > 0.50 && cyc < 0.64) || (cyc > 0.72 && cyc < 0.86)) ? 1 : 0.12;
      const rx = tx(0.806), ry = ty(0.576), bx = tx(0.834), by = ty(0.578);
      ctx.save();
      ctx.fillStyle = '#0f172a'; ctx.fillRect(rx - 8, ry - 4, (bx - rx) + 16, 7);
      ctx.fillStyle = rI > 0.5 ? '#ff3b3b' : '#5c1414'; ctx.fillRect(rx - 6, ry - 3, (bx - rx) * 0.48, 5);
      ctx.fillStyle = bI > 0.5 ? '#3b9eff' : '#12295c'; ctx.fillRect(bx - (bx - rx) * 0.42, by - 3, (bx - rx) * 0.48, 5);
      ctx.globalCompositeOperation = 'lighter';
      if (rI > 0.2) {
        const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, dw * 0.14);
        g.addColorStop(0, `rgba(255,65,65,${0.7 * rI})`); g.addColorStop(0.3, `rgba(239,68,68,${0.25 * rI})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(rx, ry, dw * 0.14, 0, Math.PI * 2); ctx.fill();
      }
      if (bI > 0.2) {
        const g = ctx.createRadialGradient(bx, by, 2, bx, by, dw * 0.15);
        g.addColorStop(0, `rgba(75,165,255,${0.72 * bI})`); g.addColorStop(0.3, `rgba(59,130,246,${0.26 * bI})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, dw * 0.15, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // Lightning
    if (cfg.lightning && cfg.rainLevel > 0) {
      win.nextL -= dt;
      if (win.nextL <= 0) {
        win.lgt = 0.52; win.nextL = 9 + Math.random() * 14;
        setTimeout(() => window.OtdelAudio.thunder(), 360);
      }
      if (win.lgt > 0.01) {
        ctx.fillStyle = `rgba(190,220,255,${win.lgt})`;
        ctx.fillRect(0, 0, W, H * 0.55);
        win.lgt *= Math.pow(0.03, dt);
      }
    }

    // Rain
    if (cfg.rainLevel > 0) {
      const cnt = cfg.rainLevel === 2 ? drops.length : Math.floor(drops.length * 0.42);
      ctx.lineCap = 'round';
      for (let i = 0; i < cnt; i++) {
        const d = drops[i];
        d.y += d.spd * dt; d.x -= d.spd * 0.14 * dt;
        if (d.y > 1.05) {
          d.y = -0.05; d.x = Math.random() * 1.3 - 0.1;
          if (d.l === 2 && Math.random() < 0.34 && splashes.length < 32) {
            splashes.push({ x: (0.28 + Math.random() * 0.68) * W, y: (0.74 + Math.random() * 0.22) * H, r: 1, life: 1 });
          }
        }
        ctx.strokeStyle = `rgba(186,224,255,${d.a})`;
        ctx.lineWidth = d.l === 2 ? 1.5 : 1;
        ctx.beginPath(); ctx.moveTo(d.x * W, d.y * H); ctx.lineTo(d.x * W - d.len * 0.16, d.y * H + d.len); ctx.stroke();
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i]; s.r += dt * 28; s.life -= dt * 2.6;
        if (s.life <= 0) { splashes.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(186,230,253,${s.life * 0.35})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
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
