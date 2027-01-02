/**
 * Layer: service (순수 계산 — I/O 없음). 한 업체의 업체정보가 여러 곳(실무/수납 카드 · 일정 미팅 · DB 목록 줄)에 따로 적혀 있을 때
 * 하나로 합친다(2026-12-29, AI 연결의 add_contract). 화면의 「영업기록과 연결」은 사람이 칸마다 고르지만 여기는 고를 사람이 없다 →
 * 빈칸은 서로 채우고, 값이 다르면 나중에 적은 쪽을 남기고, 기타메모는 이어 적는다. 남지 않은 값은 부르는 쪽이 알려 준다.
 * 매출은 달력 연도끼리 맞추고(기준 연도가 다르면 같은 칸이 다른 해다), 결산연도가 다른 재무제표 숫자와 딸린 칸(FOLLOWS)은 섞지 않는다.
 */
import { CompanyInfo } from "@/types";
import { appendMemoLine } from "@/util/company-choice";
import { SALES_HALF_KEYS, SALES_YEAR_KEYS, resolveBaseYear, salesSlotOf } from "@/util/company-sales";
import { RATIO_KEYS, deriveCompanyInfo } from "./company-finance";
import { hasCompanyInfo } from "./contract-key-move";

/** at = 그 내용을 마지막으로 적은 시각(ISO). 모르면 비운다 — 가장 오래된 것으로 본다. */
export type InfoSource = { info: CompanyInfo | null | undefined; at?: string | null };
type TextKey = Exclude<keyof CompanyInfo, "커스텀">;

const MEMOS: readonly TextKey[] = ["업체기타메모", "대표기타메모"];
/** 결산연도 하나에 묶인 재무제표 숫자. */
export const STATEMENT_KEYS: readonly TextKey[] = ["결산연도", "영업이익", "당기순이익", "이자비용", "자산총계", "부채총계", "자본총계", ...RATIO_KEYS];
/**
 * [앞 칸, 거기에 딸린 칸] — 앞 칸이 다르게 적힌 쪽의 딸린 칸은 가져오지 않는다. 법인에 간이과세가, 새 주소에 옛 지역이,
 * 자가에 임차 보증금이, 새 대표자에 다른 사람의 주민등록번호가 붙지 않게. 빠진 값은 부르는 쪽이 알려 준다(leftOut).
 */
const FOLLOWS: readonly (readonly [readonly TextKey[], readonly TextKey[]])[] = [
  [["사업자구분"], ["과세유형"]],
  [["소재지"], ["지역시도"]],
  [["소재지", "지역시도"], ["지역시군구"]],
  [["업태", "업종주생산품목"], ["대분류", "제외업종"]],
  [["업종주생산품목"], ["표준산업분류"]],
  [["소유여부"], ["임차보증금", "임차월세"]],
  [["대표소유여부"], ["대표임차보증금", "대표임차월세"]],
  [["대표자이름"], ["대표자생년월일", "주민등록번호"]],
];
export const FOLLOW_KEYS: ReadonlySet<TextKey> = new Set(FOLLOWS.flat(2));
/** 다르게 적은 것이 아닌가 — 한쪽이 비었거나, 띄어쓰기를 빼고 한쪽이 다른 쪽을 품으면(「개인」·「개인사업자」). */
function agrees(a: string, b: string): boolean {
  const [x, y] = [a.replace(/\s/g, ""), b.replace(/\s/g, "")];
  return x.includes(y) || y.includes(x);
}
const fiscalYear = (ci: CompanyInfo) => ci.결산연도.match(/(?:19|20)\d{2}/)?.[0] ?? ci.결산연도.trim();

/** 앞선 메모 뒤에 없는 줄만 이어 적는다. 뒤의 메모가 앞의 줄을 모두 품고 있으면 그대로 쓴다. */
function joinMemo(old: string, add: string): string {
  const [had, now] = [old, add].map((memo) => memo.split("\n").map((l) => l.trim()).filter(Boolean)) as [string[], string[]];
  return had.every((l) => now.includes(l)) ? add : now.filter((l) => !had.includes(l)).reduce(appendMemoLine, old);
}

