/**
 * 구조 개선 ⑪ — DB관리시트 저장 엔진을 화면 없이 시험. 가짜 전송·가짜 타이머, 합성값.
 */
import { describe, expect, it, vi } from "vitest";
import { DbSheetLeadInput, type DbSheetLead } from "@/types/db-sheet";
import { createDbSheetStore, type DbSheetStoreDeps } from "@/app/(app)/db-sheet/_components/db-sheet-store";

const ID = "3f2b6c1e-8d4a-4b7e-9c2d-1a2b3c4d5e6f";
const base = (over: Partial<DbSheetLead> = {}): DbSheetLead => ({
  ...DbSheetLeadInput.parse({ id: ID, supplier: "가상공급처", date: "2026-10-19", channel: "매입DB", company: "예시상사", owner: "가상", phone: "010-0000-0001" }),
  revision: 1, result: "미컨택", first: "", stage: "미컨택", meetingId: null, ...over,
});

function setup(transport: (body?: unknown) => Promise<{ leads: DbSheetLead[]; suppliers?: string[]; impact?: never }>, over: Partial<DbSheetStoreDeps> = {}) {
  const timers: Array<() => void> = [];
  const invalidate = vi.fn(async () => {});
  const store = createDbSheetStore({
    transport: transport as never, invalidate, today: () => "2026-10-19", callHour: () => 13, contactDraft: () => ({}) as never,
    setTimer: (fn) => { timers.push(fn); return timers.length as unknown as ReturnType<typeof setTimeout>; },
    clearTimer: (t) => { timers[(t as unknown as number) - 1] = () => {}; },
    ...over,
  });
  const fire = () => { const all = timers.splice(0); all.forEach((f) => f()); };
  return { store, fire, invalidate };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("db-sheet-store", () => {
  it("처음 불러오면 목록·공급처가 채워진다", async () => {
    const { store } = setup(async () => ({ leads: [base()] }));
    store.load(); await settle();
    expect(store.getState()).toMatchObject({ loading: false, suppliers: ["가상공급처"] });
    expect(store.getState().leads).toHaveLength(1);
  });

  it("0.5초 안의 여러 수정은 한 번만 저장한다", async () => {
    const calls: unknown[] = [];
    const { store, fire, invalidate } = setup(async (body) => { calls.push(body); return { leads: [base({ revision: calls.length })] }; });
    store.load(); await settle(); calls.length = 0;
    store.edit(ID, "owner", "가"); store.edit(ID, "owner", "가나");
    expect(store.getState().pending).toBe(1);
    fire(); await settle(); await settle();
    expect(calls).toHaveLength(1);
    expect((calls[0] as { lead: { owner: string } }).lead.owner).toBe("가나");
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(store.getState().pending).toBe(0);
  });

  it("저장 응답이 오는 사이 더 고친 칸은 화면 값을 지킨다", async () => {
    let release!: () => void;
    const { store, fire } = setup(async (body) => {
      if (!body) return { leads: [base()] };
      await new Promise<void>((r) => { release = r; });
      return { leads: [base({ owner: "서버값", revision: 2, stage: "상담 중" })] };
    });
    store.load(); await settle();
    store.edit(ID, "owner", "첫수정"); fire(); await settle();
    store.edit(ID, "owner", "두번째");
    release(); await settle(); await settle();
    const row = store.getState().leads[0]!;
    expect(row.owner).toBe("두번째");     // 화면 값 유지
    expect(row.revision).toBe(2);          // 서버 결과 칸은 반영
    expect(row.stage).toBe("상담 중");
  });

  it("저장이 실패하면 이후 저장을 막고 오류를 보인다", async () => {
    const { store, fire } = setup(async (body) => { if (body) throw new Error("서버 오류"); return { leads: [base()] }; });
    store.load(); await settle();
    store.edit(ID, "owner", "가"); fire(); await settle(); await settle();
    expect(store.getState().error).toBe("서버 오류");
    await expect(store.flush(ID)).rejects.toThrow("저장 오류를 먼저 확인해 주세요.");
  });

  it("미리보기와 다른 기록 설정은 확정하지 않는다", async () => {
    const { store } = setup(async (body) => {
      const b = body as { action?: string } | undefined;
      if (b?.action === "recording-preview") return { leads: [], impact: { inflow: 0, contacts: 0, meetings: 0, rows: [] } as never };
      return { leads: [base()] };
    });
    store.load(); await settle();
    await store.recordingPreview(ID, { inflow: true, activities: true });
    await expect(store.configure(ID, { inflow: false, activities: true })).rejects.toThrow("기록이 바뀌었어요");
    expect(store.getState().error).toBe(""); // 복구 가능한 작업이라 전체를 막지 않는다
  });

  it("되돌리기는 저장 대기를 버리고 서버 값으로", async () => {
    const { store } = setup(async () => ({ leads: [base()] }));
    store.load(); await settle();
    store.edit(ID, "owner", "임시");
    store.discard();
    expect(store.getState().leads[0]!.owner).toBe("가상");
  });
});

/** 부재로 저장하며 건 시각 남기기(2026-12-26) — 오늘 2026-10-19, 지금 13시. */
describe("부재의 건 시각", () => {
  const today = "2026-10-19", OTHER = "22222222-2222-4222-8222-222222222222";
  const line = "예시상사 건 시각을 바꾸지 못했어요. DB정보의 「부재 기록」에서 고쳐 주세요.";
  /** 보낸 명령을 적고 revision 을 하나씩 올려 주는 가짜 서버(예시상사 · 다른상사). fail = 다음 저장 하나를 거절, gone = 다시 읽으면 줄이 없다. */
  async function open(lead: Partial<DbSheetLead> = {}, over: Partial<DbSheetStoreDeps> = {}) {
    const sent: Record<string, unknown>[] = [], server = { fail: false, gone: false };
    let rows = [base(lead), base({ id: OTHER, company: "다른상사" })];
    const { store } = setup(async (body) => {
      if (!body) return { leads: server.gone ? [] : rows };
      if (server.fail) { server.fail = false; throw new Error("합성 저장 실패"); }
      const command = body as Record<string, unknown>, id = command.id ?? (command.lead as DbSheetLead).id; sent.push(command);
      rows = rows.map((r) => (r.id !== id ? r : { ...r, revision: r.revision + 1, ...(command.action === "contact" ? { result: command.result as DbSheetLead["result"] } : {}) }));
      return { leads: rows.filter((r) => r.id === id) };
    }, over);
    store.load(); await settle();
    return { store, sent, server, called: () => store.getState().called };
  }

  it("표에서 부재를 고르면 결과와 시각을 한 명령으로 보내고, 저장된 뒤에 알린다", async () => {
    const { store, sent, called } = await open();
    store.edit(ID, "result", "부재");
    expect(called()).toBeNull();
    await settle();
    expect(sent).toEqual([{ action: "contact", id: ID, revision: 1, date: today, result: "부재", note: "", hour: 13 }]);
    expect(called()).toEqual({ id: ID, date: today, hour: 13, kept: [] });
  });
  it("다른 화면을 다시 읽는 동안에도 알림은 저장되자마자 뜬다", async () => {
    const { store, called } = await open({}, { invalidate: () => new Promise(() => {}) });
    store.edit(ID, "result", "부재"); await settle();
    expect(called()?.hour).toBe(13);
  });
  it("앞선 저장을 기다리는 사이 시각이 바뀌어도 누른 순간의 시각을 남긴다", async () => {
    let now = 13;
    const { store, sent } = await open({}, { callHour: () => now });
    store.edit(ID, "owner", "가"); store.edit(ID, "result", "부재"); now = 14;
    await settle(); await settle();
    expect(sent.map((c) => [c.action, c.hour])).toEqual([["save", undefined], ["contact", 13]]);
  });
  it("8시 전·밤에는 시각 없이 저장하고 「기록 안 함」으로 알린다", async () => {
    const { store, sent, called } = await open({}, { callHour: () => null });
    store.edit(ID, "result", "부재"); await settle();
    expect(sent[0]).not.toHaveProperty("hour");
    expect(called()).toEqual({ id: ID, date: today, hour: null, kept: [] });
  });
  it.each([
    ["다른 결과", {}, "재통화", today],
    ["기록일이 어제", {}, "부재", "2026-10-18"],
    ["미팅이 이어진 DB", { meetingId: "m-1" }, "부재", today],
  ])("%s 는 시각을 보내지도 알리지도 않는다", async (_name, lead, result, date) => {
    const { store, sent, called } = await open(lead);
    await store.record(ID, result, date, true);
    expect(sent[0]).toMatchObject({ action: "contact", result, date });
    expect(sent[0]).not.toHaveProperty("hour");
    expect(called()).toBeNull();
  });
  it("DB정보에서 고르면 시각은 남기고 알림은 띄우지 않는다", async () => {
    const { store, sent, called } = await open();
    await store.record(ID, "부재", today);
    expect(sent[0]).toMatchObject({ hour: 13 });
    expect(called()).toBeNull();
  });
  it("알림에서 바꾸기는 한 명령(replace), 「기록 안 함」은 빼기, 다시 고르면 다음 연락일을 건드리지 않는 더하기(replace: null)", async () => {
    const { store, sent, called } = await open();
    store.edit(ID, "result", "부재"); await settle();
    const notice = called()!;
    await store.changeCalled(notice, 13, 10); await store.changeCalled(notice, 10, null); await store.changeCalled(notice, null, 9);
    expect(sent.slice(1)).toEqual([
      { action: "absence", id: ID, revision: 2, entry: { date: today, hour: 10 }, replace: { date: today, hour: 13 } },
      { action: "absence", id: ID, revision: 3, entry: { date: today, hour: 10 }, remove: true },
      { action: "absence", id: ID, revision: 4, entry: { date: today, hour: 9 }, replace: null },
    ]);
    expect(called()).toBe(notice);
  });
  it("이 저장 전부터 그날 있던 시각은 알림에서 거쳐 가거나 빼도 지우지 않는다", async () => {
    const { store, sent, called } = await open({ absences: [{ date: "2026-10-18", hour: 9 }, { date: today, hour: 10 }] });
    store.edit(ID, "result", "부재"); await settle();
    const notice = called()!;
    expect(notice.kept).toEqual([10]);
    await store.changeCalled(notice, 13, 10); await store.changeCalled(notice, 10, 9); await store.changeCalled(notice, 9, 10); await store.changeCalled(notice, 10, null);
    expect(sent.slice(1).map((c) => [(c.entry as { hour: number }).hour, c.replace, c.remove])).toEqual([
      [10, { date: today, hour: 13 }, undefined], [9, null, undefined], [10, { date: today, hour: 9 }, undefined],
    ]);
  });
  it("시각 바꾸기가 실패하면 다음 저장을 막지 않고, 이유는 떠 있는 알림이 보여 준다", async () => {
    const { store, sent, server, called } = await open();
    store.edit(ID, "result", "부재"); await settle();
    server.fail = true;
    await expect(store.changeCalled(called()!, 13, 10)).rejects.toThrow("합성 저장 실패");
    expect(store.getState()).toMatchObject({ error: "", notice: "" });
    await store.changeCalled(called()!, 13, 10);
    expect(sent.at(-1)).toMatchObject({ entry: { hour: 10 }, replace: { hour: 13 } });
  });
  it("알림을 닫은 뒤에도 고른 시각을 저장하고, 그때 실패하면 안내 줄로 알린다", async () => {
    const { store, sent, server, called } = await open();
    store.edit(ID, "result", "부재"); await settle();
    const notice = called()!;
    store.clearCalled(); await store.changeCalled(notice, 13, 10);
    expect(sent.at(-1)).toMatchObject({ action: "absence", id: ID, entry: { hour: 10 }, replace: { hour: 13 } });
    expect(called()).toBeNull();
    server.fail = true;
    await expect(store.changeCalled(notice, 10, 11)).rejects.toThrow("합성 저장 실패");
    expect(store.getState().notice).toBe(line);
  });
  // 재통화로 바뀐 업체는 DB정보에 「부재 기록」 칸이 없다 — 고칠 곳은 알려 주지 않는다.
  it.each([["다른 업체의 부재", OTHER, "부재", line], ["같은 업체의 다른 결과", ID, "재통화", "예시상사 건 시각을 바꾸지 못했어요."]])("시각을 바꾸지 못한 알림이 %s 저장에 밀려나면 이유를 안내 줄로 옮긴다", async (_name, id, result, notice) => {
    const { store, server, called } = await open();
    store.edit(ID, "result", "부재"); await settle();
    const first = called()!;
    server.fail = true;
    const change = store.changeCalled(first, 13, 10); store.edit(id, "result", result);
    await expect(change).rejects.toThrow("합성 저장 실패"); await settle();
    expect(called()).not.toBe(first);
    expect(store.getState().notice).toBe(notice);
  });
  it("알림에서 다시 골라 저장되면 안내 줄로 옮기지 않는다", async () => {
    const { store, server, called } = await open();
    store.edit(ID, "result", "부재"); await settle();
    server.fail = true;
    const first = called()!;
    await expect(store.changeCalled(first, 13, 10)).rejects.toThrow("합성 저장 실패");
    store.edit(OTHER, "result", "부재"); await store.changeCalled(first, 13, 10); await settle(); // 다시 고른 시각은 다른 업체 저장 뒤에 줄을 선다
    expect(store.getState()).toMatchObject({ notice: "", called: { id: OTHER } });
  });
  it("다른 줄을 부재로 저장하면 그 줄 알림으로 바뀌고, 앞 알림에서 이어 저장하는 시각은 원래 줄에 적는다", async () => {
    const { store, sent, called } = await open();
    store.edit(ID, "result", "부재"); await settle();
    const first = called()!;
    store.edit(OTHER, "result", "재통화"); await settle();
    expect(called()).toBe(first);
    store.edit(OTHER, "result", "부재"); await settle();
    await store.changeCalled(first, 13, 10);
    expect(sent.at(-1)).toMatchObject({ action: "absence", id: ID, entry: { hour: 10 }, replace: { hour: 13 } });
    expect(store.getState()).toMatchObject({ notice: "", called: { id: OTHER } });
  });
  it("부재 저장이 실패하면 알리지 않는다", async () => {
    const { store, server, called } = await open();
    server.fail = true; store.edit(ID, "result", "부재"); await settle();
    expect(called()).toBeNull();
    expect(store.getState().error).toBe("합성 저장 실패");
  });
  it("같은 줄의 결과를 다시 고르면 바로 닫고, 줄이 사라져도 닫는다", async () => {
    const { store, server, called } = await open();
    store.edit(ID, "result", "부재"); await settle(); expect(called()).not.toBeNull();
    store.edit(ID, "result", "부재"); expect(called()).toBeNull(); // 같은 시각에 또 적어도 새 알림으로 뜬다
    await settle(); expect(called()?.hour).toBe(13);
    store.edit(ID, "result", "부재"); store.edit(ID, "result", "재통화"); await settle(); await settle(); expect(called()).toBeNull();
    store.edit(ID, "result", "부재"); await settle(); expect(called()).not.toBeNull();
    server.gone = true; await store.reload(); expect(called()).toBeNull();
  });
});
