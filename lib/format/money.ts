/**
 * 금액 포맷 — **순수 함수**(의존성 0). 앱 전체 금액 표시·입력의 단일 원천.
 *
 * ⚠️ **절대 제약**: 시트/DB 로 나가는 금액은 **항상 number**. 콤마 문자열("1,000,000")이
 * repo 층에 닿으면 시트가 텍스트로 먹어 **수식이 깨진다**(쓰기는 전 경로 USER_ENTERED).
 * 현재 유일한 방벽은 Zod `z.number()` — 금액 스키마에 **`z.coerce.number()` 도입 금지**.
 * → 입력 컴포넌트(MoneyInput)는 `onChange: (n: number) => void` 로 number 방출을 타입 강제한다.
 *
 * ⚠️ **parseInt 금지**: `parseInt("1,000,000", 10) === 1` 로 **조용히 절단**된다(NaN 이 아니라
 * 유한수라 가드도 통과 → 시트에 1원 저장). 반드시 숫자만 strip 후 `Number()`.
 *
 * 스코프 밖(이 유틸로 치환 금지):
 *  - 건수·점수 등 **카운트**(type=number 스테퍼) — 콤마 넣으면 브라우저가 값을 거부해 0 이 된다.
 *  - 업체정보 재무(백만원·천원·「약 2.5억」)는 `@/util/company-money` 가 맡는다(규칙 ④).
 *
 * 화면 금액 표기 규칙(2026-11-10 승인, docs/design/components.md 「금액 표기 규칙」):
 *  ① 정확한 금액 `formatWon` — 「1,234,567원」(₩ 대신 뒤에 「원」, 띄어쓰기 없음)
 *  ② 좁은 요약·차트 `formatMoneyCompact` — 「1,234만」·「1.9억」(1억부터), 0 은 「0」
 *  ②-1 줄이되 정확해야 하는 수임비 단추·읽어 주기 `feeWords` — 「335만 5,000」(만 원에서 반올림하지 않는다)
 *  ③ 음수는 숫자 앞 「−」(U+2212) — 「−56만」·「−500,000원」
 *  건수·횟수는 금액 함수 대신 `formatCount`.
 *  - 서술형 자유텍스트 매출·신용점수(z.string) — 원문이 깨진다.
 */

/** 표시용 — 천단위 콤마(ko-KR). null/undefined/NaN → "0". 정수 반올림. 음수 허용(차감 표시). */
export function formatMoney(n: number | null | undefined): string {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? v.toLocaleString("ko-KR") : "0";
}

/**
 * 입력창 표시용 — 0·빈값은 **빈 문자열**(placeholder 가 보이도록).
 * 표시용 formatMoney 와 0 시맨틱이 다르다(기존 fmtComma 계열 동작 승계).
 */
export function formatMoneyInput(n: number | null | undefined): string {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v) || v === 0) return "";
  return v.toLocaleString("ko-KR");
}

/**
 * 입력 문자열 → 저장용 number. 숫자 외 문자 제거 후 `Number()`(parseInt 금지 — 위 주석).
 * 빈값·무효 → 0. 음수 부호는 취급하지 않는다(금액 스키마가 nonnegative).
 */
export function parseMoney(s: string | number | null | undefined): number {
  if (typeof s === "number") return Number.isFinite(s) ? Math.round(s) : 0;
  const digits = String(s ?? "").replace(/[^\d]/g, "");
  if (digits === "") return 0;
  const n = Number(digits);
  return Number.isFinite(n) ? n : 0;
}

/** 화면 음수 부호 — 하이픈(-)이 아닌 진짜 마이너스(U+2212). */
export const MINUS = "−";

function roundedOrZero(n: number | null | undefined): number {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? v : 0;
}

/**
 * 규칙 ①③ 정확한 금액 — 「1,234,567원」, 음수 「−500,000원」. null/NaN → 「0원」.
 * 단위만 붙이고 숫자는 formatMoney 와 같다(정수 반올림).
 */
export function formatWon(n: number | null | undefined): string {
  const v = roundedOrZero(n);
  return `${v < 0 ? MINUS : ""}${Math.abs(v).toLocaleString("ko-KR")}원`;
}

/**
 * 규칙 ②③ 좁은 자리 금액 — 만원으로 먼저 반올림하고 1억(=10,000만)부터 0.1억 단위.
 *  - 0(반올림 결과 포함) → 「0」 (「0만」·「−0만」 없음)
 *  - 9,999만 → 「9,999만」, 반올림해 10,000만이 되면 「1억」(「10,000만」 없음)
 *  - 음수 → 「−56만」·「−1.2억」
 *  - `underMan: true` 면 0 이 아닌 1만 미만(|n| < 10,000)은 「1만 미만」(채널 비용·단가 표).
 */
export function formatMoneyCompact(
  n: number | null | undefined,
  opts: { underMan?: boolean } = {},
): string {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return "0";
  const abs = Math.abs(v);
  const sign = v < 0 ? MINUS : "";
  if (opts.underMan && abs < 10_000) return `${sign}1만 미만`;
  const man = Math.round(abs / 10_000);
  if (man === 0) return "0";
  if (man >= 10_000) {
    const eok = Math.round(man / 1_000) / 10;
    return `${sign}${eok.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}억`;
  }
  return `${sign}${man.toLocaleString("ko-KR")}만`;
}

/** 규칙 ②-1 줄이되 정확한 금액 — 3,355,000 → 「335만 5,000」, 1억 2,000만. 0 이상 정수만 받는다(수임비 단추·읽어 주기). */
export function feeWords(v: number): string {
  const eok = Math.floor(v / 100_000_000), man = Math.floor((v % 100_000_000) / 10_000), rest = v % 10_000;
  return [eok ? `${formatCount(eok)}억` : "", man ? `${formatCount(man)}만` : "", rest ? formatCount(rest) : ""].filter(Boolean).join(" ") || "0";
}

/** 읽어 주는 수임비 — 「0원」·「50만 원」·「335만 5,000원」. */
export function feeRead(v: number): string {
  return `${feeWords(v)}${v > 0 && v % 10_000 === 0 ? " " : ""}원`;
}

/** 건수·횟수·점수 — 천단위 콤마만(금액 함수로 건수를 찍지 않는다). null/NaN → 「0」. */
export function formatCount(n: number | null | undefined): string {
  return roundedOrZero(n).toLocaleString("ko-KR");
}
