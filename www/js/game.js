window.OtdelGame = (() => {
  const MAP_W = 2360;
  const MAP_H = 960;

  let running = false;
  let paused = false;
  let rafId = null;
  let canvas, ctx, W = 0, H = 0;

  // Assets (preloaded cleanly before game reveals!)
  const mapImg = new Image();
  const sprMaksIdle = new Image();
  const sprMaksStepL = new Image();
  const sprMaksStepR = new Image();
  const sprMaksFlash = new Image();
  const sprSemDesk = new Image();
  const sprZina = new Image();
  const sprVolkov = new Image();
  const sprDoorWood = new Image();
  const sprDoorMetal = new Image();
  const sprCellBarsTop = new Image();
  let assetsReady = false;

  const ASSET_LIST = [
    [mapImg, './assets/ch1_map.jpg?v=11'],
    [sprMaksIdle, './assets/sprites/maks_walk.png?v=8'],
    [sprMaksStepL, './assets/sprites/maks_step_l.png?v=10'],
    [sprMaksStepR, './assets/sprites/maks_step_r.png?v=10'],
    [sprMaksFlash, './assets/sprites/maks_flash.png?v=8'],
    [sprSemDesk, './assets/sprites/semenych_desk.png?v=8'],
    [sprZina, './assets/sprites/zinaida_topdown.png?v=16'],
    [sprVolkov, './assets/sprites/volkov_topdown.png?v=23'],
    [sprDoorWood, './assets/sprites/door_wood.png?v=14'],
    [sprDoorMetal, './assets/sprites/door_metal.png?v=14'],
    [sprCellBarsTop, './assets/sprites/cell_bars_top.png?v=14'],
    [new Image(), './assets/booth/booth_empty.jpg?v=17'],
    [new Image(), './assets/booth/booth_zina.jpg?v=17'],
    [new Image(), './assets/booth/booth_volkov.jpg?v=23'],
    [new Image(), './assets/booth/folder_bg.jpg?v=20']
  ];

  function preloadAssets(onProgress, onDone) {
    if (assetsReady) {
      onProgress(1);
      onDone();
      return;
    }
    let done = 0;
    const total = ASSET_LIST.length;
    const tick = () => {
      done++;
      onProgress(done / total);
      if (done >= total) {
        assetsReady = true;
        onDone();
      }
    };
    ASSET_LIST.forEach(([img, url]) => {
      img.onload = () => {
        if (img.decode) img.decode().catch(() => {}).finally(tick);
        else tick();
      };
      img.onerror = tick;
      img.src = url;
    });
  }

  // Pixel-verified structural walls
  const WALLS = [
    { x: 1228, y: 0,   w: 1112, h: 30 },
    { x: 1228, y: 862, w: 1112, h: 36 },
    { x: 1228, y: 0,   w: 32,   h: 668 },
    { x: 1228, y: 764, w: 32,   h: 134 },
    { x: 2308, y: 0,   w: 32,   h: 898 },

    { x: 1254, y: 472, w: 412, h: 102 },
    { x: 1788, y: 472, w: 520, h: 36 },
    { x: 1788, y: 508, w: 200, h: 68 },
    { x: 1852, y: 28,  w: 34,  h: 364 },
    { x: 1852, y: 464, w: 34,  h: 14 },
    { x: 1988, y: 508, w: 34,  h: 176 },
    { x: 1988, y: 778, w: 34,  h: 86 }
  ];

  const PROPS = [
    { x: 325, y: 662, w: 480, h: 232 },
    { x: 1068, y: 575, w: 165, h: 22 },

    { x: 1272, y: 576, w: 54, h: 64 },
    { x: 1272, y: 814, w: 224, h: 44 },
    { x: 1624, y: 724, w: 24, h: 136 },
    { x: 1748, y: 744, w: 174, h: 112 },

    { x: 1270, y: 66,  w: 156, h: 98 },
    { x: 1630, y: 60,  w: 204, h: 114 },
    { x: 1776, y: 194, w: 74, h: 142 },
    { x: 1270, y: 438, w: 218, h: 36 },
    { x: 1430, y: 242, w: 226, h: 108 },
    { x: 1492, y: 178, w: 80, h: 64 },

    { x: 1886, y: 274, w: 122, h: 64 },
    { x: 2130, y: 274, w: 178, h: 64 },
    { x: 1966, y: 102, w: 224, h: 74 },
    { x: 2190, y: 356, w: 94, h: 146 },

    { x: 2056, y: 536, w: 72, h: 66 },
    { x: 2180, y: 544, w: 92, h: 102 },
    { x: 2130, y: 794, w: 128, h: 72 }
  ];

  const SOLIDS = [...WALLS, ...PROPS];

  // Normal doors are AUTO-OPENING with ZERO blocking collider when moving/near!
  // Only the Holding Cell sliding bars ('bars') requires manual toggle.
  function makeDoors() {
    return [
      // Pixel-verified exact doorway gaps on ch1_map.jpg (ZERO overlap onto brick or black wall caps!)
      { id: 'front',   name: 'Входная дверь',    x: 1244, y: 685, len: 70,  dir: 'v', swing: -1, auto: true,  open: false, anim: 0, closeTimer: 0, kind: 'metal' },
      { id: 'duty',    name: 'Дверь в дежурку',  x: 1666, y: 498, len: 122, dir: 'h', swing: -1, auto: true,  open: false, anim: 0, closeTimer: 0, kind: 'wood' },
      { id: 'cell',    name: 'Дверь в КПЗ',      x: 1869, y: 394, len: 64,  dir: 'v', swing: -1, auto: true,  open: false, anim: 0, closeTimer: 0, kind: 'metal' },
      { id: 'utility', name: 'Дверь в подсобку', x: 2005, y: 685, len: 70,  dir: 'v', swing: -1, auto: true,  open: false, anim: 0, closeTimer: 0, kind: 'wood' },
      { id: 'bars',    name: 'Решётка камеры',   x: 2008, y: 322, len: 122, dir: 'h', slide: 1,  auto: false, open: false, anim: 0, closeTimer: 0, kind: 'bars' }
    ];
  }

  const BLDG = { x: 1252, y: 26, w: 1060, h: 836 };

  let doors = [];
  let interiorDark = 0.85;
  let exteriorDark = 0.0;

  // Breaker Box & Hall/Window Lighting State
  const breaker = {
    open: false,
    hallSw: false,
    windowSw: false,
    leverOn: false,
    completed: false,
    hallLight: 0,       // 0..1 smooth + flicker
    windowLight: 0,     // 0..1 smooth + flicker
    flickerTimer: 0
  };

  const player = {
    x: 615, y: 632, vx: 0, vy: 0,
    r: 26, angle: 0,
    speed: 220, walkDist: 0, spdNorm: 0, lastStepIdx: -1,
    flashlight: false, wetSteps: 8, indoors: false
  };
  const cam = { x: 615, y: 632, zoom: 0.65 };
  const sem = { x: 1536, y: 216, talked: false, reportedZina: false, reportedVolkov: false };

  const zina = {
    state: 'hidden', // 'hidden' | 'entering' | 'waiting' | 'leaving' | 'gone'
    x: 1080, y: 716, angle: 0, speed: 102,
    waypoints: [], wpIdx: 0, walkPhase: 0
  };

  const volkov = {
    state: 'hidden', // 'hidden' | 'entering' | 'waiting' | 'to_cell' | 'in_cell' | 'locked' | 'leaving' | 'gone'
    decision: null,  // 'arrest' | 'release'
    x: 1080, y: 716, angle: 0, speed: 112,
    waypoints: [], wpIdx: 0, walkPhase: 0
  };

  const finale = {
    state: 'idle', // 'idle' | 'ringing' | 'done'
    ringCooldown: 0
  };
  let volkovTimer = null;
  let finaleTimer = null;
  let lastActionKey = '';

  // World-space floating speech bubbles (non-blocking!)
  const floatBubbles = [];
  function addBubble(x, y, speaker, text, duration = 3.6) {
    floatBubbles.push({ x, y, speaker, text, life: duration, maxLife: duration });
  }

  const joy = { active: false, id: null, sx: 0, sy: 0, cx: 0, cy: 0, dx: 0, dy: 0 };
  const keys = {};
  const footprints = [];
  const rainDrops = Array.from({ length: 180 }, () => ({
    x: Math.random() * 1245, y: Math.random() * MAP_H,
    spd: 580 + Math.random() * 260, len: 20 + Math.random() * 18
  }));

  let dlgQueue = [];
  let onDlgDone = null;
  let dlgFullText = '';
  let dlgTypeTimer = null;
  let activePrompt = null;
  let enteredOutpost = false;
  let zinaTimer = null;

  const hudTime = document.getElementById('hudTime');
  const hudTask = document.getElementById('hudTask');
  const hudActionBtn = document.getElementById('hudActionBtn');
  const hudActionIcon = document.getElementById('hudActionIcon');
  const hudActionLabel = document.getElementById('hudActionLabel');
  const ACT_ICONS = {
    talk: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    window: '<rect x="3" y="4" width="18" height="14" rx="1"/><line x1="9" y1="4" x2="9" y2="18"/><line x1="15" y1="4" x2="15" y2="18"/><line x1="2" y1="21" x2="22" y2="21"/>',
    power: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    bars: '<rect x="4" y="4" width="16" height="16"/><line x1="9" y1="4" x2="9" y2="20"/><line x1="15" y1="4" x2="15" y2="20"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/>'
  };
  const chapterEndOverlay = document.getElementById('chapterEndOverlay');
  const chapterEndSummary = document.getElementById('chapterEndSummary');
  const chEndExploreBtn = document.getElementById('chEndExploreBtn');
  const chEndMenuBtn = document.getElementById('chEndMenuBtn');
  const hudFlashBtn = document.getElementById('hudFlashBtn');
  const dlgBar = document.getElementById('dlgBar');
  const dlgPort = document.getElementById('dlgPort');
  const dlgName = document.getElementById('dlgName');
  const dlgText = document.getElementById('dlgText');

  const pauseOverlay = document.getElementById('pauseOverlay');
  const pauseMainNav = document.getElementById('pauseMainNav');
  const pauseSettings = document.getElementById('pauseSettings');

  // Breaker panel DOM
  const breakerOverlay = document.getElementById('breakerOverlay');
  const swHall = document.getElementById('swHall');
  const swWindow = document.getElementById('swWindow');
  const ledHall = document.getElementById('ledHall');
  const ledWindow = document.getElementById('ledWindow');
  const breakerLeverTrack = document.getElementById('breakerLeverTrack');
  const breakerLeverHandle = document.getElementById('breakerLeverHandle');
  const breakerStatus = document.getElementById('breakerStatus');
  const breakerCloseBtn = document.getElementById('breakerCloseBtn');

  function showDialogue(lines, cb = null) {
    dlgQueue = lines.slice();
    onDlgDone = cb;
    advanceDialogue();
  }

  function advanceDialogue() {
    if (dlgTypeTimer) {
      clearInterval(dlgTypeTimer);
      dlgTypeTimer = null;
      dlgText.textContent = dlgFullText;
      return;
    }
    if (!dlgQueue.length) {
      dlgBar.hidden = true;
      document.body.classList.remove('dlg-open');
      const fn = onDlgDone;
      onDlgDone = null;
      if (fn) fn();
      return;
    }
    const line = dlgQueue.shift();
    dlgPort.src = line.portrait;
    dlgName.textContent = line.name;
    dlgFullText = line.text;
    dlgText.textContent = '';
    dlgBar.hidden = false;
    document.body.classList.add('dlg-open');
    window.OtdelAudio.sfx('tap');

    let idx = 0;
    dlgTypeTimer = setInterval(() => {
      idx += 2;
      if (idx >= dlgFullText.length) {
        dlgText.textContent = dlgFullText;
        clearInterval(dlgTypeTimer);
        dlgTypeTimer = null;
      } else {
        dlgText.textContent = dlgFullText.slice(0, idx);
      }
    }, 22);
  }

  // --- BREAKER PANEL INTERACTION ---
  function syncBreakerUI() {
    swHall.classList.toggle('on', breaker.hallSw);
    swWindow.classList.toggle('on', breaker.windowSw);
    ledHall.classList.toggle('on', breaker.hallSw && breaker.leverOn);
    ledWindow.classList.toggle('on', breaker.windowSw && breaker.leverOn);
    breakerLeverTrack.classList.toggle('on', breaker.leverOn);
    breakerLeverHandle.style.transform = breaker.leverOn ? 'translateY(-44px)' : 'translateY(44px)';

    if (breaker.leverOn && breaker.hallSw && breaker.windowSw) {
      breakerStatus.textContent = 'СЕТЬ 220В · ХОЛЛ И ОКОШКО ВКЛЮЧЕНЫ';
      breakerStatus.classList.add('ok');
      if (!breaker.completed) {
        breaker.completed = true;
        breaker.flickerTimer = 0.85;
        window.OtdelAudio.sfx('lamp_on');
        hudTime.textContent = '21:17';
        hudTask.textContent = 'Вернуться в дежурку · Ждать граждан';

        setTimeout(() => {
          closeBreaker(true);
          addBubble(sem.x, sem.y - 26, 'Семёныч', 'Вот, другое дело! Теперь и приёмную видно.', 3.8);
          clearTimeout(zinaTimer);
    clearTimeout(volkovTimer);
    clearTimeout(finaleTimer);
          zinaTimer = setTimeout(() => {
            if (running) spawnBabaZina();
          }, 5500);
        }, 950);
      }
    } else if (!breaker.hallSw || !breaker.windowSw) {
      breakerStatus.textContent = 'Сначала щёлкните автоматы «1 · ХОЛЛ» и «2 · ОКОШКО»';
      breakerStatus.classList.remove('ok');
    } else {
      breakerStatus.textContent = 'Теперь потяните или нажмите главный рубильник вверх';
      breakerStatus.classList.remove('ok');
    }
  }

  function openBreaker() {
    breaker.open = true;
    joy.active = false; joy.dx = 0; joy.dy = 0;
    breakerOverlay.hidden = false;
    syncBreakerUI();
    window.OtdelAudio.sfx('tap');
  }

  function closeBreaker(silent = false) {
    breaker.open = false;
    breakerOverlay.hidden = true;
    if (!silent) window.OtdelAudio.sfx('back');
  }

  function bindBreakerControls() {
    swHall.addEventListener('click', () => {
      if (breaker.completed) return;
      breaker.hallSw = !breaker.hallSw;
      window.OtdelAudio.sfx('breaker');
      if (breaker.leverOn && breaker.hallSw) {
        breaker.flickerTimer = 0.65;
        window.OtdelAudio.sfx('lamp_on');
      }
      syncBreakerUI();
    });

    swWindow.addEventListener('click', () => {
      if (breaker.completed) return;
      breaker.windowSw = !breaker.windowSw;
      window.OtdelAudio.sfx('breaker');
      if (breaker.leverOn && breaker.windowSw) {
        breaker.flickerTimer = 0.65;
        window.OtdelAudio.sfx('lamp_on');
      }
      syncBreakerUI();
    });

    // Tactile drag OR tap on the main Soviet knife-switch lever!
    let draggingLever = false;
    let startY = 0;
    let movedDrag = false;

    const onLeverDown = (e) => {
      if (breaker.completed) return;
      draggingLever = true;
      movedDrag = false;
      startY = e.clientY;
      try { breakerLeverTrack.setPointerCapture(e.pointerId); } catch (_) {}
    };
    const onLeverMove = (e) => {
      if (!draggingLever) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 8) movedDrag = true;
      const base = breaker.leverOn ? -44 : 44;
      const clamped = Math.max(-44, Math.min(44, base + dy));
      breakerLeverHandle.style.transition = 'none';
      breakerLeverHandle.style.transform = `translateY(${clamped}px)`;
    };
    const onLeverUp = (e) => {
      if (!draggingLever) return;
      draggingLever = false;
      breakerLeverHandle.style.transition = '';
      const dy = e.clientY - startY;
      const nextOn = movedDrag ? (dy < -16 ? true : (dy > 16 ? false : breaker.leverOn)) : !breaker.leverOn;
      if (nextOn !== breaker.leverOn) {
        breaker.leverOn = nextOn;
        window.OtdelAudio.sfx('breaker');
        if (breaker.leverOn && (breaker.hallSw || breaker.windowSw)) {
          breaker.flickerTimer = 0.75;
          window.OtdelAudio.sfx('lamp_on');
        }
      }
      syncBreakerUI();
    };

    breakerLeverTrack.addEventListener('pointerdown', onLeverDown);
    breakerLeverTrack.addEventListener('pointermove', onLeverMove);
    breakerLeverTrack.addEventListener('pointerup', onLeverUp);
    breakerLeverTrack.addEventListener('pointercancel', onLeverUp);
    breakerCloseBtn.addEventListener('click', () => closeBreaker(false));
  }

  function spawnBabaZina() {
    if (zina.state !== 'hidden') return;
    zina.state = 'entering';
    zina.x = 1095; zina.y = 716; zina.angle = 0;
    zina.waypoints = [
      { x: 1210, y: 716 },
      { x: 1385, y: 716 },
      { x: 1412, y: 604, faceAngle: -Math.PI / 2 }
    ];
    zina.wpIdx = 0;
    hudTime.textContent = '21:20';
    hudTask.textContent = 'Подойти к окошку · Баба Зина';
    addBubble(sem.x, sem.y - 26, 'Семёныч', 'Макс, слышишь? Входная хлопнула — к окошку подошли!', 4.2);
  }

  function sendBabaZinaHome() {
    zina.state = 'leaving';
    zina.waypoints = [
      { x: 1385, y: 716 },
      { x: 1210, y: 716 },
      { x: 1020, y: 716 }
    ];
    zina.wpIdx = 0;
    hudTime.textContent = '21:24';
    hudTask.textContent = 'Доложить Семёнычу о заявлении';
  }

  function updateZina(dt) {
    if (zina.state !== 'entering' && zina.state !== 'leaving') return;
    const wp = zina.waypoints[zina.wpIdx];
    if (!wp) return;

    const dx = wp.x - zina.x;
    const dy = wp.y - zina.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) {
      zina.x = wp.x; zina.y = wp.y;
      if (typeof wp.faceAngle === 'number') zina.angle = wp.faceAngle;
      zina.wpIdx++;
      if (zina.wpIdx >= zina.waypoints.length) {
        if (zina.state === 'entering') {
          zina.state = 'waiting';
          addBubble(zina.x, zina.y - 46, 'Баба Зина', 'Есть кто живой? Дежурный!', 3.2);
        } else {
          zina.state = 'gone';
        }
      }
      return;
    }

    const step = Math.min(dist, zina.speed * dt);
    zina.x += (dx / dist) * step;
    zina.y += (dy / dist) * step;
    zina.angle = angleLerp(zina.angle, Math.atan2(dy, dx), dt * 8);
    zina.walkPhase += step * 0.06;
  }


  function spawnVolkov() {
    if (!running || volkov.state !== 'hidden') return;
    volkov.state = 'entering';
    volkov.x = 1090; volkov.y = 718; volkov.angle = 0; volkov.walkPhase = 0;
    volkov.waypoints = [
      { x: 1210, y: 718 },
      { x: 1355, y: 718 },
      { x: 1412, y: 604, faceAngle: -Math.PI / 2 }
    ];
    volkov.wpIdx = 0;
    hudTime.textContent = '22:10';
    hudTask.textContent = 'Подойти к окошку · Новый посетитель';
    window.OtdelAudio.sfx('door');
    addBubble(1280, 690, 'Мужчина в дождевике', 'Дежурный, есть кто? По пропуску я!', 3.2);
  }

  function handleVolkovDecision(res) {
    volkov.decision = res.decision;
    if (res.decision === 'arrest') {
      const barsDoor = doors.find((d) => d.id === 'bars');
      if (barsDoor) barsDoor.open = true;
      volkov.state = 'to_cell';
      volkov.waypoints = [
        { x: 1520, y: 600 },
        { x: 1726, y: 580 },
        { x: 1726, y: 426 },
        { x: 1869, y: 426 },
        { x: 1960, y: 426 },
        { x: 2068, y: 390 },
        { x: 2068, y: 225, faceAngle: Math.PI / 2 }
      ];
      volkov.wpIdx = 0;
      hudTime.textContent = '22:25';
      hudTask.textContent = 'Запереть решётку КПЗ за Волковым';
      addBubble(volkov.x, volkov.y - 44, 'Волков', 'Ладно, иду-иду в клетку… Вот же влип.', 3.2);
    } else {
      volkov.state = 'leaving';
      volkov.waypoints = [
        { x: 1385, y: 718 },
        { x: 1210, y: 718 },
        { x: 1010, y: 718 }
      ];
      volkov.wpIdx = 0;
      hudTime.textContent = '22:22';
      hudTask.textContent = 'Доложить Семёнычу о посетителе';
    }
  }

  function updateVolkov(dt) {
    if (volkov.state !== 'entering' && volkov.state !== 'leaving' && volkov.state !== 'to_cell') return;
    const wp = volkov.waypoints[volkov.wpIdx];
    if (!wp) return;
    const dx = wp.x - volkov.x;
    const dy = wp.y - volkov.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) {
      volkov.x = wp.x; volkov.y = wp.y;
      if (typeof wp.faceAngle === 'number') volkov.angle = wp.faceAngle;
      volkov.wpIdx++;
      if (volkov.wpIdx >= volkov.waypoints.length) {
        if (volkov.state === 'entering') {
          volkov.state = 'waiting';
          addBubble(volkov.x, volkov.y - 46, 'Сергей Волков', 'Командир, подойди к окошку — дело минутное!', 3.2);
        } else if (volkov.state === 'to_cell') {
          volkov.state = 'in_cell';
          addBubble(volkov.x, volkov.y - 42, 'Волков', 'Ну вот, зашёл. Доволен, стажёр?', 3.0);
        } else {
          volkov.state = 'gone';
        }
      }
      return;
    }
    const step = Math.min(dist, volkov.speed * dt);
    volkov.x += (dx / dist) * step;
    volkov.y += (dy / dist) * step;
    volkov.angle = angleLerp(volkov.angle, Math.atan2(dy, dx), dt * 8);
    volkov.walkPhase += step * 0.06;
  }

  function startFinaleCall() {
    if (!running || finale.state !== 'idle') return;
    finale.state = 'ringing';
    finale.ringCooldown = 0;
    hudTime.textContent = '23:40';
    hudTask.textContent = 'Снять трубку · Звонит телефон в дежурке';
    window.OtdelAudio.sfx('phone_ring');
    addBubble(sem.x + 48, sem.y + 40, 'Семёныч', 'Макс, телефон разрывается! Бери трубку!', 3.6);
  }

  function showChapterEnd() {
    const arrested = volkov.state === 'locked';
    chapterEndSummary.innerHTML = arrested
      ? 'Вы восстановили свет в отделе, приняли заявление Бабы Зины, разоблачили поддельный наряд ЖЭК №4 и <b>задержали Сергея Волкова в КПЗ</b>.<br/><br/>Но в 23:40 поступила тревога — у подвала дома №14 двое режут замок.'
      : 'Вы восстановили свет в отделе и приняли заявление Бабы Зины, но <b>отпустили Сергея Волкова</b>.<br/><br/>В 23:40 раздался тревожный звонок — у подвала дома №14 двое прямо сейчас режут замок.';
    chapterEndOverlay.hidden = false;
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

  // IRON RULE: Auto-doors NEVER trap or collide with the player; only locked/manual bars block when closed!
  function isBlocked(nx, ny, r) {
    if (nx < 110 || nx > 2330 || ny < 45 || ny > 920) return true;
    for (const s of SOLIDS) {
      if (circleIntersectsRect(nx, ny, r, s)) return true;
    }
    for (const d of doors) {
      if (d.auto) continue; // Auto-doors open effortlessly on approach — zero sticking ever!
      if (d.anim < 0.55) {
        const dr = d.dir === 'v'
          ? { x: d.x - 8, y: d.y, w: 16, h: d.len }
          : { x: d.x, y: d.y - 8, w: d.len, h: 16 };
        if (circleIntersectsRect(nx, ny, r, dr)) return true;
      }
    }
    if (zina.state === 'waiting' || zina.state === 'entering' || zina.state === 'leaving') {
      if (Math.hypot(nx - zina.x, ny - zina.y) < (r + 24)) return true;
    }
    if (volkov.state === 'waiting' || volkov.state === 'entering' || volkov.state === 'leaving' || volkov.state === 'to_cell' || volkov.state === 'in_cell' || volkov.state === 'locked') {
      if (Math.hypot(nx - volkov.x, ny - volkov.y) < (r + 24)) return true;
    }
    return false;
  }

  // Smooth auto-opening & auto-closing for all normal doors (Maks + Baba Zina)
  function updateDoors(dt) {
    const actors = [{ x: player.x, y: player.y }];
    if (zina.state === 'entering' || zina.state === 'leaving') {
      actors.push({ x: zina.x, y: zina.y });
    }
    if (volkov.state === 'entering' || volkov.state === 'leaving' || volkov.state === 'to_cell') {
      actors.push({ x: volkov.x, y: volkov.y });
    }

    for (const d of doors) {
      if (d.auto) {
        const cx = d.dir === 'v' ? d.x : d.x + d.len * 0.5;
        const cy = d.dir === 'v' ? d.y + d.len * 0.5 : d.y;
        let closestActor = null;
        let closestDist = 9999;
        for (const a of actors) {
          const dist = Math.hypot(a.x - cx, a.y - cy);
          if (dist < closestDist) { closestDist = dist; closestActor = a; }
        }

        if (closestDist < 94) {
          if (!d.open) {
            d.open = true;
            window.OtdelAudio.sfx('door');
          }
          d.closeTimer = 1.45;
        } else if (d.open) {
          d.closeTimer -= dt;
          if (d.closeTimer <= 0 && closestDist > 108) {
            d.open = false;
            window.OtdelAudio.sfx('door');
          }
        }
      }

      const tgt = d.open ? 1 : 0;
      const spd = d.kind === 'bars' ? 5.5 : 8.5;
      d.anim += (tgt - d.anim) * Math.min(1, dt * spd);
    }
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

    // Only manual doors (Holding Cell bars) need an action button!
    for (const d of doors) {
      if (d.auto) continue;
      const cx = d.dir === 'v' ? d.x : d.x + d.len * 0.5;
      const cy = d.dir === 'v' ? d.y + d.len * 0.5 : d.y;
      const dist = Math.hypot(player.x - cx, player.y - cy);
      if (dist < 105 && dist < bestDist) {
        bestDist = dist;
        best = {
          label: d.open ? 'Закрыть КПЗ' : 'Открыть КПЗ', icon: 'bars', wx: cx, wy: cy - 36,
          run: () => {
            if (d.open) {
              // Only nudge gently to the rail edge if Maks is genuinely standing inside the sliding bar line
              const dr = { x: d.x, y: d.y - 6, w: d.len, h: 12 };
              if (circleIntersectsRect(player.x, player.y, player.r - 2, dr)) {
                player.y = player.y < d.y ? (d.y - player.r - 9) : (d.y + player.r + 9);
              }
            }
            d.open = !d.open;
            if (!d.open && volkov.state === 'in_cell') {
              volkov.state = 'locked';
              window.OtdelAudio.sfx('jail_lock');
              hudTime.textContent = '22:28';
              hudTask.textContent = 'Доложить Семёнычу о задержании';
              addBubble(volkov.x, volkov.y - 44, 'Волков', 'Эй! Вы пожалеете ещё, сержант…', 3.4);
            } else {
              window.OtdelAudio.sfx('door');
            }
          }
        };
      }
    }

    // Semyonych & Desk Phone in Duty Office
    const distSem = Math.hypot(player.x - 1540, player.y - 380);
    if (distSem < 135 && player.indoors && player.y < 480 && player.x < 1850) {
      if (finale.state === 'ringing') {
        best = {
          label: 'Снять трубку', icon: 'phone', wx: sem.x + 56, wy: sem.y + 30,
          run: () => {
            finale.state = 'done';
            window.OtdelAudio.sfx('phone_dial');
            const arrested = volkov.state === 'locked';
            showDialogue([
              {
                name: 'Баба Зина · По телефону',
                portrait: './assets/portraits/semenych.jpg',
                text: 'Сынок, скорее!! У 14-го дома двое в подвал замок режут! Фонарями светят, мне страшно!'
              },
              {
                name: 'Макс',
                portrait: './assets/portraits/maks.png',
                text: 'Зинаида Петровна, не выходите из квартиры, дверь на замок! Мы выезжаем!'
              },
              {
                name: 'Семёныч',
                portrait: './assets/portraits/semenych.jpg',
                text: arrested
                  ? 'Подъём, стажёр! Хватаю ключи от УАЗика — выезжаем на 14-й прямо сейчас! А этот в клетке никуда не денется, наряд заберёт.'
                  : 'Подъём, стажёр! Чёрт, зря того типа отпустили — небось он там и крутится! Хватаю ключи от УАЗика, погнали на 14-й!'
              }
            ], () => {
              hudTask.textContent = 'Глава I завершена · Выезд на дом №14';
              showChapterEnd();
            });
          }
        };
      } else if ((volkov.state === 'locked' || volkov.state === 'leaving' || volkov.state === 'gone') && !sem.reportedVolkov) {
        best = {
          label: 'Доложить', icon: 'talk', wx: sem.x, wy: sem.y - 44,
          run: () => {
            sem.reportedVolkov = true;
            const arrested = volkov.state === 'locked';
            showDialogue(arrested ? [
              {
                name: 'Макс',
                portrait: './assets/portraits/maks.png',
                text: 'Семёныч, задержал Сергея Волкова в КПЗ. Прикинулся техником ЖЭК №4, наряд без печати — я прозвонил диспетчера, он уволен год назад.'
              },
              {
                name: 'Семёныч',
                portrait: './assets/portraits/semenych.jpg',
                text: 'Красавец, стажёр! Хватка есть. Значит, у 14-го дома точно что-то мутят… Сиди пока на телефоне, чую — ночь ещё не кончилась.'
              }
            ] : [
              {
                name: 'Макс',
                portrait: './assets/portraits/maks.png',
                text: 'Семёныч, заходил некий Сергей Волков по утере пропуска возле 14-го дома. Показал наряд ЖЭК №4 — я его отпустил.'
              },
              {
                name: 'Семёныч',
                portrait: './assets/portraits/semenych.jpg',
                text: 'В тёмном дождевике у 14-го дома?! Ох, зря ты его отпустил без проверки, стажёр… Ладно, гляди в оба — не к добру это.'
              }
            ], () => {
              hudTask.textContent = 'Дежурить · Ожидать вызова';
              clearTimeout(finaleTimer);
              finaleTimer = setTimeout(startFinaleCall, 3800);
            });
          }
        };
      } else if ((zina.state === 'leaving' || zina.state === 'gone') && !sem.reportedZina) {
        best = {
          label: 'Доложить', icon: 'talk', wx: sem.x, wy: sem.y - 44,
          run: () => {
            sem.reportedZina = true;
            hudTask.textContent = 'Ждать следующего посетителя';
            showDialogue([
              {
                name: 'Макс',
                portrait: './assets/portraits/maks.png',
                text: 'Семёныч, принял заявление от Бабы Зины. Опять тот тип в дождевике — на связке ключей была медная бирка с номером «7».'
              },
              {
                name: 'Семёныч',
                portrait: './assets/portraits/semenych.jpg',
                text: 'Бирка №7? Хм… Такие вешали на технические ключи от старых подвалов ещё в 90-х. Заноси в журнал — скоро ещё посетитель подойдёт, будь начеку.'
              }
            ], () => {
              clearTimeout(volkovTimer);
              volkovTimer = setTimeout(spawnVolkov, 3200);
            });
          }
        };
      } else if (!sem.talked) {
        best = {
          label: 'Поговорить', icon: 'talk', wx: sem.x, wy: sem.y - 44,
          run: () => {
            sem.talked = true;
            showDialogue([
              {
                name: 'Семёныч',
                portrait: './assets/portraits/semenych.jpg',
                text: 'О, явился, стажёр. Промок насквозь? Сапоги хоть об коврик вытер?'
              },
              {
                name: 'Макс',
                portrait: './assets/portraits/maks.png',
                text: 'Льёт как из ведра, Семёныч. УАЗ у крыльца оставил. А чего в приёмной так темно?'
              },
              {
                name: 'Семёныч',
                portrait: './assets/portraits/semenych.jpg',
                text: 'Автомат опять выбило от грозы. Зайди в подсобку, щёлкни рубильник на электрощитке — включи свет в холле и над окошком. Скоро граждане пойдут.'
              }
            ], () => {
              hudTask.textContent = breaker.completed
                ? 'Ждать посетителя у окошка'
                : 'Включить свет · Электрощиток в подсобке';
            });
          }
        };
      } else if (!breaker.completed) {
        best = {
          label: 'Поговорить', icon: 'talk', wx: sem.x, wy: sem.y - 44,
          run: () => {
            addBubble(sem.x, sem.y - 26, 'Семёныч', 'Щиток в подсобке справа. Щёлкни автоматы и рубильник!', 3.2);
            window.OtdelAudio.sfx('tap');
          }
        };
      }
    }

    // Duty Window (from inside Duty Office!)
    if (player.indoors && player.y < 480 && Math.hypot(player.x - 1405, player.y - 420) < 100) {
      if (zina.state === 'waiting') {
        best = {
          label: 'К окошку', icon: 'window', wx: 1408, wy: 452,
          run: () => {
            joy.active = false; joy.dx = 0; joy.dy = 0;
            window.OtdelBooth.openBabaZina({
              onComplete: () => { sendBabaZinaHome(); },
              onClose: () => {}
            });
          }
        };
      } else if (volkov.state === 'waiting') {
        best = {
          label: 'К окошку', icon: 'window', wx: 1408, wy: 452,
          run: () => {
            joy.active = false; joy.dx = 0; joy.dy = 0;
            window.OtdelBooth.openVolkov({
              onComplete: (res) => { handleVolkovDecision(res); },
              onClose: () => {}
            });
          }
        };
      } else {
        best = {
          label: 'К окошку', icon: 'window', wx: 1408, wy: 452,
          run: () => {
            const msg = !breaker.completed
              ? 'Над окошком темно — сначала включу свет на щитке в подсобке.'
              : (zina.state === 'entering'
                ? 'Вижу Бабу Зину в приёмной — сейчас подойдёт к стеклу.'
                : 'В приёмной пока пусто. Как только кто-то зайдёт — примем.');
            addBubble(player.x, player.y - 46, 'Макс', msg, 3.2);
            window.OtdelAudio.sfx('tap');
          }
        };
      }
    }

    // Utility Room Soviet Breaker Box (locked until you talk to Semyonych!)
    if (player.indoors && sem.talked && player.x > 2000 && Math.hypot(player.x - 2090, player.y - 620) < 105) {
      best = {
        label: breaker.completed ? 'Щиток' : 'Включить свет', icon: 'power',
        wx: 2092, wy: 576,
        run: openBreaker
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

  function drawDoorFrame(d) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    if (d.dir === 'v') {
      ctx.fillRect(d.x - 5, d.y, 10, d.len);
    } else {
      ctx.fillRect(d.x, d.y - 4, d.len, 8);
    }
    ctx.restore();
  }

  function drawArtDoor(d) {
    drawDoorFrame(d);

    // For horizontal doors (Duty Office): render realistic 2.5D vertical wood panel with centered brass handle!
    if (d.dir === 'h' && d.anim < 0.72) {
      const closedAmt = 1 - Math.min(1, d.anim / 0.72);
      const faceH = 54 * closedAmt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, closedAmt * 1.15);
      const g = ctx.createLinearGradient(0, d.y + 2, 0, d.y + 2 + faceH);
      g.addColorStop(0, '#442f20');
      g.addColorStop(0.55, '#332217');
      g.addColorStop(1, '#1e140d');
      ctx.fillStyle = g;
      ctx.fillRect(d.x + 2, d.y + 2, d.len - 4, faceH);
      ctx.strokeStyle = '#0d0a08';
      ctx.lineWidth = 2;
      ctx.strokeRect(d.x + 2, d.y + 2, d.len - 4, faceH);
      // Recessed Soviet wood panels + centered brass door handle!
      if (faceH > 22) {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(d.x + 12, d.y + 8, d.len - 24, faceH - 14);
        // Brass lock plate & handle centered vertically on right side
        const hy = d.y + 2 + faceH * 0.52;
        ctx.fillStyle = '#1b1612';
        ctx.fillRect(d.x + d.len - 22, hy - 6, 8, 13);
        ctx.fillStyle = '#c89e52';
        ctx.fillRect(d.x + d.len - 24, hy - 2, 12, 4);
      }
      // Subtle top wooden edge strip (NO misplaced top-edge handle!)
      ctx.fillStyle = '#5a402c';
      ctx.fillRect(d.x + 2, d.y - 4, d.len - 4, 6);
      ctx.restore();
      if (d.anim < 0.08) return;
    }

    ctx.save();
    ctx.translate(d.x, d.y);
    const baseAngle = d.dir === 'v' ? Math.PI / 2 : 0;
    const openAngle = baseAngle + easeOutCubic(d.anim) * (Math.PI * 0.39) * d.swing;
    ctx.rotate(openAngle);

    // Soft contact shadow on floor
    ctx.fillStyle = 'rgba(0, 0, 0, 0.40)';
    ctx.fillRect(1, 3, d.len - 2, 10);

    // Grounded textured door leaf (sprDoorWood / sprDoorMetal) with muted lighting, hinges & subtle handle
    const spr = d.kind === 'wood' ? sprDoorWood : sprDoorMetal;
    const thick = 12;
    if (spr.complete && spr.naturalWidth) {
      ctx.drawImage(spr, 0, -thick * 0.5, d.len, thick);
      ctx.fillStyle = 'rgba(6, 9, 14, 0.34)';
      ctx.fillRect(0, -thick * 0.5, d.len, thick);
    } else {
      ctx.fillStyle = d.kind === 'wood' ? '#36261b' : '#252c34';
      ctx.fillRect(0, -thick * 0.5, d.len, thick);
    }
    ctx.strokeStyle = '#0b0e12';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(0, -thick * 0.5, d.len, thick);
    // Subtle dark hinge pin & muted side handle (no neon yellow!)
    ctx.fillStyle = '#181d24';
    ctx.fillRect(2, -thick * 0.5 - 1, 5, thick + 2);
    ctx.fillStyle = d.kind === 'wood' ? '#8c7248' : '#768290';
    ctx.fillRect(d.len - 12, thick * 0.5 - 1, 7, 3.2);
    ctx.fillRect(d.len - 12, -thick * 0.5 - 2.2, 7, 3.2);
    ctx.restore();
  }

  function drawFloatBubbles(dt) {
    for (let i = floatBubbles.length - 1; i >= 0; i--) {
      const b = floatBubbles[i];
      if (!paused) b.life -= dt;
      if (b.life <= 0) { floatBubbles.splice(i, 1); continue; }
      const fadeIn = Math.min(1, (b.maxLife - b.life) / 0.28);
      const fadeOut = Math.min(1, b.life / 0.55);
      const alpha = fadeIn * fadeOut;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'italic 15px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const by = b.y - 12 - (1 - fadeIn) * 6;

      // Soft dark halo behind text — NO box, NO yellow stripe, pure atmospheric cinema!
      ctx.shadowColor = 'rgba(0, 0, 0, 0.98)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = '#efe8d5';
      ctx.fillText(`«${b.text}»`, b.x, by, 340);
      ctx.shadowBlur = 4;
      ctx.fillText(`«${b.text}»`, b.x, by, 340);
      ctx.restore();
    }
  }

  let lastT = performance.now();
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    const inputBlocked = paused || !dlgBar.hidden || breaker.open || window.OtdelBooth.isOpen();

    if (!paused) {
      // 1. Movement
      let mx = joy.dx, my = joy.dy;
      if (keys.KeyW || keys.ArrowUp) my -= 1;
      if (keys.KeyS || keys.ArrowDown) my += 1;
      if (keys.KeyA || keys.ArrowLeft) mx -= 1;
      if (keys.KeyD || keys.ArrowRight) mx += 1;
      const mag = Math.hypot(mx, my);

      let targetVx = 0, targetVy = 0;
      if (mag > 0.08 && !inputBlocked) {
        const clamped = Math.min(1, mag);
        targetVx = (mx / mag) * clamped * player.speed;
        targetVy = (my / mag) * clamped * player.speed;
        player.angle = angleLerp(player.angle, Math.atan2(targetVy, targetVx), dt * 7.2);
      }

      const accel = (targetVx !== 0 || targetVy !== 0) ? 11.5 : 9.5;
      player.vx += (targetVx - player.vx) * Math.min(1, dt * accel);
      player.vy += (targetVy - player.vy) * Math.min(1, dt * accel);

      const oldX = player.x, oldY = player.y;
      if (!isBlocked(player.x + player.vx * dt, player.y, player.r)) player.x += player.vx * dt;
      else player.vx *= 0.2;
      if (!isBlocked(player.x, player.y + player.vy * dt, player.r)) player.y += player.vy * dt;
      else player.vy *= 0.2;

      const moved = Math.hypot(player.x - oldX, player.y - oldY);
      player.spdNorm = Math.min(1, (moved / Math.max(0.001, dt)) / player.speed);
      player.walkDist += moved;

      if (player.spdNorm > 0.16) {
        const stepIdx = Math.floor(player.walkDist / 84);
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
              a: player.angle, life: 1.0
            });
          }
        }
      }

      updateZina(dt);
      updateVolkov(dt);
      if (finale.state === 'ringing') {
        finale.ringCooldown += dt;
        if (finale.ringCooldown > 4.6) {
          finale.ringCooldown = 0;
          window.OtdelAudio.sfx('phone_ring');
        }
      }
      updateDoors(dt);

      // Update Hall & Duty Window live lighting (with realistic fluorescent flicker!)
      if (breaker.flickerTimer > 0) breaker.flickerTimer = Math.max(0, breaker.flickerTimer - dt);
      const flickMul = breaker.flickerTimer > 0
        ? (Math.sin(now * 0.065) > -0.25 ? 1.0 : 0.22)
        : 1.0;
      const tgtHall = (breaker.leverOn && breaker.hallSw) ? flickMul : 0;
      const tgtWin = (breaker.leverOn && breaker.windowSw) ? flickMul : 0;
      breaker.hallLight += (tgtHall - breaker.hallLight) * Math.min(1, dt * 10);
      breaker.windowLight += (tgtWin - breaker.windowLight) * Math.min(1, dt * 10);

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

      for (let i = footprints.length - 1; i >= 0; i--) {
        footprints[i].life -= dt * 0.14;
        if (footprints[i].life <= 0) footprints.splice(i, 1);
      }
    }

    activePrompt = !inputBlocked ? findNearbyAction() : null;
    if (activePrompt) {
      const actKey = activePrompt.label + '|' + activePrompt.icon;
      if (lastActionKey !== actKey) {
        lastActionKey = actKey;
        hudActionLabel.textContent = activePrompt.label;
        hudActionIcon.innerHTML = ACT_ICONS[activePrompt.icon] || ACT_ICONS.talk;
      }
      hudActionBtn.hidden = false;
    } else {
      hudActionBtn.hidden = true;
    }

    const lookAheadX = player.x + (player.vx / player.speed) * 24;
    const lookAheadY = player.y + (player.vy / player.speed) * 24;
    cam.x += (lookAheadX - cam.x) * Math.min(1, dt * 5.8);
    cam.y += (lookAheadY - cam.y) * Math.min(1, dt * 5.8);
    const halfW = W / (2 * cam.zoom);
    const halfH = H / (2 * cam.zoom);
    const clampedCamX = MAP_W > halfW * 2 ? Math.max(halfW, Math.min(MAP_W - halfW, cam.x)) : MAP_W / 2;
    const clampedCamY = MAP_H > halfH * 2 ? Math.max(halfH, Math.min(MAP_H - halfH, cam.y)) : MAP_H / 2;

    // RENDER WORLD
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

    for (const d of doors) {
      if (d.kind === 'bars') {
        const slideX = easeOutCubic(d.anim) * 108;
        const barTop = -62; // Matches exact 2.5D vertical height of the painted КПЗ cell bars!
        const barH = 68;
        ctx.save();
        ctx.translate(d.x + slideX, d.y);
        // Floor contact shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(0, 2, d.len, 10);
        // Top & bottom iron rails
        ctx.fillStyle = '#252c34';
        ctx.fillRect(0, barTop, d.len, 8);
        ctx.fillRect(0, -2, d.len, 8);
        ctx.strokeStyle = '#0b0e12';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(0, barTop, d.len, 8);
        ctx.strokeRect(0, -2, d.len, 8);
        // Tall 2.5D vertical steel bars matching painted cell bars
        for (let bx = 10; bx < d.len - 6; bx += 20) {
          ctx.fillStyle = '#14181e';
          ctx.fillRect(bx - 1, barTop + 6, 7, barH - 8);
          ctx.fillStyle = '#4e5966';
          ctx.fillRect(bx, barTop + 6, 4.5, barH - 8);
          ctx.fillStyle = 'rgba(195, 212, 230, 0.35)';
          ctx.fillRect(bx + 1, barTop + 6, 1.5, barH - 8);
        }
        // Horizontal mid-lock crossbar & steel lock housing
        ctx.fillStyle = '#2b333c';
        ctx.fillRect(0, barTop + 30, d.len, 6);
        ctx.fillStyle = '#181d24';
        ctx.fillRect(4, barTop + 25, 16, 16);
        ctx.strokeStyle = '#5a6675';
        ctx.strokeRect(4, barTop + 25, 16, 16);
        ctx.restore();
      } else {
        drawArtDoor(d);
      }
    }

    // Breaker Box objective pulse in Utility Room when task is active
    const hasPromptAt = (tx, ty) => activePrompt && typeof activePrompt.wx === 'number' && Math.hypot(activePrompt.wx - tx, activePrompt.wy - ty) < 75;
    if (player.indoors && sem.talked && !breaker.completed && !hasPromptAt(2092, 578)) {
      const pulse = 0.5 + Math.sin(now * 0.0065) * 0.4;
      ctx.save();
      ctx.fillStyle = `rgba(255, 206, 115, ${pulse.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(2092, 578, 7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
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

      const needSem = player.indoors && (!sem.talked || ((zina.state === 'leaving' || zina.state === 'gone') && !sem.reportedZina) || ((volkov.state === 'locked' || volkov.state === 'leaving' || volkov.state === 'gone') && !sem.reportedVolkov));
      if (needSem && !hasPromptAt(sem.x, sem.y - 44)) {
        const pulse = 0.55 + Math.sin(now * 0.005) * 0.35;
        ctx.fillStyle = `rgba(255, 226, 165, ${pulse.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(sem.x, sem.y - 52, 5.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Baba Zina NPC in reception / porch
    if (zina.state !== 'hidden' && zina.state !== 'gone' && sprZina.complete && sprZina.naturalWidth) {
      ctx.save();
      ctx.translate(zina.x, zina.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath(); ctx.ellipse(4, 6, 25, 22, 0, 0, Math.PI * 2); ctx.fill();
      const zSway = (zina.state === 'entering' || zina.state === 'leaving') ? Math.sin(zina.walkPhase) * 0.06 : 0;
      ctx.rotate(zina.angle + Math.PI / 2 + zSway);
      const zsz = 94;
      ctx.drawImage(sprZina, -zsz / 2, -zsz / 2, zsz, zsz);
      ctx.restore();

      if (zina.state === 'waiting' && !hasPromptAt(1408, 452)) {
        const pulse = 0.55 + Math.sin(now * 0.006) * 0.35;
        ctx.fillStyle = `rgba(255, 226, 165, ${pulse.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(1408, 456, 6, 0, Math.PI * 2); ctx.fill();
      }
    }


    // Sergey Volkov NPC (Visit 2)
    if (volkov.state !== 'hidden' && volkov.state !== 'gone' && sprVolkov.complete && sprVolkov.naturalWidth) {
      ctx.save();
      ctx.translate(volkov.x, volkov.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.beginPath(); ctx.ellipse(4, 6, 26, 23, 0, 0, Math.PI * 2); ctx.fill();
      const vSway = (volkov.state === 'entering' || volkov.state === 'leaving' || volkov.state === 'to_cell') ? Math.sin(volkov.walkPhase) * 0.055 : 0;
      ctx.rotate(volkov.angle + Math.PI / 2 + vSway);
      const vsz = 100;
      ctx.drawImage(sprVolkov, -vsz / 2, -vsz / 2, vsz, vsz);
      ctx.restore();

      if (volkov.state === 'waiting' && !hasPromptAt(1408, 452)) {
        const pulse = 0.55 + Math.sin(now * 0.006) * 0.35;
        ctx.fillStyle = `rgba(255, 226, 165, ${pulse.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(1408, 456, 6, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Ringing phone pulse on Semyonych's desk during 23:40 finale
    if (finale.state === 'ringing' && !hasPromptAt(sem.x + 56, sem.y + 30)) {
      const pulse = 0.45 + Math.abs(Math.sin(now * 0.012)) * 0.55;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 198, 102, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sem.x + 56, sem.y + 30, 8 + pulse * 8, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // Maks
    const walkSway = player.spdNorm > 0.12
      ? Math.sin((player.walkDist / 42) * Math.PI * 0.5) * (player.flashlight ? 0.025 : 0.042) * player.spdNorm
      : 0;
    const renderAngle = player.angle + walkSway;

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.beginPath(); ctx.ellipse(5, 7, 27, 24, 0, 0, Math.PI * 2); ctx.fill();

    ctx.rotate(renderAngle + Math.PI / 2);

    const sz = 104;
    let activeSpr = sprMaksIdle;
    if (player.flashlight) {
      activeSpr = sprMaksFlash;
    } else if (player.spdNorm > 0.14) {
      const phase = Math.floor(player.walkDist / 42) % 4;
      if (phase === 0) activeSpr = sprMaksStepL;
      else if (phase === 2) activeSpr = sprMaksStepR;
      else activeSpr = sprMaksIdle;
    }
    if (activeSpr.complete && activeSpr.naturalWidth) {
      ctx.drawImage(activeSpr, -sz / 2, -sz / 2, sz, sz);
    }
    ctx.restore();

    if (sprCellBarsTop.complete && sprCellBarsTop.naturalWidth) {
      ctx.drawImage(sprCellBarsTop, 1886, 36);
    }

    // Unlit Hall & Duty Window darkness (lifts visibly when you flip the breakers in Utility Room!)
    const hallDarkness = (1 - breaker.hallLight) * 0.68 * (1 - interiorDark);
    if (hallDarkness > 0.01) {
      ctx.fillStyle = `rgba(3, 5, 10, ${hallDarkness.toFixed(3)})`;
      ctx.fillRect(1232, 492, 786, 374);
    }

    // Visible Warm Overhead Glow in Hall & Over Duty Window when turned ON!
    if (breaker.hallLight > 0.02 || breaker.windowLight > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (breaker.hallLight > 0.02) {
        const hg = ctx.createRadialGradient(1610, 685, 16, 1610, 685, 310);
        hg.addColorStop(0, `rgba(255, 224, 168, ${(0.22 * breaker.hallLight).toFixed(3)})`);
        hg.addColorStop(0.55, `rgba(235, 198, 138, ${(0.09 * breaker.hallLight).toFixed(3)})`);
        hg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = hg;
        ctx.fillRect(1254, 508, 738, 354);
      }
      if (breaker.windowLight > 0.02) {
        const wg = ctx.createRadialGradient(1412, 520, 10, 1412, 520, 185);
        wg.addColorStop(0, `rgba(255, 234, 178, ${(0.34 * breaker.windowLight).toFixed(3)})`);
        wg.addColorStop(0.5, `rgba(245, 205, 135, ${(0.12 * breaker.windowLight).toFixed(3)})`);
        wg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = wg;
        ctx.beginPath(); ctx.arc(1412, 520, 185, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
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

    if (player.flashlight) {
      ctx.save();
      const fx = player.x + Math.cos(renderAngle) * 38 + Math.cos(renderAngle - Math.PI / 2) * 30;
      const fy = player.y + Math.sin(renderAngle) * 38 + Math.sin(renderAngle - Math.PI / 2) * 30;
      const maxDist = 330;
      const halfSpread = 0.46;
      const steps = 36;

      ctx.beginPath();
      ctx.moveTo(fx, fy);
      for (let i = 0; i <= steps; i++) {
        const a = renderAngle - halfSpread + (i / steps) * (halfSpread * 2);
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
        const alpha = 0.024 + frac * 0.015;
        const grad = ctx.createRadialGradient(fx, fy, 4, fx, fy, dist);
        grad.addColorStop(0, `rgba(255, 244, 214, ${(alpha * 2.0).toFixed(3)})`);
        grad.addColorStop(0.30, `rgba(255, 232, 186, ${(alpha * 1.3).toFixed(3)})`);
        grad.addColorStop(0.70, `rgba(238, 214, 168, ${(alpha * 0.5).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.arc(fx, fy, dist, renderAngle - spread, renderAngle + spread);
        ctx.closePath();
        ctx.fill();
      }

      const lens = ctx.createRadialGradient(fx, fy, 1, fx, fy, 20);
      lens.addColorStop(0, 'rgba(255, 248, 224, 0.52)');
      lens.addColorStop(0.5, 'rgba(255, 230, 175, 0.18)');
      lens.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lens;
      ctx.beginPath(); ctx.arc(fx, fy, 20, 0, Math.PI * 2); ctx.fill();

      ctx.restore();
    }

    // UAZ Rotating Blue Beacon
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
        if (!paused) {
          rd.y += rd.spd * dt;
          rd.x -= rd.spd * 0.14 * dt;
          if (rd.y > MAP_H) { rd.y = -25; rd.x = Math.random() * 1300; }
          if (rd.x < 0) rd.x += 1300;
        }
        ctx.beginPath();
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x - rd.len * 0.14, rd.y + rd.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle world-space diamond prompt above interactive object
    if (activePrompt && typeof activePrompt.wx === 'number') {
      const p = 0.72 + Math.sin(now * 0.006) * 0.25;
      ctx.save();
      ctx.translate(activePrompt.wx, activePrompt.wy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = `rgba(8, 12, 18, ${(0.72 * p).toFixed(2)})`;
      ctx.strokeStyle = `rgba(236, 212, 162, ${(0.88 * p).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-7, -7, 14, 14);
      ctx.strokeRect(-7, -7, 14, 14);
      ctx.restore();
    }

    // World-space floating speech bubbles (non-blocking!)
    drawFloatBubbles(dt);

    ctx.restore();

    if (joy.active && !inputBlocked) {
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

  // Pause Menu Logic
  function openPause() {
    if (!running || window.OtdelBooth.isOpen() || breaker.open) return;
    paused = true;
    joy.active = false; joy.dx = 0; joy.dy = 0;
    pauseSettings.hidden = true;
    pauseMainNav.hidden = false;
    pauseOverlay.hidden = false;
    window.OtdelAudio.sfx('tap');
  }

  function resumeGame() {
    paused = false;
    pauseOverlay.hidden = true;
    lastT = performance.now();
    window.OtdelAudio.sfx('back');
  }

  function renderPauseSettings() {
    const c = window.OtdelScene.cfg;
    const mPct = Math.round((window.OtdelAudio.getMusicVol() / 8) * 100);
    const rPct = Math.round((window.OtdelAudio.getRainVol() / 8) * 100);
    const rainNames = ['Нет', 'Морось', 'Ливень'];
    pauseSettings.innerHTML = `
      <div class="opt-row">
        <span class="opt-label">Музыка</span>
        <div class="opt-stepper">
          <button class="step-arrow" id="pmDown">◀</button>
          <span class="step-val">${mPct}%</span>
          <button class="step-arrow" id="pmUp">▶</button>
        </div>
      </div>
      <div class="opt-row">
        <span class="opt-label">Звук дождя</span>
        <div class="opt-stepper">
          <button class="step-arrow" id="prDown">◀</button>
          <span class="step-val">${rPct}%</span>
          <button class="step-arrow" id="prUp">▶</button>
        </div>
      </div>
      <div class="opt-row">
        <span class="opt-label">Погода</span>
        <div class="opt-stepper">
          <button class="step-arrow" id="pwDown">◀</button>
          <span class="step-val">${rainNames[c.rainLevel]}</span>
          <button class="step-arrow" id="pwUp">▶</button>
        </div>
      </div>
      <button class="back-btn" id="pauseSetBack">← Назад</button>
    `;
    const upd = (fn) => { window.OtdelAudio.sfx('step'); fn(); renderPauseSettings(); };
    pauseSettings.querySelector('#pmDown').addEventListener('click', () => upd(() => window.OtdelAudio.setMusicVol(window.OtdelAudio.getMusicVol() - 1)));
    pauseSettings.querySelector('#pmUp').addEventListener('click', () => upd(() => window.OtdelAudio.setMusicVol(window.OtdelAudio.getMusicVol() + 1)));
    pauseSettings.querySelector('#prDown').addEventListener('click', () => upd(() => window.OtdelAudio.setRainVol(window.OtdelAudio.getRainVol() - 1)));
    pauseSettings.querySelector('#prUp').addEventListener('click', () => upd(() => window.OtdelAudio.setRainVol(window.OtdelAudio.getRainVol() + 1)));
    pauseSettings.querySelector('#pwDown').addEventListener('click', () => upd(() => { c.rainLevel = (c.rainLevel + 2) % 3; window.OtdelAudio.setRainLevel(c.rainLevel); }));
    pauseSettings.querySelector('#pwUp').addEventListener('click', () => upd(() => { c.rainLevel = (c.rainLevel + 1) % 3; window.OtdelAudio.setRainLevel(c.rainLevel); }));
    pauseSettings.querySelector('#pauseSetBack').addEventListener('click', () => {
      window.OtdelAudio.sfx('back');
      pauseSettings.hidden = true;
      pauseMainNav.hidden = false;
    });
  }

  function resetShiftState() {
    clearTimeout(zinaTimer);
    clearInterval(dlgTypeTimer);
    dlgTypeTimer = null;
    doors = makeDoors();
    interiorDark = 0.85;
    exteriorDark = 0.0;

    breaker.open = false;
    breaker.hallSw = false;
    breaker.windowSw = false;
    breaker.leverOn = false;
    breaker.completed = false;
    breaker.hallLight = 0;
    breaker.windowLight = 0;
    breaker.flickerTimer = 0;
    breakerOverlay.hidden = true;

    player.x = 615; player.y = 632; player.vx = 0; player.vy = 0;
    player.angle = 0; player.walkDist = 0; player.spdNorm = 0; player.lastStepIdx = -1;
    player.flashlight = false; player.wetSteps = 8; player.indoors = false;
    hudFlashBtn.classList.remove('on');
    enteredOutpost = false;
    sem.talked = false;
    sem.reportedZina = false;
    sem.reportedVolkov = false;
    zina.state = 'hidden';
    volkov.state = 'hidden';
    volkov.decision = null;
    finale.state = 'idle';
    finale.ringCooldown = 0;
    lastActionKey = '';
    if (chapterEndOverlay) chapterEndOverlay.hidden = true;
    footprints.length = 0;
    floatBubbles.length = 0;
    dlgBar.hidden = true;
    document.body.classList.remove('dlg-open');
    hudTime.textContent = '21:15';
    hudTask.textContent = 'Зайти в опорный пункт';
    cam.x = player.x; cam.y = player.y;
  }

  function bindInputs() {
    canvas.addEventListener('pointerdown', (e) => {
      if (!running || paused || !dlgBar.hidden || breaker.open || window.OtdelBooth.isOpen()) return;
      if (activePrompt && typeof activePrompt.wx === 'number') {
        const halfW = W / (2 * cam.zoom);
        const halfH = H / (2 * cam.zoom);
        const ccx = MAP_W > halfW * 2 ? Math.max(halfW, Math.min(MAP_W - halfW, cam.x)) : MAP_W / 2;
        const ccy = MAP_H > halfH * 2 ? Math.max(halfH, Math.min(MAP_H - halfH, cam.y)) : MAP_H / 2;
        const sx = W / 2 + (activePrompt.wx - ccx) * cam.zoom;
        const sy = H / 2 + (activePrompt.wy - ccy) * cam.zoom;
        if (Math.hypot(e.clientX - sx, e.clientY - sy) < 42) {
          activePrompt.run();
          return;
        }
      }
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
      if (running && e.code === 'Escape') {
        if (breaker.open) closeBreaker(false);
        else paused ? resumeGame() : openPause();
      }
      if (running && !paused && !breaker.open && e.code === 'KeyF') toggleFlash();
      if (running && !paused && !breaker.open && e.code === 'KeyE' && activePrompt) activePrompt.run();
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });

    hudActionBtn.addEventListener('click', () => { if (activePrompt && !paused) activePrompt.run(); });
    hudFlashBtn.addEventListener('click', () => { if (!paused) toggleFlash(); });
    dlgBar.addEventListener('click', advanceDialogue);
    document.getElementById('hudMenuBtn').addEventListener('click', openPause);

    document.getElementById('pauseResume').addEventListener('click', resumeGame);
    document.getElementById('pauseSettingsBtn').addEventListener('click', () => {
      window.OtdelAudio.sfx('tap');
      pauseMainNav.hidden = true;
      pauseSettings.hidden = false;
      renderPauseSettings();
    });
    document.getElementById('pauseRestart').addEventListener('click', () => {
      window.OtdelAudio.sfx('start');
      pauseOverlay.hidden = true;
      paused = false;
      resetShiftState();
      window.OtdelAudio.setIndoors(false);
    });
    document.getElementById('pauseExit').addEventListener('click', stop);
    if (chEndExploreBtn) chEndExploreBtn.addEventListener('click', () => { chapterEndOverlay.hidden = true; window.OtdelAudio.sfx('back'); });
    if (chEndMenuBtn) chEndMenuBtn.addEventListener('click', () => { chapterEndOverlay.hidden = true; stop(); });
    bindBreakerControls();
  }

  function toggleFlash() {
    player.flashlight = !player.flashlight;
    hudFlashBtn.classList.toggle('on', player.flashlight);
    window.OtdelAudio.sfx('flashlight');
  }

  let initialized = false;
  function start(onReady) {
    if (!initialized) {
      canvas = document.getElementById('gameCanvas');
      ctx = canvas.getContext('2d');
      bindInputs();
      window.addEventListener('resize', () => { if (running) resize(); });
      initialized = true;
    }

    resetShiftState();
    paused = false;
    pauseOverlay.hidden = true;
    document.body.classList.add('in-game');
    window.OtdelAudio.setInGame(true);
    window.OtdelAudio.setIndoors(false);

    resize();
    running = true;
    lastT = performance.now();
    rafId = requestAnimationFrame(loop);
    setTimeout(() => {
      if (!running) return;
      window.OtdelAudio.sfx('car_door');
      addBubble(player.x, player.y - 44, 'Макс', 'Ух, ливень… Пора на смену.', 3.0);
    }, 320);
    if (onReady) onReady();
  }

  function stop() {
    window.OtdelAudio.sfx('back');
    clearTimeout(zinaTimer);
    clearTimeout(volkovTimer);
    clearTimeout(finaleTimer);
    clearInterval(dlgTypeTimer);
    dlgTypeTimer = null;
    if (chapterEndOverlay) chapterEndOverlay.hidden = true;
    const fade = document.getElementById('fadeOverlay');
    fade.classList.add('active');
    setTimeout(() => {
      running = false;
      paused = false;
      breaker.open = false;
      breakerOverlay.hidden = true;
      pauseOverlay.hidden = true;
      if (rafId) cancelAnimationFrame(rafId);
      joy.active = false; joy.dx = 0; joy.dy = 0;
      dlgBar.hidden = true;
      document.body.classList.remove('dlg-open');
      document.body.classList.remove('in-game');
      window.OtdelAudio.setInGame(false);
      fade.classList.remove('active');
    }, 420);
  }

  return { preloadAssets, start, stop };
})();
