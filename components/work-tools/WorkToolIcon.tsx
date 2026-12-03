/**
 * 업무도구 입체 아이콘(belie 2026-12-03 「3d는 기본을 토대로 좀 더 디테일하게 컬러링」).
 * 기본 = 묶음 색 블록(윗면 빛·두께·바닥 그림자). 묶음 색 = 쓰는 영업 단계 색(belie 2026-12-04): 미팅 전 준비 보라(STEP 3) · 계약 후 실무 빨강(STEP 4) · 배우고 묻기 주황. 그 위에 도구마다 색칠한 물건 하나(종이·돋보기·방패…)를 같은 빛 방향(왼쪽 위)으로 그린다.
 * 그림은 코드(SVG)라 파일·네트워크가 없고 어떤 크기에서도 선명하다. 이름은 옆 글자가 말하므로 아이콘은 aria-hidden.
 */
import { useId, type ReactNode } from "react";
import type { WorkToolGroupId, WorkToolId } from "@/config/work-tools";

/** 블록 색 — 윗면 밝은 색 · 가운데 · 두께(아랫변). */
const TILE: Record<WorkToolGroupId, [string, string, string]> = {
  prepare: ["#ddd6fe", "#8b5cf6", "#5b21b6"],
  practice: ["#fecdd3", "#f43f5e", "#9f1239"],
  learn: ["#fde58f", "#f59e0b", "#a64b07"],
};

type Paint = (g: (name: string) => string) => ReactNode;

