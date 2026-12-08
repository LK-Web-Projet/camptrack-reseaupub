// layout principale de mon app
import "./globals.css";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthProvider } from "./context/AuthContext";
import ToastProvider from "@/components/providers/ToastProvider";
import { ConfirmProvider } from "@/components/providers/ConfirmProvider";
import { GlobalLinkLoader } from "@/components/ui/GlobalLinkLoader";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Viewport } from "next";

// Affichage mobile : largeur de l'écran, barre du navigateur aux couleurs de CampTrack.
// Le zoom manuel reste autorisé (accessibilité).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#d61353",
};

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", preload: false });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="antialiased bg-gray-50 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
        <ThemeProvider>
          <AuthProvider>
            <ConfirmProvider>
            <ToastProvider />
            <Suspense fallback={null}>
              <GlobalLinkLoader />
            </Suspense>
            {children}
            <SpeedInsights />
            </ConfirmProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
