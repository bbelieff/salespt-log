import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  // 동적 클래스 safelist (계약수납 v9 — 슬롯 색상 + 카드 좌측 보더)
  // SLOT_STYLES 상수와 1:1 매칭. 코드에서 문자열 조합으로 만들어지므로 명시 필요.
  safelist: [
    // 수납 1 = teal / 수납 2 = cyan / 수납 3 = fuchsia
    "bg-teal-100", "bg-teal-300", "bg-teal-500", "bg-teal-600", "bg-teal-700",
    "text-teal-700",
    "bg-cyan-100", "bg-cyan-300", "bg-cyan-500", "bg-cyan-600", "bg-cyan-700",
    "text-cyan-700",
    "bg-fuchsia-100", "bg-fuchsia-300", "bg-fuchsia-500", "bg-fuchsia-600", "bg-fuchsia-700",
    "text-fuchsia-700",
    // 카드 좌측 보더 (활성 슬롯 색)
    "border-l-4",
    "border-l-teal-500", "border-l-cyan-500", "border-l-fuchsia-500", "border-l-green-500",
  ],
  theme: {
    // 글자 크기 = 기본 크기 × --font-scale(글자 크기 단계 버튼, 2026-09-29). 줄 높이도 함께 키워 겹치지 않게.
    // 여백·너비(spacing)는 rem 그대로 — 글자만 커지고 배치는 유지된다.
    fontSize: Object.fromEntries(
      (
        [
          ["xs", 0.75, 1], ["sm", 0.875, 1.25], ["base", 1, 1.5], ["lg", 1.125, 1.75], ["xl", 1.25, 1.75],
          ["2xl", 1.5, 2], ["3xl", 1.875, 2.25], ["4xl", 2.25, 2.5], ["5xl", 3, 0], ["6xl", 3.75, 0],
          ["7xl", 4.5, 0], ["8xl", 6, 0], ["9xl", 8, 0],
        ] as const
      ).map(([k, size, lh]) => [
        k,
        [`calc(${size}rem * var(--font-scale, 1))`, { lineHeight: lh ? `calc(${lh}rem * var(--font-scale, 1))` : "1" }],
      ]).concat(
        // 고정 픽셀 글자(예전 text-[11px] 임의값 → 토큰 text-px-11, 2026-09-29) — 같은 배율을 곱한다.
        // --app-px: 평소 1px, 360px 미만 화면에서만 비례 축소(globals.css 좁은 화면 비례 축소).
        // 글자는 12px 아래로 내려가지 않는다(3STEP 개편 목업 #26) — px-9·10·11 도 12px 로 그린다.
        [9, 10, 11, 12, 13, 14, 15, 22].map((px) => [`px-${px}`, `calc(${Math.max(px, 12)} * var(--app-px, 1px) * var(--font-scale, 1))`]),
      ),
    ),
    // 모바일 우선 브레이크포인트 — display-reference-v2.html 매핑
    // (수강생 기기: iPhone 12~17 / Galaxy S21~S26 = 360~480px)
    screens: {
      xs: "360px", // Galaxy S22~S26 기본 (최소 폭)
      sm: "390px", // iPhone 12~16, 16e, 17e
      md: "402px", // iPhone 17 / 17 Pro / 16 Pro
      lg: "430px", // iPhone Pro Max / Plus
      xl: "480px", // Galaxy S25/S26 Ultra (QHD+)
      "2xl": "768px", // 태블릿 진입
      // ── 데스크탑 (2026-06-02 반응형 개선) ──
      // 모바일 우선 스케일(xs~2xl)은 폰/태블릿. pc·wide 로 데스크탑 가독성 제어.
      pc: "1024px", // 데스크탑 진입 (노트북)
      wide: "1280px", // 와이드 데스크탑
    },
    extend: {
      // Responsive header height from globals.css + 3rem banner, shared by all sticky consumers.
      spacing: {
        "app-header": "var(--app-header-height)",
        "app-content": "calc(var(--app-header-height) + 3rem)",
        "app-calendar-panel": "11.25rem",
      },
      // 하단 네비게이션 4+1 최대폭 캡 (bottom-nav-4plus1 / ADR-0019) — arbitrary 대신 토큰.
      maxWidth: {
        "bottom-nav": "480px",
      },
      fontFamily: {
        // 전체 앱 기본 폰트: Noto Sans KR (한국어 가독성 + 전체 일관성)
        // next/font/google이 CSS 변수 --font-noto-sans-kr로 노출.
        // Pretendard, system-ui는 fallback (네트워크 실패 대비).
        sans: [
          "var(--font-noto-sans-kr)",
          "Pretendard",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        // 명시적 alias — 코드에서 font-noto로 호출 가능 (의도 명확).
        noto: ["var(--font-noto-sans-kr)", "ui-sans-serif", "sans-serif"],
      },
      colors: {
        brand: {
          // 기존 brand 50/500/600/700 (이전 SSOT 잔존, 사용처 미확인 — 정리 검토 필요)
          50: "#f5f7ff",
          500: "#5b6cff",
          600: "#4a59e6",
          700: "#3644b8",
          // ⭐ 세일즈PT 브랜드 레드 (Q2 A 결정 2026-05-08, 코드 정합 완료)
          //   사용: bg-brand-red / text-brand-red / border-brand-red
          //   사용처: 로고($ 심볼), D-DAY 강조, 대시보드 버튼 글자/테두리
          //   arbitrary [#d71617] 사용 금지 (CLAUDE.md 정책 일치)
          red: "#d71617",
        },
        // 연결된 AI 앱 타일(mcp-connector) — 그 회사의 브랜드 색. 앱을 가리키는 데만 쓴다.
        partner: {
          claude: "#d97757", // Claude (Simple Icons 기준)
          openai: "#000000", // ChatGPT/OpenAI
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
