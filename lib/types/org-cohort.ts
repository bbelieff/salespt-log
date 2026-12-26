/**
 * Layer: types — 상시형 조직(ADR-0044) 라벨 규칙과 브랜드. 순수 함수, import 0.
 *
 * 새 조직은 기수 명단(cohorts)과 같은 자리에 한 행으로 들어가고, **라벨 끝 「(조직)」 표식**으로 구분한다.
 *   예: 조직 이름 「한빛영업」 → 라벨 「한빛영업(조직)」. 조직원 행의 기수 칸에도 같은 라벨이 들어간다.
 * 표식을 라벨에 두는 이유: 저장 위치(DB)·연결·로고·트레이너 차단 판정이 기수 문자열 하나만 받는 곳이 많고
 * (isDbReadPilot 등), DB 스키마(cohorts.type 검사 제약)를 바꾸지 않아도 된다. 아레나의 「A시즌-기수」와 같은 방식.
 * 끝이 「)」라 기수 정규화(`/기$/` 지우기)가 조직 이름을 건드리지 않는다(예: 「한빛전기」).
 */

export const ORG_LABEL_SUFFIX = "(조직)";
export const ORG_NAME_MIN = 2;
export const ORG_NAME_MAX = 20;

/** 조직 이름 정리 — 앞뒤·연속 공백만 정리(검사는 orgNameProblem). */
export function normalizeOrgName(raw: unknown): string {
  return String(raw ?? "").replace(/\s+/g, " ").trim();
}

/**
 * 조직 이름으로 쓸 수 없으면 이유(화면 표시용), 쓸 수 있으면 null.
 * 첫 글자는 한글·영문·숫자(시트에 수식으로 읽히는 = + - @ 시작 차단), 괄호는 표식과 헷갈려 막는다.
 */
export function orgNameProblem(name: string): string | null {
  const n = normalizeOrgName(name);
  if (n.length < ORG_NAME_MIN) return `조직 이름은 ${ORG_NAME_MIN}글자 이상으로 적어 주세요.`;
  if (n.length > ORG_NAME_MAX) return `조직 이름은 ${ORG_NAME_MAX}글자까지 쓸 수 있어요.`;
  if (!/^[가-힣A-Za-z0-9][가-힣A-Za-z0-9 ._&·-]*$/.test(n)) {
    return "조직 이름에는 한글·영문·숫자와 띄어쓰기, . _ & · - 만 쓸 수 있어요.";
  }
  return null;
}

/** 조직 이름 → 명단 라벨. 이름 검사는 호출부가 먼저 한다. */
export function orgCohortLabel(name: string): string {
  return `${normalizeOrgName(name)}${ORG_LABEL_SUFFIX}`;
}

/** 상시형 조직 라벨인가 — 「이름(조직)」 꼴. 뒤에 붙은 「기」는 기수 표기 습관이라 흡수한다. */
export function isOrgCohortLabel(label: string | null | undefined): boolean {
  const t = String(label ?? "").trim().replace(/기\s*$/, "").trim();
  return t.endsWith(ORG_LABEL_SUFFIX) && t.length > ORG_LABEL_SUFFIX.length;
}

/**
 * 보관(퇴사)한 조직원인가(ADR-0046 결정 9) — 기록은 남고 접속·AI 연결·알림·자동 가져오기가 쉰다.
 * 숫자 기수의 보관은 수료라 계속 쓴다(ADR-0031) — status 만 보고 막지 말고 이 함수를 쓴다.
 */
export function isPausedOrgMember(u: { cohort: string; status: string } | null | undefined): boolean {
  return u?.status === "archived" && isOrgCohortLabel(u.cohort);
}

/** 라벨 → 조직 이름. 조직 라벨이 아니면 "". */
export function orgNameFromLabel(label: string | null | undefined): string {
  if (!isOrgCohortLabel(label)) return "";
  const t = String(label).trim().replace(/기\s*$/, "").trim();
  return t.slice(0, -ORG_LABEL_SUFFIX.length).trim();
}

/** 화면 브랜드 — 세일즈PT(기수형) / 경영일지(상시형 조직). */
export type Brand = "salespt" | "gyeongyeong";

export function brandForCohort(cohort: string | null | undefined): Brand {
  return isOrgCohortLabel(cohort) ? "gyeongyeong" : "salespt";
}
