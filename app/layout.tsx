import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://aura.koharu.live"),
  title: { default: "Aura AI", template: "%s · Aura AI" },
  description: "한국어에 자연스럽게 대화하는 AI, Aura.",
  applicationName: "Aura AI",
  icons: { icon: "/aura-mark.png", apple: "/aura-mark.png" },
  robots: { index: true, follow: true }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#09090f",
  colorScheme: "dark"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}
