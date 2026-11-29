import type { Metadata } from "next";
import { Outfit, Source_Sans_3 } from "next/font/google";
import { ensureAppReady } from "@/lib/bootstrap";
import { getSettings } from "@/lib/settings";
import "./globals.css";

const display = Outfit({ subsets: ["latin"], variable: "--font-display" });
const body = Source_Sans_3({ subsets: ["latin"], variable: "--font-body" });

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await ensureAppReady();
  const settings = getSettings();
  return {
    title: { default: settings.siteName, template: `%s · ${settings.siteName}` },
    description: settings.description,
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await ensureAppReady();
  const settings = getSettings();
  const boot = JSON.stringify({ theme: settings.theme, accent: settings.accent, density: settings.density });
  return (
    <html lang="en" data-theme={settings.theme === "light" ? "light" : "dark"} data-accent={settings.accent} data-density={settings.density} className={`${display.variable} ${body.variable}`}>
      <body>
        <a className="skip" href="#content">Skip to content</a>
        <script
          dangerouslySetInnerHTML={{
            __html: `(()=>{try{var s=${boot};var t=localStorage.getItem("bjj-theme")||s.theme;if(t==="system"){t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}document.documentElement.dataset.theme=t;document.documentElement.dataset.accent=localStorage.getItem("bjj-accent")||s.accent;document.documentElement.dataset.density=localStorage.getItem("bjj-density")||s.density;}catch(e){}})();`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
