/**
 * 조직 관리자 「기록 보기」(ADR-0046) — 보기 전용 표시 쿠키와 쓰기 차단 판정.
 *
 * 관리자가 조직원 기록을 열면 서버가 두 쿠키를 함께 건다: 대리 조회 대상(`salespt_as`)과 이 표시 쿠키.
 * 이 쿠키가 있는 동안 브라우저의 API 쓰기는 미들웨어가 먼저 막는다(조직 관리·로그인 경로만 예외).
 * 막지 않으면 쓰기 권한이 없는 대리 대상 대신 관리자 **자기 기록**에 조용히 저장되기 때문이다
 * (getActiveUserEmail 은 권한이 없으면 본인 이메일로 돌아간다).
 * 이 파일은 미들웨어(엣지)에서도 읽으므로 next/headers·DB 를 가져오지 않는다.
 */
export const ORG_VIEW_COOKIE = "salespt_org_view";

/** 보기 쿠키 유지 시간(초) — 한나절. 닫기를 누르면 바로 지운다. */
export const ORG_VIEW_MAX_AGE = 60 * 60 * 4;

export const ORG_VIEW_ONLY_MESSAGE = "보기 전용이에요. 조직원 기록은 고칠 수 없어요.";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** 보기 전용 중에도 열어 두는 API — 조직 관리(닫기 포함)와 로그인·로그아웃. */
function isAllowedWhileViewing(pathname: string): boolean {
  return pathname === "/api/org" || pathname.startsWith("/api/org/") || pathname.startsWith("/api/auth/");
}

export function blocksOrgViewWrite(method: string, pathname: string, viewing: boolean): boolean {
  return viewing && WRITE_METHODS.has(method.toUpperCase()) && !isAllowedWhileViewing(pathname);
}
