import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "@/components/theme/ThemeContext";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: {
    default: "GeoSales OS — Geospatial CRM & Sales Management",
    template: "%s | GeoSales OS",
  },
  description:
    "Enterprise geospatial CRM and sales territory intelligence platform across Bangladesh with route planning, order tracking, and live executive analytics.",
  robots: { index: true, follow: true },
  appleWebApp: { capable: true, title: "GeoSales", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  viewportFit: "cover", // lets the bottom bar pad itself for the phone's gesture area
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`dark ${inter.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                const stored = localStorage.getItem('theme');
                if (stored === 'light') {
                  document.documentElement.classList.remove('dark');
                } else {
                  document.documentElement.classList.add('dark');
                }
              } catch (e) {}
              // Kept for the "Install App" button; Chrome still shows its own suggestion
              function saveInstallPrompt(event) {
                window.__installPrompt = event;
                window.dispatchEvent(new Event('installpromptchange'));
              }
              window.addEventListener('beforeinstallprompt', saveInstallPrompt);
              window.addEventListener('appinstalled', function () { saveInstallPrompt(null); });
            `,
          }}
        />
      </head>
      <body className={`${inter.className} bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased min-h-screen transition-colors duration-150`}>
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
