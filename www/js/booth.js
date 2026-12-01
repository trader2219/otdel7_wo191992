window.OtdelBooth = (() => {
  const overlay = document.getElementById('boothOverlay');
  const portrait = document.getElementById('boothPortrait');
  const speaker = document.getElementById('boothSpeaker');
  const lineEl = document.getElementById('boothLine');
  const qRow = document.getElementById('boothQuestions');
  const docBody = document.getElementById('boothDocBody');
  const docSign = document.getElementById('boothDocSign');
  const stampEl = document.getElementById('boothStamp');
  const acceptBtn = document.getElementById('boothAcceptBtn');
  const closeBtn = document.getElementById('boothCloseBtn');

  let onCompleteCb = null;
  let onCloseCb = null;
  let clueMarked = false;
  let stamped = false;

  function openBabaZina({ onComplete, onClose }) {
    onCompleteCb = onComplete;
    onCloseCb = onClose;
    clueMarked = false;
    stamped = false;

    portrait.src = './assets/portraits/zinaida.jpg';
    speaker.textContent = 'Баба Зина · Заявитель';
    lineEl.textContent = 'Сынок, слава богу, ты на месте! Я заявление прямо на коленке написала — у нашего подвала опять чужой в тёмном плаще шарился. Посмотри, там в бумаге главное подчеркнула словами.';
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
      lineEl.textContent = 'Нажми прямо на слова про ключи в заявлении, чтобы в дело внести. В прошлый вторник такая же связка у сантехника мелькала!';
    });

    overlay.hidden = false;
    window.OtdelAudio.sfx('paper');
  }

  function close() {
    overlay.hidden = true;
    window.OtdelAudio.sfx('back');
    if (onCloseCb) onCloseCb();
  }

  acceptBtn.addEventListener('click', () => {
    if (stamped) return;
    stamped = true;
    stampEl.hidden = false;
    acceptBtn.disabled = true;
    acceptBtn.textContent = 'Заявление принято';
    window.OtdelAudio.sfx('stamp');
    lineEl.textContent = 'Спасибо тебе, милый! Храни вас бог в такую ночь. Пойду я домой, а то промокну совсем.';
    setTimeout(() => {
      overlay.hidden = true;
      if (onCompleteCb) onCompleteCb(clueMarked);
    }, 1350);
  });

  closeBtn.addEventListener('click', close);

  return { openBabaZina, close, isOpen: () => !overlay.hidden };
})();
