
if (typeof globalThis !== 'undefined' && globalThis.localStorage && typeof (globalThis.localStorage as any).getItem !== 'function') {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; }
  };
}

// Polyfill SlowBuffer for legacy packages (jwa/buffer-equal-constant-time) in modern Node.js
try {
  const bufferMod = require('node:buffer');
  if (bufferMod && !bufferMod.SlowBuffer) {
    bufferMod.SlowBuffer = bufferMod.Buffer;
  }
} catch {
  // Ignore in non-node environments
}

import type {NextConfig} from 'next';
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  // fallbacks for offline
  fallbacks: {
    //image: "/static/images/fallback.png",
    //font: "/static/font/fallback.woff2",
  },
  cacheOnFrontEndNav: true,
  reloadOnOnline: true,
  register: true,
  skipWaiting: true,
});

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@google/genai", "firebase-admin"],
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'i.im.ge',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'raw.githubusercontent.com',
        port: '',
        pathname: '/**',
      }
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'bluetooth=*',
          },
        ],
      },
    ];
  },
};

export default withPWA(nextConfig);
