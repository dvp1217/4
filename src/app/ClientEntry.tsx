"use client";

import { useEffect } from "react";
import App from "@/client/App";

/** Установка как приложение (PWA), офлайн-кэш и запрос постоянного хранилища */
export default function ClientEntry() {
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      (window as unknown as { __pwa?: Event }).__pwa = e;
      window.dispatchEvent(new Event("pwa-ready"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && location.hostname !== "localhost") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    navigator.storage?.persist?.().catch(() => {});
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  return <App />;
}
