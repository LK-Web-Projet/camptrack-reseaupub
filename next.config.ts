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
  // photos terrain et une politique trop stricte la bloquerait. CSP à ajouter d'abord en
  // Content-Security-Policy-Report-Only pour repérer ce qu'elle casserait.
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
