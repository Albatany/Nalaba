import type { MetadataRoute } from "next";
import { DESKRIPSI } from "@/lib/situs";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nalaba",
    short_name: "Nalaba",
    description: DESKRIPSI,
    lang: "id",
    start_url: "/app",
    display: "standalone",
    background_color: "#FBF7EE",
    theme_color: "#FBF7EE",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
