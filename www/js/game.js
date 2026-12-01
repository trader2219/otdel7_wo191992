window.OtdelGame = (() => {
  const MAP_W = 2360;
  const MAP_H = 960;

  let running = false;
  let rafId = null;
  let canvas, ctx, W = 0, H = 0;

  // Assets (2.3K map + AI painted doors + overhead cell bars + Maks & Semyonych)
  const mapImg = new Image();
  const sprMaksIdle = new Image();
  const sprMaksFlash = new Image();
  const sprSemDesk = new Image();
  const sprDoorWood = new Image();
  const sprDoorMetal = new Image();
  const sprCellBarsTop = new Image();
  let assetsLoaded = false;

  function loadAssets() {
    if (assetsLoaded) return;
    assetsLoaded = true;
    mapImg.src = './assets/ch1_map.jpg?v=11';
    sprMaksIdle.src = './assets/sprites/maks_walk.png?v=8';
    sprMaksFlash.src = './assets/sprites/maks_flash.png?v=8';
    sprSemDesk.src = './assets/sprites/semenych_desk.png?v=8';
    sprDoorWood.src = './assets/sprites/door_wood.png?v=14';
    sprDoorMetal.src = './assets/sprites/door_metal.png?v=14';
    sprCellBarsTop.src = './assets/sprites/cell_bars_top.png?v=14';
  }

  // Pixel-verified structural walls on 2360x960 map (zero invisible protrusions!)
  const WALLS = [
    { x: 1228, y: 0,   w: 1112, h: 30 },   // Top outer
    { x: 1228, y: 862, w: 1112, h: 36 },   // Bottom outer
    { x: 1228, y: 0,   w: 32,   h: 668 },  // Left outer above front door
    { x: 1228, y: 764, w: 32,   h: 134 },  // Left outer below front door
    { x: 2308, y: 0,   w: 32,   h: 898 },  // Right outer

    // Interior dividing walls (exact black brick coordinates!)
    { x: 1254, y: 472, w: 412, h: 102 },   // Duty <-> Reception left (ends x=1666)
    { x: 1788, y: 472, w: 520, h: 36 },    // Upper <-> Lower right (starts x=1788)
    { x: 1788, y: 508, w: 200, h: 68 },    // Brick face reception right (x=1788..1988)
    { x: 1852, y: 28,  w: 34,  h: 364 },   // Duty <-> Cell above doorway (ends y=392)
    { x: 1852, y: 464, w: 34,  h: 14 },    // Duty <-> Cell below doorway (starts y=464)
    { x: 1988, y: 508, w: 34,  h: 176 },   // Reception <-> Utility above doorway (x=1988..2022, ends y=684)
    { x: 1988, y: 778, w: 34,  h: 86 }     // Reception <-> Utility below doorway (starts y=778)
  ];

  // Solid props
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

    // Holding Cell room (lower jail bars left & right of sliding gate at x: 2008..2130)
    { x: 1886, y: 274, w: 122, h: 64 },    // Bars left (1886..2008)
    { x: 2130, y: 274, w: 178, h: 64 },    // Bars right (2130..2308)
    { x: 1966, y: 102, w: 224, h: 74 },    // Cell bench
    { x: 2190, y: 356, w: 94, h: 146 },    // Inspection table

    // Utility room
    { x: 2056, y: 536, w: 72, h: 66 },     // Breaker box
    { x: 2180, y: 544, w: 92, h: 102 },    // Gear locker
    { x: 2130, y: 794, w: 128, h: 72 }     // Generator/unit
  ];

  const SOLIDS = [...WALLS, ...PROPS];

  // Pixel-verified doors aligned strictly inside each brick jamb!
  function makeDoors() {
    return [
      { id: 'front',   name: 'Входная дверь',    x: 1244, y: 668, len: 96,  dir: 'v', swing: -1, open: false, anim: 0, kind: 'metal' },
      { id: 'duty',    name: 'Дверь в дежурку',  x: 1666, y: 492, len: 122, dir: 'h', swing: -1, open: false, anim: 0, kind: 'wood' },
      { id: 'cell',    name: 'Дверь в КПЗ',      x: 1869, y: 392, len: 72,  dir: 'v', swing: -1, open: false, anim: 0, kind: 'metal' },
      { id: 'utility', name: 'Дверь в подсобку', x: 2005, y: 684, len: 94,  dir: 'v', swing: -1, open: false, anim: 0, kind: 'wood' },
      { id: 'bars',    name: 'Решётка камеры',   x: 2008, y: 322, len: 122, dir: 'h', slide: 1,  open: false, anim: 0, kind: 'bars' }
    ];
  }

  const BLDG = { x: 1252, y: 26, w: 1060, h: 836 };

  let doors = [];
  let interiorDark = 0.85;
  let exteriorDark = 0.0;

  // Player with smooth velocity inertia + torso follow angle for fluid AAA feel!
  const player = {
    x: 920, y: 710, vx: 0, vy: 0,
    r: 18, angle: 0, bodyAngle: 0,
    speed: 222, walkPhase: 0, moveBlend: 0, lastStepIdx: 0,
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
      if (dist < 102 && dist < bestDist) {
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

    if (player.indoors && player.x > 2010 && Math.hypot(player.x - 2090, player.y - 620) < 92) {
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
    cam.zoom = Math.max(0.54, Math.min(0.76, H / 590));
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function angleLerp(cur, tgt, factor) {
    let diff = tgt - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * Math.min(1, factor);
  }

  // Render real AI-painted top-down doors (wood & riveted steel) with handles & soft shadow!
  function drawArtDoor(d) {
    ctx.save();
    ctx.translate(d.x, d.y);
    const baseAngle = d.dir === 'v' ? Math.PI / 2 : 0;
    const openAngle = baseAngle + easeOutCubic(d.anim) * (Math.PI * 0.48) * d.swing;
    ctx.rotate(openAngle);

    // Subtle floor drop shadow beneath leaf
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.fillRect(2, 2, d.len - 2, 11);

    const img = d.kind === 'wood' ? sprDoorWood : sprDoorMetal;
    if (img.complete && img.naturalWidth) {
      // Preserve natural aspect ratio (tall enough so curved Soviet handles stay crisp & un-squashed!)
      const dh = Math.max(24, d.len * (img.naturalHeight / img.naturalWidth) * 1.45);
      ctx.drawImage(img, -3, -dh / 2, d.len + 6, dh);
    } else {
      ctx.fillStyle = d.kind === 'wood' ? '#4a3424' : '#2c343d';
      ctx.fillRect(0, -5, d.len, 10);
    }
    ctx.restore();
  }

  // Smooth 60 FPS 3-Layer Maks with Inertia, Head-Lead / Torso-Follow & Natural Arm Arc
  function drawMaks() {
    const blend = player.moveBlend;
    const swing = Math.sin(player.walkPhase) * blend;

    ctx.save();
    ctx.translate(player.x, player.y);

    // Soft contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.beginPath();
    ctx.ellipse(5, 7, 27, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lower body & limbs rotate with smooth torso follow angle
    ctx.rotate(player.bodyAngle + Math.PI / 2);

    // LAYER 1: Smooth alternating dark leather police boots stepping beneath shoulders
    if (blend > 0.02) {
      const leftFootY = -swing * 21;
      const rightFootY = swing * 21;
      for (const [fx, fy] of [[-12, leftFootY], [12, rightFootY]]) {
        ctx.save();
        ctx.translate(fx, fy);
        ctx.fillStyle = '#181c22';
        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.0, 10.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(130, 145, 165, 0.16)';
        ctx.beginPath();
        ctx.ellipse(0, -3.5, 3.0, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // LAYER 2: Smooth elliptical swinging uniform forearms + hands (forward AND subtly back!)
    if (!player.flashlight && blend > 0.02) {
      const leftArmY = swing * 18;
      const rightArmY = -swing * 18;
      for (const [side, ay] of [[-1, leftArmY], [1, rightArmY]]) {
        // Subtle inward arc as arm swings forward
        const ax = side * (26 - Math.max(0, -ay) * 0.14);
        if (Math.abs(ay) > 2.5) {
          ctx.save();
          ctx.translate(ax, ay);
          ctx.fillStyle = '#202733';
          ctx.strokeStyle = '#0c0f14';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.ellipse(0, ay < 0 ? 5 : -4, 6.0, 10.0, side * ay * 0.008, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#b98d70';
          ctx.beginPath();
          ctx.ellipse(0, ay < 0 ? -5 : 5, 4.6, 5.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // LAYER 3: Upper torso & cap slightly leading toward lookAngle + silky step twist
    let headLead = player.angle - player.bodyAngle;
    while (headLead > Math.PI) headLead -= Math.PI * 2;
    while (headLead < -Math.PI) headLead += Math.PI * 2;
    const clampedLead = Math.max(-0.18, Math.min(0.18, headLead * 0.65));

    const twist = player.flashlight ? (swing * 0.028) : (swing * 0.062);
    const bobScale = 1 + Math.abs(swing) * 0.018;
    ctx.rotate(clampedLead + twist);
    ctx.scale(bobScale, bobScale);

    const sz = 104;
    const spr = player.flashlight ? sprMaksFlash : sprMaksIdle;
    if (spr.complete && spr.naturalWidth) {
      ctx.drawImage(spr, -sz / 2, -sz / 2, sz, sz);
    }

    ctx.restore();
  }

  let lastT = performance.now();
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    // 1. Silky Physics Movement with Acceleration & Deceleration Inertia!
    let mx = joy.dx, my = joy.dy;
    if (keys.KeyW || keys.ArrowUp) my -= 1;
    if (keys.KeyS || keys.ArrowDown) my += 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1;
    if (keys.KeyD || keys.ArrowRight) mx += 1;
    const mag = Math.hypot(mx, my);

    let targetVx = 0, targetVy = 0;
    if (mag > 0.08 && dlgBar.hidden) {
      const clamped = Math.min(1, mag);
      targetVx = (mx / mag) * clamped * player.speed;
      targetVy = (my / mag) * clamped * player.speed;
      const inputAngle = Math.atan2(targetVy, targetVx);
      player.angle = angleLerp(player.angle, inputAngle, dt * 15);
    }

    // Smooth inertia (accel 11/s, decel 9.5/s -> real physical weight!)
    const accel = (targetVx !== 0 || targetVy !== 0) ? 11.5 : 9.5;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * accel);
    player.vy += (targetVy - player.vy) * Math.min(1, dt * accel);

    const oldX = player.x, oldY = player.y;
    if (!isBlocked(player.x + player.vx * dt, player.y, player.r)) player.x += player.vx * dt;
    else player.vx *= 0.2;
    if (!isBlocked(player.x, player.y + player.vy * dt, player.r)) player.y += player.vy * dt;
    else player.vy *= 0.2;

    const moved = Math.hypot(player.x - oldX, player.y - oldY);
    const curSpd = moved / Math.max(0.001, dt);
    const spdNorm = Math.min(1, curSpd / player.speed);

    // Torso gently catches up to lookAngle (classic Door Kickers / Hotline Miami organic motion)
    player.bodyAngle = angleLerp(player.bodyAngle, player.angle, dt * 8.5);

    player.walkPhase += moved * 0.044;
    player.moveBlend += (spdNorm - player.moveBlend) * Math.min(1, dt * 11);

    if (spdNorm > 0.18) {
      const stepIdx = Math.floor((player.walkPhase + Math.PI * 0.5) / Math.PI);
      if (stepIdx !== player.lastStepIdx) {
        player.lastStepIdx = stepIdx;
        window.OtdelAudio.sfx(player.indoors ? 'footstep_in' : 'footstep_out');
        if (!player.indoors) {
          player.wetSteps = 7;
        } else if (player.wetSteps > 0) {
          player.wetSteps--;
          footprints.push({
            x: player.x + (Math.random() - 0.5) * 8,
            y: player.y + (Math.random() - 0.5) * 8,
            a: player.bodyAngle, life: 1.0
          });
        }
      }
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

    // Subtle look-ahead camera follow
    const lookAheadX = player.x + (player.vx / player.speed) * 26;
    const lookAheadY = player.y + (player.vy / player.speed) * 26;
    cam.x += (lookAheadX - cam.x) * Math.min(1, dt * 5.8);
    cam.y += (lookAheadY - cam.y) * Math.min(1, dt * 5.8);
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

    for (const fp of footprints) {
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(fp.a);
      ctx.fillStyle = `rgba(18, 28, 38, ${(fp.life * 0.36).toFixed(2)})`;
      ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Doors (AI-painted wood/steel leaves + sliding iron bars)
    for (const d of doors) {
      if (d.kind === 'bars') {
        const slideX = easeOutCubic(d.anim) * 108;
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
        for (let bx = 9; bx < d.len - 6; bx += 18) ctx.fillRect(bx, -5, 4.5, 10);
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

    // Maks (Smooth 60 FPS 3-Layer Walk with Inertia & Head-Lead!)
    drawMaks();

    // Overhead Holding Cell Iron Bars drawn OVER Maks so he walks UNDERNEATH the cage roof!
    if (sprCellBarsTop.complete && sprCellBarsTop.naturalWidth) {
      ctx.drawImage(sprCellBarsTop, 1886, 36);
    }

    if (interiorDark > 0.008) {
      ctx.fillStyle = `rgba(3, 5, 9, ${interiorDark.toFixed(3)})`;
      ctx.fillRect(BLDG.x, BLDG.y, BLDG.w, BLDG.h);
    }

    if (exteriorDark > 0.008) {
      ctx.fillStyle = `rgba(3, 5, 10, ${exteriorDark.toFixed(3)})`;
      ctx.fillRect(0, 0, BLDG.x, MAP_H);
      ctx.fillRect(BLDG.x, 0, MAP_W - BLDG.x, BLDG.y);
      ctx.fillRect(BLDG.x, BLDG.y + BLDG.h, MAP_W - BLDG.x, MAP_H - (BLDG.y + BLDG.h));
      ctx.fillRect(BLDG.x + BLDG.w, BLDG.y, MAP_W - (BLDG.x + BLDG.w), BLDG.h);
    }

    // TRUE Raycasted Volumetric Flashlight Cone aligned strictly to lens pixel
    if (player.flashlight) {
      ctx.save();
      const fx = player.x + Math.cos(player.angle) * 38 + Math.cos(player.angle - Math.PI / 2) * 30;
      const fy = player.y + Math.sin(player.angle) * 38 + Math.sin(player.angle - Math.PI / 2) * 30;
      const maxDist = 340;
      const halfSpread = 0.42;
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

      const lens = ctx.createRadialGradient(fx, fy, 1, fx, fy, 24);
      lens.addColorStop(0, 'rgba(255, 252, 238, 0.78)');
      lens.addColorStop(0.45, 'rgba(255, 236, 185, 0.28)');
      lens.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lens;
      ctx.beginPath(); ctx.arc(fx, fy, 24, 0, Math.PI * 2); ctx.fill();

      ctx.restore();
    }

    // Live Outdoor Lighting: UAZ Rotating Blue Beacon (566, 745)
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
    player.x = 920; player.y = 710; player.vx = 0; player.vy = 0;
    player.angle = 0; player.bodyAngle = 0;
    player.walkPhase = 0; player.moveBlend = 0; player.lastStepIdx = 0;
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
