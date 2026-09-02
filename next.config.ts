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
