window.OtdelUI = (() => {
  const drawer = document.getElementById('rightDrawer');
  const toastEl = document.getElementById('toast');
  let active = null, toastT = null;

  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  function syncAudioIcon() {
    const on = window.OtdelAudio.isActive();
    const btn = document.getElementById('audioBtn');
    const waves = document.getElementById('audioWaves');
    const hint = document.getElementById('tapHint');
    if (btn) btn.classList.toggle('on', on);
    if (waves) waves.style.opacity = on ? '1' : '0.25';
    if (hint && on) hint.classList.add('hidden');
  }

  function close() {
    drawer.classList.remove('open');
    active = null;
    document.querySelectorAll('.op-btn[data-drawer]').forEach((b) => b.classList.remove('active'));
  }

  function open(kind) {
    window.OtdelAudio.click(520);
    if (active === kind) { close(); return; }
    active = kind;
    document.querySelectorAll('.op-btn[data-drawer]').forEach((b) => b.classList.toggle('active', b.dataset.drawer === kind));

    if (kind === 'story') {
      drawer.innerHTML = `
        <div class="drawer-head"><span class="drawer-title">СЛУЖБА // ГЛАВА I</span><button class="drawer-close" id="dc">✕</button></div>
        <button class="shift-item chamfer" data-sh="1"><div class="shift-top"><span>Смена 1 · Тихий район</span><span class="shift-tag">СМ-01</span></div><div class="shift-desc">Знакомство с Семёнычем, Максом и Рексом. Приём первых заявлений.</div></button>
        <button class="shift-item chamfer" data-sh="2"><div class="shift-top"><span>Смена 2 · Ключ №7</span><span class="shift-tag">СМ-02</span></div><div class="shift-desc">Проверка пропусков, «сантехник» и кража из гаражей.</div></button>
        <button class="shift-item chamfer" data-sh="3"><div class="shift-top"><span>Смена 3 · Ночь Ключника</span><span class="shift-tag">СМ-03</span></div><div class="shift-desc">Ливень, обыск «Шустрого», блэкаут и ночной перехват.</div></button>
        <div class="shift-item locked"><div class="shift-top"><span>Глава II · Районный отдел</span><span class="shift-tag">ОБНОВА 1.1</span></div><div class="shift-desc">Большой отдел, допросная и доска улик.</div></div>
      `;
      drawer.querySelectorAll('[data-sh]').forEach((b) => b.addEventListener('click', () => {
        window.OtdelAudio.click(640);
        close();
        window.OtdelScene.zoomToDoor();
        const fade = document.getElementById('fadeOverlay');
        fade.classList.add('active');
        setTimeout(() => {
          fade.classList.remove('active');
          window.OtdelScene.resetZoom();
          toast(`Смена ${b.dataset.sh} · Скоро подключим игровую сцену участка!`);
        }, 900);
      }));
    } else if (kind === 'sandbox') {
      drawer.innerHTML = `
        <div class="drawer-head"><span class="drawer-title">СВОБОДНАЯ СМЕНА</span><button class="drawer-close" id="dc">✕</button></div>
        <div class="shift-desc">Бесконечный режим с рандомайзером посетителей, случайными ЧП и переключением ролей.</div>
        <div class="set-row"><span>Погода</span><div class="toggle-pair">
          <button class="tog-btn ${window.OtdelScene.cfg.rainLevel===0?'active':''}" data-sr="0">ЯСНО</button>
          <button class="tog-btn ${window.OtdelScene.cfg.rainLevel>0?'active':''}" data-sr="2">ЛИВЕНЬ</button>
        </div></div>
      `;
      drawer.querySelectorAll('[data-sr]').forEach((b) => b.addEventListener('click', () => {
        const l = Number(b.dataset.sr); window.OtdelScene.cfg.rainLevel = l; window.OtdelAudio.setRainLevel(l);
        active = null; open('sandbox');
      }));
    } else if (kind === 'dossier') {
      const list = [
        { img: './assets/portraits/semenych.jpg', name: 'Семёныч', role: 'Участковый', cut: false },
        { img: './assets/portraits/maks.png', name: 'Макс', role: 'Патрульный', cut: true },
        { img: './assets/portraits/rex.png', name: 'Рекс', role: 'К-9', cut: true },
        { img: './assets/portraits/zinaida.jpg', name: 'Баба Зина', role: 'Свидетель', cut: false },
        { img: './assets/portraits/plumber.jpg', name: '«Сантехник»', role: 'Подозреваемый', cut: false },
        { img: './assets/portraits/shustry.jpg', name: '«Шустрый»', role: 'Фигурант №7', cut: false }
      ];
      drawer.innerHTML = `
        <div class="drawer-head"><span class="drawer-title">ДОСЬЕ // ОТДЕЛ №7</span><button class="drawer-close" id="dc">✕</button></div>
        <div class="dossier-grid">${list.map((p) => `
          <div class="dos-card chamfer">
            <img class="${p.cut?'cutout':''}" src="${p.img}" alt="${p.name}" />
            <div class="dos-body"><div class="dos-name">${p.name}</div><div class="dos-role">${p.role}</div></div>
          </div>`).join('')}
        </div>
      `;
    } else if (kind === 'settings') {
      const c = window.OtdelScene.cfg;
      const vol = window.OtdelAudio.getVolume();
      const bars = Array.from({ length: 8 }, (_, i) => `<div class="meter-bar ${i < vol ? 'on' : ''}" data-v="${i + 1}"></div>`).join('');
      drawer.innerHTML = `
        <div class="drawer-head"><span class="drawer-title">НАСТРОЙКИ // ПУЛЬТ</span><button class="drawer-close" id="dc">✕</button></div>
        <div class="set-row"><span>Громкость</span><div class="radio-meter">${bars}</div></div>
        <div class="set-row"><span>Дождь</span><div class="toggle-pair">
          <button class="tog-btn ${c.rainLevel===0?'active':''}" data-r="0">НЕТ</button>
          <button class="tog-btn ${c.rainLevel===1?'active':''}" data-r="1">МОРОСЬ</button>
          <button class="tog-btn ${c.rainLevel===2?'active':''}" data-r="2">ЛИВЕНЬ</button>
        </div></div>
        <div class="set-row"><span>Мигалки УАЗа</span><div class="toggle-pair">
          <button class="tog-btn ${c.sirens?'active':''}" data-s="1">ВКЛ</button>
          <button class="tog-btn ${!c.sirens?'active':''}" data-s="0">ВЫКЛ</button>
        </div></div>
        <div class="set-row"><span>Фары в тумане</span><div class="toggle-pair">
          <button class="tog-btn ${c.headlights?'active':''}" data-h="1">ВКЛ</button>
          <button class="tog-btn ${!c.headlights?'active':''}" data-h="0">ВЫКЛ</button>
        </div></div>
        <div class="set-row"><span>Молнии</span><div class="toggle-pair">
          <button class="tog-btn ${c.lightning?'active':''}" data-l="1">ВКЛ</button>
          <button class="tog-btn ${!c.lightning?'active':''}" data-l="0">ВЫКЛ</button>
        </div></div>
      `;
      drawer.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => {
        window.OtdelAudio.setVolume(Number(b.dataset.v)); window.OtdelAudio.click(500 + Number(b.dataset.v) * 25);
        active = null; open('settings');
      }));
      drawer.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
        const l = Number(b.dataset.r); c.rainLevel = l; window.OtdelAudio.setRainLevel(l); active = null; open('settings');
      }));
      drawer.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { c.sirens = b.dataset.s === '1'; active = null; open('settings'); }));
      drawer.querySelectorAll('[data-h]').forEach((b) => b.addEventListener('click', () => { c.headlights = b.dataset.h === '1'; active = null; open('settings'); }));
      drawer.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => { c.lightning = b.dataset.l === '1'; active = null; open('settings'); }));
    }

    const closeBtn = drawer.querySelector('#dc');
    if (closeBtn) closeBtn.addEventListener('click', close);
    drawer.classList.add('open');
  }

  return {
    init() {
      // Smooth auto-start rain ambience on first tap anywhere
      const firstTap = () => {
        window.OtdelAudio.enable();
        syncAudioIcon();
        window.removeEventListener('pointerdown', firstTap);
      };
      window.addEventListener('pointerdown', firstTap, { once: true });

      document.querySelectorAll('.op-btn[data-drawer]').forEach((b) => b.addEventListener('click', () => open(b.dataset.drawer)));
      document.getElementById('audioBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        window.OtdelAudio.toggle();
        syncAudioIcon();
        if (window.OtdelAudio.isActive()) window.OtdelAudio.click(600);
      });
    }
  };
})();