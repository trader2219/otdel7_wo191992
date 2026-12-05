window.OtdelBooth = (() => {
  const overlay = document.getElementById('boothOverlay');
  const visitorImg = document.getElementById('boothVisitorImg');
  const speaker = document.getElementById('boothSpeaker');
  const lineEl = document.getElementById('boothLine');
  const dlgBox = document.getElementById('boothDialogue');
  const qRow = document.getElementById('boothQuestions');
  const docTop = document.getElementById('boothDocTop');
  const docTitle = document.getElementById('boothDocTitle');
  const docBody = document.getElementById('boothDocBody');
  const docSign = document.getElementById('boothDocSign');
  const stampEl = document.getElementById('boothStamp');
  const acceptBtn = document.getElementById('boothAcceptBtn');
  const rejectBtn = document.getElementById('boothRejectBtn');
  const closeBtn = document.getElementById('boothCloseBtn');
  const deskPaperBtn = document.getElementById('deskPaperBtn');
  const deskPaperTag = document.getElementById('deskPaperTag');
  const folderBackBtn = document.getElementById('folderBackBtn');
  const spotPhone = document.getElementById('spotPhone');

  let mode = 'zina'; // 'zina' | 'volkov'
  let onCompleteCb = null;
  let onCloseCb = null;
  let clueMarked = false;
  let calledZhek = false;
  let stamped = false;
  let filed = false;

  // Smooth typewriter for cinematic subtitles
  let fullText = '';
  let typeTimer = null;

  function setSubtitle(speakerText, text) {
    if (speakerText) speaker.textContent = speakerText;
    clearInterval(typeTimer);
    fullText = text;
    lineEl.textContent = '';
    let idx = 0;
    typeTimer = setInterval(() => {
      idx += 2;
      if (idx >= fullText.length) {
        lineEl.textContent = fullText;
        clearInterval(typeTimer);
        typeTimer = null;
      } else {
        lineEl.textContent = fullText.slice(0, idx);
      }
    }, 24);
  }

  function finishSubtitle() {
    if (typeTimer) {
      clearInterval(typeTimer);
      typeTimer = null;
      lineEl.textContent = fullText;
    }
  }

  dlgBox.addEventListener('click', (e) => {
    if (!e.target.closest('button')) finishSubtitle();
  });

  function openFolder() {
    overlay.classList.add('folder-open');
    window.OtdelAudio.sfx('paper');
  }

  function closeFolder() {
    overlay.classList.remove('folder-open');
    window.OtdelAudio.sfx('paper');
  }

  function openBabaZina({ onComplete, onClose }) {
    mode = 'zina';
    onCompleteCb = onComplete;
    onCloseCb = onClose;
    clueMarked = false;
    calledZhek = false;
    stamped = false;
    filed = false;

    overlay.classList.remove('folder-open', 'folder-filing');
    spotPhone.classList.remove('phone-hint');
    visitorImg.src = './assets/booth/booth_zina.jpg?v=17';
    visitorImg.classList.remove('present', 'leaving');

    deskPaperTag.textContent = 'Заявление';
    docTop.textContent = 'В Опорный пункт полиции №7';
    docTitle.textContent = 'ЗАЯВЛЕНИЕ';

    setSubtitle('Баба Зина · Заявитель', 'Сынок, слава богу, ты на месте! Положила заявление прямо на стол под лоток — посмотри, пожалуйста, там всё написала.');
    stampEl.hidden = true;
    stampEl.classList.remove('red');
    stampEl.innerHTML = 'ПРИНЯТО<br/><span>ОТДЕЛ №7</span>';

    rejectBtn.hidden = true;
    acceptBtn.classList.remove('danger');
    acceptBtn.disabled = false;
    acceptBtn.textContent = 'Принять · Печать';

    docBody.innerHTML = `
      Прошу принять меры! Сегодня, около <b>20:40</b>, у входа в подвал дома №14 (со стороны гаражей) я видела незнакомого мужчину в тёмном дождевике и кепке.<br/><br/>
      Он перебирал <span class="clue-word" id="clueKey7">связку старых ключей с медной биркой «№7»</span> и пытался открыть навесной замок. Когда я крикнула из окна, он резко ушёл в сторону пустыря.
    `;
    docSign.textContent = 'Кузнецова З.П. · 21:20';

    qRow.innerHTML = `
      <button class="booth-q-btn" id="qFace">Лицо разглядели?</button>
      <button class="booth-q-btn" id="qKeys">Что за бирка №7?</button>
    `;

    const clueEl = document.getElementById('clueKey7');
    clueEl.addEventListener('click', () => {
      if (clueMarked) return;
      clueMarked = true;
      clueEl.classList.add('marked');
      window.OtdelAudio.sfx('paper');
      setSubtitle('Баба Зина · Заявитель', 'Вот-вот, сынок! Прямо медная такая бирка с семёркой, как от старых гаражей или котельной. Я её сразу заметила под фонарём!');
    });

    const qFace = document.getElementById('qFace');
    const qKeys = document.getElementById('qKeys');

    qFace.addEventListener('click', () => {
      if (qFace.classList.contains('asked')) return;
      qFace.classList.add('asked');
      window.OtdelAudio.sfx('tap');
      setSubtitle('Баба Зина · Заявитель', 'Да куда там, ливень же стеной! Козырёк низко натянут, только походку запомнила — чуть прихрамывает на правую ногу.');
    });

    qKeys.addEventListener('click', () => {
      if (qKeys.classList.contains('asked')) return;
      qKeys.classList.add('asked');
      window.OtdelAudio.sfx('tap');
      setSubtitle('Баба Зина · Заявитель', 'Открой заявление на столе и нажми на слова про ключи, чтобы в дело внести. В прошлый вторник такая же связка у «сантехника» мелькала!');
    });

    overlay.hidden = false;
    window.OtdelAudio.sfx('footstep_in');
    requestAnimationFrame(() => {
      setTimeout(() => visitorImg.classList.add('present'), 80);
    });
  }

  function callZhekDispatcher() {
    if (mode !== 'volkov' || calledZhek || stamped) return;
    calledZhek = true;
    spotPhone.classList.remove('phone-hint');
    const qCall = document.getElementById('qVolkCall');
    if (qCall) qCall.classList.add('asked');

    window.OtdelAudio.sfx('phone_dial');
    setSubtitle('Телефон · Набор ЖЭК №4', 'Гудки… «ЖЭК четвёртый, дежурный диспетчер, слушаю…»');

    setTimeout(() => {
      if (overlay.hidden || mode !== 'volkov') return;
      setSubtitle('Диспетчер ЖЭК №4 · По телефону', '«Волков Сергей? Нет у нас такого техника — уволился ещё в прошлом году! И никаких ночных нарядов по дому №14 мы не выписывали!»');
      const alertBox = document.getElementById('volkPhoneAlert');
      if (alertBox) alertBox.hidden = false;
      acceptBtn.disabled = false;
      acceptBtn.classList.add('danger');
      acceptBtn.textContent = 'Задержать · В КПЗ';
    }, 1550);
  }

  function openVolkov({ onComplete, onClose }) {
    mode = 'volkov';
    onCompleteCb = onComplete;
    onCloseCb = onClose;
    clueMarked = false;
    calledZhek = false;
    stamped = false;
    filed = false;

    overlay.classList.remove('folder-open', 'folder-filing');
    spotPhone.classList.add('phone-hint');
    visitorImg.src = './assets/booth/booth_volkov.jpg?v=23';
    visitorImg.classList.remove('present', 'leaving');

    deskPaperTag.textContent = 'Документы';
    docTop.textContent = 'ЖЭК №4 · СЛУЖЕБНЫЙ БЛАНК';
    docTitle.textContent = 'ПАСПОРТ И НАРЯД-ДОПУСК';

    setSubtitle('Сергей Волков · Посетитель', 'Здрасьте, командир. Я техник ЖЭКа четвёртого — обронил пропуск возле гаражей у 14-го дома. Положил паспорт и наряд на стол, гляньте по-быстрому?');
    stampEl.hidden = true;
    stampEl.classList.add('red');
    stampEl.innerHTML = 'ЗАДЕРЖАН<br/><span>КПЗ · ОТДЕЛ №7</span>';

    rejectBtn.hidden = false;
    rejectBtn.disabled = false;
    rejectBtn.textContent = 'Отпустить';

    acceptBtn.classList.add('danger');
    acceptBtn.disabled = false;
    acceptBtn.textContent = 'Задержать · В КПЗ';

    docBody.innerHTML = `
      <div class="paper-section-hdr">Паспорт гражданина</div>
      <b>Волков Сергей Анатольевич</b>, 1974 г.р.<br/>
      Прописка: пер. Северный, д. 8, кв. 12.<br/>
      <div class="paper-section-hdr">Наряд-допуск на ночные работы</div>
      Объект: подвальные коммуникации, <b>ул. Заводская, д. 14</b>.<br/>
      Основание: <span class="clue-word" id="clueFakeOrder">Наряд №7-Т · подпись без круглой печати ЖЭК</span>.
      <div class="paper-alert" id="volkPhoneAlert" hidden>ПРОВЕРКА ПО ТЕЛЕФОНУ: Диспетчер ЖЭК №4 подтвердил — Волков уволен год назад, наряд поддельный!</div>
    `;
    docSign.textContent = 'Выдан: 05.12 · Без печати';

    qRow.innerHTML = `
      <button class="booth-q-btn" id="qVolkWhy">Зачем у дома №14?</button>
      <button class="booth-q-btn" id="qVolkKeys">Ключи с биркой №7?</button>
      <button class="booth-q-btn" id="qVolkCall">☎ Позвонить в ЖЭК</button>
    `;

    const clueEl = document.getElementById('clueFakeOrder');
    clueEl.addEventListener('click', () => {
      if (clueMarked) return;
      clueMarked = true;
      clueEl.classList.add('marked');
      window.OtdelAudio.sfx('paper');
      setSubtitle('Макс · Осмотр бланка', 'Странно — нет круглой печати ЖЭКа, и номер наряда №7-Т… Надо пробить его по телефону прямо сейчас.');
    });

    const qWhy = document.getElementById('qVolkWhy');
    const qKeys = document.getElementById('qVolkKeys');
    const qCall = document.getElementById('qVolkCall');

    qWhy.addEventListener('click', () => {
      if (qWhy.classList.contains('asked')) return;
      qWhy.classList.add('asked');
      window.OtdelAudio.sfx('tap');
      setSubtitle('Сергей Волков · Посетитель', 'Трубу там прорвало в подвале, жильцы звонили… Я глянул быстро и пошёл, а пропуск, видать, из кармана выпал.');
    });

    qKeys.addEventListener('click', () => {
      if (qKeys.classList.contains('asked')) return;
      qKeys.classList.add('asked');
      window.OtdelAudio.sfx('tap');
      setSubtitle('Сергей Волков · Посетитель', '(резко прячет руку в карман) Какие ещё ключи с биркой? Обычные от щитка. Давай, сержант, не тяни — ночь на дворе!');
    });

    qCall.addEventListener('click', callZhekDispatcher);

    overlay.hidden = false;
    window.OtdelAudio.sfx('footstep_in');
    requestAnimationFrame(() => {
      setTimeout(() => visitorImg.classList.add('present'), 80);
    });
  }

  function finishVolkov(decision) {
    if (stamped) return;
    if (!overlay.classList.contains('folder-open')) {
      openFolder();
      return;
    }
    if (decision === 'arrest' && !calledZhek) {
      window.OtdelAudio.sfx('tap');
      setSubtitle('Макс · Мысли', 'Без оснований задерживать нельзя — сначала позвоню в ЖЭК №4 по телефону и проверю этот наряд.');
      return;
    }

    stamped = true;
    filed = true;
    spotPhone.classList.remove('phone-hint');
    acceptBtn.disabled = true;
    rejectBtn.disabled = true;
    qRow.innerHTML = '';

    if (decision === 'arrest') {
      stampEl.classList.add('red');
      stampEl.innerHTML = 'ЗАДЕРЖАН<br/><span>КПЗ · ОТДЕЛ №7</span>';
      stampEl.hidden = false;
      window.OtdelAudio.sfx('stamp');
      setSubtitle('Сергей Волков · Задержан', 'Да вы чего, начальник?! Наряд липовый, ну и что — я ничего не брал! Ладно, ладно, сам пойду в камеру, только руки не крути…');
    } else {
      stampEl.classList.remove('red');
      stampEl.innerHTML = 'ОТПУЩЕН<br/><span>ОТДЕЛ №7</span>';
      stampEl.hidden = false;
      window.OtdelAudio.sfx('stamp');
      setSubtitle('Сергей Волков · Посетитель', 'Ну вот и ладушки, командир. Спокойной смены! (быстро прячет бумаги и отходит от стекла)');
    }

    setTimeout(() => {
      overlay.classList.add('folder-filing');
      setTimeout(() => overlay.classList.remove('folder-open', 'folder-filing'), 520);
    }, 650);

    setTimeout(() => {
      window.OtdelAudio.sfx('footstep_in');
      visitorImg.classList.remove('present');
      visitorImg.classList.add('leaving');
      setTimeout(() => window.OtdelAudio.sfx('footstep_in'), 360);
    }, 1250);

    setTimeout(() => {
      clearInterval(typeTimer);
      overlay.hidden = true;
      if (onCompleteCb) onCompleteCb({ decision, calledZhek, clueMarked });
    }, 2500);
  }

  function fileToRack() {
    if (!stamped || filed) return;
    filed = true;
    acceptBtn.disabled = true;
    window.OtdelAudio.sfx('paper');
    overlay.classList.add('folder-filing');
    setSubtitle('Баба Зина · Заявитель', 'Спасибо тебе, милый! Храни вас бог в такую ночь. Пойду я домой, а то промокну совсем.');

    setTimeout(() => {
      overlay.classList.remove('folder-open', 'folder-filing');
    }, 580);

    setTimeout(() => {
      window.OtdelAudio.sfx('footstep_in');
      visitorImg.classList.remove('present');
      visitorImg.classList.add('leaving');
      setTimeout(() => window.OtdelAudio.sfx('footstep_in'), 380);
    }, 1050);

    setTimeout(() => {
      clearInterval(typeTimer);
      overlay.hidden = true;
      if (onCompleteCb) onCompleteCb(clueMarked);
    }, 2350);
  }

  function doStamp() {
    if (mode === 'volkov') {
      finishVolkov('arrest');
      return;
    }
    if (stamped) {
      fileToRack();
      return;
    }
    if (!overlay.classList.contains('folder-open')) {
      openFolder();
      return;
    }
    stamped = true;
    stampEl.hidden = false;
    acceptBtn.disabled = false;
    acceptBtn.textContent = 'В картотеку →';
    qRow.innerHTML = '';
    window.OtdelAudio.sfx('stamp');
    setSubtitle('Баба Зина · Заявитель', 'Ох, спасибо, сынок! Убирай бумагу в картотеку, а я пойду потихоньку.');
  }

  function close() {
    if (stamped) return;
    clearInterval(typeTimer);
    spotPhone.classList.remove('phone-hint');
    overlay.classList.remove('folder-open');
    overlay.hidden = true;
    window.OtdelAudio.sfx('back');
    if (onCloseCb) onCloseCb();
  }

  deskPaperBtn.addEventListener('click', openFolder);
  folderBackBtn.addEventListener('click', closeFolder);
  acceptBtn.addEventListener('click', doStamp);
  rejectBtn.addEventListener('click', () => finishVolkov('release'));
  closeBtn.addEventListener('click', close);

  document.getElementById('spotFolders').addEventListener('click', () => {
    if (mode === 'zina' && stamped && !filed) { fileToRack(); return; }
    overlay.classList.contains('folder-open') ? closeFolder() : openFolder();
  });
  document.getElementById('spotStamp').addEventListener('click', doStamp);
  spotPhone.addEventListener('click', () => {
    if (mode === 'volkov') {
      if (calledZhek) {
        window.OtdelAudio.sfx('tap');
        setSubtitle('Диспетчер ЖЭК №4 · Уже проверено', '«Повторяю: Волков у нас не работает с прошлого года, наряд на дом №14 фальшивый!»');
      } else {
        callZhekDispatcher();
      }
      return;
    }
    window.OtdelAudio.sfx('step');
    setSubtitle('Семёныч · По внутреннему', '«Макс, по телефону сейчас пробивать некого — прими заявление на столе и поставь печать».');
  });
  document.getElementById('spotNotice').addEventListener('click', () => {
    window.OtdelAudio.sfx('paper');
    setSubtitle('Сводка на стене', '«14.11 — из котельной у гаражей пропала связка служебных ключей с медной биркой».');
  });

  return { openBabaZina, openVolkov, close, isOpen: () => !overlay.hidden };
})();
