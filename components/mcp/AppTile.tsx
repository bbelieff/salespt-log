/**
 * 연결 화면의 앱 타일(mcp-connector). 경영일지 = 앱 아이콘(app/icon.svg) 그대로,
 * Claude·ChatGPT = 실제 로고(public/brands/, belie 2026-12-13), 그 밖의 앱 = 이름 첫 글자 타일.
 * 클라이언트가 보낸 원격 logo_uri 는 불러오지 않는다(추적·위조 방지).
 */
/** 실제 로고가 있는 앱 — 파일은 public/brands/(Simple Icons). 회사 색 바탕에 흰 로고. */
const LOGO: Record<string, { src: string; bg: string }> = {
  "claude.ai": { src: "/brands/claude.svg", bg: "bg-partner-claude" },
  "chatgpt.com": { src: "/brands/openai.svg", bg: "bg-partner-openai" },
};

export function AppTile({ host, name, size = "lg" }: { host: string | "self"; name: string; size?: "lg" | "md" | "sm" }) {
  const box = size === "lg" ? "h-16 w-16 rounded-2xl text-2xl" : size === "md" ? "h-11 w-11 rounded-xl text-lg" : "h-5 w-5 rounded-md text-xs";
  const mark = size === "lg" ? "h-9 w-9" : size === "md" ? "h-6 w-6" : "h-3 w-3";
  if (host === "self") {
    // eslint-disable-next-line @next/next/no-img-element -- 정적 앱 아이콘 하나, 최적화 불필요
    return <img src="/icon.svg" alt={name} className={`${box} shrink-0 shadow-md shadow-slate-900/10`} />;
  }
  const logo = LOGO[host];
  if (logo) {
    return (
      <span role="img" aria-label={name} className={`${box} ${logo.bg} inline-flex shrink-0 items-center justify-center shadow-md shadow-slate-900/10`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- 정적 SVG 로고 */}
        <img src={logo.src} alt="" className={`${mark} brightness-0 invert`} />
      </span>
    );
  }
  return (
    <span aria-label={name} role="img"
      className={`${box} inline-flex shrink-0 items-center justify-center bg-blue-50 font-bold text-blue-700 shadow-md shadow-slate-900/10 ring-1 ring-blue-200`}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** 단계 배지 — 메뉴(TabBar NAV_STEPS)와 같은 색: STEP 1 초록 · 2 보라 · 3 장미. */
export const STEP_TONE = {
  1: "bg-emerald-100 text-emerald-800",
  2: "bg-violet-100 text-violet-800",
  3: "bg-rose-100 text-rose-800",
} as const;

export function StepBadge({ step }: { step: 1 | 2 | 3 }) {
  return <span className={`inline-flex h-6 w-16 shrink-0 items-center justify-center rounded-md text-xs font-bold tabular-nums ${STEP_TONE[step]}`}>STEP {step}</span>;
}
