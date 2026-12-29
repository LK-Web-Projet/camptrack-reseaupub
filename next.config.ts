import path from "path";
import type { NextConfig } from "next";
import packageJson from "./package.json";

const nextConfig: NextConfig = {
  output: "standalone",

  turbopack: {
    // Épingle la racine du projet : un package-lock.json résiduel dans le dossier
    // parent (C:\Users\HP\Desktop\Dev) fait sinon croire à Next.js que le workspace
    // racine est ce dossier parent, ce qui corrompt le cache de tâches de Turbopack.
    root: path.join(__dirname),
  },

  env: {
    // Expose la version du package.json côté client (ex: affichage dans la sidebar).
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  serverExternalPackages: ["mammoth"],

  // Ne pas annoncer la stack (X-Powered-By: Next.js).
  poweredByHeader: false,

  // En-têtes de sécurité sur toutes les réponses. Pas de Permissions-Policy : la caméra sert aux
  // photos terrain et une politique trop stricte la bloquerait. CSP en observation seulement (voir
  // plus bas, Content-Security-Policy-Report-Only).
  async headers() {
    const securite = [
      // Anti-clickjacking : seule l'app elle-même peut s'afficher dans une iframe.
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ];
    if (process.env.NODE_ENV === "production") {
      // Ignoré par les navigateurs tant que le site n'est pas servi en HTTPS.
      securite.push({ key: "Strict-Transport-Security", value: "max-age=31536000" });
    }

    // CSP en mode OBSERVATION (Report-Only) : rien n'est bloqué, le navigateur signale seulement dans
    // sa console (« [Report Only] Refused to… ») ce qu'une vraie CSP bloquerait. Après quelques jours
    // sans signalement en usage réel, renommer l'en-tête en Content-Security-Policy pour l'appliquer.
    // Liste établie le 2026-12-28 d'après le code : images Cloudinary / Vercel Blob, vidéos envoyées et
    // lues directement sur Cloudflare R2 (URL présignées), PDF Cloudinary dans une iframe
    // (documentation), aperçus et téléchargements en blob:, Swagger UI (unpkg) pour /api/docs/ui.
    // L'en-tête est fixé au build : pas d'hôte lu dans une variable d'environnement d'exécution.
    // 'unsafe-inline' : scripts de démarrage de Next.js (passer à des nonces pour s'en passer).
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' https://unpkg.com${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline' https://unpkg.com",
      "img-src 'self' data: blob: https://res.cloudinary.com https://*.public.blob.vercel-storage.com",
      "font-src 'self' data:",
      "connect-src 'self' https://*.r2.cloudflarestorage.com https://res.cloudinary.com",
      "media-src 'self' blob: https://*.r2.cloudflarestorage.com https://res.cloudinary.com",
      "frame-src 'self' blob: https://res.cloudinary.com",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
    ].join("; ");
    securite.push({ key: "Content-Security-Policy-Report-Only", value: csp });
    return [{ source: "/:path*", headers: securite }];
  },
  images: {
    remotePatterns: [
      {
        // Vercel Blob — conservé pour les anciennes photos déjà en base
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
        port: "",
        pathname: "/**",
      },
      {
        // Cloudinary — pour toutes les nouvelles photos
        protocol: "https",
        hostname: "res.cloudinary.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
