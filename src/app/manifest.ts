import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Game Universe",
    short_name: "Game Universe",
    description:
      "A holographic 3D portal to independent browser games — spin the sphere, discover worlds, and play instantly.",
    start_url: "/",
    display: "standalone",
    background_color: "#04060f",
    theme_color: "#04060f",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
