window.OtdelGame = (() => {
  const MAP_W = 1376;
  const MAP_H = 768;

  let running = false;
  let rafId = null;
  let canvas, ctx, W = 0, H = 0;

  // Assets (2.7K door-free map + 2.5D UAZ roof + 4-phase Maks walk + Semyonych)
  const mapImg = new Image();
  const sprUazRoof = new Image();
  const sprMaksIdle = new Image();
  const sprMaksStepL = new Image();
  const sprMaksStepR = new Image();
  const sprMaksFlash = new Image();
  const sprSemDesk = new Image();
  let assetsLoaded = false;

  function loadAssets() {
    if (assetsLoaded) return;
    assetsLoaded = true;
    mapImg.src = './assets/ch1_map.jpg?v=10';
    sprUazRoof.src = './assets/sprites/uaz_roof.png?v=10';
    sprMaksIdle.src = './assets/sprites/maks_walk.png?v=8';
    sprMaksStepL.src = './assets/sprites/maks_step_l.png?v=10';
    sprMaksStepR.src = './assets/sprites/maks_step_r.png?v=10';
    sprMaksFlash.src = './assets/sprites/maks_flash.png?v=8';
    sprSemDesk.src = './assets/sprites/semenych_desk.png?v=8';
  }

  // Opaque structural walls (used both for collision AND real flashlight raycasting!)
  const WALLS = [
    // Building outer walls
    { x: 664, y: 78, w: 644, h: 24 },   // Top
    { x: 664, y: 650, w: 644, h: 32 },  // Bottom
    { x: 664, y: 78, w: 24, h: 420 },   // Left above front door
    { x: 664, y: 590, w: 24, h: 92 },   // Left below front door
    { x: 1286, y: 78, w: 22, h: 432 },  // Right above back door
    { x: 1286, y: 584, w: 22, h: 98 },  // Right below back door

    // Interior dividing walls
    { x: 686, y: 400, w: 240, h: 64 },  // Duty <-> Reception (left + window)
    { x: 998, y: 400, w: 292, h: 22 },  // Upper <-> Lower (right of Duty door)
    { x: 998, y: 422, w: 114, h: 40 },  // Brick face reception right
    { x: 1030, y: 98, w: 22, h: 212 },  // Duty <-> Cell (above doorway)
    { x: 1030, y: 384, w: 22, h: 24 },  // Duty <-> Cell (below doorway)
    { x: 1110, y: 406, w: 20, h: 94 },  // Reception <-> Utility (above doorway)
    { x: 1110, y: 576, w: 20, h: 78 }   // Reception <-> Utility (below doorway)
  ];

  // Additional solid colliders (furniture, UAZ-469 expanded so head never clips fender, porch rail, bars)
  const PROPS = [
    // UAZ-469 police SUV (expanded slightly upward so Maks stops right at the fender!)
    { x: 202, y: 514, w: 286, h: 162 },
    // Porch railing
    { x: 568, y: 446, w: 100, h: 16 },

    // Reception furniture
    { x: 694, y: 462, w: 34, h: 40 },   // Coat rack
    { x: 694, y: 618, w: 130, h: 30 },  // Waiting bench
    { x: 906, y: 554, w: 15, h: 98 },   // Low wooden divider rail
    { x: 978, y: 574, w: 116, h: 68 },  // Writing table + chair + bin

    // Duty Office furniture
    { x: 692, y: 126, w: 94, h: 64 },   // Top-left shelf
    { x: 906, y: 122, w: 120, h: 72 },  // Filing cabinets
    { x: 984, y: 212, w: 46, h: 88 },   // Side cabinet
    { x: 692, y: 374, w: 130, h: 24 },  // Window counter
    { x: 788, y: 234, w: 130, h: 62 },  // Main Duty Desk
    { x: 826, y: 198, w: 46, h: 36 },   // Semyonych chair

    // Holding Cell room
    { x: 1054, y: 244, w: 70, h: 50 },  // Bars left
    { x: 1190, y: 244, w: 96, h: 50 },  // Bars right
    { x: 1102, y: 146, w: 128, h: 46 }, // Cell bench
    { x: 1228, y: 304, w: 56, h: 90 },  // Inspection table

    // Utility room
    { x: 1152, y: 432, w: 46, h: 42 },  // Breaker box
    { x: 1226, y: 436, w: 52, h: 62 },  // Gear locker
    { x: 1204, y: 604, w: 74, h: 46 }   // Generator/unit
  ];

  const SOLIDS = [...WALLS, ...PROPS];

  // Interactive doors (hinged realistic leaves + sliding iron holding cell gate!)
  function makeDoors() {
    return [
      { id: 'front',   name: 'Входная дверь',    x: 676,  y: 500, len: 86, dir: 'v', swing: -1, open: false, anim: 0, kind: 'metal' },
      { id: 'duty',    name: 'Дверь в дежурку',  x: 928,  y: 416, len: 68, dir: 'h', swing: -1, open: false, anim: 0, kind: 'wood' },
      { id: 'cell',    name: 'Дверь в КПЗ',      x: 1041, y: 312, len: 70, dir: 'v', swing: -1, open: false, anim: 0, kind: 'metal' },
      { id: 'utility', name: 'Дверь в подсобку', x: 1120, y: 502, len: 72, dir: 'v', swing: -1, open: false, anim: 0, kind: 'wood' },
      { id: 'back',    name: 'Чёрный выход',     x: 1296, y: 512, len: 70, dir: 'v', swing: -1, open: false, anim: 0, kind: 'metal', locked: true },
      { id: 'bars',    name: 'Решётка камеры',   x: 1124, y: 266, len: 66, dir: 'h', slide: 1,  open: false, anim: 0, kind: 'bars' }
    ];
  }

  const BLDG = { x: 682, y: 96, w: 610, h: 560 };

  let doors = [];
  let interiorDark = 0.85;
  let exteriorDark = 0.0;

  const player = {
    x: 508, y: 552, r: 13, angle: 0,
    speed: 152, walkDist: 0, isMoving: false, stepTimer: 0,
    flashlight: false, wetSteps: 8, indoors: false
  };
  const cam = { x: 508, y: 552, zoom: 1.05 };
  const sem = { x: 849, y: 221, talked: false };

  const joy = { active: false, id: null, sx: 0, sy: 0, cx: 0, cy: 0, dx: 0, dy: 0 };
  const keys = {};
  const footprints = [];
  const rainDrops = Array.from({ length: 135 }, () => ({
    x: Math.random() * 680, y: Math.random() * MAP_H,
    spd: 420 + Math.random() * 200, len: 14 + Math.random() * 14
  }));

  let dlgQueue = [];
  let activePrompt = null;
  let enteredOutpost = false;

  const hudTask = document.getElementById('hudTask');
  const hudActionBtn = document.getElementById('hudActionBtn');
  const hudFlashBtn = document.getElementById('hudFlashBtn');
  const dlgBar = document.getElementById('dlgBar');
  const dlgPort = document.getElementById('dlgPort');
  const dlgName = document.getElementById('dlgName');
  const dlgText = document.getElementById('dlgText');

  function showDialogue(lines) {
    dlgQueue = lines.slice();
    advanceDialogue();
  }

  function advanceDialogue() {
    if (!dlgQueue.length) { dlgBar.hidden = true; return; }
    const line = dlgQueue.shift();
    dlgPort.src = line.portrait;
    dlgName.textContent = line.name;
    dlgText.textContent = line.text;
    dlgBar.hidden = false;
    window.OtdelAudio.sfx('tap');
  }

  function isInsideBuilding(x, y) {
    return x >= BLDG.x && x <= BLDG.x + BLDG.w && y >= BLDG.y && y <= BLDG.y + BLDG.h;
  }

  function circleIntersectsRect(cx, cy, cr, r) {
    const nx = Math.max(r.x, Math.min(cx, r.x + r.w));
    const ny = Math.max(r.y, Math.min(cy, r.y + r.h));
    const dx = cx - nx, dy = cy - ny;
    return (dx * dx + dy * dy) < (cr * cr);
  }

  function isBlocked(nx, ny, r) {
    if (nx < 95 || nx > 1352 || ny < 50 || ny > 736) return true;
    for (const s of SOLIDS) {
      if (circleIntersectsRect(nx, ny, r, s)) return true;
    }
    for (const d of doors) {
      if (d.anim < 0.55) {
        const dr = d.dir === 'v'
          ? { x: d.x - 5, y: d.y, w: 10, h: d.len }
          : { x: d.x, y: d.y - 5, w: d.len, h: 10 };
        if (circleIntersectsRect(nx, ny, r, dr)) return true;
      }
    }
    return false;
  }

  // Fast 2D ray vs AABB intersection so the flashlight genuinely stops at brick walls & closed doors!
  function rayRectDist(ox, oy, dx, dy, r, maxD) {
    const invX = dx !== 0 ? 1 / dx : 1e9;
    const invY = dy !== 0 ? 1 / dy : 1e9;
    const t1 = (r.x - ox) * invX;
    const t2 = (r.x + r.w - ox) * invX;
    const t3 = (r.y - oy) * invY;
    const t4 = (r.y + r.h - oy) * invY;
    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax < 0 || tmin > tmax || tmin < 0 || tmin > maxD) return maxD;
    return tmin;
  }

  function castLightRay(ox, oy, ang, maxD) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let best = maxD;
    for (let i = 0; i < WALLS.length; i++) {
      const d = rayRectDist(ox, oy, dx, dy, WALLS[i], best);
      if (d < best) best = d;
    }
    for (let i = 0; i < doors.length; i++) {
      const dr = doors[i];
      if (dr.kind !== 'bars' && dr.anim < 0.45) {
        const box = dr.dir === 'v'
          ? { x: dr.x - 3, y: dr.y, w: 6, h: dr.len }
          : { x: dr.x, y: dr.y - 3, w: dr.len, h: 6 };
        const d = rayRectDist(ox, oy, dx, dy, box, best);
        if (d < best) best = d;
      }
    }
    return best;
  }

  function findNearbyAction() {
    let best = null;
    let bestDist = 9999;

    for (const d of doors) {
      const cx = d.dir === 'v' ? d.x : d.x + d.len * 0.5;
      const cy = d.dir === 'v' ? d.y + d.len * 0.5 : d.y;
      const dist = Math.hypot(player.x - cx, player.y - cy);
      if (dist < 62 && dist < bestDist) {
        bestDist = dist;
        if (d.locked) {
          best = {
            label: `${d.name} · Заперто`,
            run: () => {
              window.OtdelAudio.sfx('back');
              showDialogue([{
                name: 'Макс',
                portrait: './assets/portraits/maks.png',
                text: 'Чёрный выход заперт изнутри на тяжёлый засов. На ночь открывать его незачем.'
              }]);
            }
          };
        } else {
          best = {
            label: d.open ? `Закрыть · ${d.name}` : `Открыть · ${d.name}`,
            run: () => {
              d.open = !d.open;
              window.OtdelAudio.sfx('door');
            }
          };
        }
      }
    }

    const distSem = Math.hypot(player.x - 852, player.y - 312);
    if (distSem < 86 && player.indoors && player.y < 405 && player.x < 1035) {
      best = {
        label: 'Поговорить · Семёныч',
        run: () => {
          sem.talked = true;
          hudTask.textContent = 'Осмотреть отдел · Окошко, КПЗ, подсобка';
          showDialogue([
            {
              name: 'Семёныч',
              portrait: './assets/portraits/semenych.jpg',
              text: 'О, явился, Макс. Промок насквозь, небось? Закрывай дверь, а то с улицы опять сыростью тянет.'
            },
            {
              name: 'Макс',
              portrait: './assets/portraits/maks.png',
              text: 'Льёт как из ведра, Семёныч. УАЗ у крыльца оставил. Спокойно пока на районе?'
            },
            {
              name: 'Семёныч',
              portrait: './assets/portraits/semenych.jpg',
              text: 'Тихо, да не совсем. Баба Зина уже звонила — говорит, возле подвалов опять мужик с ключами крутился. Осмотри КПЗ и щиток в подсобке, скоро первые посетители подойдут.'
            }
          ]);
        }
      };
    }

    if (player.indoors && player.y < 405 && Math.hypot(player.x - 778, player.y - 356) < 62) {
      best = {
        label: 'Окошко дежурной части',
        run: () => {
          showDialogue([{
            name: 'Макс',
            portrait: './assets/portraits/maks.png',
            text: 'В приёмной пока никого нет. Как только подойдёт гражданин — проверим документы через это окошко.'
          }]);
        }
      };
    }

    if (player.indoors && player.x > 1118 && Math.hypot(player.x - 1175, player.y - 492) < 60) {
      best = {
        label: 'Осмотреть электрощиток',
        run: () => {
          showDialogue([{
            name: 'Макс',
            portrait: './assets/portraits/maks.png',
            text: 'Старый советский щиток гудит, один автомат еле держится. Если гроза усилится — свет точно вырубит.'
          }]);
        }
      };
    }

    return best;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cam.zoom = Math.max(0.88, Math.min(1.16, H / 415));
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  let lastT = performance.now();
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    // 1. Movement
    let mx = joy.dx, my = joy.dy;
    if (keys.KeyW || keys.ArrowUp) my -= 1;
    if (keys.KeyS || keys.ArrowDown) my += 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1;
    if (keys.KeyD || keys.ArrowRight) mx += 1;
    const mag = Math.hypot(mx, my);

    if (mag > 0.08 && dlgBar.hidden) {
      player.isMoving = true;
      const clamped = Math.min(1, mag);
      const vx = (mx / mag) * clamped * player.speed * dt;
      const vy = (my / mag) * clamped * player.speed * dt;

      const oldX = player.x, oldY = player.y;
      if (!isBlocked(player.x + vx, player.y, player.r)) player.x += vx;
      if (!isBlocked(player.x, player.y + vy, player.r)) player.y += vy;

      const moved = Math.hypot(player.x - oldX, player.y - oldY);
      player.walkDist += moved;

      const targetAngle = Math.atan2(vy, vx);
      let diff = targetAngle - player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.angle += diff * Math.min(1, dt * 13);

      player.stepTimer -= dt * clamped;
      if (player.stepTimer <= 0 && moved > 0.2) {
        player.stepTimer = 0.34;
        window.OtdelAudio.sfx(player.indoors ? 'footstep_in' : 'footstep_out');
        if (!player.indoors) {
          player.wetSteps = 7;
        } else if (player.wetSteps > 0) {
          player.wetSteps--;
          footprints.push({
            x: player.x + (Math.random() - 0.5) * 5,
            y: player.y + (Math.random() - 0.5) * 5,
            a: player.angle, life: 1.0
          });
        }
      }
    } else {
      player.isMoving = false;
    }

    // 2. Indoor / Outdoor state + Lighting
    const insideNow = isInsideBuilding(player.x, player.y);
    if (insideNow !== player.indoors) {
      player.indoors = insideNow;
      window.OtdelAudio.setIndoors(insideNow);
      if (insideNow && !enteredOutpost) {
        enteredOutpost = true;
        hudTask.textContent = 'Поговорить с Семёнычем в дежурке';
      }
    }

    interiorDark += ((player.indoors ? 0.0 : 0.85) - interiorDark) * Math.min(1, dt * 7.0);
    exteriorDark += ((player.indoors ? 0.45 : 0.0) - exteriorDark) * Math.min(1, dt * 6.0);

    for (const d of doors) {
      const tgt = d.open ? 1 : 0;
      const spd = d.kind === 'bars' ? 5.5 : 8.0;
      d.anim += (tgt - d.anim) * Math.min(1, dt * spd);
    }

    for (let i = footprints.length - 1; i >= 0; i--) {
      footprints[i].life -= dt * 0.14;
      if (footprints[i].life <= 0) footprints.splice(i, 1);
    }

    activePrompt = dlgBar.hidden ? findNearbyAction() : null;
    if (activePrompt) {
      hudActionBtn.textContent = activePrompt.label;
      hudActionBtn.hidden = false;
    } else {
      hudActionBtn.hidden = true;
    }

    // Smooth camera follow + clamping
    cam.x += (player.x - cam.x) * Math.min(1, dt * 6.2);
    cam.y += (player.y - cam.y) * Math.min(1, dt * 6.2);
    const halfW = W / (2 * cam.zoom);
    const halfH = H / (2 * cam.zoom);
    const clampedCamX = MAP_W > halfW * 2 ? Math.max(halfW, Math.min(MAP_W - halfW, cam.x)) : MAP_W / 2;
    const clampedCamY = MAP_H > halfH * 2 ? Math.max(halfH, Math.min(MAP_H - halfH, cam.y)) : MAP_H / 2;

    // 3. RENDER WORLD
    ctx.fillStyle = '#040609';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-clampedCamX, -clampedCamY);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (mapImg.complete && mapImg.naturalWidth) {
      ctx.drawImage(mapImg, 0, 0, MAP_W, MAP_H);
    }

    // Wet indoor footprints
    for (const fp of footprints) {
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(fp.a);
      ctx.fillStyle = `rgba(18, 28, 38, ${(fp.life * 0.36).toFixed(2)})`;
      ctx.beginPath(); ctx.ellipse(0, 0, 4.2, 2.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Realistic Single Doors (Hinged wood/metal + Sliding iron holding cell bars)
    for (const d of doors) {
      if (d.kind === 'bars') {
        // Sliding iron jail cell gate!
        const slideX = easeOutCubic(d.anim) * 58;
        ctx.save();
        ctx.translate(d.x + slideX, d.y);
        // Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(0, 2, d.len, 9);
        // Top & bottom iron rails
        ctx.fillStyle = '#363e48';
        ctx.fillRect(0, -3.5, d.len, 7);
        ctx.strokeStyle = '#12161c';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(0, -3.5, d.len, 7);
        // Individual vertical iron bars across gate
        ctx.fillStyle = '#6c7785';
        for (let bx = 6; bx < d.len - 4; bx += 11) {
          ctx.fillRect(bx, -3.5, 3, 7);
        }
        // Lock plate
        ctx.fillStyle = '#1e242b';
        ctx.fillRect(4, -4.5, 10, 9);
        ctx.restore();
      } else {
        // Hinged door leaf (opens cleanly flush against wall)
        ctx.save();
        ctx.translate(d.x, d.y);
        const baseAngle = d.dir === 'v' ? Math.PI / 2 : 0;
        const openAngle = baseAngle + easeOutCubic(d.anim) * (Math.PI * 0.49) * d.swing;
        ctx.rotate(openAngle);
        // Floor contact shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.fillRect(1, 1, d.len - 2, 7.5);
        // Leaf body
        ctx.fillStyle = d.kind === 'metal' ? '#2c343d' : '#533926';
        ctx.fillRect(0, -3.2, d.len, 6.4);
        // Subtle bevel + dark outline
        ctx.fillStyle = d.kind === 'metal' ? 'rgba(190,210,230,0.12)' : 'rgba(255,215,170,0.10)';
        ctx.fillRect(2, -2.5, d.len - 4, 1.8);
        ctx.strokeStyle = 'rgba(10, 12, 16, 0.88)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(0, -3.2, d.len, 6.4);
        // Hinge pin + metal handle
        ctx.fillStyle = '#7c828a';
        ctx.beginPath(); ctx.arc(2.5, 0, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b4aa9a';
        ctx.fillRect(d.len - 11, -4.4, 4, 8.8);
        ctx.restore();
      }
    }

    // Semyonych seated at Duty Office desk
    if (sprSemDesk.complete && sprSemDesk.naturalWidth) {
      ctx.save();
      const breath = 1 + Math.sin(now * 0.0022) * 0.012;
      const penWiggle = Math.sin(now * 0.0085) * 0.022;
      ctx.translate(sem.x, sem.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath(); ctx.ellipse(4, -5, 22, 18, 0.25, 0, Math.PI * 2); ctx.fill();

      ctx.rotate((194 * Math.PI) / 180 + penWiggle);
      const sw = 52 * breath;
      const sh = sw * (sprSemDesk.naturalHeight / sprSemDesk.naturalWidth);
      ctx.drawImage(sprSemDesk, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();

      if (player.indoors && !sem.talked) {
        const pulse = 0.55 + Math.sin(now * 0.005) * 0.35;
        ctx.fillStyle = `rgba(255, 226, 165, ${pulse.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(sem.x, sem.y - 34, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Maks (Player) with real 4-phase walk animation (stepL -> idle -> stepR -> idle)
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.beginPath(); ctx.ellipse(3, 4.5, 18, 16, 0, 0, Math.PI * 2); ctx.fill();

    ctx.rotate(player.angle + Math.PI / 2);

    let activeSpr = sprMaksIdle;
    if (player.flashlight) {
      activeSpr = sprMaksFlash;
      if (player.isMoving) ctx.rotate(Math.sin(player.walkDist * 0.12) * 0.05);
    } else if (player.isMoving) {
      // 4-phase crisp Hotline Miami / Door Kickers 2 stride cycle driven by real distance walked!
      const phase = Math.floor(player.walkDist / 26) % 4;
      if (phase === 0) activeSpr = sprMaksStepL;
      else if (phase === 2) activeSpr = sprMaksStepR;
      else activeSpr = sprMaksIdle;
    }

    if (activeSpr.complete && activeSpr.naturalWidth) {
      const sz = 66;
      ctx.drawImage(activeSpr, -sz / 2, -sz / 2, sz, sz);
    }
    ctx.restore();

    // 2.5D Parallax Elevated UAZ-469 Roof + Beacon (pops into real 3D volume as camera moves!)
    const uazCX = 312, uazCY = 598;
    const pOffX = Math.max(-14, Math.min(14, (uazCX - clampedCamX) * 0.048));
    const pOffY = Math.max(-12, Math.min(12, (uazCY - clampedCamY) * 0.048));
    if (sprUazRoof.complete && sprUazRoof.naturalWidth) {
      ctx.save();
      // Subtle cast shadow under elevated roof
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.roundRect(220 + pOffX * 0.3, 538 + pOffY * 0.3, 184, 120, 12);
      ctx.fill();
      // Elevated roof sprite
      ctx.drawImage(sprUazRoof, 218 + pOffX, 536 + pOffY, 188, 124);
      ctx.restore();
    }

    // Unified Interior Darkness (when Maks is outside)
    if (interiorDark > 0.008) {
      ctx.fillStyle = `rgba(3, 5, 9, ${interiorDark.toFixed(3)})`;
      ctx.fillRect(BLDG.x, BLDG.y, BLDG.w, BLDG.h);
    }

    // Subtle Exterior Dimming (when Maks is inside)
    if (exteriorDark > 0.008) {
      ctx.fillStyle = `rgba(3, 5, 10, ${exteriorDark.toFixed(3)})`;
      ctx.fillRect(0, 0, BLDG.x, MAP_H);
      ctx.fillRect(BLDG.x, 0, MAP_W - BLDG.x, BLDG.y);
      ctx.fillRect(BLDG.x, BLDG.y + BLDG.h, MAP_W - BLDG.x, MAP_H - (BLDG.y + BLDG.h));
      ctx.fillRect(BLDG.x + BLDG.w, BLDG.y, MAP_W - (BLDG.x + BLDG.w), BLDG.h);
    }

    // TRUE Raycasted Volumetric Flashlight Cone (originates straight from lens & stops at brick walls!)
    if (player.flashlight) {
      ctx.save();
      const fx = player.x + Math.cos(player.angle) * 21 + Math.cos(player.angle - Math.PI / 2) * 10;
      const fy = player.y + Math.sin(player.angle) * 21 + Math.sin(player.angle - Math.PI / 2) * 10;
      const maxDist = 215;
      const halfSpread = 0.44; // ~25 deg each side
      const steps = 34;

      // Build raycasted visibility polygon
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      for (let i = 0; i <= steps; i++) {
        const a = player.angle - halfSpread + (i / steps) * (halfSpread * 2);
        const d = castLightRay(fx, fy, a, maxDist);
        ctx.lineTo(fx + Math.cos(a) * d, fy + Math.sin(a) * d);
      }
      ctx.closePath();
      ctx.clip();

      ctx.globalCompositeOperation = 'lighter';

      // Soft outer volumetric fan (drawn via layered soft radial beams so side edges feather smoothly!)
      const fanSteps = 9;
      for (let k = 0; k < fanSteps; k++) {
        const frac = k / (fanSteps - 1); // 0 = widest/dimmest, 1 = narrowest/brightest core
        const spread = halfSpread * (1.0 - frac * 0.65);
        const dist = maxDist * (0.85 + frac * 0.15);
        const alpha = 0.045 + frac * 0.025;
        const grad = ctx.createRadialGradient(fx, fy, 2, fx, fy, dist);
        grad.addColorStop(0, `rgba(255, 248, 226, ${(alpha * 2.2).toFixed(3)})`);
        grad.addColorStop(0.28, `rgba(255, 238, 198, ${(alpha * 1.4).toFixed(3)})`);
        grad.addColorStop(0.68, `rgba(245, 224, 178, ${(alpha * 0.55).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.arc(fx, fy, dist, player.angle - spread, player.angle + spread);
        ctx.closePath();
        ctx.fill();
      }

      // Bright tight lens flare right at flashlight head
      const lens = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, 18);
      lens.addColorStop(0, 'rgba(255, 252, 238, 0.72)');
      lens.addColorStop(0.45, 'rgba(255, 236, 185, 0.25)');
      lens.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lens;
      ctx.beginPath(); ctx.arc(fx, fy, 18, 0, Math.PI * 2); ctx.fill();

      ctx.restore();
    }

    // Live Outdoor Lighting: Rotating Blue Beacon mounted on 2.5D elevated UAZ roof!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rot = (now * 0.0068) % (Math.PI * 2);
    const bluePeak = 0.18 + Math.pow(Math.max(0, Math.sin(rot)), 4) * 0.82;
    const bx = 348 + pOffX, by = 578 + pOffY;
    const bCore = ctx.createRadialGradient(bx, by, 1, bx, by, 26);
    bCore.addColorStop(0, `rgba(225, 246, 255, ${(0.9 * bluePeak).toFixed(2)})`);
    bCore.addColorStop(0.4, `rgba(50, 155, 255, ${(0.6 * bluePeak).toFixed(2)})`);
    bCore.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bCore; ctx.beginPath(); ctx.arc(bx, by, 26, 0, Math.PI * 2); ctx.fill();

    const bHalo = ctx.createRadialGradient(bx, by, 4, bx, by, 155);
    bHalo.addColorStop(0, `rgba(45, 140, 255, ${(0.22 * bluePeak).toFixed(2)})`);
    bHalo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bHalo; ctx.beginPath(); ctx.arc(bx, by, 155, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Live Outdoor-Only Rain
    if (window.OtdelScene.cfg.rainLevel > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 668, MAP_H);
      ctx.rect(668, 0, MAP_W - 668, 80);
      ctx.rect(668, 678, MAP_W - 668, MAP_H - 678);
      ctx.rect(1306, 80, MAP_W - 1306, 600);
      ctx.clip();

      ctx.strokeStyle = player.indoors ? 'rgba(185, 215, 245, 0.22)' : 'rgba(195, 224, 250, 0.30)';
      ctx.lineWidth = 1.0;
      ctx.lineCap = 'round';
      for (const rd of rainDrops) {
        rd.y += rd.spd * dt;
        rd.x -= rd.spd * 0.14 * dt;
        if (rd.y > MAP_H) { rd.y = -20; rd.x = Math.random() * 720; }
        if (rd.x < 0) rd.x += 720;
        ctx.beginPath();
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x - rd.len * 0.14, rd.y + rd.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // 4. Subtle Minimalist Floating Virtual Joystick
    if (joy.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(232, 229, 220, 0.20)';
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.arc(joy.sx, joy.sy, 44, 0, Math.PI * 2); ctx.stroke();

      ctx.fillStyle = 'rgba(232, 229, 220, 0.26)';
      ctx.strokeStyle = 'rgba(232, 229, 220, 0.42)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(joy.cx, joy.cy, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    rafId = requestAnimationFrame(loop);
  }

  function bindInputs() {
    canvas.addEventListener('pointerdown', (e) => {
      if (!running || !dlgBar.hidden) return;
      if (e.clientX < W * 0.62 && !joy.active) {
        joy.active = true;
        joy.id = e.pointerId;
        joy.sx = joy.cx = e.clientX;
        joy.sy = joy.cy = e.clientY;
        joy.dx = 0; joy.dy = 0;
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!joy.active || e.pointerId !== joy.id) return;
      const dx = e.clientX - joy.sx;
      const dy = e.clientY - joy.sy;
      const maxR = 44;
      const dist = Math.hypot(dx, dy);
      const k = dist > maxR ? maxR / dist : 1;
      joy.cx = joy.sx + dx * k;
      joy.cy = joy.sy + dy * k;
      joy.dx = (dx * k) / maxR;
      joy.dy = (dy * k) / maxR;
    });

    const endJoy = (e) => {
      if (joy.active && e.pointerId === joy.id) {
        joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
      }
    };
    canvas.addEventListener('pointerup', endJoy);
    canvas.addEventListener('pointercancel', endJoy);

    window.addEventListener('keydown', (e) => {
      keys[e.code] = true;
      if (running && e.code === 'KeyF') toggleFlash();
      if (running && e.code === 'KeyE' && activePrompt) activePrompt.run();
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });

    hudActionBtn.addEventListener('click', () => { if (activePrompt) activePrompt.run(); });
    hudFlashBtn.addEventListener('click', toggleFlash);
    document.getElementById('dlgNext').addEventListener('click', advanceDialogue);
    document.getElementById('hudMenuBtn').addEventListener('click', stop);
  }

  function toggleFlash() {
    player.flashlight = !player.flashlight;
    hudFlashBtn.classList.toggle('on', player.flashlight);
    window.OtdelAudio.sfx('flashlight');
  }

  let initialized = false;
  function start() {
    loadAssets();
    if (!initialized) {
      canvas = document.getElementById('gameCanvas');
      ctx = canvas.getContext('2d');
      bindInputs();
      window.addEventListener('resize', () => { if (running) resize(); });
      initialized = true;
    }

    doors = makeDoors();
    interiorDark = 0.85;
    exteriorDark = 0.0;
    player.x = 508; player.y = 552; player.angle = 0;
    player.walkDist = 0; player.isMoving = false;
    player.flashlight = false; player.wetSteps = 8; player.indoors = false;
    hudFlashBtn.classList.remove('on');
    enteredOutpost = false;
    sem.talked = false;
    footprints.length = 0;
    dlgBar.hidden = true;
    hudTask.textContent = 'Зайти в опорный пункт';

    cam.x = player.x; cam.y = player.y;
    document.body.classList.add('in-game');
    window.OtdelAudio.setInGame(true);
    window.OtdelAudio.setIndoors(false);

    resize();
    running = true;
    lastT = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function stop() {
    window.OtdelAudio.sfx('back');
    const fade = document.getElementById('fadeOverlay');
    fade.classList.add('active');
    setTimeout(() => {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      joy.active = false; joy.dx = 0; joy.dy = 0;
      dlgBar.hidden = true;
      document.body.classList.remove('in-game');
      window.OtdelAudio.setInGame(false);
      fade.classList.remove('active');
    }, 450);
  }

  return { start, stop };
})();
