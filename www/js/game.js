window.OtdelGame = (() => {
  const MAP_W = 1376;
  const MAP_H = 768;

  let running = false;
  let rafId = null;
  let canvas, ctx, W = 0, H = 0;

  // Assets (2.7K crisp map + 90-deg sprites)
  const mapImg = new Image();
  const sprMaksWalk = new Image();
  const sprMaksFlash = new Image();
  const sprSemDesk = new Image();
  let assetsLoaded = false;

  function loadAssets() {
    if (assetsLoaded) return;
    assetsLoaded = true;
    mapImg.src = './assets/ch1_map.jpg?v=9';
    sprMaksWalk.src = './assets/sprites/maks_walk.png?v=8';
    sprMaksFlash.src = './assets/sprites/maks_flash.png?v=8';
    sprSemDesk.src = './assets/sprites/semenych_desk.png?v=8';
  }

  // Pixel-accurate solid colliders on ch1_map.jpg (logical 1376x768)
  const SOLIDS = [
    // UAZ-469 police SUV
    { x: 205, y: 528, w: 280, h: 145 },
    // Porch railing
    { x: 568, y: 446, w: 100, h: 16 },

    // Building outer walls (generous front doorway clearance 498..590)
    { x: 664, y: 78, w: 644, h: 24 },   // Top
    { x: 664, y: 650, w: 644, h: 32 },  // Bottom
    { x: 664, y: 78, w: 24, h: 420 },   // Left above front door (78..498)
    { x: 664, y: 590, w: 24, h: 92 },   // Left below front door (590..682)
    { x: 1286, y: 78, w: 22, h: 432 },  // Right above back door
    { x: 1286, y: 584, w: 22, h: 98 },  // Right below back door

    // Interior dividing walls (clean doorway openings)
    { x: 686, y: 400, w: 240, h: 64 },  // Duty <-> Reception (left + window)
    { x: 998, y: 400, w: 292, h: 22 },  // Upper <-> Lower (right of Duty door)
    { x: 998, y: 422, w: 114, h: 40 },  // Brick face reception right
    { x: 1030, y: 98, w: 22, h: 212 },  // Duty <-> Cell (above doorway)
    { x: 1030, y: 384, w: 22, h: 24 },  // Duty <-> Cell (below doorway)
    { x: 1110, y: 406, w: 20, h: 94 },  // Reception <-> Utility (above doorway)
    { x: 1110, y: 576, w: 20, h: 78 },  // Reception <-> Utility (below doorway)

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

  // Interactive hinged doors (fixed inward swing directions + locked back exit)
  function makeDoors() {
    return [
      { id: 'front',   name: 'Входная дверь',   x: 676,  y: 500, len: 86, dir: 'v', swing: -1, open: false, anim: 0, metal: true },
      { id: 'duty',    name: 'Дверь в дежурку', x: 928,  y: 416, len: 68, dir: 'h', swing: -1, open: false, anim: 0, metal: false },
      { id: 'cell',    name: 'Дверь в КПЗ',     x: 1041, y: 312, len: 70, dir: 'v', swing: -1, open: false, anim: 0, metal: true },
      { id: 'utility', name: 'Дверь в подсобку',x: 1120, y: 502, len: 72, dir: 'v', swing: -1, open: false, anim: 0, metal: false },
      { id: 'back',    name: 'Чёрный выход',    x: 1296, y: 512, len: 70, dir: 'v', swing: -1, open: false, anim: 0, metal: true, locked: true },
      { id: 'bars',    name: 'Решётка камеры',  x: 1125, y: 272, len: 64, dir: 'h', swing: 1,  open: false, anim: 0, metal: true }
    ];
  }

  // Whole-building footprint for unified indoor/outdoor visibility
  const BLDG = { x: 682, y: 96, w: 610, h: 560 };

  // State
  let doors = [];
  let interiorDark = 0.85;
  let exteriorDark = 0.0;

  const player = {
    x: 508, y: 552, r: 13, angle: 0,
    speed: 152, walkCycle: 0, stepTimer: 0,
    flashlight: false, wetSteps: 8,
    indoors: false
  };
  const cam = { x: 508, y: 552, zoom: 1.05 };
  const sem = { x: 849, y: 221, talked: false };

  // Controls
  const joy = { active: false, id: null, sx: 0, sy: 0, cx: 0, cy: 0, dx: 0, dy: 0 };
  const keys = {};
  const footprints = [];
  const rainDrops = Array.from({ length: 135 }, () => ({
    x: Math.random() * 680, y: Math.random() * MAP_H,
    spd: 420 + Math.random() * 200, len: 14 + Math.random() * 14
  }));

  // Dialogue system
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
    if (!dlgQueue.length) {
      dlgBar.hidden = true;
      return;
    }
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

  function findNearbyAction() {
    let best = null;
    let bestDist = 9999;

    // Doors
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

    // Semyonych in Duty Office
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

    // Duty Window (from inside Duty Office)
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

    // Breaker box in Utility Room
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
    // Comfortable wide overview based on landscape height so whole rooms + Semyonych stay clearly visible & sharp!
    cam.zoom = Math.max(0.88, Math.min(1.16, H / 415));
  }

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
      const clamped = Math.min(1, mag);
      const vx = (mx / mag) * clamped * player.speed * dt;
      const vy = (my / mag) * clamped * player.speed * dt;

      if (!isBlocked(player.x + vx, player.y, player.r)) player.x += vx;
      if (!isBlocked(player.x, player.y + vy, player.r)) player.y += vy;

      const targetAngle = Math.atan2(vy, vx);
      let diff = targetAngle - player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.angle += diff * Math.min(1, dt * 13);

      player.walkCycle += dt * 10.0 * clamped;
      player.stepTimer -= dt * clamped;
      if (player.stepTimer <= 0) {
        player.stepTimer = 0.34;
        window.OtdelAudio.sfx(player.indoors ? 'footstep_in' : 'footstep_out');
        if (!player.indoors) {
          player.wetSteps = 7;
        } else if (player.wetSteps > 0) {
          player.wetSteps--;
          footprints.push({
            x: player.x + (Math.random() - 0.5) * 5,
            y: player.y + (Math.random() - 0.5) * 5,
            a: player.angle,
            life: 1.0
          });
        }
      }
    } else {
      player.walkCycle *= 0.85;
    }

    // 2. Indoor / Outdoor state + Audio muffling + Smooth lighting
    const insideNow = isInsideBuilding(player.x, player.y);
    if (insideNow !== player.indoors) {
      player.indoors = insideNow;
      window.OtdelAudio.setIndoors(insideNow);
      if (insideNow && !enteredOutpost) {
        enteredOutpost = true;
        hudTask.textContent = 'Поговорить с Семёнычем в дежурке';
      }
    }

    // Outside: whole building interior is 85% dark; Inside: whole building is 100% clear & street subtly dims (~45%)!
    const tgtIntDark = player.indoors ? 0.0 : 0.85;
    const tgtExtDark = player.indoors ? 0.45 : 0.0;
    interiorDark += (tgtIntDark - interiorDark) * Math.min(1, dt * 7.0);
    exteriorDark += (tgtExtDark - exteriorDark) * Math.min(1, dt * 6.0);

    // Smooth door animations
    for (const d of doors) {
      const tgt = d.open ? 1 : 0;
      d.anim += (tgt - d.anim) * Math.min(1, dt * 9);
    }

    // Fade wet footprints
    for (let i = footprints.length - 1; i >= 0; i--) {
      footprints[i].life -= dt * 0.14;
      if (footprints[i].life <= 0) footprints.splice(i, 1);
    }

    // Nearby contextual action button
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

    // Base crisp 2.7K map drawn with high-quality smoothing into 1376x768 world space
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
      ctx.fillStyle = `rgba(18, 28, 38, ${(fp.life * 0.38).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Hinged doors (clean realistic thin leaves with shadow & hardware)
    for (const d of doors) {
      ctx.save();
      ctx.translate(d.x, d.y);
      const baseAngle = d.dir === 'v' ? Math.PI / 2 : 0;
      const openAngle = baseAngle + d.anim * (Math.PI * 0.48) * d.swing;
      ctx.rotate(openAngle);
      // Soft floor shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(1, -0.5, d.len - 2, 8.5);
      // Door leaf
      ctx.fillStyle = d.id === 'bars' ? '#3d4550' : d.metal ? '#2b333c' : '#4a3424';
      ctx.fillRect(0, -3, d.len, 6);
      ctx.strokeStyle = 'rgba(12, 14, 18, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(0, -3, d.len, 6);
      // Subtle top bevel highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(1, -2.5, d.len - 2, 1.5);
      // Door handle
      ctx.fillStyle = '#aba192';
      ctx.fillRect(d.len - 10, -4.2, 3.5, 8.4);
      ctx.restore();
    }

    // Semyonych seated at Duty Office desk (exact angle + subtle breathing & pen micro-motion)
    if (sprSemDesk.complete && sprSemDesk.naturalWidth) {
      ctx.save();
      const breath = 1 + Math.sin(now * 0.0022) * 0.012;
      const penWiggle = Math.sin(now * 0.0085) * 0.022;
      ctx.translate(sem.x, sem.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(4, -5, 22, 18, 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate((194 * Math.PI) / 180 + penWiggle);
      const sw = 52 * breath;
      const sh = sw * (sprSemDesk.naturalHeight / sprSemDesk.naturalWidth);
      ctx.drawImage(sprSemDesk, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();

      // Subtle breathing objective dot above Semyonych until talked to
      if (player.indoors && !sem.talked) {
        const pulse = 0.55 + Math.sin(now * 0.005) * 0.35;
        ctx.fillStyle = `rgba(255, 226, 165, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sem.x, sem.y - 34, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Maks (Player)
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.beginPath();
    ctx.ellipse(3, 4.5, 18, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(player.angle + Math.PI / 2);

    const stride = Math.sin(player.walkCycle) * 6.5;
    if (Math.abs(stride) > 0.9) {
      ctx.fillStyle = 'rgba(18, 21, 26, 0.85)';
      ctx.beginPath(); ctx.ellipse(-6.5, stride, 3.6, 5.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(6.5, -stride, 3.6, 5.4, 0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.rotate(Math.sin(player.walkCycle) * 0.048);
    const activeSpr = player.flashlight ? sprMaksFlash : sprMaksWalk;
    if (activeSpr.complete && activeSpr.naturalWidth) {
      const sz = 64;
      ctx.drawImage(activeSpr, -sz / 2, -sz / 2, sz, sz);
    }
    ctx.restore();

    // Unified Interior Darkness (when Maks is outside)
    if (interiorDark > 0.008) {
      ctx.fillStyle = `rgba(3, 5, 9, ${interiorDark.toFixed(3)})`;
      ctx.fillRect(BLDG.x, BLDG.y, BLDG.w, BLDG.h);
    }

    // Subtle Exterior Dimming (when Maks is inside, keeping focus on the lit outpost)
    if (exteriorDark > 0.008) {
      ctx.fillStyle = `rgba(3, 5, 10, ${exteriorDark.toFixed(3)})`;
      ctx.fillRect(0, 0, BLDG.x, MAP_H);
      ctx.fillRect(BLDG.x, 0, MAP_W - BLDG.x, BLDG.y);
      ctx.fillRect(BLDG.x, BLDG.y + BLDG.h, MAP_W - BLDG.x, MAP_H - (BLDG.y + BLDG.h));
      ctx.fillRect(BLDG.x + BLDG.w, BLDG.y, MAP_W - (BLDG.x + BLDG.w), BLDG.h);
    }

    // Soft Feathered Volumetric Flashlight Beam (no harsh triangle edges!)
    if (player.flashlight) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fx = player.x + Math.cos(player.angle) * 20 + Math.cos(player.angle - Math.PI / 2) * 11;
      const fy = player.y + Math.sin(player.angle) * 20 + Math.sin(player.angle - Math.PI / 2) * 11;

      // Warm lens hotspot right at flashlight head
      const lens = ctx.createRadialGradient(fx, fy, 1, fx, fy, 20);
      lens.addColorStop(0, 'rgba(255, 250, 230, 0.65)');
      lens.addColorStop(0.5, 'rgba(255, 234, 185, 0.22)');
      lens.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lens;
      ctx.beginPath(); ctx.arc(fx, fy, 20, 0, Math.PI * 2); ctx.fill();

      // Multi-layer feathered elliptical beam (soft outer halo + focused warm core)
      ctx.translate(fx, fy);
      ctx.rotate(player.angle);

      const outer = ctx.createRadialGradient(78, 0, 8, 86, 0, 108);
      outer.addColorStop(0, 'rgba(255, 240, 200, 0.22)');
      outer.addColorStop(0.5, 'rgba(240, 224, 185, 0.09)');
      outer.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.ellipse(86, 0, 102, 54, 0, 0, Math.PI * 2);
      ctx.fill();

      const inner = ctx.createRadialGradient(54, 0, 4, 62, 0, 72);
      inner.addColorStop(0, 'rgba(255, 246, 220, 0.30)');
      inner.addColorStop(0.55, 'rgba(255, 236, 190, 0.10)');
      inner.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.ellipse(62, 0, 72, 30, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Live Outdoor Lighting: UAZ Rotating Blue Beacon
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rot = (now * 0.0068) % (Math.PI * 2);
    const bluePeak = 0.18 + Math.pow(Math.max(0, Math.sin(rot)), 4) * 0.82;
    const bx = 348, by = 578;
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
      ctx.beginPath();
      ctx.arc(joy.sx, joy.sy, 44, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(232, 229, 220, 0.26)';
      ctx.strokeStyle = 'rgba(232, 229, 220, 0.42)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(joy.cx, joy.cy, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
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

    hudActionBtn.addEventListener('click', () => {
      if (activePrompt) activePrompt.run();
    });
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
