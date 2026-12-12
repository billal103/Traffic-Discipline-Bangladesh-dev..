import type { Metadata } from "next";
import { Inter, Space_Grotesk, Noto_Sans_Bengali } from "next/font/google";
import { LanguageProvider } from "@/lib/i18n/language-context";
import { Suspense } from "react";
import { RouteProgress } from "@/components/site/route-progress";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700"] });
const notoBengali = Noto_Sans_Bengali({ subsets: ["bengali"], variable: "--font-noto-bengali", weight: ["400", "500", "700"] });

export const metadata: Metadata = {
  title: "Traffic Discipline Bangladesh — Report Traffic Violations",
  description:
    "Report traffic violations across Bangladesh — anonymously or as a registered citizen. Upload photo/video evidence, pin the GPS location, and track your report to resolution.",
  icons: {
    icon: "/favicon.svg",
    apple: "/apple-touch-icon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${display.variable} ${notoBengali.variable} font-sans`}>
        <LanguageProvider>
          <Suspense fallback={null}>
            <RouteProgress />
          </Suspense>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
