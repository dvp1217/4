import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Авторский надзор — журнал, фото, ПД/РД, сметы, письма",
  description: "Авторский надзор: объекты по городам, журнал по СП 246.1325800.2026, фото, ПД/РД, сметы, письма, техрешения, договор АН, синхронизация через Яндекс.Диск",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-512.png", apple: "/icon-512.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#4a6a5d",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
