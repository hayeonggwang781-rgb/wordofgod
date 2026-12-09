import type { NextConfig } from "next";

// 모든 화면이 로그인/개인 데이터를 다루므로 캐시 컴포넌트는 쓰지 않는다(요청마다 동적 렌더링).
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        // 검색 엔진 노출 금지 + 기본 보안 헤더
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // 녹음은 우리 사이트에서만, 카메라는 설정이 켜졌을 때만 사이트 스스로 요청
          { key: "Permissions-Policy", value: "microphone=(self), camera=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
