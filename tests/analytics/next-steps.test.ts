import { describe, expect, it } from "vitest";
import { buildNextSteps, summarizeFollowUps } from "@/lib/analytics/dashboard-follow-ups";
import { followUpWorkKind } from "@/lib/analytics/follow-up-work-kind";
import { followUpPhoneNote } from "@/components/dashboard/FollowUpRow";
import { isMeetingResultItem } from "@/app/(app)/dashboard/_lib/useFollowUpMeetingResult";
import { buildPushMessage } from "@/service/push-messages";
import { buildDailyReport } from "@/service/push-report";
import { lead, meeting, TODAY } from "../components/follow-ups-factories";

const next = (over = {}) => meeting({ id: "a", 상태: "완료", 업체명: "(변경) 샘플상사", 다음할일: "답 듣기", 다음날짜: TODAY, 다음꼬리: "예산 부족", ...over });

describe("미팅 뒤에 다시 뜨는 줄", () => {
  it("고른 날에 한 줄 — 업체 이름, 할 일, 그때의 사유", () => {
    const [it0, ...rest] = summarizeFollowUps({ meetings: [next()] }, TODAY).urgent;
    expect(rest).toEqual([]);
    expect(it0).toMatchObject({ key: "next:a", kind: "recontact", step: "3", company: "샘플상사", action: "답 듣기", group: "today" });
    expect([followUpWorkKind(it0!), followUpPhoneNote(it0!)]).toEqual(["call", "예산 부족"]);
  });
  it("밀리면 밀린 날수, 아직이면 예정 — 오늘 숫자에 세지 않는다", () => {
    expect(buildNextSteps([next({ 다음날짜: "2026-10-09" })], TODAY)[0]).toMatchObject({ overdueDays: 3, group: "overdue" });
    const later = summarizeFollowUps({ meetings: [next({ 다음날짜: "2026-10-13" })] }, TODAY);
    expect([later.total, later.groupCounts.upcoming]).toEqual([0, 1]);
  });
  it("여기서 끝, 계약, 되돌린 예약은 뜨지 않는다", () => {
    expect(buildNextSteps([next({ 다음할일: "", 다음날짜: "" }), next({ 상태: "계약" }), next({ 상태: "예약" }), meeting({ 상태: "취소" })], TODAY)).toEqual([]);
  });
  it("제목은 DB 가 아니라 고객으로 센다", () => {
    expect(summarizeFollowUps({ meetings: [next()], leads: [lead({ next: TODAY })] }, TODAY).headline).toBe("다시 연락할 고객이 2곳 있어요");
  });
});

describe("오늘 미팅을 첫 화면에서 적기", () => {
  const row = (time: string) => summarizeFollowUps({ meetings: [meeting({ 미팅날짜: TODAY, 미팅시간: time })] }, TODAY, "14:30").urgent[0]!;
  it("시작 시각이 지나면 열리고, 그 전에는 열리지 않는다. 줄 이름은 3시간 뒤에 바뀐다", () => {
    expect([isMeetingResultItem(row("14:00"), "14:30"), isMeetingResultItem(row("15:00"), "14:30"), isMeetingResultItem(row(""), "14:30")]).toEqual([true, false, false]);
    expect(row("14:00").action).toBe("오늘 미팅");
  });
});

describe("알림 글", () => {
  const prefs = { kinds: ["recontact", "today"] as ("recontact" | "today")[], showCompanyNames: true };
  it("할 일 이름 대신 「다시 연락하기」", () => {
    const tomorrow = summarizeFollowUps({ meetings: [next({ 다음날짜: "2026-10-13" })] }, TODAY);
    expect(buildPushMessage("evening", tomorrow, prefs, TODAY)?.body).toBe("내일 샘플상사 「다시 연락하기」 하기로 하셨어요. 준비됐나요?");
    const today = summarizeFollowUps({ meetings: [next()] }, TODAY);
    expect(buildPushMessage("evening", today, prefs, TODAY)?.body).toBe("샘플상사 「다시 연락하기」 오늘 마무리해 볼까요?");
    expect(buildDailyReport("morning", today, [], TODAY, "").sections.find((s) => s.key === "contact")?.items).toMatchObject([{ key: "next:a", detail: "다시 연락하기", tag: "다시 연락" }]);
  });
});
