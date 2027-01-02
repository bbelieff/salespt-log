import { describe, expect, it } from "vitest";
import { followedUp, followedUpIn, withNextRule, withoutInheritedNext } from "@/util/meeting-next";

const filled = { 상태: "완료", 다음할일: "답 듣기", 다음날짜: "2027-01-05", 다음꼬리: "예산 부족" };

describe("미팅 뒤 다음 할 일 세 칸", () => {
  it("상태를 바꾸면서 세 칸을 말하지 않으면 빈 글자로 비운다(되돌리기, 계약, 일정 변경)", () => {
    expect(withNextRule(filled, { 상태: "예약" })).toEqual({ 상태: "예약", 다음할일: "", 다음날짜: "", 다음꼬리: "" });
  });
  it("세 칸을 말하면 그대로, 상태를 안 바꾸면 건드리지 않는다", () => {
    const next = { 상태: "완료", 다음할일: "다시 연락하기", 다음날짜: "2027-02-01", 다음꼬리: "안 한대요" };
    expect(withNextRule(filled, next)).toEqual(next);
    expect(withNextRule(filled, { 다음날짜: "2027-01-09" })).toEqual({ 다음날짜: "2027-01-09" });
  });
  it("적힌 적이 없으면 칸을 만들지 않는다 — 시트만 쓰는 기수의 기록은 전과 같다", () => {
    expect(withNextRule({ 상태: "예약" }, { 상태: "완료" })).toEqual({ 상태: "완료" });
  });
  it("앞 미팅을 베낀 새 미팅은 앞 미팅의 할 일을 갖지 않는다", () => {
    expect(withoutInheritedNext({ id: "b", previousMeetingId: "a", ...filled })).toEqual({ id: "b", previousMeetingId: "a", 상태: "완료" });
    expect(withoutInheritedNext({ id: "a", ...filled })).toEqual({ id: "a", ...filled });
  });
  it("이어 잡은 미팅이 있는 미팅을 찾고, 화면에 보이는 것만 싣는다", () => {
    const closed = followedUp([{ id: "a" }, { id: "b", previousMeetingId: "a" }, { id: "c", previousMeetingId: "z" }]);
    expect([...closed]).toEqual(["a", "z"]);
    expect(followedUpIn(closed, [{ meetings: [{ id: "a" }, { id: "b" }] }])).toEqual(["a"]);
  });
});
