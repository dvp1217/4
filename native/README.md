# Сборка приложений: Windows (EXE) и Android (APK)

Интерфейс — один и тот же код (`src/client/`). Он используется:

- в **Next.js** (`src/app/`) — веб-версия / PWA (запуск: `npm run dev`, сборка: `npm run build`);
- в **native/web** (Vite, один `index.html`) — основа для Electron (ПК) и Capacitor (Android).

Данные хранятся на устройстве (IndexedDB), синхронизация между ПК и телефоном — через ваш Яндекс.Диск.

## Способ 1. Автоматически на GitHub
1. Загрузите проект в репозиторий GitHub.
2. **Actions → build-apps → Run workflow** (или создайте тег `v1.0.7` / `v*`).
3. Через ~10 минут в **Releases** появятся `AvtorNadzor-Setup.exe`, `AvtorNadzor.apk`, `AvtorNadzor.html` и справка `SPRAVKA.pdf/html/md`.

Используются актуальные версии: Node.js 24, JDK 21, Capacitor 8, Electron 45, Vite 8 и текущие версии GitHub Actions (checkout/setup-node v7, upload-artifact v7, download-artifact v8, action-gh-release v3) — предупреждений об устаревшем Node.js 20 быть не должно.

## Способ 2. Локально
Нужны Node.js 24+.

### Windows EXE
```bash
npm ci
npm --prefix native/web ci && npm --prefix native/web run build
mkdir native/electron/app && cp native/web/dist/index.html native/electron/app/index.html
cp public/icon-512.png native/electron/icon.png
cd native/electron && npm install && npx electron-builder --win nsis
```
Результат: `native/electron/dist/AvtorNadzor-Setup.exe`.

### Android APK (JDK 21 + Android SDK)
```bash
npm ci
npm --prefix native/web ci && npm --prefix native/web run build
npm install --no-save @capacitor/cli@8.6.3 @capacitor/android@8.6.3
npx cap add android
node native/patch-android.mjs   # CAMERA, разрешения памяти, intent-filter avtornadzor://oauth, плагин автообновления APK
npx cap sync android
python3 native/android-icons.py   # иконки (нужен pillow)
cd android && ./gradlew assembleDebug
```
Результат: `android/app/build/outputs/apk/debug/app-debug.apk`.

## Синхронизация через Яндекс.Диск
Приложение обращается к REST API Яндекс.Диска (`cloud-api.yandex.net`) с OAuth-токеном пользователя — собственных серверов нет.
В Electron для этого отключён `webSecurity` (см. `native/electron/main.js`).
