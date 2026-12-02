"use client";

import dynamic from "next/dynamic";

// Приложение работает целиком на устройстве (IndexedDB + Яндекс.Диск), поэтому на сервере не рендерится.
const ClientApp = dynamic(() => import("./ClientEntry"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sage-600">Загрузка…</div>,
});

export default function AppLoader() {
  return (
    <div id="__next-root">
      <ClientApp />
    </div>
  );
}
