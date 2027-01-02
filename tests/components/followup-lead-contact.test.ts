/**
 * 대시보드 연락 줄 입력(2026-12-04) — DB관리 탭과 같은 서버 명령을 같은 순서로 보내는지(합성 업체만).
 */
import { describe, expect, it } from "vitest";
import type { DbSheetLead } from "@/types/db-sheet";
import { isLeadContactItem, saveLeadContact } from "@/app/(app)/dashboard/_lib/useFollowUpLeadContact";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";

const ID = "11111111-1111-4111-8111-111111111111";
const lead = (over: Partial<DbSheetLead> = {}) => ({
  id: ID, supplier: "합성 공급처", date: "2026-12-01", channel: "매입DB", company: "샘플 업체", owner: "", phone: "", biz: "", address: "합성시 합성로 1",
  industry: "", credit: "", sales: "", arrears: "", funds: "", next: "", memo: "", revision: 4, result: "미컨택", first: "", stage: "미컨택", meetingId: null,
  contact: { ci: {}, note: "", date: "", meetingDate: "", time: "", place: "", reservationNote: "", registered: false, companyName: "" },
  ...over,
}) as unknown as DbSheetLead;

/** 보낸 명령을 적어 두고, 매번 revision 을 하나 올린 줄을 돌려주는 가짜 서버. */
function fakeServer(nextAfterContact = "") {
  const sent: Array<Record<string, unknown>> = [];
  let rev = 4;
  const send = async (body: unknown) => {
    const b = body as Record<string, unknown>; sent.push(b); rev++;
    return { leads: [lead({ revision: rev, next: b.action === "contact" ? nextAfterContact : "" })] };
  };
  return { sent, send };
}

describe("saveLeadContact", () => {
  it("결과 저장 후 날짜만 실패한 경우 저장된 값과 요청 날짜를 구분하고 연락을 중복 전송하지 않는다", async () => {
    const s = fakeServer("2026-12-05");
    const request = (body: unknown) => s.sent.length === 1 ? Promise.reject(new Error("offline")) : s.send(body);
    await expect(saveLeadContact(lead(), {kind:"result",result:"부재",next:"2026-12-10",note:"합성"}, "2026-12-04", request))
      .rejects.toMatchObject({lead:{revision:5,next:"2026-12-05"},date:"2026-12-10",result:"부재"});
    await saveLeadContact(lead({revision:5}), {kind:"next",next:"2026-12-10"}, "2026-12-04", s.send);
    expect(s.sent.map(b=>b.action)).toEqual(["contact","schedule"]);
    expect(s.sent[1]).toMatchObject({revision:5,next:"2026-12-10"});
  });
  it("결과는 오늘 날짜 contact 한 번 — 서버가 잡은 다음 연락일과 같으면 schedule 을 보내지 않는다", async () => {
    const s = fakeServer("2026-12-05");
    const msg = await saveLeadContact(lead(), { kind: "result", result: "부재", next: "2026-12-05", note: "합성 메모" }, "2026-12-04", s.send);
    expect(s.sent).toEqual([{ action: "contact", id: ID, revision: 4, date: "2026-12-04", result: "부재", note: "합성 메모" }]);
    expect(msg).toBe("✓ 부재로 기록 · 다음 연락 12/05");
  });
  it("부재는 건 시각을 결과와 같은 명령에 싣고, 「기록 안 함」이면 싣지 않는다", async () => {
    const absent = { kind: "result", result: "부재", next: "2026-12-05", note: "" } as const;
    const a = fakeServer("2026-12-05"), b = fakeServer("2026-12-05");
    await saveLeadContact(lead(), { ...absent, hour: 13 }, "2026-12-04", a.send);
    await saveLeadContact(lead(), { ...absent, hour: null }, "2026-12-04", b.send);
    const contact = { action: "contact", id: ID, revision: 4, date: "2026-12-04", result: "부재", note: "" };
    expect(a.sent).toEqual([{ ...contact, hour: 13 }]);
    expect(b.sent).toEqual([contact]);
  });
  it("다른 다음 연락일을 골랐으면 contact 뒤 새 revision 으로 schedule", async () => {
    const s = fakeServer("2026-12-05");
    await saveLeadContact(lead(), { kind: "result", result: "재통화", next: "2026-12-11", note: "" }, "2026-12-04", s.send);
    expect(s.sent.map(b => b.action)).toEqual(["contact", "schedule"]);
    expect(s.sent[1]).toMatchObject({ revision: 5, next: "2026-12-11" });
  });
  it("미팅예약은 결과만 저장하지 않고 예약 칸 save → meeting 등록", async () => {
    const s = fakeServer();
    const msg = await saveLeadContact(lead(), { kind: "meeting", date: "2026-12-08", time: "14:00", place: "합성시 합성로 1", reservationNote: "", note: "" }, "2026-12-04", s.send);
    expect(s.sent.map(b => b.action)).toEqual(["save", "meeting"]);
    expect((s.sent[0]!.lead as { contact: Record<string, unknown> }).contact).toMatchObject({ date: "2026-12-04", meetingDate: "2026-12-08", time: "14:00", companyName: "샘플 업체" });
    expect(s.sent[1]).toMatchObject({ id: ID, revision: 5, place: "합성시 합성로 1" });
    expect(msg).toContain("미팅예약 12/08 14:00");
  });
  it("다음 연락일만 · 장기관리는 각각 명령 하나", async () => {
    const a = fakeServer();
    await saveLeadContact(lead(), { kind: "next", next: "2026-12-10" }, "2026-12-04", a.send);
    expect(a.sent).toEqual([{ action: "schedule", id: ID, revision: 4, next: "2026-12-10" }]);
    const b = fakeServer();
    await saveLeadContact(lead(), { kind: "stage", stage: "장기관리" }, "2026-12-04", b.send);
    expect(b.sent).toEqual([{ action: "stage", id: ID, revision: 4, stage: "장기관리" }]);
  });
  it("첫 연락·다시 연락 줄만 입력칸 대상", () => {
    // 미팅 뒤의 답을 묻는 줄(next:)도 kind 는 recontact 라 key 로 가른다.
    const keys = ["lead:a", "next:a", "meeting:a", "todo:a", "stalled:1:1"];
    expect(keys.filter(key => isLeadContactItem({ key } as FollowUpItem))).toEqual(["lead:a"]);
  });
});