/** 그해 매출 한 줄 [합계, 상반기, 하반기]. 적힌 것이 없으면 빈 배열. */
function salesOf(ci: CompanyInfo, year: number, today: Date): string[] {
  const slot = salesSlotOf(year, resolveBaseYear(ci.매출기준연도, today));
  const row = slot === null ? [] : [SALES_YEAR_KEYS[slot]!, ...SALES_HALF_KEYS[slot]!].map((k) => ci[k].trim());
  return row.some(Boolean) ? row : [];
}

export function mergeCompanyInfo(sources: readonly InfoSource[], today: Date): CompanyInfo {
  const infos = sources.filter((s) => hasCompanyInfo(s.info))
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")) // 나중에 적은 것부터. 시각이 같으면 받은 순서
    .map((s) => CompanyInfo.parse(s.info));
  const top = infos[0];
  if (!top || infos.every((ci) => JSON.stringify(ci) === JSON.stringify(top))) return top ?? CompanyInfo.parse({});

  const newest = (key: TextKey, from = infos) => {
    const values = from.map((ci) => ci[key]).filter((v) => v.trim());
    // 문서 자동입력은 주민등록번호를 앞자리만 넣는다 — 같은 앞자리의 전체 번호가 있으면 그쪽을 남긴다.
    const full = key === "주민등록번호" && values.find((v) => v.length > values[0]!.length && v.startsWith(values[0]!));
    return full || values[0] || "";
  };
  const out = { ...top };
  for (const key of Object.keys(CompanyInfo.shape) as (keyof CompanyInfo)[]) if (key !== "커스텀") out[key] = newest(key);
  for (const [heads, keys] of FOLLOWS) {
    const from = infos.filter((ci) => heads.every((h) => agrees(ci[h], out[h])));
    for (const key of keys) out[key] = newest(key, from);
  }
  for (const key of MEMOS) out[key] = infos.map((ci) => ci[key]).reduceRight(joinMemo, "");
  const year = infos.map(fiscalYear).find(Boolean) ?? "";
  const statements = infos.filter((ci) => !fiscalYear(ci) || fiscalYear(ci) === year);
  for (const key of STATEMENT_KEYS) out[key] = newest(key, statements);
  const extra = (part: "업체" | "대표자"): Record<string, string> => {
    const parts = infos.map((ci) => ci.커스텀?.[part] ?? {}).reverse();
    return Object.assign({}, ...parts, ...parts.map((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v.trim()))));
  };
  if (infos.some((ci) => ci.커스텀)) out.커스텀 = { 업체: extra("업체"), 대표자: extra("대표자") };

  const sold = infos.filter((ci) => [...SALES_YEAR_KEYS, ...SALES_HALF_KEYS.flat()].some((k) => ci[k].trim()));
  if (sold.length) {
    const base = Math.max(...sold.map((ci) => resolveBaseYear(ci.매출기준연도, today)));
    out.매출기준연도 = String(base);
    SALES_YEAR_KEYS.forEach((totalKey, i) => {
      const rows = sold.map((ci) => salesOf(ci, base - i, today)).filter((r) => r.length);
      const [total = "", first = "", second = ""] = rows[0] ?? [];
      // 나중 쪽이 합계만 적었으면 그 합계가 맞다. 반기를 적었으면 빈 반기만 다른 쪽에서 채운다(합계는 끝에서 다시 계산된다).
      const half = (n: 1 | 2) => (first || second ? rows.map((r) => r[n]).find(Boolean) ?? "" : "");
      const [firstKey, secondKey] = SALES_HALF_KEYS[i]!;
      out[totalKey] = total;
      out[firstKey] = half(1);
      out[secondKey] = half(2);
    });
  }
  const done = deriveCompanyInfo(out, out, today);
  // 반기 합과 다른 옛 합계는 메모로 옮겨진다 — 다른 쪽이 먼저 옮겨 적은 줄이면 또 적지 않는다.
  return { ...done, 업체기타메모: joinMemo(out.업체기타메모, done.업체기타메모.slice(out.업체기타메모.trimEnd().length).trim()) };
}
