// layout principale de mon app
import "./globals.css";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthProvider } from "./context/AuthContext";
import ToastProvider from "@/components/providers/ToastProvider";
import ServiceWorker from "@/components/providers/ServiceWorker";
import { ConfirmProvider } from "@/components/providers/ConfirmProvider";
import { GlobalLinkLoader } from "@/components/ui/GlobalLinkLoader";
import type { Metadata, Viewport } from "next";

// Application installable sur iPhone : titre sous l'icône, barre d'état claire, icône sans transparence.
// (Le manifeste pour Android/Chrome est dans app/manifest.ts.)
export const metadata: Metadata = {
  applicationName: "CampTrack",
  appleWebApp: { capable: true, title: "CampTrack", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

// Affichage mobile : largeur de l'écran, barre du navigateur aux couleurs de CampTrack.
// viewportFit "cover" : la page occupe tout l'écran, encoche comprise ; les marges safe-area
// sont dans app/(dashboard)/layout.tsx. Le zoom manuel reste autorisé (accessibilité).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Android : le clavier réduit la page (dvh) au lieu de la recouvrir, le pied des modales reste visible.
  // iOS l'ignore.
  interactiveWidget: "resizes-content",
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
            <ServiceWorker />
            <Suspense fallback={null}>
              <GlobalLinkLoader />
            </Suspense>
            {children}
            {/* Plus de SpeedInsights (Vercel) : l'app tourne sur le VPS, son script n'y existe pas (404). */}
            </ConfirmProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
