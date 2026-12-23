import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            // connect-src 'self': 브라우저에서 얼굴 데이터가 외부로 나갈 길을 막고,
            // MediaPipe가 Google로 보내는 사용량 통계 전송도 차단한다.
            key: "Content-Security-Policy",
            value: "connect-src 'self' blob: data:; frame-src https://www.youtube-nocookie.com",
          },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
