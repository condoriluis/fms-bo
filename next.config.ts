import type { NextConfig } from "next";

// En modo informe: el navegador avisa en consola pero no bloquea nada
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' blob: data: https:",
  "media-src 'self' blob: https:",
  "frame-src 'self' blob: https:",
  "connect-src 'self' https://*.amazonaws.com https://api.cloudinary.com https://*.vimeo.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const isProduction = process.env.NODE_ENV === "production";

const config: NextConfig = {
  poweredByHeader: false,
  images: {
    localPatterns: [
      {
        pathname: "/assets/images/**",
        search: "",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(isProduction
            ? [
                { key: "Strict-Transport-Security", value: "max-age=31536000" },
                { key: "Content-Security-Policy-Report-Only", value: csp },
              ]
            : []),
        ],
      },
    ];
  },
};

export default config;
