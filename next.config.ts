import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    root: path.join(__dirname),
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
