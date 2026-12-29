const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["172.16.100.64"],
  experimental: {
    serverActions: {
      bodySizeLimit: "22mb",
    },
  },
  async headers() {
  return [
    {
      source: "/(.*)",
      headers: securityHeaders,
    },
  ];
},
};

export default nextConfig;
