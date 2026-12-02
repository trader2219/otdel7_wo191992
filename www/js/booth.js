window.OtdelBooth = (() => {
  const overlay = document.getElementById('boothOverlay');
  const visitorImg = document.getElementById('boothVisitorImg');
  const speaker = document.getElementById('boothSpeaker');
  const lineEl = document.getElementById('boothLine');
  const qRow = document.getElementById('boothQuestions');
  const docBody = document.getElementById('boothDocBody');
  const docSign = document.getElementById('boothDocSign');
  const stampEl = document.getElementById('boothStamp');
  const acceptBtn = document.getElementById('boothAcceptBtn');
  const closeBtn = document.getElementById('boothCloseBtn');
  const deskPaperBtn = document.getElementById('deskPaperBtn');
  const folderBackBtn = document.getElementById('folderBackBtn');

  let onCompleteCb = null;
  let onCloseCb = null;
  let clueMarked = false;
  let stamped = false;

  function openFolder() {
    overlay.classList.add('folder-open');
    window.OtdelAudio.sfx('paper');
  }

  function closeFolder() {
    overlay.classList.remove('folder-open');
    window.OtdelAudio.sfx('paper');
  }

  function openBabaZina({ onComplete, onClose }) {
    onCompleteCb = onComplete;
    onCloseCb = onClose;
    clueMarked = false;
    stamped = false;

    overlay.classList.remove('folder-open');
    visitorImg.src = './assets/booth/booth_zina.jpg?v=17';
    visitorImg.classList.remove('present');

    speaker.textContent = 'Баба Зина · Заявитель';
    lineEl.textContent = 'Сынок, слава богу, ты на месте! Положила заявление прямо на стол под лоток — посмотри, пожалуйста, там всё написала.';
    stampEl.hidden = true;
    acceptBtn.disabled = false;
    acceptBtn.textContent = 'Принять · Печать';

    docBody.innerHTML = `
      Прошу принять меры! Сегодня, около <b>20:40</b>, у входа в подвал дома №14 (со стороны гаражей) я видела незнакомого мужчину в тёмном дождевике и кепке.<br/><br/>
      Он перебирал <span class="clue-word" id="clueKey7">связку старых ключей с медной биркой «№7»</span> и пытался открыть навесной замок. Когда я крикнула из окна, он резко ушёл в сторону пустыря.
    `;
    docSign.textContent = 'Кузнецова З.П. · 21:18';

    qRow.innerHTML = `
      <button class="booth-q-btn" id="qFace">Лицо разглядели?</button>
      <button class="booth-q-btn" id="qKeys">Что за бирка №7?</button>
    `;

    const clueEl = document.getElementById('clueKey7');
    clueEl.addEventListener('click', () => {
      clueMarked = true;
      clueEl.classList.add('marked');
      window.OtdelAudio.sfx('paper');
      lineEl.textContent = 'Вот-вот, сынок! Прямо медная такая бирка с семёркой, как от старых гаражей или котельной. Я её сразу заметила под фонарём!';
    });

    document.getElementById('qFace').addEventListener('click', () => {
      window.OtdelAudio.sfx('tap');
      lineEl.textContent = 'Да куда там, ливень же стеной! Козырёк низко натянут, только походку запомнила — чуть прихрамывает на правую ногу.';
    });

    document.getElementById('qKeys').addEventListener('click', () => {
      window.OtdelAudio.sfx('tap');
      lineEl.textContent = 'Открой заявление на столе и нажми на слова про ключи, чтобы в дело внести. В прошлый вторник такая же связка у «сантехника» мелькала!';
    });

    overlay.hidden = false;
    window.OtdelAudio.sfx('footstep_in');
    // Smooth arrival step up to the glass
    requestAnimationFrame(() => {
      setTimeout(() => visitorImg.classList.add('present'), 80);
    });
  }

  function doStamp() {
    if (stamped) return;
    if (!overlay.classList.contains('folder-open')) {
      openFolder();
      return;
    }
    stamped = true;
    stampEl.hidden = false;
    acceptBtn.disabled = true;
    acceptBtn.textContent = 'Заявление принято';
    window.OtdelAudio.sfx('stamp');
    lineEl.textContent = 'Спасибо тебе, милый! Храни вас бог в такую ночь. Пойду я домой, а то промокну совсем.';

    // Smoothly close folder, fade Baba Zina away into the dim reception hall, then return to top-down!
    setTimeout(() => {
      overlay.classList.remove('folder-open');
    }, 850);
    setTimeout(() => {
      window.OtdelAudio.sfx('footstep_in');
      visitorImg.classList.remove('present');
    }, 1150);
    setTimeout(() => {
      overlay.hidden = true;
      if (onCompleteCb) onCompleteCb(clueMarked);
    }, 1950);
  }

  function close() {
    overlay.classList.remove('folder-open');
    overlay.hidden = true;
    window.OtdelAudio.sfx('back');
    if (onCloseCb) onCloseCb();
  }

  deskPaperBtn.addEventListener('click', openFolder);
  folderBackBtn.addEventListener('click', closeFolder);
  acceptBtn.addEventListener('click', doStamp);
  closeBtn.addEventListener('click', close);

  // Interactive hotspots on the painted booth props
  document.getElementById('spotFolders').addEventListener('click', () => {
    overlay.classList.contains('folder-open') ? closeFolder() : openFolder();
  });
  document.getElementById('spotStamp').addEventListener('click', doStamp);
  document.getElementById('spotPhone').addEventListener('click', () => {
    window.OtdelAudio.sfx('step');
    lineEl.textContent = 'Семёныч (по внутреннему): «Макс, по телефону сейчас пробивать некого — прими заявление на столе и поставь печать».';
  });
  document.getElementById('spotNotice').addEventListener('click', () => {
    window.OtdelAudio.sfx('paper');
    lineEl.textContent = 'Записка на стене: «Сводка · 14.11 — из котельной у гаражей пропала связка служебных ключей с медной биркой».';
  });

  return { openBabaZina, close, isOpen: () => !overlay.hidden };
})();
