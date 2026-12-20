import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Cache Components blocks prerendering for pages that read cookies/params;
  // a real-time authenticated app needs those reads at request time.
  cacheComponents: false,
  // Allow loading dev resources from the LAN URL printed by next dev.
  allowedDevOrigins: ["192.168.0.5"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
