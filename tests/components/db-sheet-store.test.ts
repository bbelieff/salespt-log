/**
 * 구조 개선 ⑪ — DB관리시트 저장 엔진을 화면 없이 시험. 가짜 전송·가짜 타이머, 합성값.
 */
import { describe, expect, it, vi } from "vitest";
import { DbSheetLeadInput, type DbSheetLead } from "@/types/db-sheet";
import { createDbSheetStore, type DbSheetStoreDeps } from "@/app/(app)/db-sheet/_components/db-sheet-store";
import { SheetRequestError } from "@/app/(app)/db-sheet/_components/recording-client";
import { formatMobilePhone } from "@/util/db-sheet-identity";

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
/** 열 때까지 답을 붙잡아 두는 문. */
const gate = () => { let open = () => {}; const shut = new Promise<void>((r) => { open = r; }); return { shut, open }; };

const OTHER = "3f2b6c1e-8d4a-4b7e-9c2d-1a2b3c4d5e70", TODAY = "2026-10-19";
/** 컨택결과를 적으면 서버가 다음 연락일을 다시 잡는다 — 그날이거나 지난 것만. 부재·재통화는 다음날, 나머지는 비움. */
const nextAfter = (old: DbSheetLead, result: string, date: string) => (old.next > date ? old.next : ["부재", "재통화"].includes(result) ? "2026-10-20" : "");
/** 미팅이 이어진 줄에서 미팅이 정하는 칸 — 다르게 보내면 서버가 거절한다. */
const booked = (row: Pick<DbSheetLead, "channel" | "contact">) => JSON.stringify([row.channel, row.contact.meetingDate, row.contact.time, row.contact.place, row.contact.reservationNote]);
/** 버전을 지키는 가짜 서버. down = 요청이 닿지 않음(status 를 주면 그 상태로 거절) · lost = 저장은 됐는데 답을 못 받음(only 를 주면 그 업체만, what 을 주면 그 명령만) · drop = 앞으로 닿지 않을 명령 수 · gate/readGate = 열릴 때까지 저장/목록 답을 붙잡아 둔다. */
async function withServer(...rows: DbSheetLead[]) {
  const db = new Map(rows.map((r) => [r.id, r])), sent: string[] = [];
  const net = { mode: "ok" as "ok" | "down" | "lost", only: "", what: "", drop: 0, status: undefined as number | undefined, gate: null as Promise<void> | null, readGate: null as Promise<void> | null };
  const { store, fire } = setup(async (body) => {
    const b = body as { action: string; id?: string; lead?: DbSheetLead; revision: number; result?: string; date?: string; hour?: number; scheduleNext?: boolean; stage?: DbSheetLead["manualStage"]; first?: string; next?: string; meetingId?: string; channel?: DbSheetLead["channel"]; recording?: DbSheetLead["recording"]; entry?: { date: string; hour: number }; replace?: { date: string; hour: number } | null; remove?: boolean } | undefined;
    const id = b?.lead?.id ?? b?.id ?? "", broken = net.mode !== "ok" && (!net.only || net.only === id) && (!net.what || net.what === b?.action);
    if (broken && net.mode === "down") throw new SheetRequestError("연결 안 됨", undefined, [], undefined, net.status);
    if (!b) { const leads = [...db.values()]; await net.readGate; return { leads }; }
    if (net.drop) { net.drop--; throw new SheetRequestError("연결 안 됨"); }
    sent.push(`${b.action}${b.scheduleNext ? "+next" : ""}`); await net.gate;
    const old = db.get(id)!;
    if (old.revision !== b.revision) throw new SheetRequestError("다른 화면에서 변경되었습니다.", undefined, [], undefined, 409);
    if (old.meetingId && b.lead && booked(b.lead) !== booked(old)) throw new SheetRequestError("미팅은 일정·계약에서 고쳐 주세요.", undefined, [], undefined, 409);
    if (b.action.endsWith("-preview")) return { leads: [], impact: { inflow: 0, contacts: 0, meetings: 0, rows: [] } as never };
    if (b.action === "delete") { db.delete(id); return { leads: [] }; }
    const change: Partial<DbSheetLead> = {
      save: () => ({ ...b.lead, contact: DbSheetLeadInput.parse(b.lead).contact, phone: formatMobilePhone(b.lead!.phone), next: b.scheduleNext ? b.lead!.next : old.next }),
      contact: () => ({ result: b.result as DbSheetLead["result"], next: nextAfter(old, b.result!, b.date!), contact: { ...old.contact, date: b.date! }, ...(b.hour ? { absences: [...(old.absences ?? []), { date: b.date!, hour: b.hour }] } : {}) }),
      "first-date": () => ({ first: b.first }), schedule: () => ({ next: b.next }), stage: () => ({ manualStage: b.stage }), channel: () => ({ channel: b.channel }), recording: () => ({ recording: b.recording }),
      absence: () => {
        const left = (old.absences ?? []).filter((a) => ![b.entry, b.replace].some((x) => x?.date === a.date && x.hour === a.hour));
        return b.remove ? { absences: left } : { absences: [...left, b.entry!], ...(b.replace === undefined ? { next: nextAfter(old, "부재", b.entry!.date) } : {}) };
      },
      meeting: () => ({ meetingId: "m-1", contact: { ...old.contact, registered: true, place: "서버가 채운 장소" } }),
      "link-meeting": () => ({ meetingId: b.meetingId, contact: { ...old.contact, registered: true, meetingDate: "2026-10-30" } }), "unlink-meeting": () => ({ meetingId: null, contact: { ...old.contact, registered: false, meetingDate: "" } }),
    }[b.action]!();
    const row = { ...old, ...change, revision: old.revision + 1 };
    db.set(id, row);
    if (broken) throw new SheetRequestError("연결 안 됨");
    return { leads: [row] };
  });
  store.load(); await settle();
  const type = async (id: string, key: "owner" | "address" | "phone" | "next" | "date" | "first", value: string) => { store.edit(id, key, value); fire(); await settle(); await settle(); await settle(); };
  return { store, db, sent, net, type, row: (id = ID) => store.getState().leads.find((r) => r.id === id)!, failed: () => store.getState().failed };
}

