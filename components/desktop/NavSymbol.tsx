import type { ReactNode } from "react";

// 승인된 왼쪽 메뉴 아이콘. 모바일과 미선택 메뉴는 기존 아이콘을 유지한다.
function artwork(page: string) {
  switch (page) {
    case "/db-sheet": return <><path className="hand" fill="white" stroke="none" d="M12.5 16Q12 14.6 13.5 13.8L17.5 12.5Q19 12 19.6 13.7L22 19Q22.6 20.4 21.4 21.2L19.3 23Q21.1 27.3 25.5 29L27.6 26.7Q28.4 25.7 29.9 26.4L35 28.7Q36.4 29.4 36 31L34.7 35Q34.2 36.4 32.5 36C22.2 35 13.4 26.8 12.5 16Z"/><g className="signal" strokeWidth="2.6"><path d="M25 18Q30 18 30 23"/><path d="M25 12Q36 12 36 23"/></g><g className="echo" stroke="var(--mark-ink)" strokeWidth="3.3"><path opacity="0" d="M28 4Q43 5 44 20"/><path opacity="0" d="M30 -2Q48 -1 50 17"/></g></>;
    case "/schedule": return <><g className="page" strokeWidth="2.5"><path d="M19 14H17Q14 14 14 17V33Q14 36 17 36H31Q34 36 34 33V17Q34 14 31 14H29"/><rect x="19" y="11" width="10" height="6" rx="2.5" fill="var(--mark-light)"/></g><path className="tick" pathLength="1" d="m19 26 3.7 4 7-8" strokeWidth="3.1"/><path className="pen" pathLength="1" d="m13 24 8 9Q31 17 44 9" stroke="white" strokeWidth="4.5" opacity="0"/></>;
    case "/payment": return <><g className="coin"><circle cx="24" cy="24" r="14" strokeWidth="2" stroke="#ffdece" fill="none"/><path d="M29 18H22Q18.6 18 18.6 21T22 24H26Q29.5 24 29.5 27T26 30H19M24 14.5V33.5" strokeWidth="2.7"/></g></>;
    case "/dashboard": return <><g className="tiles" fill="white" stroke="none"><rect x="12" y="12" width="10" height="13" rx="2.2"/><rect x="26" y="12" width="10" height="8" rx="2.2"/><rect x="26" y="23" width="10" height="13" rx="2.2"/><rect x="12" y="28" width="10" height="8" rx="2.2"/></g></>;
    case "/calendar": return <><g strokeWidth="2.6"><rect x="11.5" y="14" width="25" height="22" rx="3.5"/><path d="M18 11V17M30 11V17M12 21H36"/></g><g className="leaf" fill="white" stroke="none"><rect x="16" y="24" width="5" height="4" rx="1"/><rect x="23" y="24" width="9" height="4" rx="1"/><rect x="16" y="30" width="10" height="3" rx="1"/></g><rect className="flip" x="12" y="20" width="24" height="15" rx="1.8" opacity="0" fill="white" stroke="none"/></>;
    case "/weekly-goals": return <><g className="target" strokeWidth="2.6"><path d="M36 21A12.5 12.5 0 1 1 27 12"/><path d="M30 24A6 6 0 1 1 24 18"/></g><path className="arrow" d="M24 24 34 14M31 17V13L36 8V13H41L36 17Z" strokeWidth="2.5" fill="white"/></>;
    default: return null;
  }
}

export default function NavSymbol({ page, active, children }: { page: string; active: boolean; children: ReactNode }) {
  // 선택 여부와 관계없이 같은 폭의 자리(nav-slot) — 커진 선택 아이콘이 글자에 붙지 않고, 글자 위치도 안 바뀐다(2026-12-18 belie).
  if (!active) return <span className="nav-slot">{children}</span>;
  const round = page === "/payment" || page === "/weekly-goals";
  const id = "mark-" + page.slice(1);
  return (
    <span className="nav-symbol" data-page={page} aria-hidden>
      {children}
      <svg className="nav-action" viewBox="0 0 48 48" fill="none" stroke="white" strokeLinecap="round" strokeLinejoin="round">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2=".85" y2="1">
            <stop stopColor="var(--mark-light)" />
            <stop offset="1" stopColor="var(--mark-ink)" />
          </linearGradient>
        </defs>
        {page === "/payment" && <rect className="rim" x="21" y="4" width="6" height="40" rx="3" fill="var(--mark-ink)" stroke="none" opacity="0" />}
        <g className="badge">
          <rect x="6" y="6" width="36" height="36" rx={round ? 18 : 11} fill={`url(#${id})`} stroke="none"/>
          {artwork(page)}
        </g>
        {(page === "/payment" || page === "/schedule") &&
          <path className="spark" fill="white" stroke="var(--mark-light)" strokeWidth="1.6" opacity="0" d="M39 -4Q40 6 49 7Q40 8 39 18Q38 8 29 7Q38 6 39 -4Z"/>}
      </svg>
    </span>
  );
}
