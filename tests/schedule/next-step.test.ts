import { describe, expect, it } from "vitest";
import { ANSWER_NEXT, ANSWERS, BOOK, HEAR, longDay, nextDate, nextLabel, nextOptions, REFUSED } from "@/app/(app)/schedule/_lib/next-step";

const MON = "2027-01-11", FRI = "2027-01-08";
const dates = (result: "완료" | "취소", why: string) => nextOptions(result, why).map((o) => [o.label, o.todo, o.when === "book" ? "" : nextDate(MON, o.when)]);

describe("다음은? — 사유마다 단추와 날짜", () => {
  it("완료: 사유 없음과 표에 없는 사유는 같은 셋", () => {
    const base = [["3일 뒤 답 듣기", HEAR, "2027-01-14"], ["1주일 뒤 답 듣기", HEAR, "2027-01-18"], ["다시 만나기", BOOK, ""]];
    expect(dates("완료", "")).toEqual(base);
    expect(dates("완료", "긍정적, 검토중")).toEqual(base);
  });
  it("예산 부족은 금액을 다시 말하고, 안 한대요는 몇 달 뒤", () => {
    expect(dates("완료", "예산 부족")).toEqual([["금액 다시 말하기", "금액 다시 말하기", "2027-01-14"], ["1개월 뒤 연락", "다시 연락하기", "2027-02-11"], ["3개월 뒤 연락", "다시 연락하기", "2027-04-12"]]);
    expect(dates("완료", REFUSED).map((r) => r[2])).toEqual(["2027-02-11", "2027-04-12", "2027-07-12"]);
  });
  it("취소: 노쇼만 문자를 남기고, 완료의 사유 이름이 취소에 섞이지 않는다", () => {
    expect(nextOptions("취소", "노쇼")[0]).toMatchObject({ sms: true, todo: HEAR, when: 1 });
    expect(nextOptions("취소", "내 사유").map((o) => o.label)).toEqual(["다시 만나기", "내일 다시 연락", "1주일 뒤 연락"]);
  });
  it("주말이면 월요일로 밀리고 「내일」도 그렇게 읽힌다", () => {
    const o = nextOptions("취소", "노쇼")[1]!;
    expect([nextDate(FRI, 1), nextLabel(o, FRI)]).toEqual(["2027-01-11", "월요일에 다시 연락"]);
    expect(nextLabel(o, MON)).toBe("내일 다시 연락");
  });
  it("그 달에 없는 날은 마지막 날, 그날이 주말이면 월요일", () => {
    expect(nextDate("2027-01-31", "1m")).toBe("2027-03-01"); // 2/28(일) → 3/1(월)
    expect(nextDate("2027-08-31", "1m")).toBe("2027-09-30");
    expect(nextDate("2027-11-30", "3m")).toBe("2028-02-29");
  });
  it("답마다 이어지는 단추가 있고, 날짜는 읽는 말로", () => {
    for (const [k] of ANSWERS) if (k !== "con" && k !== "again") expect(ANSWER_NEXT[k]).toHaveLength(3);
    expect(longDay("2027-01-14")).toBe("1월 14일 목요일");
  });
});
