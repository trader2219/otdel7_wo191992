# Отдел №7 (Precinct 7) — Модульный проект (GitHub Pages + Android APK)

## 1. Как запустить на телефоне через GitHub Pages
1. Создай новый **Public** репозиторий на GitHub (например, `otdel7`).
2. Загрузи содержимое этого архива в корень репозитория (папки `www/`, `.github/`, файлы `package.json` и `capacitor.config.json`).
3. Зайди в **Settings → Pages → Source: Deploy from a branch → Branch: main → Folder: / (root)** и нажми **Save**.
4. Через 1–2 минуты игра откроется на телефоне по ссылке: `https://ТВОЙ-НИК.github.io/otdel7/www/`.

## 2. Как собрать Android `.apk` с автообновлением (в 1 клик)
1. Зайди во вкладку **Actions** → слева выбери **Build Android APK** → нажми **Run workflow**.
2. В поле **ota_url** вставь свою ссылку GitHub Pages (`https://ТВОЙ-НИК.github.io/otdel7/www/`). Если оставить поле пустым — соберётся полностью офлайн APK.
3. Подожди 2–3 минуты, открой завершённую сборку и скачай файл в разделе **Artifacts → otdel7-android-apk**.

## 3. Как выпускать обновления за 30 секунд
Просто заменяй нужный файл внутри `www/` (например, `www/css/style.css`, `www/js/ui.js` или `www/index.html`) — у всех игроков с APK игра обновится сама при следующем запуске.
