# Авторский надзор

Журнал авторского надзора по СП 246.1325800.2026, фото, эскизы, документация объекта, нормативка, синхронизация через Яндекс.Диск.

**Что внутри объекта** (объекты разделены по городам: Казань, Набережные Челны, Нижнекамск, Заинск):
Информация · Журнал (посещения фиксируются только календарной датой) · Фото · ПД и РД · Сметная документация · Письма · Техрешения (PDF, DOCX, XLSX, DWG и др.) · Фотографии объекта · Договор АН · Эскизы · Обмен.

Во всех файловых вкладках: загрузка с устройства, скачивание, экспорт/импорт ZIP (в т. ч. через Яндекс.Диск) и автоматическая синхронизация.

В модуле **«Нормативка»**: загрузка файлов `.txt`, `.md`, `.pdf`, `.docx`, `.xlsx`, офлайн-поиск по тексту и скачивание/открытие исходных файлов во внешних приложениях устройства (PDF-ридер, Word, Excel и т. п.).

## Структура и описание файлов

- `src/app/` — веб-оболочка Next.js (точка входа, стили, API `/api/health`).
- `src/client/App.tsx` — корневой компонент приложения (навигация по разделам: Объекты, Нормативка, Яндекс.Диск, Приложения, Справка).
- `src/client/store.ts` — локальное хранилище IndexedDB (`kv` для данных, `blobs` для бинарных файлов) и реактивный стор.
- `src/client/types.ts` — типы данных объектов, журнала, документов, фото и эскизов.
- `src/client/docKinds.ts` — конфигурация файловых вкладок объекта (ПД/РД, Сметы, Письма, Техрешения, Фотографии объекта, Договор АН).
- `src/client/platform.ts` — платформенные утилиты (Windows/Electron, Android/Capacitor, браузер: сохранение, отправка, сжатие фото).
- `src/client/docExport.ts` — экспорт журнала авторского надзора (листы 1–6) в формат `.doc`.
- `src/client/pack.ts` — упаковка и импорт ZIP-пакета объекта.
- `src/client/yandex.ts` — синхронизация данных и файлов через Яндекс.Диск.
- `src/client/components/` — экранные компоненты (`ObjectsPage`, `ObjectPage`, `InfoTab`, `JournalTab`, `PhotosTab`, `DocsTab`, `SketchesTab`, `ExchangeTab`, `NormsPanel`, `ModuleExchange`, `SyncPage`, `AppsPage`, `HelpPage`).
- `src/client/utils/norms.ts` — логика модуля «Нормативка» (парсинг `.txt`, `.md`, `.pdf`, `.docx`, `.xlsx`, хранение исходных файлов в IndexedDB, поиск, скачивание/открытие во внешних приложениях).
- `src/client/utils/localList.ts`, `src/client/utils/modulesPack.ts` — реактивный список в `localStorage` и экспорт/импорт архива нормативов.
- `native/web/` — сборка интерфейса `src/client` в единый `dist/index.html` (Vite + `vite-plugin-singlefile`) для Electron и Android.
- `native/electron/` — конфигурация настольного приложения Windows (`AvtorNadzor-Setup.exe`).
- `capacitor.config.json` — конфигурация Android-приложения (`AvtorNadzor.apk`).
- `.github/workflows/build-apps.yml` — GitHub Actions workflow автоматической сборки EXE и APK и публикации релиза по тегу `v*`.

## Сборка и запуск

- Веб/PWA: Next.js (`npm run dev`).
- Windows и Android: см. [native/README.md](native/README.md) и `.github/workflows/build-apps.yml`.
