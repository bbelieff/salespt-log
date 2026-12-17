/**
 * 업무도구 안내(/work-tools, belie 2026-12-03) — 도구 9개의 이름·한 줄 설명·묶음·가는 곳.
 * 사이드바(DesktopNav WorkTools)도 이 목록·순서·묶음으로 그린다(2026-12-03) — 한 곳만 고치면 둘 다 바뀐다.
 * 구글드라이브는 사람마다 주소가 달라(피드백 폴더) 화면이 정한다. 묶음 순서 = 영업 흐름(준비 → 실무 → 배우기).
 */
import { SALESPT_CAFE_URL, WORK_MANUAL_URL } from "./links";

export type WorkToolId = "research" | "news" | "simple-auth" | "cert-docs" | "business-plan" | "drive" | "training-log" | "manual" | "cafe";
export type WorkToolGroupId = "prepare" | "practice" | "learn";

export type WorkTool = {
  id: WorkToolId;
  label: string;
  description: string;
} & ({ kind: "internal"; href: string } | { kind: "external"; href: string } | { kind: "drive" });

export const WORK_TOOL_GROUPS: ReadonlyArray<{ id: WorkToolGroupId; label: string; tools: readonly WorkTool[] }> = [
  { id: "prepare", label: "미팅 전 준비", tools: [
    { id: "research", label: "맞춤검색엔진", description: "사업자번호 하나로 업종·지역·업계 소식을 미리 조사해요", kind: "internal", href: "/work-tools/research" },
    { id: "news", label: "정책자금뉴스", description: "새로 나온 정책자금 공고와 소식을 날짜별로 모아 봐요", kind: "internal", href: "/payment/news" },
    // 간편인증·공동인증은 한 화면(탭 2개)이지만 쓰는 때가 달라 사이드바에서는 따로 들어간다(belie 2026-12-04).
    { id: "simple-auth", label: "간편인증 서류 조회", description: "대표 휴대폰 승인 한 번으로 홈택스·정부24 서류를 받아요", kind: "internal", href: "/work-tools/simple-auth" },
  ] },
  { id: "practice", label: "계약 후 실무", tools: [
    { id: "cert-docs", label: "공동인증 서류 조회", description: "고객 공동인증서로 승인 없이 서류를 한 번에 가져와요", kind: "internal", href: "/work-tools/cert-docs" },
    { id: "business-plan", label: "사업계획서 작성도구", description: "고객사 자료로 사업계획서 꾸러미를 만들어요", kind: "internal", href: "/work-tools/business-plan" },
    { id: "drive", label: "구글드라이브", description: "내 피드백 폴더를 열어요", kind: "drive" },
  ] },
  { id: "learn", label: "배우고 묻기", tools: [
    { id: "training-log", label: "트레이닝일지", description: "트레이닝 때 받은 피드백과 내 일지를 봐요", kind: "internal", href: "/training-log" },
    { id: "manual", label: "업무매뉴얼", description: "업무 절차와 서식을 정리한 매뉴얼이에요", kind: "external", href: WORK_MANUAL_URL },
    { id: "cafe", label: "세일즈PT 카페", description: "공지·질문·자료가 올라오는 네이버 카페예요", kind: "external", href: SALESPT_CAFE_URL },
  ] },
];

export const WORK_TOOLS: readonly WorkTool[] = WORK_TOOL_GROUPS.flatMap(g => g.tools);

/** 세일즈PT 수강생만 쓰는 도구 — 상시형 조직(ADR-0044)에는 보이지 않는다(ADR-0045). */
const SALESPT_ONLY_TOOLS: readonly WorkToolId[] = ["training-log", "cafe"];

/** 화면에 그릴 묶음 — 조직이면 세일즈PT 전용 도구를 뺀다. 사이드바와 업무도구 안내가 같이 쓴다. */
export function workToolGroupsFor(standing: boolean): typeof WORK_TOOL_GROUPS {
  return standing
    ? WORK_TOOL_GROUPS.map(g => ({ ...g, tools: g.tools.filter(t => !SALESPT_ONLY_TOOLS.includes(t.id)) }))
    : WORK_TOOL_GROUPS;
}

/** 피드백 폴더 주소 — 폴더가 없거나 연결 오류면 "" (그때는 /payment#drive-link 로 보내 연결하게 한다). 사이드바와 같은 규칙. */
export function feedbackDriveUrl(folderId: string | undefined, linkStatus: string | undefined): string {
  return folderId && linkStatus !== "error" ? `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}` : "";
}
export const DRIVE_CONNECT_HREF = "/payment#drive-link";
