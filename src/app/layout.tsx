import "@fontsource-variable/manrope";
import "@fontsource-variable/big-shoulders-display";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "Wander: plan a trip day by day", template: "%s | Wander" },
  description: "Drag places into days and see exactly when you'll get there, what's closed, and what it costs.",
  icons: { icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect width='24' height='24' rx='5' fill='%2316181d'/%3E%3Ccircle cx='8' cy='16' r='2.5' fill='%23c23a6f'/%3E%3Ccircle cx='16' cy='8' r='2.5' fill='%23f6c44f'/%3E%3Cpath d='M8 16 16 8' stroke='%23fff' stroke-width='1.6' stroke-dasharray='2 2'/%3E%3C/svg%3E" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