/** 공통 물감 — 종이(흰색→연회색), 금속 테(밝음→어두움). */
const SHARED: Paint = g => <>
  <linearGradient id={g("paper")} x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#dfe6ef" /></linearGradient>
  <linearGradient id={g("metal")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="0.55" stopColor="#cbd5e1" /><stop offset="1" stopColor="#64748b" /></linearGradient>
</>;

const ART: Record<WorkToolId, { defs?: Paint; draw: Paint }> = {
  research: {
    defs: g => <radialGradient id={g("lens")} cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor="#ffffff" stopOpacity="0.95" /><stop offset="0.45" stopColor="#ede9fe" stopOpacity="0.85" /><stop offset="1" stopColor="#c4b5fd" stopOpacity="0.9" /></radialGradient>,
    draw: g => <>
      <rect x="15" y="14" width="26" height="33" rx="3.5" fill="#2e1065" opacity="0.25" transform="translate(1.5 2)" />
      <rect x="15" y="14" width="26" height="33" rx="3.5" fill={`url(#${g("paper")})`} />
      <rect x="19" y="19" width="12" height="3" rx="1.5" fill="#7c3aed" />
      <rect x="19" y="25" width="17" height="2.4" rx="1.2" fill="#cbd5e1" />
      <rect x="19" y="30" width="14" height="2.4" rx="1.2" fill="#cbd5e1" />
      <rect x="19" y="35" width="9" height="2.4" rx="1.2" fill="#cbd5e1" />
      <path d="M45.5 44.5 52 51" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
      <path d="M45.5 44.5 51.5 50.5" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
      <circle cx="39" cy="38" r="10.5" fill="#2e1065" opacity="0.2" transform="translate(1 1.5)" />
      <circle cx="39" cy="38" r="9" fill={`url(#${g("lens")})`} />
      <circle cx="39" cy="38" r="9" fill="none" stroke={`url(#${g("metal")})`} strokeWidth="3.4" />
      <path d="M34.5 34.5a6 6 0 0 1 5-3" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" fill="none" />
    </>,
  },
  news: {
    draw: g => <>
      <rect x="18" y="12" width="30" height="35" rx="3" fill="#ddd6fe" />
      <rect x="12" y="17" width="32" height="34" rx="3" fill="#2e1065" opacity="0.25" transform="translate(1.5 2)" />
      <rect x="12" y="17" width="32" height="34" rx="3" fill={`url(#${g("paper")})`} />
      <rect x="16" y="21" width="24" height="4.5" rx="1.5" fill="#ef4444" />
      <rect x="16" y="29.5" width="11" height="9.5" rx="1.6" fill="#a78bfa" />
      <circle cx="24" cy="32.5" r="1.6" fill="#fde047" />
      <path d="M16 39 21 34.5 27 39Z" fill="#7c3aed" />
      <rect x="29.5" y="30" width="10.5" height="2.2" rx="1.1" fill="#94a3b8" />
      <rect x="29.5" y="34" width="10.5" height="2.2" rx="1.1" fill="#cbd5e1" />
      <rect x="29.5" y="38" width="7" height="2.2" rx="1.1" fill="#cbd5e1" />
      <rect x="16" y="42.5" width="24" height="2.2" rx="1.1" fill="#cbd5e1" />
      <rect x="16" y="46.5" width="16" height="2.2" rx="1.1" fill="#cbd5e1" />
    </>,
  },
  "simple-auth": {
    defs: g => <>
      <linearGradient id={g("shield")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c4b5fd" /><stop offset="0.5" stopColor="#8b5cf6" /><stop offset="1" stopColor="#6d28d9" /></linearGradient>
    </>,
    draw: g => <>
      <path d="M32 11 49 17v13c0 12-8 19-17 23-9-4-17-11-17-23V17Z" fill="#2e1065" opacity="0.3" transform="translate(1.5 2)" />
      <path d="M32 11 49 17v13c0 12-8 19-17 23-9-4-17-11-17-23V17Z" fill={`url(#${g("paper")})`} />
      <path d="M32 15.5 45 20v10c0 9.5-6 15-13 18.5-7-3.5-13-9-13-18.5V20Z" fill={`url(#${g("shield")})`} />
      <path d="M32 15.5 19 20v10c0 3 .6 5.6 1.7 7.8L32 15.5Z" fill="#ffffff" opacity="0.28" />
      <path d="m24.5 32.5 5.5 5.5 10-11" stroke="#5b21b6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" transform="translate(0 1.4)" opacity="0.55" />
      <path d="m24.5 32.5 5.5 5.5 10-11" stroke="#ffffff" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>,
  },
  "cert-docs": {
    defs: g => <>
      <radialGradient id={g("seal")} cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor="#fef3c7" /><stop offset="0.5" stopColor="#fbbf24" /><stop offset="1" stopColor="#b45309" /></radialGradient>
    </>,
    draw: g => <>
      <rect x="10" y="14" width="40" height="30" rx="3.5" fill="#4c0519" opacity="0.25" transform="translate(1.5 2)" />
      <rect x="10" y="14" width="40" height="30" rx="3.5" fill={`url(#${g("paper")})`} />
      <rect x="10" y="14" width="40" height="6" rx="3" fill="#f43f5e" />
      <rect x="10" y="17" width="40" height="3" fill="#f43f5e" />
      <rect x="15" y="25" width="16" height="2.6" rx="1.3" fill="#334155" />
      <rect x="15" y="30.5" width="20" height="2.2" rx="1.1" fill="#cbd5e1" />
      <rect x="15" y="35" width="13" height="2.2" rx="1.1" fill="#cbd5e1" />
      <path d="M38 41v12l3.5-2.6L45 53V41Z" fill="#ef4444" />
      <path d="M45 41v12l3.5-2.6L52 53V41Z" fill="#b91c1c" />
      <circle cx="45" cy="38" r="8.5" fill="#78350f" opacity="0.3" transform="translate(1 1.5)" />
      <circle cx="45" cy="38" r="8.5" fill={`url(#${g("seal")})`} />
      <circle cx="45" cy="38" r="5.6" fill="none" stroke="#fffbeb" strokeWidth="1.4" opacity="0.85" />
      <path d="m42.2 38 2 2 3.8-4.2" stroke="#92400e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>,
  },
  "business-plan": {
    draw: g => <>
      <rect x="21" y="10" width="26" height="32" rx="3" fill="#fecdd3" />
      <rect x="16.5" y="14" width="27" height="33" rx="3" fill="#fff1f2" />
      <rect x="12" y="18" width="28" height="34" rx="3" fill="#4c0519" opacity="0.25" transform="translate(1.5 2)" />
      <rect x="12" y="18" width="28" height="34" rx="3" fill={`url(#${g("paper")})`} />
      <rect x="16" y="22.5" width="15" height="3" rx="1.5" fill="#334155" />
      <rect x="16" y="28" width="10" height="2.2" rx="1.1" fill="#cbd5e1" />
      <rect x="17" y="40" width="4.4" height="8" rx="1.2" fill="#fda4af" />
      <rect x="23.6" y="35.5" width="4.4" height="12.5" rx="1.2" fill="#f43f5e" />
      <rect x="30.2" y="31.5" width="4.4" height="16.5" rx="1.2" fill="#be123c" />
      <path d="m17 37 7-5 6 2 6-6" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>,
  },
  drive: {
    defs: g => <>
      <linearGradient id={g("flap")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
    </>,
    draw: g => <>
      <path d="M13 15h11l4 4.5h22a3 3 0 0 1 3 3V47a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3Z" fill="#b45309" />
      <rect x="15" y="21" width="30" height="20" rx="2" fill="#ffffff" transform="rotate(-6 30 31)" />
      <rect x="18" y="23" width="28" height="18" rx="2" fill={`url(#${g("paper")})`} transform="rotate(4 32 32)" />
      <path d="M11 29.5h43.2a2.2 2.2 0 0 1 2.1 2.8l-4.2 15.5A3 3 0 0 1 49.2 50H13a3 3 0 0 1-3-3V31.5a2 2 0 0 1 1-2Z" fill="#4c0519" opacity="0.25" transform="translate(1 1.5)" />
      <path d="M11 29.5h43.2a2.2 2.2 0 0 1 2.1 2.8l-4.2 15.5A3 3 0 0 1 49.2 50H13a3 3 0 0 1-3-3V31.5a2 2 0 0 1 1-2Z" fill={`url(#${g("flap")})`} />
      <path d="M12 31.5h41.5" stroke="#fffbeb" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
    </>,
  },
  "training-log": {
    defs: g => <>
      <linearGradient id={g("cover")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fb923c" /><stop offset="1" stopColor="#c2410c" /></linearGradient>
      <linearGradient id={g("pencil")} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fef08a" /><stop offset="0.5" stopColor="#facc15" /><stop offset="1" stopColor="#ca8a04" /></linearGradient>
    </>,
    draw: g => <>
      <rect x="14" y="11" width="30" height="40" rx="4" fill="#7c2d12" opacity="0.3" transform="translate(1.5 2)" />
      <rect x="40" y="13" width="5" height="36" rx="2" fill="#fff7ed" />
      <rect x="14" y="11" width="30" height="40" rx="4" fill={`url(#${g("cover")})`} />
      <rect x="14" y="11" width="6" height="40" rx="3" fill="#9a3412" opacity="0.45" />
      <rect x="24" y="18" width="15" height="8" rx="2" fill="#fff7ed" />
      <rect x="26.5" y="20.6" width="10" height="1.6" rx="0.8" fill="#fdba74" />
      <rect x="26.5" y="23" width="6" height="1.4" rx="0.7" fill="#fed7aa" />
      {[17, 25, 33, 41].map(y => <circle key={y} cx="14" cy={y} r="2.2" fill={`url(#${g("metal")})`} />)}
      <g transform="rotate(40 44 38)">
        <rect x="41" y="22" width="6.5" height="21" fill={`url(#${g("pencil")})`} />
        <rect x="41" y="18.5" width="6.5" height="4" rx="1.6" fill="#f9a8d4" />
        <rect x="41" y="21.5" width="6.5" height="2" fill="#cbd5e1" />
        <path d="M41 43h6.5l-3.25 6.5Z" fill="#fde7c4" />
        <path d="M43.1 47.3h2.3l-1.15 2.2Z" fill="#334155" />
      </g>
    </>,
  },
  manual: {
    defs: g => <>
      <linearGradient id={g("left")} x1="1" y1="0" x2="0" y2="0"><stop offset="0" stopColor="#cbd5e1" /><stop offset="0.25" stopColor="#ffffff" /><stop offset="1" stopColor="#f1f5f9" /></linearGradient>
      <linearGradient id={g("right")} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#cbd5e1" /><stop offset="0.25" stopColor="#ffffff" /><stop offset="1" stopColor="#e2e8f0" /></linearGradient>
    </>,
    draw: g => <>
      <path d="M9 19c8-2 16-1.5 23 2.5 7-4 15-4.5 23-2.5v30c-8-2-16-1.5-23 2.5-7-4-15-4.5-23-2.5Z" fill="#78350f" opacity="0.3" transform="translate(1 2)" />
      <path d="M9 19c8-2 16-1.5 23 2.5 7-4 15-4.5 23-2.5v30c-8-2-16-1.5-23 2.5-7-4-15-4.5-23-2.5Z" fill="#1d4ed8" />
      <path d="M11.5 17c7.5-1.5 14.5-1 20.5 3v28c-6-4-13-4.5-20.5-3Z" fill={`url(#${g("left")})`} />
      <path d="M52.5 17c-7.5-1.5-14.5-1-20.5 3v28c6-4 13-4.5 20.5-3Z" fill={`url(#${g("right")})`} />
      {[23, 28, 33, 38].map(y => <path key={y} d={`M15.5 ${y}c4-.6 8-.4 12 1`} stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" fill="none" />)}
      {[28, 33, 38].map(y => <path key={y} d={`M36.5 ${y + 1}c4-1.4 8-1.6 12-1`} stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" fill="none" />)}
      <path d="M42 16.3V29l2.6-2.2 2.6 2.2V16.6c-1.7-.3-3.5-.4-5.2-.3Z" fill="#ef4444" />
    </>,
  },
  cafe: {
    defs: g => <>
      <linearGradient id={g("bubble")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4ade80" /><stop offset="1" stopColor="#15803d" /></linearGradient>
    </>,
    draw: g => <>
      <path d="M31 13h15a7 7 0 0 1 7 7v7a7 7 0 0 1-7 7h-.5l.5 6-6.5-6H31a7 7 0 0 1-7-7v-7a7 7 0 0 1 7-7Z" fill={`url(#${g("bubble")})`} />
      <path d="M30 15.5h14" stroke="#bbf7d0" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
      <path d="M18 24h17a7 7 0 0 1 7 7v7a7 7 0 0 1-7 7H23l-7 6 .5-6.2A7 7 0 0 1 11 38v-7a7 7 0 0 1 7-7Z" fill="#78350f" opacity="0.3" transform="translate(1.2 1.8)" />
      <path d="M18 24h17a7 7 0 0 1 7 7v7a7 7 0 0 1-7 7H23l-7 6 .5-6.2A7 7 0 0 1 11 38v-7a7 7 0 0 1 7-7Z" fill={`url(#${g("paper")})`} />
      {[19.5, 26.5, 33.5].map(x => <circle key={x} cx={x} cy="34.5" r="2.5" fill={x === 33.5 ? "#f59e0b" : "#475569"} />)}
    </>,
  },
};

export default function WorkToolIcon({ id, group, size = 48 }: { id: WorkToolId; group: WorkToolGroupId; size?: number }) {
  const uid = useId().replace(/:/g, "");
  const g = (name: string) => `wt-${uid}-${name}`;
  const [top, mid, edge] = TILE[group];
  const art = ART[id];
  return <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false" data-tool-icon={id}>
    <defs>
      <linearGradient id={g("tile")} x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stopColor={top} /><stop offset="0.55" stopColor={mid} /><stop offset="1" stopColor={edge} /></linearGradient>
      <linearGradient id={g("gloss")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" stopOpacity="0.55" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></linearGradient>
      {SHARED(g)}
      {art.defs?.(g)}
    </defs>
    {/* 바닥 그림자 · 두께 · 윗면 · 윗면 빛 · 가장자리 빛 */}
    <ellipse cx="32" cy="60.5" rx="24" ry="2.6" fill="#0f172a" opacity="0.16" />
    <rect x="3" y="6.5" width="58" height="52" rx="15" fill={edge} />
    <rect x="3" y="3" width="58" height="52" rx="15" fill={`url(#${g("tile")})`} />
    <path d="M18 5.5h28a12.5 12.5 0 0 1 12.5 12.5v4c-8-5-18-7-26.5-7S13.5 17 5.5 22v-4A12.5 12.5 0 0 1 18 5.5Z" fill={`url(#${g("gloss")})`} />
    <rect x="3.6" y="3.6" width="56.8" height="50.8" rx="14.4" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1.2" />
    {art.draw(g)}
  </svg>;
}
