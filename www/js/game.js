window.OtdelGame = (() => {
  const MAP_W = 2360;
  const MAP_H = 960;

  let running = false;
  let rafId = null;
  let canvas, ctx, W = 0, H = 0;

  // Assets (2.3K stitched 2-piece map + 4-phase Maks walk + Semyonych)
  const mapImg = new Image();
  const sprMaksIdle = new Image();
  const sprMaksStepL = new Image();
  const sprMaksStepR = new Image();
  const sprMaksFlash = new Image();
  const sprSemDesk = new Image();
  let assetsLoaded = false;

  function loadAssets() {
    if (assetsLoaded) return;
    assetsLoaded = true;
    mapImg.src = './assets/ch1_map.jpg?v=11';
    sprMaksIdle.src = './assets/sprites/maks_walk.png?v=8';
    sprMaksStepL.src = './assets/sprites/maks_step_l.png?v=10';
    sprMaksStepR.src = './assets/sprites/maks_step_r.png?v=10';
    sprMaksFlash.src = './assets/sprites/maks_flash.png?v=8';
    sprSemDesk.src = './assets/sprites/semenych_desk.png?v=8';
  }

  // Opaque structural walls on 2360x960 stitched map (used for collision AND tight flashlight raycasting)
  const WALLS = [
    // Building outer walls
    { x: 1228, y: 0,   w: 1112, h: 32 },   // Top
    { x: 1228, y: 856, w: 1112, h: 42 },   // Bottom
    { x: 1228, y: 0,   w: 34,   h: 668 },  // Left above front door
    { x: 1228, y: 762, w: 34,   h: 136 },  // Left below front door
    { x: 2306, y: 0,   w: 34,   h: 898 },  // Right outer wall

    // Interior dividing walls
    { x: 1254, y: 472, w: 382, h: 84 },    // Duty <-> Reception (left of doorway + window)
    { x: 1744, y: 472, w: 564, h: 36 },    // Upper <-> Lower (right of Duty doorway)
    { x: 1744, y: 508, w: 196, h: 52 },    // Brick face reception right
    { x: 1852, y: 28,  w: 34,  h: 322 },   // Duty <-> Cell (above doorway)
    { x: 1852, y: 446, w: 34,  h: 34 },    // Duty <-> Cell (below doorway)
    { x: 1922, y: 508, w: 32,  h: 160 },   // Reception <-> Utility (above doorway)
    { x: 1922, y: 768, w: 32,  h: 92 }     // Reception <-> Utility (below doorway)
  ];

  // Solid props (UAZ-469, porch railing, furniture, holding cell bars)
  const PROPS = [
    { x: 325, y: 662, w: 480, h: 232 },    // UAZ-469 police SUV
    { x: 1068, y: 575, w: 165, h: 22 },    // Porch railing

    // Reception furniture
    { x: 1272, y: 576, w: 54, h: 64 },     // Coat rack
    { x: 1272, y: 814, w: 224, h: 44 },    // Waiting bench
    { x: 1624, y: 724, w: 24, h: 136 },    // Low wooden divider rail
    { x: 1748, y: 744, w: 174, h: 112 },   // Writing table + chair + bin

    // Duty Office furniture
    { x: 1270, y: 66,  w: 156, h: 98 },    // Top-left shelf
    { x: 1630, y: 60,  w: 204, h: 114 },   // Filing cabinets
    { x: 1776, y: 194, w: 74, h: 142 },    // Side cabinet
    { x: 1270, y: 438, w: 218, h: 36 },    // Window counter
    { x: 1430, y: 242, w: 226, h: 108 },   // Main Duty Desk
    { x: 1492, y: 178, w: 80, h: 64 },     // Semyonych chair

    // Holding Cell room
    { x: 1886, y: 256, w: 136, h: 68 },    // Bars left
    { x: 2124, y: 256, w: 182, h: 68 },    // Bars right
    { x: 1966, y: 102, w: 224, h: 74 },    // Cell bench
    { x: 2190, y: 356, w: 94, h: 146 },    // Inspection table

    // Utility room
    { x: 2012, y: 536, w: 72, h: 66 },     // Breaker box
    { x: 2144, y: 544, w: 92, h: 102 },    // Gear locker
    { x: 2100, y: 794, w: 128, h: 72 }     // Generator/unit
  ];

  const SOLIDS = [...WALLS, ...PROPS];

  function makeDoors() {
    return [
      { id: 'front',   name: 'Входная дверь',    x: 1245, y: 668, len: 94,  dir: 'v', swing: -1, open: false, anim: 0, kind: 'metal' },
      { id: 'duty',    name: 'Дверь в дежурку',  x: 1636, y: 492, len: 108, dir: 'h', swing: -1, open: false, anim: 0, kind: 'wood' },
      { id: 'cell',    name: 'Дверь в КПЗ',      x: 1869, y: 350, len: 96,  dir: 'v', swing: -1, open: false, anim: 0, kind: 'metal' },
      { id: 'utility', name: 'Дверь в подсобку', x: 1938, y: 668, len: 100, dir: 'v', swing: -1, open: false, anim: 0, kind: 'wood' },
      { id: 'bars',    name: 'Решётка камеры',   x: 2022, y: 294, len: 102, dir: 'h', slide: 1,  open: false, anim: 0, kind: 'bars' }
    ];
  }

  const BLDG = { x: 1252, y: 26, w: 1060, h: 836 };

  let doors = [];
  let interiorDark = 0.85;
  let exteriorDark = 0.0;

  const player = {
    x: 920, y: 710, r: 20, angle: 0,
    speed: 148, walkDist: 0, isMoving: false, lastStrideHalf: -1,
    flashlight: false, wetSteps: 8, indoors: false
  };
  const cam = { x: 920, y: 710, zoom: 0.65 };
  const sem = { x: 1536, y: 216, talked: false };

  const joy = { active: false, id: null, sx: 0, sy: 0, cx: 0, cy: 0, dx: 0, dy: 0 };
  const keys = {};
  const footprints = [];
  const rainDrops = Array.from({ length: 180 }, () => ({
    x: Math.random() * 1245, y: Math.random() * MAP_H,
    spd: 580 + Math.random() * 260, len: 20 + Math.random() * 18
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
    if (nx < 110 || nx > 2330 || ny < 45 || ny > 920) return true;
    for (const s of SOLIDS) {
      if (circleIntersectsRect(nx, ny, r, s)) return true;
    }
    for (const d of doors) {
      if (d.anim < 0.55) {
        const dr = d.dir === 'v'
          ? { x: d.x - 8, y: d.y, w: 16, h: d.len }
          : { x: d.x, y: d.y - 8, w: d.len, h: 16 };
        if (circleIntersectsRect(nx, ny, r, dr)) return true;
      }
    }
    return false;
  }

  // Tight raycast vs walls & closed doors (overlap padded slightly so zero light leaks at door hinges!)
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
      if (dr.kind !== 'bars' && dr.anim < 0.35) {
        const box = dr.dir === 'v'
          ? { x: dr.x - 6, y: dr.y - 6, w: 12, h: dr.len + 12 }
          : { x: dr.x - 6, y: dr.y - 6, w: dr.len + 12, h: 12 };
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
      if (dist < 96 && dist < bestDist) {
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

    const distSem = Math.hypot(player.x - 1540, player.y - 380);
    if (distSem < 130 && player.indoors && player.y < 480 && player.x < 1850) {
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

    if (player.indoors && player.y < 480 && Math.hypot(player.x - 1405, player.y - 420) < 92) {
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

    if (player.indoors && player.x > 1940 && Math.hypot(player.x - 2048, player.y - 620) < 92) {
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
    // Native crisp 1:1-friendly zoom on 2360x960 stitched map!
    cam.zoom = Math.max(0.54, Math.min(0.76, H / 590));
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  // Gritty inked door renderer matching the painted style of the map (wood planks / scratched steel + frame)
  function drawArtDoor(d) {
    ctx.save();
    ctx.translate(d.x, d.y);
    const baseAngle = d.dir === 'v' ? Math.PI / 2 : 0;
    const openAngle = baseAngle + easeOutCubic(d.anim) * (Math.PI * 0.48) * d.swing;
    ctx.rotate(openAngle);

    const w = d.len;
    const t = 11;

    // Soft ambient floor shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(2, 2, w - 2, t + 2);

    if (d.kind === 'wood') {
      // Dark worn Soviet office wood door with grain & inset panel
      ctx.fillStyle = '#3f2c1f';
      ctx.fillRect(0, -t / 2, w, t);
      ctx.fillStyle = '#523928';
      ctx.fillRect(6, -t / 2 + 2, w - 12, t - 4);
      // Wood grain lines
      ctx.fillStyle = 'rgba(20, 12, 8, 0.35)';
      ctx.fillRect(10, -1, w - 20, 1.5);
    } else {
      // Heavy scratched dark steel security door (Entrance / Holding Cell)
      ctx.fillStyle = '#252c34';
      ctx.fillRect(0, -t / 2, w, t);
      ctx.fillStyle = '#343d47';
      ctx.fillRect(5, -t / 2 + 2, w - 10, t - 4);
      // Rivets
      ctx.fillStyle = '#14181e';
      for (let rx = 8; rx < w - 8; rx += 18) {
        ctx.fillRect(rx, -t / 2 + 2.5, 2, 2);
      }
    }

    // Crisp dark ink outline matching map art
    ctx.strokeStyle = '#0c0e12';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(0, -t / 2, w, t);

    // Subtle top edge catchlight
    ctx.fillStyle = 'rgba(255, 240, 215, 0.09)';
    ctx.fillRect(2, -t / 2 + 1.5, w - 4, 2);

    // Hinge & handle
    ctx.fillStyle = '#181c22';
    ctx.beginPath(); ctx.arc(4, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9c9284';
    ctx.fillRect(w - 18, -t / 2 - 2.5, 6, t + 5);
    ctx.strokeStyle = '#0c0e12';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(w - 18, -t / 2 - 2.5, 6, t + 5);

    ctx.restore();
  }

  let lastT = performance.now();
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    // 1. Weighted Door Kickers 1 Movement (slight step cadence modulation -> zero ice-skating!)
    let mx = joy.dx, my = joy.dy;
    if (keys.KeyW || keys.ArrowUp) my -= 1;
    if (keys.KeyS || keys.ArrowDown) my += 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1;
    if (keys.KeyD || keys.ArrowRight) mx += 1;
    const mag = Math.hypot(mx, my);

    if (mag > 0.08 && dlgBar.hidden) {
      player.isMoving = true;
      const clamped = Math.min(1, mag);

      // Subtle step-weight modulation synced to stride cycle
      const strideSin = Math.abs(Math.sin((player.walkDist / 44) * Math.PI));
      const cadence = 0.85 + 0.15 * strideSin;
      const vx = (mx / mag) * clamped * player.speed * cadence * dt;
      const vy = (my / mag) * clamped * player.speed * cadence * dt;

      const oldX = player.x, oldY = player.y;
      if (!isBlocked(player.x + vx, player.y, player.r)) player.x += vx;
      if (!isBlocked(player.x, player.y + vy, player.r)) player.y += vy;

      const moved = Math.hypot(player.x - oldX, player.y - oldY);
      player.walkDist += moved;

      const targetAngle = Math.atan2(vy, vx);
      let diff = targetAngle - player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.angle += diff * Math.min(1, dt * 11);

      // Trigger footstep audio & wet prints strictly when each boot plants on the floor
      const halfStep = Math.floor(player.walkDist / 44);
      if (halfStep !== player.lastStrideHalf && moved > 0.15) {
        player.lastStrideHalf = halfStep;
        window.OtdelAudio.sfx(player.indoors ? 'footstep_in' : 'footstep_out');
        if (!player.indoors) {
          player.wetSteps = 7;
        } else if (player.wetSteps > 0) {
          player.wetSteps--;
          footprints.push({
            x: player.x + (Math.random() - 0.5) * 8,
            y: player.y + (Math.random() - 0.5) * 8,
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
      const spd = d.kind === 'bars' ? 5.5 : 7.8;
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
      ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Doors (painted-style inked wood/steel + sliding iron bars)
    for (const d of doors) {
      if (d.kind === 'bars') {
        const slideX = easeOutCubic(d.anim) * 90;
        ctx.save();
        ctx.translate(d.x + slideX, d.y);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.fillRect(0, 3, d.len, 12);
        ctx.fillStyle = '#363e48';
        ctx.fillRect(0, -5, d.len, 10);
        ctx.strokeStyle = '#0c0e12';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, -5, d.len, 10);
        ctx.fillStyle = '#6c7785';
        for (let bx = 9; bx < d.len - 6; bx += 16) ctx.fillRect(bx, -5, 4.5, 10);
        ctx.fillStyle = '#1b2028';
        ctx.fillRect(6, -6.5, 14, 13);
        ctx.restore();
      } else {
        drawArtDoor(d);
      }
    }

    // Semyonych seated at Duty Office desk
    if (sprSemDesk.complete && sprSemDesk.naturalWidth) {
      ctx.save();
      const breath = 1 + Math.sin(now * 0.0022) * 0.012;
      const penWiggle = Math.sin(now * 0.0085) * 0.022;
      ctx.translate(sem.x, sem.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath(); ctx.ellipse(6, -7, 34, 28, 0.25, 0, Math.PI * 2); ctx.fill();

      ctx.rotate((194 * Math.PI) / 180 + penWiggle);
      const sw = 84 * breath;
      const sh = sw * (sprSemDesk.naturalHeight / sprSemDesk.naturalWidth);
      ctx.drawImage(sprSemDesk, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();

      if (player.indoors && !sem.talked) {
        const pulse = 0.55 + Math.sin(now * 0.005) * 0.35;
        ctx.fillStyle = `rgba(255, 226, 165, ${pulse.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(sem.x, sem.y - 52, 5.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Maks (Player) with smooth cross-faded Door Kickers 1 stride!
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.beginPath(); ctx.ellipse(5, 7, 28, 25, 0, 0, Math.PI * 2); ctx.fill();

    ctx.rotate(player.angle + Math.PI / 2);

    const sz = 104;
    if (player.flashlight) {
      if (player.isMoving) ctx.rotate(Math.sin((player.walkDist / 44) * Math.PI) * 0.045);
      if (sprMaksFlash.complete && sprMaksFlash.naturalWidth) {
        ctx.drawImage(sprMaksFlash, -sz / 2, -sz / 2, sz, sz);
      }
    } else if (player.isMoving) {
      // Smooth sinusoidal blend between Idle <-> StepL <-> Idle <-> StepR (zero hard frame snap!)
      const s = Math.sin((player.walkDist / 44) * Math.PI);
      const stepAmt = Math.abs(s); // 0..1
      const stepSpr = s >= 0 ? sprMaksStepL : sprMaksStepR;
      ctx.rotate(s * 0.035); // subtle natural shoulder twist

      if (sprMaksIdle.complete && sprMaksIdle.naturalWidth && stepAmt < 0.98) {
        ctx.globalAlpha = 1 - stepAmt * 0.85;
        ctx.drawImage(sprMaksIdle, -sz / 2, -sz / 2, sz, sz);
      }
      if (stepSpr.complete && stepSpr.naturalWidth && stepAmt > 0.02) {
        ctx.globalAlpha = stepAmt;
        ctx.drawImage(stepSpr, -sz / 2, -sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
    } else {
      if (sprMaksIdle.complete && sprMaksIdle.naturalWidth) {
        ctx.drawImage(sprMaksIdle, -sz / 2, -sz / 2, sz, sz);
      }
    }
    ctx.restore();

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

    // TRUE Raycasted Volumetric Flashlight Cone (originates straight from lens & stops cleanly at walls/doors)
    if (player.flashlight) {
      ctx.save();
      const fx = player.x + Math.cos(player.angle) * 32 + Math.cos(player.angle - Math.PI / 2) * 16;
      const fy = player.y + Math.sin(player.angle) * 32 + Math.sin(player.angle - Math.PI / 2) * 16;
      const maxDist = 340;
      const halfSpread = 0.44;
      const steps = 36;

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

      const fanSteps = 9;
      for (let k = 0; k < fanSteps; k++) {
        const frac = k / (fanSteps - 1);
        const spread = halfSpread * (1.0 - frac * 0.65);
        const dist = maxDist * (0.85 + frac * 0.15);
        const alpha = 0.045 + frac * 0.025;
        const grad = ctx.createRadialGradient(fx, fy, 4, fx, fy, dist);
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

      const lens = ctx.createRadialGradient(fx, fy, 1, fx, fy, 26);
      lens.addColorStop(0, 'rgba(255, 252, 238, 0.72)');
      lens.addColorStop(0.45, 'rgba(255, 236, 185, 0.25)');
      lens.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lens;
      ctx.beginPath(); ctx.arc(fx, fy, 26, 0, Math.PI * 2); ctx.fill();

      ctx.restore();
    }

    // Live Outdoor Lighting: UAZ Rotating Blue Beacon (exact position 566, 745)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rot = (now * 0.0068) % (Math.PI * 2);
    const bluePeak = 0.18 + Math.pow(Math.max(0, Math.sin(rot)), 4) * 0.82;
    const bx = 566, by = 745;
    const bCore = ctx.createRadialGradient(bx, by, 2, bx, by, 42);
    bCore.addColorStop(0, `rgba(225, 246, 255, ${(0.9 * bluePeak).toFixed(2)})`);
    bCore.addColorStop(0.4, `rgba(50, 155, 255, ${(0.6 * bluePeak).toFixed(2)})`);
    bCore.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bCore; ctx.beginPath(); ctx.arc(bx, by, 42, 0, Math.PI * 2); ctx.fill();

    const bHalo = ctx.createRadialGradient(bx, by, 6, bx, by, 240);
    bHalo.addColorStop(0, `rgba(45, 140, 255, ${(0.22 * bluePeak).toFixed(2)})`);
    bHalo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bHalo; ctx.beginPath(); ctx.arc(bx, by, 240, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Live Outdoor-Only Rain (strictly outside the building x < 1234)
    if (window.OtdelScene.cfg.rainLevel > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 1234, MAP_H);
      ctx.rect(1234, 862, MAP_W - 1234, MAP_H - 862);
      ctx.clip();

      ctx.strokeStyle = player.indoors ? 'rgba(185, 215, 245, 0.22)' : 'rgba(195, 224, 250, 0.30)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      for (const rd of rainDrops) {
        rd.y += rd.spd * dt;
        rd.x -= rd.spd * 0.14 * dt;
        if (rd.y > MAP_H) { rd.y = -25; rd.x = Math.random() * 1300; }
        if (rd.x < 0) rd.x += 1300;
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
    player.x = 920; player.y = 710; player.angle = 0;
    player.walkDist = 0; player.isMoving = false; player.lastStrideHalf = -1;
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
