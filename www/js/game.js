window.OtdelGame = (() => {
  const MAP_W = 1376;
  const MAP_H = 768;

  let running = false;
  let rafId = null;
  let canvas, ctx, W = 0, H = 0;

  // Assets
  const mapImg = new Image();
  const sprMaksWalk = new Image();
  const sprMaksFlash = new Image();
  const sprSemDesk = new Image();
  let assetsLoaded = false;

  function loadAssets() {
    if (assetsLoaded) return;
    assetsLoaded = true;
    mapImg.src = './assets/ch1_map.jpg?v=8';
    sprMaksWalk.src = './assets/sprites/maks_walk.png?v=8';
    sprMaksFlash.src = './assets/sprites/maks_flash.png?v=8';
    sprSemDesk.src = './assets/sprites/semenych_desk.png?v=8';
  }

  // Exact pixel-measured solid colliders on ch1_map.jpg (1376x768)
  const SOLIDS = [
    // UAZ-469 police SUV
    { x: 205, y: 528, w: 280, h: 145 },
    // Porch railing
    { x: 568, y: 446, w: 100, h: 16 },

    // Building outer walls
    { x: 664, y: 78, w: 644, h: 24 },   // Top
    { x: 664, y: 650, w: 644, h: 32 },  // Bottom
    { x: 664, y: 78, w: 26, h: 424 },   // Left above front door
    { x: 664, y: 586, w: 26, h: 96 },   // Left below front door
    { x: 1286, y: 78, w: 22, h: 432 },  // Right above back door
    { x: 1286, y: 584, w: 22, h: 98 },  // Right below back door

    // Interior dividing walls
    { x: 686, y: 400, w: 242, h: 66 },  // Duty <-> Reception (left of doorway + window)
    { x: 996, y: 400, w: 294, h: 22 },  // Upper rooms <-> Lower rooms (right of doorway)
    { x: 996, y: 422, w: 120, h: 42 },  // Brick face reception right
    { x: 1030, y: 98, w: 24, h: 214 },  // Duty <-> Cell (above doorway)
    { x: 1030, y: 382, w: 24, h: 26 },  // Duty <-> Cell (below doorway)
    { x: 1110, y: 406, w: 22, h: 96 },  // Reception <-> Utility (above doorway)
    { x: 1110, y: 572, w: 22, h: 82 },  // Reception <-> Utility (below doorway)

    // Reception furniture
    { x: 694, y: 462, w: 36, h: 42 },   // Coat rack
    { x: 694, y: 618, w: 132, h: 30 },  // Waiting bench
    { x: 906, y: 552, w: 16, h: 100 },  // Low wooden divider rail
    { x: 976, y: 572, w: 120, h: 70 },  // Writing table + chair + bin

    // Duty Office furniture
    { x: 692, y: 126, w: 94, h: 66 },   // Top-left shelf
    { x: 906, y: 122, w: 120, h: 74 },  // Filing cabinets
    { x: 984, y: 212, w: 46, h: 90 },   // Side cabinet
    { x: 692, y: 374, w: 132, h: 26 },  // Window counter
    { x: 786, y: 232, w: 134, h: 66 },  // Main Duty Desk
    { x: 824, y: 196, w: 50, h: 38 },   // Semyonych chair

    // Holding Cell room
    { x: 1054, y: 244, w: 72, h: 52 },  // Bars left
    { x: 1188, y: 244, w: 98, h: 52 },  // Bars right
    { x: 1102, y: 146, w: 128, h: 46 }, // Cell bench
    { x: 1228, y: 304, w: 56, h: 92 },  // Inspection table

    // Utility room
    { x: 1152, y: 432, w: 46, h: 42 },  // Breaker box
    { x: 1226, y: 436, w: 52, h: 62 },  // Gear locker
    { x: 1204, y: 604, w: 74, h: 46 }   // Generator/unit
  ];

  // Interactive hinged doors (drawn live on canvas + toggleable collision)
  function makeDoors() {
    return [
      { id: 'front',   name: 'Входная дверь', x: 677,  y: 504, len: 80, dir: 'v', swing: -1, open: false, anim: 0, metal: true },
      { id: 'duty',    name: 'Дверь в дежурку', x: 930, y: 416, len: 66, dir: 'h', swing: -1, open: false, anim: 0, metal: false },
      { id: 'cell',    name: 'Дверь в КПЗ', x: 1042, y: 314, len: 66, dir: 'v', swing: 1,  open: false, anim: 0, metal: true },
      { id: 'utility', name: 'Дверь в подсобку', x: 1121, y: 504, len: 66, dir: 'v', swing: 1, open: false, anim: 0, metal: false },
      { id: 'back',    name: 'Чёрный выход', x: 1296, y: 512, len: 70, dir: 'v', swing: -1, open: false, anim: 0, metal: true },
      { id: 'bars',    name: 'Решётка камеры', x: 1126, y: 274, len: 62, dir: 'h', swing: 1, open: false, anim: 0, metal: true }
    ];
  }

  // Interior room darkness zones (smoothly reveal when Maks enters)
  const ROOMS = [
    { id: 'reception', x: 682,  y: 452, w: 436, h: 204, dark: 0.88 },
    { id: 'duty',      x: 682,  y: 96,  w: 356, h: 314, dark: 0.88 },
    { id: 'cell',      x: 1044, y: 96,  w: 248, h: 314, dark: 0.88 },
    { id: 'utility',   x: 1122, y: 416, w: 170, h: 240, dark: 0.88 }
  ];

  // State
  let doors = [];
  const player = {
    x: 505, y: 552, r: 16, angle: 0,
    speed: 148, walkCycle: 0, stepTimer: 0,
    flashlight: false, wetSteps: 8,
    currentRoom: 'outside'
  };
  const cam = { x: 505, y: 552, zoom: 1.32 };
  const sem = { x: 849, y: 221, talked: false };

  // Controls
  const joy = { active: false, id: null, sx: 0, sy: 0, cx: 0, cy: 0, dx: 0, dy: 0 };
  const keys = {};
  const footprints = [];
  const rainDrops = Array.from({ length: 130 }, () => ({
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

  function getRoomAt(x, y) {
    for (const r of ROOMS) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
    }
    return 'outside';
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
          ? { x: d.x - 6, y: d.y, w: 12, h: d.len }
          : { x: d.x, y: d.y - 6, w: d.len, h: 12 };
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
      if (dist < 64 && dist < bestDist) {
        bestDist = dist;
        best = {
          label: d.open ? `Закрыть · ${d.name}` : `Открыть · ${d.name}`,
          run: () => {
            d.open = !d.open;
            window.OtdelAudio.sfx('door');
          }
        };
      }
    }

    // Semyonych in Duty Office
    const distSem = Math.hypot(player.x - 852, player.y - 315);
    if (distSem < 78 && player.currentRoom === 'duty') {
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
    if (player.currentRoom === 'duty' && Math.hypot(player.x - 778, player.y - 356) < 62) {
      best = {
        label: 'Окошко дежурной части',
        run: () => {
          showDialogue([
            {
              name: 'Макс',
              portrait: './assets/portraits/maks.png',
              text: 'В приёмной пока никого нет. Как только подойдёт гражданин — проверим документы через это окошко.'
            }
          ]);
        }
      };
    }

    // Breaker box in Utility Room
    if (player.currentRoom === 'utility' && Math.hypot(player.x - 1175, player.y - 492) < 60) {
      best = {
        label: 'Осмотреть электрощиток',
        run: () => {
          showDialogue([
            {
              name: 'Макс',
              portrait: './assets/portraits/maks.png',
              text: 'Старый советский щиток гудит, один автомат еле держится. Если гроза усилится — свет точно вырубит.'
            }
          ]);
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
    cam.zoom = Math.max(1.15, Math.min(1.65, W / 640));
  }

  let lastT = performance.now();
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    // 1. Movement (Joystick + Keyboard)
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

      // Smooth rotation toward movement direction
      const targetAngle = Math.atan2(vy, vx);
      let diff = targetAngle - player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.angle += diff * Math.min(1, dt * 13);

      player.walkCycle += dt * 10.5 * clamped;
      player.stepTimer -= dt * clamped;
      if (player.stepTimer <= 0) {
        player.stepTimer = 0.34;
        const indoorsNow = player.currentRoom !== 'outside';
        window.OtdelAudio.sfx(indoorsNow ? 'footstep_in' : 'footstep_out');
        if (!indoorsNow) {
          player.wetSteps = 7;
        } else if (player.wetSteps > 0) {
          player.wetSteps--;
          footprints.push({
            x: player.x + (Math.random() - 0.5) * 6,
            y: player.y + (Math.random() - 0.5) * 6,
            a: player.angle,
            life: 1.0
          });
        }
      }
    } else {
      player.walkCycle *= 0.85;
    }

    // 2. Room tracking & Audio muffling
    const room = getRoomAt(player.x, player.y);
    if (room !== player.currentRoom) {
      player.currentRoom = room;
      const indoorsNow = room !== 'outside';
      window.OtdelAudio.setIndoors(indoorsNow);
      if (indoorsNow && !enteredOutpost) {
        enteredOutpost = true;
        hudTask.textContent = 'Поговорить с Семёнычем в дежурке';
      }
    }

    // Smooth room darkness transitions
    for (const r of ROOMS) {
      const targetDark = (player.currentRoom === r.id) ? 0.0 : 0.86;
      r.dark += (targetDark - r.dark) * Math.min(1, dt * 7.5);
    }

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

    // Smooth camera follow + world clamping
    cam.x += (player.x - cam.x) * Math.min(1, dt * 6.5);
    cam.y += (player.y - cam.y) * Math.min(1, dt * 6.5);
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

    // Base high-detail map
    if (mapImg.complete && mapImg.naturalWidth) {
      ctx.drawImage(mapImg, 0, 0, MAP_W, MAP_H);
    }

    // Wet indoor footprints
    for (const fp of footprints) {
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(fp.a);
      ctx.fillStyle = `rgba(18, 28, 38, ${(fp.life * 0.42).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Hinged doors
    for (const d of doors) {
      ctx.save();
      ctx.translate(d.x, d.y);
      const baseAngle = d.dir === 'v' ? Math.PI / 2 : 0;
      const openAngle = baseAngle + d.anim * (Math.PI * 0.48) * d.swing;
      ctx.rotate(openAngle);
      // Door shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(0, -1, d.len, 10);
      // Door leaf
      ctx.fillStyle = d.id === 'bars' ? '#3b424c' : d.metal ? '#2c343d' : '#4a3525';
      ctx.fillRect(0, -3.5, d.len, 7);
      ctx.strokeStyle = d.metal ? '#12161c' : '#241810';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, -3.5, d.len, 7);
      // Handle
      ctx.fillStyle = '#a89f91';
      ctx.fillRect(d.len - 10, -4.5, 4, 9);
      ctx.restore();
    }

    // Semyonych seated at Duty Office desk (exact angle + subtle breathing & pen micro-motion)
    if (sprSemDesk.complete && sprSemDesk.naturalWidth) {
      ctx.save();
      const breath = 1 + Math.sin(now * 0.0022) * 0.012;
      const penWiggle = Math.sin(now * 0.009) * 0.025;
      ctx.translate(sem.x, sem.y);
      // Directional shadow cast up-right away from warm desk lamp
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(4, -5, 24, 19, 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate((194 * Math.PI) / 180 + penWiggle);
      const sw = 52 * breath;
      const sh = sw * (sprSemDesk.naturalHeight / sprSemDesk.naturalWidth);
      ctx.drawImage(sprSemDesk, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();
    }

    // Maks (Player) with live shadow, alternating boot steps, subtle sway & flashlight sprite
    ctx.save();
    ctx.translate(player.x, player.y);
    // Soft directional contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 19, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(player.angle + Math.PI / 2);

    // Subtle alternating boot tips peeking out when walking
    const stride = Math.sin(player.walkCycle) * 7.5;
    if (Math.abs(stride) > 0.8) {
      ctx.fillStyle = '#14171d';
      ctx.beginPath(); ctx.ellipse(-7, stride, 4.2, 6.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(7, -stride, 4.2, 6.2, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Slight natural shoulder sway while walking
    ctx.rotate(Math.sin(player.walkCycle) * 0.055);
    const activeSpr = player.flashlight ? sprMaksFlash : sprMaksWalk;
    if (activeSpr.complete && activeSpr.naturalWidth) {
      const sz = 66;
      ctx.drawImage(activeSpr, -sz / 2, -sz / 2, sz, sz);
    }
    ctx.restore();

    // Room Darkness Overlay (hides unvisited / closed rooms cleanly!)
    for (const r of ROOMS) {
      if (r.dark > 0.01) {
        ctx.fillStyle = `rgba(3, 5, 9, ${r.dark.toFixed(3)})`;
        ctx.fillRect(r.x, r.y, r.w, r.h);
      }
    }

    // Volumetric Flashlight Cone (cuts softly through dark rooms & outdoor rain!)
    if (player.flashlight) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Origin at Maks's left hand holding flashlight
      const fx = player.x + Math.cos(player.angle) * 20 + Math.cos(player.angle - Math.PI / 2) * 11;
      const fy = player.y + Math.sin(player.angle) * 20 + Math.sin(player.angle - Math.PI / 2) * 11;
      const beamLen = 235;
      const cone = ctx.createRadialGradient(fx, fy, 4, fx, fy, beamLen);
      cone.addColorStop(0, 'rgba(255, 245, 215, 0.50)');
      cone.addColorStop(0.35, 'rgba(255, 232, 185, 0.24)');
      cone.addColorStop(0.75, 'rgba(220, 210, 180, 0.07)');
      cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.arc(fx, fy, beamLen, player.angle - 0.38, player.angle + 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Live Outdoor Lighting: UAZ Rotating Blue Beacon + Warm Porch Glow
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
    bHalo.addColorStop(0, `rgba(45, 140, 255, ${(0.24 * bluePeak).toFixed(2)})`);
    bHalo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bHalo; ctx.beginPath(); ctx.arc(bx, by, 155, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Live Outdoor-Only Rain (strictly outside the building x < 668)
    if (window.OtdelScene.cfg.rainLevel > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 668, MAP_H);
      ctx.rect(668, 0, MAP_W - 668, 80);
      ctx.rect(668, 678, MAP_W - 668, MAP_H - 678);
      ctx.rect(1306, 80, MAP_W - 1306, 600);
      ctx.clip();

      ctx.strokeStyle = 'rgba(195, 224, 250, 0.30)';
      ctx.lineWidth = 1.05;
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

    // 4. Floating Virtual Joystick Overlay (drawn in screen space when thumb is down)
    if (joy.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(232, 229, 220, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(joy.sx, joy.sy, 46, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(232, 229, 220, 0.42)';
      ctx.beginPath();
      ctx.arc(joy.cx, joy.cy, 19, 0, Math.PI * 2);
      ctx.fill();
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
      const maxR = 46;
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
    for (const r of ROOMS) r.dark = 0.88;
    player.x = 505; player.y = 552; player.angle = 0;
    player.flashlight = false; player.wetSteps = 8; player.currentRoom = 'outside';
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