describe("db-sheet-store", () => {
  it("처음 불러오면 목록·공급처가 채워진다", async () => {
    const { store } = setup(async () => ({ leads: [base()] }));
    store.load(); await settle();
    expect(store.getState()).toMatchObject({ loading: false, suppliers: ["가상공급처"] });
    expect(store.getState().leads).toHaveLength(1);
  });

  it("목록을 못 불러온 것은 저장하지 못한 변경이 아니다 — DB 목록이 없는 기수를 일별 기록으로 보낼 때 묻지 않는다", async () => {
    const { store } = setup(async () => { throw new SheetRequestError("아직 준비 중이에요.", "unsupported", [], undefined, 503); });
    store.load(); await settle();
    expect(store.getState()).toMatchObject({ loading: false, error: "아직 준비 중이에요.", errorCode: "unsupported", failed: [], pending: 0 });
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

  it("한 업체 저장이 실패해도 다른 업체는 저장된다 — 멈춘 업체에는 이어질 일을 보내지 않고 입력은 남는다", async () => {
    const { store, db, sent, net, type, row, failed } = await withServer(base(), base({ id: OTHER, company: "샘플상사", phone: "010-0000-0002" }));
    Object.assign(net, { mode: "down", only: ID });
    await type(ID, "owner", "가");
    expect(failed()).toEqual([{ id: ID, message: "연결 안 됨", retry: true, reload: false }]);
    await type(OTHER, "owner", "나");
    expect(db.get(OTHER)!.owner).toBe("나");
    await expect(store.record(ID, "부재", "2026-10-19")).rejects.toThrow("연결 안 됨");
    expect(sent).toEqual(["save"]); // 다른 업체 것만
    expect(row().owner).toBe("가");
    expect(store.getState()).toMatchObject({ pending: 0, error: "" });
    expect(failed()).toHaveLength(1); // 업체마다 하나
    await expect(store.flushAll()).rejects.toThrow("저장하지 못한 업체"); // 떠나기 전 저장도 실패로 끝난다
  });

  it("다시 저장하면 안 된 것이 순서대로 가고, 새로 잡은 다음 연락일도 잃지 않는다", async () => {
    const { store, db, sent, net, type, failed } = await withServer(base());
    net.mode = "down";
    await type(ID, "next", "2026-10-25");
    await store.record(ID, "재통화", "2026-10-18").catch(() => {});
    await store.record(ID, "부재", "2026-10-19").catch(() => {});
    net.mode = "ok";
    await store.flushAll();
    expect(sent).toEqual(["save+next", "contact", "contact"]);
    expect(db.get(ID)).toMatchObject({ next: "2026-10-25", result: "부재", contact: { date: "2026-10-19" } });
    expect(failed()).toEqual([]);
  });

  it("나중에 고친 칸이 저장돼도 앞서 안 된 컨택결과를 가리지 않고 함께 보낸다", async () => {
    const { store, db, sent, net, type, failed } = await withServer(base());
    net.mode = "down";
    await store.record(ID, "부재", "2026-10-19").catch(() => {});
    net.mode = "ok";
    await type(ID, "owner", "가");
    expect(sent).toEqual(["save", "contact"]);
    expect(db.get(ID)).toMatchObject({ owner: "가", result: "부재" });
    expect(failed()).toEqual([]);
  });

  it("다시 보내는 사이 새로 고른 컨택결과를, 앞서 안 된 옛 결과가 덮지 않는다", async () => {
    const { store, db, sent, net, failed } = await withServer(base());
    net.mode = "down"; store.edit(ID, "first", "2026-10-17"); store.edit(ID, "result", "부재"); await settle(); await settle();
    let open = () => {};
    net.mode = "ok"; net.gate = new Promise<void>((r) => { open = r; });
    const again = store.flushAll(); await settle(); // 최초상담일을 다시 보내는 중
    expect(sent).toEqual(["first-date"]);
    store.edit(ID, "result", "재통화"); open(); await again; await settle(); await settle();
    expect(db.get(ID)!.result).toBe("재통화");
    expect(failed()).toEqual([]);
  });
  it("답만 못 받은 저장은 서버에 들어간 것을 확인하고 이어 간다", async () => {
    const { store, db, net, type, failed } = await withServer(base());
    net.mode = "lost";
    await type(ID, "owner", "가");
    expect(failed()).toHaveLength(1);
    net.mode = "ok";
    await type(ID, "address", "가상시 가상로 1");
    expect(db.get(ID)).toMatchObject({ owner: "가", address: "가상시 가상로 1", revision: 3 });
    net.mode = "lost";
    await store.record(ID, "부재", "2026-10-19").catch(() => {});
    net.mode = "ok";
    await type(ID, "owner", "나");
    expect(db.get(ID)).toMatchObject({ owner: "나", result: "부재" });
    expect(failed()).toEqual([]);
  });

  it("다른 화면이 바꾼 업체는 덮어쓰지 않고, 목록을 다시 읽어도 적은 내용을 남긴다", async () => {
    const { store, db, net, type, row, failed } = await withServer(base(), base({ id: OTHER, company: "샘플상사", phone: "010-0000-0002" }));
    db.set(ID, { ...db.get(ID)!, owner: "다른 화면", revision: 2 });
    db.set(OTHER, { ...db.get(OTHER)!, owner: "새 값", revision: 2 });
    await type(ID, "address", "내가 적은 주소");
    expect(failed()).toEqual([{ id: ID, message: "다른 화면에서 변경되었습니다.", retry: false, reload: true }]);
    await store.reload();
    expect(row(OTHER).owner).toBe("새 값");
    expect(row().address).toBe("내가 적은 주소");
    await type(ID, "address", "다시 적은 주소"); // 새 버전을 알게 됐다고 덮어쓰면 안 된다
    expect(db.get(ID)).toMatchObject({ owner: "다른 화면", revision: 2 });
    net.mode = "down";
    store.discard();
    expect(failed()).toEqual([]);
    expect(row().address).toBe("");
  });

  it("값이 틀려 저장하지 못한 업체는 고치면 기다리던 컨택결과까지 이어서 저장된다", async () => {
    const { store, db, sent, type, failed } = await withServer(base());
    await type(ID, "date", "");
    await store.record(ID, "부재", "2026-10-19").catch(() => {});
    expect(sent).toEqual([]);
    expect(failed()).toEqual([{ id: ID, message: "날짜·유입채널·필수 입력값을 확인해 주세요.", retry: false, reload: false }]);
    await expect(store.stage(ID, "장기관리")).rejects.toThrow("날짜·유입채널·필수 입력값을 확인해 주세요."); // 다른 단추도 같은 우리말로 알린다
    await type(ID, "date", "2026-10-18");
    expect(db.get(ID)).toMatchObject({ date: "2026-10-18", result: "부재" });
    expect(failed()).toEqual([]);
  });

  it("앞선 저장을 기다리는 사이에 적은 글은 화면에서 사라지지 않고 모두 저장된다", async () => {
    const { store, db, net, type, row, failed } = await withServer(base(), base({ id: OTHER, company: "샘플상사", phone: "010-0000-0002" }));
    const hold = gate(); net.gate = hold.shut;
    await type(OTHER, "owner", "나");                  // 답이 늦는 중
    store.edit(ID, "result", "재통화"); store.edit(ID, "result", "부재"); await settle(); // 그 뒤에 줄을 선다
    store.edit(ID, "owner", "가");                     // 결과가 저장되기 전에 적기 시작
    const seen = new Set<string>(); store.subscribe(() => seen.add(row().owner));
    hold.open(); for (let i = 0; i < 9; i++) await settle();
    store.edit(ID, "address", "가상시 가상로 1");       // 이어서 다른 칸
    await store.flushAll();
    expect([...seen]).toEqual(["가"]);
    expect(db.get(ID)).toMatchObject({ owner: "가", address: "가상시 가상로 1", result: "부재" });
    expect(failed()).toEqual([]);
  });

  it("예약을 저장하는 사이에 적은 상담메모도 남고, 이어지는 저장이 거절되지 않는다", async () => {
    const { store, db, net, row, failed } = await withServer(base());
    const hold = gate(); net.gate = hold.shut;
    const booking = store.register(ID); await settle();
    store.contact(ID, { ...row().contact, note: "나중에 적은 메모", meetingDate: "2026-10-30" });
    hold.open(); await booking; await store.flushAll();
    expect(db.get(ID)).toMatchObject({ meetingId: "m-1", contact: { note: "나중에 적은 메모", registered: true, meetingDate: "" } });
    expect(failed()).toEqual([]);
  });

  it("목록을 다시 읽는 사이에 저장된 업체는 옛 목록으로 되돌리지 않는다", async () => {
    const { store, net, type, row, failed } = await withServer(base());
    const hold = gate(); net.readGate = hold.shut;
    const again = store.reload(); await settle();
    await type(ID, "owner", "가");
    hold.open(); await again;
    expect(row()).toMatchObject({ owner: "가", revision: 2 });
    await type(ID, "address", "가상시 가상로 1"); // 옛 버전으로 돌아갔으면 여기서 막힌다
    expect(failed()).toEqual([]);
  });

  it("답만 못 받은 현재상태·부재 기록 뒤에도 다음 저장이 막히지 않고, 같은 것을 또 보내지 않는다", async () => {
    const { store, db, net, sent, type, failed } = await withServer(base());
    net.mode = "lost";
    await expect(store.stage(ID, "장기관리")).rejects.toThrow("연결 안 됨"); // 이유는 누른 자리에서 보인다
    net.mode = "ok";
    await store.stage(ID, "장기관리");
    await type(ID, "owner", "가");
    expect(sent).toEqual(["stage", "save"]);
    expect(db.get(ID)).toMatchObject({ manualStage: "장기관리", owner: "가", revision: 3 });
    expect(failed()).toEqual([]);
  });

  it.each([["들어간", "lost"], ["닿지 않은", "down"]] as const)("서버에 %s 저장을 다시 보내는 사이에 더 적은 글도 저장된다", async (_name, mode) => {
    const { store, db, net, type, row, failed } = await withServer(base());
    net.mode = mode; await type(ID, "owner", "가");
    const hold = gate(); net.mode = "ok"; net.readGate = hold.shut;
    const again = store.flushAll(); await settle();     // 들어갔는지 보려고 목록을 읽는 중
    store.edit(ID, "owner", "가나"); hold.open(); await again;
    expect(row().owner).toBe("가나");
    await store.flushAll();
    expect(db.get(ID)!.owner).toBe("가나");
    expect(failed()).toEqual([]);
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
    expect(store.getState().failed).toEqual([]); // 화면이 이유를 직접 보여 주는 작업이라 저장 실패로 세지 않는다
  });

  it("되돌리기는 저장 대기를 버리고 서버 값으로 — 버린 저장의 답이 새로 적은 글을 덮지 않는다", async () => {
    const { store, db, net, type, row } = await withServer(base());
    store.edit(ID, "owner", "임시");
    store.discard();
    expect(store.getState()).toMatchObject({ pending: 0, leads: [{ owner: "가상" }] });
    const hold = gate(); net.gate = hold.shut;
    const saving = type(ID, "owner", "버릴 글"); await settle(); store.discard();
    store.edit(ID, "owner", "새로 적은 글"); hold.open(); await saving; await store.flushAll();
    expect([row().owner, db.get(ID)!.owner]).toEqual(["새로 적은 글", "새로 적은 글"]);
  });
});

describe("다른 기기의 변경을 덮지 않는다", () => {
  it.each([["서버에 안 닿은", "down"], ["들어간", "lost"]] as const)("답을 못 받은(%s) 사이 다른 기기가 고치면 내 것으로 보지 않는다", async (_name, mode) => {
    const { db, net, type, row, failed } = await withServer(base());
    net.mode = mode; await type(ID, "owner", "내 글"); net.mode = "ok";
    db.set(ID, { ...db.get(ID)!, supplier: "다른 기기", revision: db.get(ID)!.revision + 1 });
    await type(ID, "address", "이어 적은 주소");
    expect(db.get(ID)).toMatchObject({ supplier: "다른 기기", address: "" });
    expect(row().address).toBe("이어 적은 주소");
    expect(failed()).toMatchObject([{ id: ID, reload: true }]);
  });
  it("들어간 결과의 답을 못 받은 사이 다른 기기가 또 고쳤으면(버전이 둘 오름) 그 위에 덮지 않는다", async () => {
    const { store, db, net, type, failed } = await withServer(base());
    net.mode = "lost"; await store.record(ID, "부재", TODAY).catch(() => {}); net.mode = "ok";
    db.set(ID, { ...db.get(ID)!, address: "다른 기기", revision: 3 });
    await type(ID, "owner", "내 글");
    expect(db.get(ID)).toMatchObject({ address: "다른 기기", owner: "가상" });
    expect(failed()).toMatchObject([{ reload: true }]);
  });
  it("보내려던 모습이 전부터 그대로였으면, 다른 기기가 다른 칸을 고친 것을 내 것으로 보지 않는다", async () => {
    const { store, db, net, failed } = await withServer(base({ manualStage: "장기관리" }));
    net.mode = "down"; await store.stage(ID, "장기관리").catch(() => {}); net.mode = "ok";
    db.set(ID, { ...db.get(ID)!, owner: "다른 기기", revision: 2 });
    store.edit(ID, "address", "내 주소"); await store.flushAll().catch(() => {});
    expect(db.get(ID)).toMatchObject({ owner: "다른 기기", address: "" });
    expect(failed()).toHaveLength(1);
  });
  it("안 된 컨택결과만 남은 업체도, 목록을 다시 읽은 뒤 다른 기기의 결과를 덮지 않는다", async () => {
    const { store, db, net, failed } = await withServer(base());
    Object.assign(net, { only: ID, mode: "down" }); await store.record(ID, "부재", TODAY).catch(() => {}); // 이 업체의 저장만 끊기고 목록은 읽힌다
    db.set(ID, { ...db.get(ID)!, result: "단순거절", revision: 2 });
    await store.reload(); net.mode = "ok"; await store.flushAll().catch(() => {});
    expect(db.get(ID)).toMatchObject({ result: "단순거절", revision: 2 });
    expect(failed()).toMatchObject([{ reload: true }]);
  });
  it("서버가 거절한 결과는, 다른 기기가 고른 결과가 마침 같아도 내 것으로 보지 않는다", async () => {
    const { store, db, type, failed } = await withServer(base());
    db.set(ID, { ...base({ result: "재통화", address: "다른 기기", revision: 2 }), contact: { ...base().contact, date: TODAY } });
    await store.record(ID, "재통화", TODAY).catch(() => {});
    await type(ID, "owner", "내 글");
    expect(db.get(ID)).toMatchObject({ address: "다른 기기", owner: "가상" });
    expect(failed()).toMatchObject([{ reload: true }]);
  });
  it("안 된 부재를, 다른 기기가 그날 다른 시각에 건 부재와 같은 것으로 보지 않는다", async () => {
    const before = base({ result: "부재", absences: [{ date: TODAY, hour: 9 }], contact: { ...base().contact, date: TODAY } });
    const { store, db, net, failed } = await withServer(before);
    net.mode = "down"; await store.record(ID, "부재", TODAY).catch(() => {}); net.mode = "ok";
    db.set(ID, { ...before, absences: [...before.absences!, { date: TODAY, hour: 11 }], revision: 2 });
    await store.flushAll().catch(() => {});
    expect(failed()).toMatchObject([{ reload: true }]); // 건 시각 13시가 말없이 사라지지 않는다
  });
  it("목록을 다시 읽는 사이에 적은 글도, 다른 기기가 먼저 고친 업체면 덮지 않는다", async () => {
    const { store, db, net, failed } = await withServer(base());
    db.set(ID, base({ address: "다른 기기", revision: 2 }));
    const hold = gate(); net.readGate = hold.shut;
    const again = store.reload(); await settle();
    store.edit(ID, "owner", "읽는 사이 적은 글"); hold.open(); await again; await store.flushAll().catch(() => {});
    expect(db.get(ID)).toMatchObject({ address: "다른 기기", owner: "가상" });
    expect(failed()).toMatchObject([{ reload: true }]);
  });
});

describe("끊겼다 이어질 때의 순서", () => {
  it("앞선 결과가 끊겨도, 바로 이어 고른 결과가 앞지르지 않는다", async () => {
    const { store, db, sent, net, failed } = await withServer(base());
    net.drop = 1;
    await Promise.all([store.record(ID, "재통화", TODAY).catch(() => {}), store.record(ID, "부재", TODAY)]);
    await store.flushAll();
    expect(sent).toEqual(["contact", "contact"]);
    expect(db.get(ID)!.result).toBe("부재");
    expect(failed()).toEqual([]);
  });
  it("앞서 안 된 결과가 또 끊기면 새 결과도 보내지 않는다", async () => {
    const { store, db, net } = await withServer(base());
    net.drop = 2;
    await store.record(ID, "재통화", TODAY).catch(() => {});
    await expect(store.record(ID, "부재", TODAY)).rejects.toThrow("연결 안 됨");
    expect(db.get(ID)!.result).toBe("미컨택");
    await store.flushAll();
    expect(db.get(ID)!.result).toBe("부재");
  });
  it("안 된 결과는 버리지 않고 고른 순서대로 모두 보낸다 — 같은 결과를 다시 골라도 마지막 것이 남는다", async () => {
    const { store, db, sent, net, failed } = await withServer(base());
    net.drop = 2;
    for (const result of ["재통화", "단순거절"]) await store.record(ID, result, TODAY).catch(() => {});
    await store.record(ID, "재통화", TODAY);
    expect(sent).toEqual(["contact", "contact", "contact"]);
    expect(db.get(ID)!.result).toBe("재통화");
    expect(failed()).toEqual([]);
  });
  it("최초상담일은 마지막에 고른 것만 보낸다 — 그사이 안 된 결과 다음에", async () => {
    const { store, db, sent, net, failed } = await withServer(base());
    net.drop = 2;
    store.edit(ID, "first", "2026-10-12"); await store.record(ID, "부재", TODAY).catch(() => {});
    store.edit(ID, "first", "2026-10-15"); for (let i = 0; i < 9; i++) await settle();
    expect(sent).toEqual(["contact", "first-date"]);
    expect(db.get(ID)).toMatchObject({ result: "부재", first: "2026-10-15" });
    expect(failed()).toEqual([]);
  });
  it("서버가 거절한 결과는 또 보내지 않는다 — 다른 결과가 저장되거나 업체를 지우면 안내도 사라진다", async () => {
    const { store, sent, net, type, failed } = await withServer(base());
    const refuse = async () => { Object.assign(net, { mode: "down", status: 400 }); await store.record(ID, "재통화", TODAY).catch(() => {}); net.mode = "ok"; };
    await refuse(); await type(ID, "owner", "가"); store.edit(ID, "first", "2026-10-17"); await settle(); await settle();
    expect(sent).toEqual(["save", "first-date"]); // 다른 저장은 거절된 결과의 안내를 지우지 않는다
    expect(failed()).toMatchObject([{ retry: false }]);
    await store.record(ID, "단순거절", TODAY);
    expect(failed()).toEqual([]);
    await refuse(); expect(failed()).toHaveLength(1);
    const recording = { inflow: true, activities: true };
    await store.recordingPreview(ID, recording, true); await store.configure(ID, recording, true);
    expect(failed()).toEqual([]);
    await store.flushAll();
  });
  it.each([[400, []], [undefined, ["meeting", "contact"]]])("안 된 예약(상태 %s) 뒤에 다른 결과를 고르면 — 거절된 것은 안내까지 접고, 끊긴 것은 먼저 보낸다", async (status, expected) => {
    const { store, sent, net, failed } = await withServer(base());
    Object.assign(net, { mode: "down", status }); await store.register(ID).catch(() => {}); net.mode = "ok";
    expect(failed()).toMatchObject([{ retry: !status }]); sent.length = 0;
    await store.record(ID, "재통화", TODAY);
    expect(failed()).toEqual([]); expect(sent).toEqual(expected.length ? expected : ["contact"]);
  });
  it("예약의 답을 기다리는 사이에 다른 결과를 골랐으면, 거절된 예약의 안내를 남긴다 — 예약이 안 된 것을 아직 모른다", async () => {
    const { store, db, net, failed } = await withServer(base());
    Object.assign(net, { mode: "down", status: 400, what: "meeting" });
    const booking = store.register(ID).catch(() => {}); await store.record(ID, "재통화", TODAY); await booking;
    expect(db.get(ID)).toMatchObject({ result: "재통화", meetingId: null }); expect(failed()).toMatchObject([{ id: ID, retry: false }]);
    await store.record(ID, "단순거절", TODAY); expect(failed()).toEqual([]); // 안내를 본 뒤에 고르면 접는다
  });
  it("기록 설정을 저장하는 사이에 연 미리보기는 저장된 뒤의 버전으로 연다", async () => {
    const { store, net } = await withServer(base());
    const off = { inflow: true, activities: false };
    await store.recordingPreview(ID, off);
    const hold = gate(); net.gate = hold.shut;
    const saving = store.configure(ID, off); await settle();
    const preview = store.recordingPreview(ID, { inflow: true, activities: true }); await settle(); hold.open(); await saving;
    await expect(preview).resolves.toBeDefined();
  });
});

describe("적거나 고른 것이 말없이 바뀌지 않는다", () => {
  it("다시 보내는 사이 고친 값이 들어간 뒤 답을 잃어도, 처음 값으로 되돌리면 그 값이 저장된다", async () => {
    const { store, db, net, type, row, failed } = await withServer(base());
    net.mode = "down"; await type(ID, "owner", "가");
    const hold = gate(); net.mode = "ok"; net.readGate = hold.shut;
    const again = store.flushAll().catch(() => {}); await settle();
    store.edit(ID, "owner", "나"); net.mode = "lost"; hold.open(); await again; // 목록은 이미 읽었고, 「나」 저장의 답을 잃는다
    net.mode = "ok"; net.readGate = null; await type(ID, "owner", "가");
    expect([row().owner, db.get(ID)!.owner, failed()]).toEqual(["가", "가", []]);
  });
  it("컨택결과의 답을 기다리는 사이에 메모를 적어도 기록일은 결과를 적은 날이다 — 이어서 예약하면 그날이 예약일이 된다", async () => {
    const { store, db, net, row } = await withServer(base({ contact: { ...base().contact, date: "2026-10-12" } }));
    const hold = gate(); net.gate = hold.shut;
    const saving = store.record(ID, "재통화", TODAY); await settle();
    store.contact(ID, { ...row().contact, note: "통화하면서 적은 메모" }); hold.open(); await saving; await store.flushAll();
    expect(db.get(ID)!.contact).toMatchObject({ note: "통화하면서 적은 메모", date: TODAY });
  });
  it("새로 잡은 다음 연락일은 다른 저장의 답이 와도, 저장하는 사이 또 바꿔도 남는다", async () => {
    const { store, db, net, row } = await withServer(base());
    const hold = gate(); net.gate = hold.shut;
    const saving = store.record(ID, "재통화", TODAY); await settle();
    store.edit(ID, "next", "2026-11-01"); hold.open(); await saving;
    expect(row().next).toBe("2026-11-01");
    const second = gate(); net.gate = second.shut;
    const flushing = store.flushAll(); await settle();
    store.edit(ID, "next", "2026-11-05"); second.open(); await flushing; await store.flushAll();
    expect([row().next, db.get(ID)!.next]).toEqual(["2026-11-05", "2026-11-05"]);
  });
  it.each(["부재", "단순거절"])("안 된 %s 뒤에 고른 다음 연락일은, 결과를 다시 보내도 서버가 잡는 날로 바뀌지 않는다", async (result) => {
    const { store, db, net, type, row, failed } = await withServer(base());
    net.mode = "down"; await store.record(ID, result, TODAY).catch(() => {}); net.mode = "ok";
    const seen = new Set<string>(); store.subscribe(() => seen.add(row().next));
    await type(ID, "next", TODAY); await store.flushAll();
    expect([...seen]).toEqual([TODAY]); // 되돌리는 사이에도 다른 날짜가 비치지 않는다
    expect(db.get(ID)).toMatchObject({ result, next: TODAY });
    expect(failed()).toEqual([]);
  });
  it("다시 보낸 부재의 답을 또 잃어도, 그 뒤에 고른 다음 연락일은 화면에도 서버에도 그대로다", async () => {
    const { store, db, net, type, row, failed } = await withServer(base());
    Object.assign(net, { mode: "lost", what: "contact" }); await store.record(ID, "부재", TODAY).catch(() => {});
    const seen = new Set<string>(); store.subscribe(() => seen.add(row().next));
    await type(ID, "next", TODAY); expect(failed()).toHaveLength(1);
    net.mode = "ok"; await store.flushAll();
    expect([...seen]).toEqual([TODAY]);
    expect(db.get(ID)).toMatchObject({ result: "부재", next: TODAY });
    expect(failed()).toEqual([]);
  });
  it.each(["결과", "부재 기록"])("앞선 저장을 기다리는 %s 뒤에 고른 다음 연락일이 먼저 저장돼도 고른 날이 남는다", async (what) => {
    const { store, db, net, type, row, failed } = await withServer(base());
    const hold = gate(); net.gate = hold.shut;
    await type(ID, "owner", "가"); // 답이 늦는 중
    const pressed = what === "결과" ? store.record(ID, "부재", TODAY) : store.absence(ID, { date: TODAY, hour: 10 });
    store.edit(ID, "next", TODAY); hold.open(); await pressed;
    expect([row().next, db.get(ID)!.next]).toEqual([TODAY, TODAY]);
    expect(failed()).toEqual([]);
  });
  it("답만 못 받은 부재 기록을 나중에 확인해도, 그 뒤에 고른 다음 연락일이 남는다", async () => {
    const { store, db, net, row, failed } = await withServer(base());
    Object.assign(net, { mode: "lost", what: "absence" });
    const pressed = store.absence(ID, { date: TODAY, hour: 10 }).catch(() => {});
    store.edit(ID, "next", TODAY); await pressed;
    await store.flush(ID);
    expect([row().next, db.get(ID)!.next]).toEqual([TODAY, TODAY]);
    expect(failed()).toEqual([]);
  });
  it("결과를 적기 전에 고른 다음 연락일은 되돌리지 않는다 — 서버가 잡은 날이 남는다", async () => {
    const { store, db, sent, type } = await withServer(base());
    await type(ID, "next", TODAY); await store.record(ID, "부재", TODAY);
    expect(sent).toEqual(["save+next", "contact"]);
    expect(db.get(ID)!.next).toBe("2026-10-20");
  });
  it("안 된 부재 뒤에 다른 결과를 골라도 부재의 건 시각은 남는다", async () => {
    const { store, db, sent, net } = await withServer(base());
    net.mode = "down"; await store.record(ID, "부재", TODAY).catch(() => {}); net.mode = "ok";
    await store.record(ID, "재통화", TODAY);
    expect(sent).toEqual(["contact", "contact"]);
    expect(db.get(ID)).toMatchObject({ result: "재통화", absences: [{ date: TODAY, hour: 13 }] });
  });
  it.each(["답을 기다리는 사이", "안 된 뒤"])("최초상담일을 고르고 %s 원래 날로 되돌리면 원래 날이 남는다", async (when) => {
    const { store, db, net, failed } = await withServer(base({ first: "2026-10-12" }));
    if (when === "안 된 뒤") net.mode = "down";
    store.edit(ID, "first", "2026-10-15"); if (when === "안 된 뒤") await settle();
    net.mode = "ok"; store.edit(ID, "first", "2026-10-12"); await store.flushAll();
    expect(db.get(ID)!.first).toBe("2026-10-12");
    expect(failed()).toEqual([]);
  });
  it("최초상담일을 잇달아 고르다 처음 고른 날로 돌아가면 그날이 남는다", async () => {
    const { store, db, net, row } = await withServer(base({ first: "2026-10-12" }));
    const one = gate(), two = gate(); net.gate = one.shut;
    store.edit(ID, "first", "2026-10-15"); await settle(); store.edit(ID, "first", "2026-10-16");
    net.gate = two.shut; one.open(); for (let i = 0; i < 5; i++) await settle();
    expect(row().first).toBe("2026-10-15"); // 15일은 저장됐고 16일은 가는 중
    store.edit(ID, "first", "2026-10-15"); two.open(); await store.flushAll();
    expect(db.get(ID)!.first).toBe("2026-10-15");
  });
  it("목록을 다시 읽는 사이에 적은 글은 남아서 저장된다", async () => {
    const { store, db, net, row } = await withServer(base());
    const hold = gate(); net.readGate = hold.shut;
    const again = store.reload(); await settle();
    store.edit(ID, "owner", "읽는 사이 적은 글"); hold.open(); await again;
    expect(row().owner).toBe("읽는 사이 적은 글");
    await store.flushAll();
    expect(db.get(ID)!.owner).toBe("읽는 사이 적은 글");
  });
});

describe("미팅이 이어지거나 풀릴 때", () => {
  const linked = (meetingDate: string) => base({ meetingId: "m-1", contact: { ...base().contact, registered: true, meetingDate } });
  it("미팅에서 온 칸이 달라져 거절된 상담메모는, 목록을 다시 읽으면 저절로 저장된다", async () => {
    const { store, db, row, failed } = await withServer(linked("2026-10-28"));
    db.set(ID, { ...linked("2026-10-30"), revision: 1 }); // 이어진 미팅을 고치면 줄의 버전은 그대로고 보이는 칸만 바뀐다
    store.contact(ID, { ...row().contact, note: "이어서 적은 메모" });
    await store.reload(); for (let i = 0; i < 5; i++) await settle();
    expect(db.get(ID)!.contact).toMatchObject({ note: "이어서 적은 메모", meetingDate: "2026-10-30" });
    expect(failed()).toEqual([]);
  });
  it("미팅을 푸는 사이에 메모를 적어도 미팅의 날짜가 업체 줄에 남지 않는다", async () => {
    const { store, db, net, row } = await withServer(linked("2026-10-28"));
    const hold = gate(); net.gate = hold.shut;
    const unlinking = store.linkMeeting(ID, null); await settle();
    store.contact(ID, { ...row().contact, note: "풀면서 적은 메모" }); hold.open(); await unlinking; await store.flushAll();
    expect(db.get(ID)).toMatchObject({ meetingId: null, contact: { note: "풀면서 적은 메모", meetingDate: "", registered: false } });
  });
  it("답만 못 받은 예약 뒤에 적은 메모는, 예약으로 바뀐 칸을 읽은 다음 그 위에 저장된다", async () => {
    const { store, db, net, row, failed } = await withServer(base());
    net.mode = "lost"; await store.register(ID).catch(() => {}); net.mode = "ok";
    store.contact(ID, { ...row().contact, note: "이어 적은 메모" }); await store.flushAll();
    expect(db.get(ID)).toMatchObject({ meetingId: "m-1", contact: { note: "이어 적은 메모", place: "서버가 채운 장소" } });
    expect(failed()).toEqual([]);
  });
  it("이어진 업체의 유형을 바꾸는 사이에 적은 글도, 바뀐 유형 위에 저장된다", async () => {
    const { store, db, net, failed } = await withServer(linked("2026-10-28"));
    const hold = gate(); net.gate = hold.shut;
    const moving = store.changeChannel(ID, "직접생산"); await settle();
    store.edit(ID, "owner", "바꾸면서 적은 글"); hold.open(); await moving; await store.flushAll();
    expect(db.get(ID)).toMatchObject({ channel: "직접생산", owner: "바꾸면서 적은 글" });
    expect(failed()).toEqual([]);
  });
  it("앞선 저장을 기다리는 동안에도 예약 중으로 알린다", async () => {
    const { store, net, type } = await withServer(base());
    const hold = gate(); net.gate = hold.shut;
    const saving = type(ID, "owner", "가"); await settle();
    const booking = store.register(ID); expect(store.getState().booking).toEqual([ID]);
    hold.open(); await saving; await booking; expect(store.getState().booking).toEqual([]);
  });
  it("예약을 보내는 동안만 그 업체를 알린다 — 다시 보낼 때도 같다", async () => {
    const { store, net } = await withServer(base());
    net.mode = "down"; const first = store.register(ID).catch(() => {}); await settle();
    await first; expect(store.getState().booking).toEqual([]);
    const hold = gate(); Object.assign(net, { mode: "ok", gate: hold.shut });
    const again = store.flushAll(); await settle(); expect(store.getState().booking).toEqual([ID]);
    hold.open(); await again; expect(store.getState().booking).toEqual([]);
  });
  const ready = () => base({ contact: { ...base().contact, meetingDate: "2026-10-28", time: "10:00", reservationNote: "처음 비고" } });
  const dropped = "예시상사 미팅이 먼저 잡혀, 그 뒤에 고친 값은 저장되지 않았어요. 지금 값을 보고 다시 고쳐 주세요.";
  it("답만 못 받은 예약 뒤에 고친 미팅 날짜는, 예약된 값으로 바뀌었다고 알린다 — 말없이 되돌리지 않는다", async () => {
    const { store, db, net, row, failed } = await withServer(ready());
    net.mode = "lost"; await store.register(ID).catch(() => {}); net.mode = "ok";
    store.contact(ID, { ...row().contact, meetingDate: "2026-11-02", note: "이어 적은 메모" }); await store.flushAll();
    expect(row().contact).toMatchObject({ meetingDate: "2026-10-28", note: "이어 적은 메모" });
    expect(db.get(ID)!.contact).toMatchObject({ meetingDate: "2026-10-28", note: "이어 적은 메모" });
    expect(store.getState().notice).toBe(dropped); expect(failed()).toEqual([]);
  });
  const edits: Record<string, Partial<DbSheetLead["contact"]>> = {
    "확인한 업체명을": { companyName: "고친 이름" }, "미팅 시간을": { time: "16:00" }, "예약비고를": { reservationNote: "고친 비고" }, "업체정보를": { ci: { ...base().contact.ci, 소재지: "고친 소재지" } },
    "상담메모를": { note: "적은 메모" }, "미팅 날짜를 그 미팅과 같게": { meetingDate: "2026-10-30" },
  };
  it.each([
    ["예약", "공급처 유형을", dropped], ["예약", "예약비고를", dropped],
    ["연결", "확인한 업체명을", dropped], ["연결", "미팅 시간을", dropped], ["연결", "예약비고를", dropped], ["연결", "업체정보를", dropped],
    ["예약", "상담메모를", ""], ["연결", "상담메모를", ""], ["연결", "미팅 날짜를 그 미팅과 같게", ""], ["재통화", "예약비고를", ""],
  ])("%s 답을 기다리는 사이 %s 고치면 — 미팅의 값에 밀려 빠질 때만 알린다", async (how, what, notice) => {
    const { store, net, row } = await withServer(ready());
    const hold = gate(); net.gate = hold.shut;
    const going = how === "예약" ? store.register(ID) : how === "연결" ? store.linkMeeting(ID, "m-2") : store.record(ID, how, TODAY); await settle();
    store.edit(ID, "owner", "고친 대표");
    if (edits[what]) store.contact(ID, { ...row().contact, ...edits[what] }); else store.edit(ID, "channel", "현수막");
    hold.open(); await going; await store.flushAll();
    expect(store.getState().notice).toBe(notice); expect(row().owner).toBe("고친 대표");
    if (!notice) expect(row().contact).toMatchObject(edits[what]!);
  });
  it("나중에 생긴 칸이 없는 옛 줄도, 예약하는 사이 상담메모만 적었으면 알리지 않는다", async () => {
    const { ci, companyName, ...old } = ready().contact; expect([ci.이메일, companyName]).toEqual(["", ""]);
    const { store, net, row } = await withServer(base({ contact: { ...old, ci: { 소재지: "가상시 1" } } as DbSheetLead["contact"] }));
    const hold = gate(); net.gate = hold.shut;
    store.contact(ID, { ...row().contact, time: "11:00" }); const going = store.register(ID); await settle();
    store.contact(ID, { ...row().contact, note: "적은 메모" }); hold.open(); await going; await store.flushAll();
    expect(store.getState().notice).toBe(""); expect(row().contact).toMatchObject({ registered: true, note: "적은 메모" });
  });
  it.each(["미팅 날짜를 고치면", "「무시하고 이동」하면"])("안 된 결과를 다시 보내는 사이 %s, 그다음 차례이던 예약은 보내지 않는다", async (what) => {
    const { store, db, net, sent, row } = await withServer(ready());
    net.mode = "down"; await store.record(ID, "재통화", TODAY).catch(() => {}); await store.register(ID).catch(() => {});
    const hold = gate(); Object.assign(net, { mode: "ok", gate: hold.shut });
    const again = store.flushAll().catch(() => {}); await settle(); expect(sent).toEqual(["contact"]);
    if (what.startsWith("미팅")) store.contact(ID, { ...row().contact, meetingDate: "2026-11-02" }); else store.discard();
    hold.open(); await again; await store.flushAll();
    expect(sent).not.toContain("meeting"); expect(db.get(ID)).toMatchObject({ result: "재통화", meetingId: null });
  });
  it("안 된 예약은 미팅 날짜를 지우면 접힌다 — 안내도 함께 사라지고 다시 보내지 않는다", async () => {
    const { store, db, net, row, failed } = await withServer(base({ contact: { ...base().contact, meetingDate: "2026-10-30", time: "10:00" } }));
    net.mode = "down"; await store.register(ID).catch(() => {}); net.mode = "ok";
    expect(failed()).toHaveLength(1);
    store.contact(ID, { ...row().contact, meetingDate: "" });
    expect(failed()).toEqual([]);
    await store.flushAll();
    expect(db.get(ID)!.meetingId).toBeNull();
  });
});

describe("답만 못 받은 내 저장을 다른 화면의 변경으로 보지 않는다", () => {
  it("현재상태 뒤의 미팅 연결", async () => {
    const { store, db, sent, net } = await withServer(base());
    net.mode = "lost"; await store.stage(ID, "장기관리").catch(() => {}); net.mode = "ok";
    await store.linkMeeting(ID, "m-2");
    expect(sent).toEqual(["stage", "link-meeting"]);
    expect(db.get(ID)).toMatchObject({ manualStage: "장기관리", meetingId: "m-2" });
  });
  it("현재상태 뒤에 여는 유입·삭제 미리보기", async () => {
    const { store, net } = await withServer(base());
    net.mode = "lost"; await store.stage(ID, "장기관리").catch(() => {}); net.mode = "ok";
    await expect(store.recordingPreview(ID, { inflow: true, activities: true }, true)).resolves.toBeDefined();
  });
  it("서버가 줄표를 넣어 저장한 전화번호", async () => {
    const { db, net, type, failed } = await withServer(base());
    net.mode = "lost"; await type(ID, "phone", "01000000003"); net.mode = "ok";
    await type(ID, "address", "가상시 가상로 1");
    expect(db.get(ID)).toMatchObject({ phone: "010-0000-0003", address: "가상시 가상로 1" });
    expect(failed()).toEqual([]);
  });
  it("AS 칸이 생기기 전의 줄, 업체정보 칸의 순서가 달라져 돌아온 줄", async () => {
    const { asReceived: _received, asNote: _note, ...old } = base();
    const { db, net, type, failed } = await withServer(old as DbSheetLead);
    net.mode = "lost"; await type(ID, "owner", "가"); net.mode = "ok";
    const { ci, ...contact } = db.get(ID)!.contact;
    db.set(ID, { ...db.get(ID)!, asReceived: false, asNote: "", contact: { ...contact, ci: Object.fromEntries(Object.entries(ci).reverse()) as typeof ci } });
    await type(ID, "address", "가상시 가상로 1");
    expect(db.get(ID)).toMatchObject({ owner: "가", address: "가상시 가상로 1" });
    expect(failed()).toEqual([]);
  });
});
it("로그인이 풀린 동안 안 된 것은 다시 로그인한 뒤 「다시 저장」으로 간다", async () => {
  const { store, db, net, failed } = await withServer(base());
  Object.assign(net, { mode: "down", status: 401 }); await store.record(ID, "부재", TODAY).catch(() => {});
  expect(failed()).toMatchObject([{ retry: true, reload: false }]);
  net.mode = "ok"; await store.flushAll();
  expect(db.get(ID)!.result).toBe("부재");
  expect(failed()).toEqual([]);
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
    expect(store.getState()).toMatchObject({ error: "", failed: [{ id: ID, message: "합성 저장 실패", retry: true }] });
  });
  it("안 된 부재를 「다시 저장」하면 누른 순간의 시각을 남기고 그때 알린다", async () => {
    let now = 13;
    const { store, sent, server, called } = await open({}, { callHour: () => now });
    server.fail = true; store.edit(ID, "result", "부재"); await settle(); now = 16;
    await store.flushAll();
    expect(sent.at(-1)).toMatchObject({ action: "contact", id: ID, result: "부재", hour: 13 });
    expect(store.getState()).toMatchObject({ failed: [], called: { id: ID, hour: 13 } });
  });
  it("답을 못 받은 부재의 시각은, 글을 먼저 이어 저장해도 「전부터 있던 시각」이 되지 않는다", async () => {
    const { store, net, type } = await withServer(base({ absences: [{ date: today, hour: 9 }] }));
    net.mode = "lost"; store.edit(ID, "result", "부재"); await settle(); await settle(); net.mode = "ok";
    await type(ID, "owner", "가"); await store.flushAll();
    expect(store.getState().called).toMatchObject({ hour: 13, kept: [9] });
  });
  it.each([
    ["들어간", "lost", 10, [], [10]], ["닿지 않은", "down", 10, [], [10]], ["들어간", "lost", null, [], []], ["닿지 않은", "down", null, [], []],
    ["들어간", "lost", 9, [9], [9]], ["들어간", "lost", null, [9], [9]],
  ] as const)("답을 못 받은(서버에 %s) 11시 다음에 고르면 11시도 13시도 남지 않는다 — %s, %s시, 전부터 %j", async (_name, mode, next, kept, left) => {
    const { store, db, net } = await withServer(base({ absences: kept.map((hour) => ({ date: today, hour })) }));
    store.edit(ID, "result", "부재"); await settle();
    const notice = store.getState().called!; expect(notice.hour).toBe(13);
    net.mode = mode; await expect(store.changeCalled(notice, 13, 11)).rejects.toThrow("연결 안 됨"); net.mode = "ok";
    await store.changeCalled(notice, 13, next);
    expect(db.get(ID)!.absences!.map((a) => a.hour)).toEqual([...left]);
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
