/**
 * 공급처 신청 글을 어떤 모양으로 복사해도 같은 고객으로 읽는다(belie 2026-12-12 「예전엔 되던 서식이 안 됨」).
 * 항목 줄 → 값 줄 · 항목⇥값(두 칸 표 복사) · 항목 값(한 줄) · 값 칸 앞뒤 탭. 합성 데이터만.
 */
import { describe, expect, it } from "vitest";
import { analyzeImport } from "@/lib/analytics/db-import/adaptive-import";

const PAIRS: [string, string][] = [
  ["지역", "수도권_(서울_경기_인천)"],
  ["이름", "홍가상"],
  ["전화번호", "01000002001"],
  ["사업자 종류", "개인사업자"],
  ["신용점수", "800점_이상_~_900점_미만"],
  ["체납 여부", "아니오"],
  ["싱호명", "-"],
  ["매출", "5억_이상"],
];
const FORMS: Record<string, string> = {
  "항목 줄 → 값 줄": PAIRS.flat().join("\n"),
  "항목⇥값": PAIRS.map(([k, v]) => `${k}\t${v}`).join("\n"),
  "항목 값(한 줄)": PAIRS.map(([k, v]) => `${k} ${v}`).join("\n"),
  "값 칸 앞뒤 탭": PAIRS.flat().map((s) => `\t${s}\t`).join("\n"),
};

describe("항목·값 한 줄 공급처 글", () => {
  for (const [name, text] of Object.entries(FORMS)) {
    it(`${name} — 1건, 칸마다 들어간다`, () => {
      const a = analyzeImport(text);
      expect(a.items).toHaveLength(1);
      const lead = a.items[0]!.lead;
      expect(lead.owner).toBe("홍가상");
      expect(lead.phone).toBe("010-0000-2001");
      expect(lead.address).toBe("수도권_(서울_경기_인천)");
      expect(lead.credit).toBe("800점_이상_~_900점_미만");
      expect(lead.sales).toBe("5억_이상");
      expect(lead.arrears).toBe("없음");
      expect(a.items[0]!.questions).toHaveLength(0);
      expect(lead.memo).toContain("개인사업자");
    });
  }

  it("항목⇥값 두 고객이 빈 줄 없이 이어져도 같은 항목이 다시 나오면 나눈다", () => {
    const one = PAIRS.map(([k, v]) => `${k}\t${v}`).join("\n");
    const two = one.replace("홍가상", "김가상").replace("01000002001", "01000002002");
    const a = analyzeImport(`${one}\n${two}`);
    expect(a.items.map((i) => [i.lead.owner, i.lead.phone])).toEqual([
      ["홍가상", "010-0000-2001"],
      ["김가상", "010-0000-2002"],
    ]);
  });

  it("두 칸 표(이름⇥전화번호 머리글 + 고객 줄)는 그대로 표로 읽는다", () => {
    const a = analyzeImport("이름\t전화번호\n홍가상\t01000002001\n김가상\t01000002002");
    expect(a.tabular).toBe(true);
    expect(a.items.map((i) => i.lead.owner)).toEqual(["홍가상", "김가상"]);
  });

  it("줄별 텍스트(이름 번호)는 바꾸지 않는다", () => {
    const a = analyzeImport("샘플 달빛공방 김가상 01000002001\n샘플 온유상사 이가상 01000002002");
    expect(a.items).toHaveLength(2);
    expect(a.items[0]!.lead.phone).toBe("010-0000-2001");
  });
});
