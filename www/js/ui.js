window.OtdelUI = (() => {
  const sub = document.getElementById('subScreen');
  const toastEl = document.getElementById('toast');
  const loadScreen = document.getElementById('loadScreen');
  const loadBarFill = document.getElementById('loadBarFill');
  const loadStatus = document.getElementById('loadStatus');
  const loadTitle = document.getElementById('loadTitle');
  let toastT = null;

  function saveSettings() {
    try {
      const c = window.OtdelScene.cfg;
      localStorage.setItem('otdel7_settings', JSON.stringify({
        musicVol: window.OtdelAudio.getMusicVol(),
        rainVol: window.OtdelAudio.getRainVol(),
        rainLevel: c.rainLevel,
        sirens: c.sirens,
        headlights: c.headlights,
        lightning: c.lightning
      }));
    } catch (e) {}
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem('otdel7_settings');
      if (!raw) return;
      const d = JSON.parse(raw);
      const c = window.OtdelScene.cfg;
      if (typeof d.musicVol === 'number') window.OtdelAudio.setMusicVol(d.musicVol);
      if (typeof d.rainVol === 'number') window.OtdelAudio.setRainVol(d.rainVol);
      if (typeof d.rainLevel === 'number') { c.rainLevel = d.rainLevel; window.OtdelAudio.setRainLevel(d.rainLevel); }
      if (typeof d.sirens === 'boolean') c.sirens = d.sirens;
      if (typeof d.headlights === 'boolean') c.headlights = d.headlights;
      if (typeof d.lightning === 'boolean') c.lightning = d.lightning;
    } catch (e) {}
  }

  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2500);
  }

  function syncAudio() {
    const on = window.OtdelAudio.isActive();
    document.getElementById('audioBtn').classList.toggle('on', on);
    document.getElementById('audioWaves').style.opacity = on ? '1' : '0.25';
  }

  function closeSub(silent = false) {
    if (!silent) window.OtdelAudio.sfx('back');
    document.body.classList.remove('sub-open');
  }

  function launchChapter1(titleText = 'Смена 1 — Тихий район') {
    window.OtdelAudio.sfx('start');
    closeSub(true);
    window.OtdelScene.zoomToDoor();

    loadTitle.textContent = titleText;
    loadBarFill.style.width = '8%';
    loadStatus.textContent = 'Загрузка локации…';
    loadScreen.classList.remove('hiding');
    loadScreen.hidden = false;

    const minWait = new Promise((res) => setTimeout(res, 750));
    const loadAll = new Promise((res) => {
      window.OtdelGame.preloadAssets((p) => {
        const pct = Math.max(10, Math.round(p * 100));
        loadBarFill.style.width = `${pct}%`;
        loadStatus.textContent = pct < 100 ? `Загрузка материалов · ${pct}%` : 'Готово';
      }, res);
    });

    Promise.all([minWait, loadAll]).then(() => {
      window.OtdelScene.resetZoom();
      window.OtdelGame.start(() => {
        loadScreen.classList.add('hiding');
        setTimeout(() => { loadScreen.hidden = true; }, 420);
      });
    });
  }

  function openSub(kind, silent = false) {
    if (!silent) window.OtdelAudio.sfx('tap');
    document.body.classList.add('sub-open');

    if (kind === 'story') {
      sub.innerHTML = `
        <div class="sub-head">Служба — Глава I</div>
        <div class="sub-body">
          <button class="shift-link" data-sh="1"><span class="shift-name">Смена 1 · Тихий район</span><span class="shift-info">Опорный пункт. Вход с улицы, Семёныч и визит Бабы Зины.</span></button>
          <button class="shift-link locked" disabled><span class="shift-name">Смена 2 · Ключ №7</span><span class="shift-info">В разработке</span></button>
          <button class="shift-link locked" disabled><span class="shift-name">Смена 3 · Ночь Ключника</span><span class="shift-info">В разработке</span></button>
          <div class="shift-link locked"><span class="shift-name">Глава II · Районный отдел</span><span class="shift-info">Скоро в обновлении</span></div>
        </div>
        <button class="back-btn" id="backBtn">← Назад</button>
      `;
      sub.querySelector('[data-sh="1"]').addEventListener('click', () => launchChapter1('Смена 1 — Тихий район'));
    } else if (kind === 'sandbox') {
      const rainNames = ['Ясно', 'Морось', 'Ливень'];
      sub.innerHTML = `
        <div class="sub-head">Песочница</div>
        <div class="sub-body">
          <div class="shift-info" style="margin-bottom:6px;">Свободная прогулка по Опорному пункту №7 и проверка механик.</div>
          <div class="opt-row">
            <span class="opt-label">Погода</span>
            <div class="opt-stepper">
              <button class="step-arrow" id="sbRainPrev">◀</button>
              <span class="step-val">${rainNames[window.OtdelScene.cfg.rainLevel]}</span>
              <button class="step-arrow" id="sbRainNext">▶</button>
            </div>
          </div>
          <button class="shift-link" id="startSb" style="margin-top:8px;"><span class="shift-name">Выйти на смену →</span></button>
        </div>
        <button class="back-btn" id="backBtn">← Назад</button>
      `;
      const cycleRain = (dir) => {
        window.OtdelAudio.sfx('step');
        const l = (window.OtdelScene.cfg.rainLevel + dir + 3) % 3;
        window.OtdelScene.cfg.rainLevel = l; window.OtdelAudio.setRainLevel(l);
        saveSettings(); openSub('sandbox', true);
      };
      sub.querySelector('#sbRainPrev').addEventListener('click', () => cycleRain(-1));
      sub.querySelector('#sbRainNext').addEventListener('click', () => cycleRain(1));
      sub.querySelector('#startSb').addEventListener('click', () => launchChapter1('Песочница — Свободная смена'));
    } else if (kind === 'dossier') {
      const list = [
        { img: './assets/portraits/semenych.jpg', name: 'Семёныч', role: 'Участковый', cut: false },
        { img: './assets/portraits/maks.png', name: 'Макс', role: 'Патрульный', cut: true },
        { img: './assets/portraits/rex.png', name: 'Рекс', role: 'К-9', cut: true },
        { img: './assets/portraits/zinaida.jpg', name: 'Баба Зина', role: 'Свидетель', cut: false },
        { img: './assets/portraits/plumber.jpg', name: '«Сантехник»', role: 'Подозреваемый', cut: false },
        { img: './assets/portraits/shustry.jpg', name: '«Шустрый»', role: 'Фигурант', cut: false }
      ];
      sub.innerHTML = `
        <div class="sub-head">Досье отдела</div>
        <div class="sub-body">
          <div class="dossier-list">${list.map((p) => `
            <div class="dos-cell">
              <img class="${p.cut?'cutout':''}" src="${p.img}" alt="${p.name}" />
              <div class="dos-title">${p.name}</div>
              <div class="dos-sub">${p.role}</div>
            </div>`).join('')}
          </div>
        </div>
        <button class="back-btn" id="backBtn">← Назад</button>
      `;
    } else if (kind === 'settings') {
      const c = window.OtdelScene.cfg;
      const mPct = Math.round((window.OtdelAudio.getMusicVol() / 8) * 100);
      const rPct = Math.round((window.OtdelAudio.getRainVol() / 8) * 100);
      const rainNames = ['Нет', 'Морось', 'Ливень'];
      sub.innerHTML = `
        <div class="sub-head">Настройки</div>
        <div class="sub-body">
          <div class="opt-row">
            <span class="opt-label">Музыка</span>
            <div class="opt-stepper">
              <button class="step-arrow" id="mDown">◀</button>
              <span class="step-val">${mPct}%</span>
              <button class="step-arrow" id="mUp">▶</button>
            </div>
          </div>
          <div class="opt-row">
            <span class="opt-label">Звук дождя</span>
            <div class="opt-stepper">
              <button class="step-arrow" id="rvDown">◀</button>
              <span class="step-val">${rPct}%</span>
              <button class="step-arrow" id="rvUp">▶</button>
            </div>
          </div>
          <div class="opt-row">
            <span class="opt-label">Погода</span>
            <div class="opt-stepper">
              <button class="step-arrow" id="rDown">◀</button>
              <span class="step-val">${rainNames[c.rainLevel]}</span>
              <button class="step-arrow" id="rUp">▶</button>
            </div>
          </div>
          <div class="opt-row">
            <span class="opt-label">Маячок УАЗа</span>
            <div class="opt-stepper">
              <button class="step-arrow" id="sTog1">◀</button>
              <span class="step-val">${c.sirens ? 'Вкл' : 'Выкл'}</span>
              <button class="step-arrow" id="sTog2">▶</button>
            </div>
          </div>
          <div class="opt-row">
            <span class="opt-label">Фары в тумане</span>
            <div class="opt-stepper">
              <button class="step-arrow" id="hTog1">◀</button>
              <span class="step-val">${c.headlights ? 'Вкл' : 'Выкл'}</span>
              <button class="step-arrow" id="hTog2">▶</button>
            </div>
          </div>
          <div class="opt-row">
            <span class="opt-label">Молнии</span>
            <div class="opt-stepper">
              <button class="step-arrow" id="lTog1">◀</button>
              <span class="step-val">${c.lightning ? 'Вкл' : 'Выкл'}</span>
              <button class="step-arrow" id="lTog2">▶</button>
            </div>
          </div>
        </div>
        <button class="back-btn" id="backBtn">← Назад</button>
      `;
      const stepUpdate = (fn) => {
        window.OtdelAudio.sfx('step');
        fn();
        saveSettings();
        openSub('settings', true);
      };
      sub.querySelector('#mDown').addEventListener('click', () => stepUpdate(() => window.OtdelAudio.setMusicVol(window.OtdelAudio.getMusicVol() - 1)));
      sub.querySelector('#mUp').addEventListener('click', () => stepUpdate(() => window.OtdelAudio.setMusicVol(window.OtdelAudio.getMusicVol() + 1)));
      sub.querySelector('#rvDown').addEventListener('click', () => stepUpdate(() => window.OtdelAudio.setRainVol(window.OtdelAudio.getRainVol() - 1)));
      sub.querySelector('#rvUp').addEventListener('click', () => stepUpdate(() => window.OtdelAudio.setRainVol(window.OtdelAudio.getRainVol() + 1)));
      sub.querySelector('#rDown').addEventListener('click', () => stepUpdate(() => { const l = (c.rainLevel + 2) % 3; c.rainLevel = l; window.OtdelAudio.setRainLevel(l); }));
      sub.querySelector('#rUp').addEventListener('click', () => stepUpdate(() => { const l = (c.rainLevel + 1) % 3; c.rainLevel = l; window.OtdelAudio.setRainLevel(l); }));
      const togS = () => stepUpdate(() => { c.sirens = !c.sirens; });
      const togH = () => stepUpdate(() => { c.headlights = !c.headlights; });
      const togL = () => stepUpdate(() => { c.lightning = !c.lightning; });
      sub.querySelector('#sTog1').addEventListener('click', togS); sub.querySelector('#sTog2').addEventListener('click', togS);
      sub.querySelector('#hTog1').addEventListener('click', togH); sub.querySelector('#hTog2').addEventListener('click', togH);
      sub.querySelector('#lTog1').addEventListener('click', togL); sub.querySelector('#lTog2').addEventListener('click', togL);
    }

    sub.querySelector('#backBtn').addEventListener('click', () => closeSub(false));
  }

  return {
    init() {
      loadSettings();
      window.OtdelAudio.enable();
      syncAudio();

      requestAnimationFrame(() => {
        setTimeout(() => document.body.classList.add('intro-ready'), 90);
        setTimeout(() => document.body.classList.add('intro-done'), 1450);
      });

      const unlock = () => {
        if (window.OtdelAudio.isActive()) window.OtdelAudio.enable();
        syncAudio();
      };
      window.addEventListener('pointerdown', unlock, { once: true });

      const links = document.querySelectorAll('.menu-link[data-sub]');
      links.forEach((b) => {
        b.addEventListener('pointerdown', () => {
          links.forEach((x) => x.classList.remove('primary-focus'));
          b.classList.add('primary-focus');
        });
        b.addEventListener('click', () => openSub(b.dataset.sub));
      });

      document.getElementById('audioBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        window.OtdelAudio.toggle();
        window.OtdelAudio.sfx('step');
        syncAudio();
      });
    }
  };
})();
