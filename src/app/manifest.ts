import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OpenWebFTMS · Open Smart Trainer Cockpit",
    short_name: "OpenWebFTMS",
    description:
      "Local-First, Open-Source FTMS Progressive Web App for smart indoor bike trainers.",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f2f3",
    theme_color: "#f26419",
    orientation: "any",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
