import type { MetadataRoute } from "next";

// Manifeste de l'application installable (servi par Next.js sur /manifest.webmanifest).
// Icônes générées à partir du mégaphone de app/favicon.ico (fond rose, mégaphone blanc).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CampTrack",
    short_name: "CampTrack",
    description: "Suivi des campagnes publicitaires",
    lang: "fr",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#f9fafb",
    theme_color: "#d61353",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
