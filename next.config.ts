import path from "path";
import type { NextConfig } from "next";
import packageJson from "./package.json";

const nextConfig: NextConfig = {
  output: "standalone",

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
