/**
 * 계약 메모 한 칸 — 일정·계약 「메모」(미팅 계약조건) ↔ 실무/수납 「계약 메모」(계약비고). 업체·메모는 가상.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContractPayment, Meeting } from "@/types";

const findContractRow = vi.fn();
const persistContractRow = vi.fn();
const getMeetingRecord = vi.fn();
const patchMeetingRecord = vi.fn();
const listAllMeetingsRecord = vi.fn();

vi.mock("@/repo/contract-row-lookup", () => ({ findContractRow: (...a: unknown[]) => findContractRow(...a) }));
vi.mock("@/repo/db/contracts-clear", () => ({ persistContractRow: (...a: unknown[]) => persistContractRow(...a) }));
vi.mock("@/repo/contract-sheet-sync", () => ({ queueContractRowSync: () => {} }));
vi.mock("@/service/meetings-write", () => ({
  getMeetingRecord: (...a: unknown[]) => getMeetingRecord(...a),
  patchMeetingRecord: (...a: unknown[]) => patchMeetingRecord(...a),
  listAllMeetingsRecord: (...a: unknown[]) => listAllMeetingsRecord(...a),
}));
vi.mock("@/service/contract-payment", () => ({ resolveSheetWithSyncDb: vi.fn() }));

const { syncContractMemo, syncMeetingMemo, withMeetingTerms } = await import("@/service/contract-memo-sync");

const ctx = { spreadsheetId: "s1", cohort: "15", email: "t@example.com" };
const cp = (p: Partial<ContractPayment>) => ({ row: 5, 계약비고: "", linkedMeetingId: "m1", ...p }) as ContractPayment;
const meeting = (p: Partial<Meeting>) => ({ id: "m1", 계약조건: "", ...p }) as Meeting;

beforeEach(() => vi.clearAllMocks());

describe("일정·계약 → 실무/수납", () => {
  it("연결된 계약 행의 계약 메모를 같은 글로", async () => {
    findContractRow.mockResolvedValue(5);
    expect(await syncContractMemo("s1", { meetingId: "m1", 계약일: "2026-12-16", 업체명: "가나상회" }, " 수임비 없음. 6% ")).toEqual({ row: 5 });
    expect(persistContractRow).toHaveBeenCalledWith("s1", 5, { 계약비고: "수임비 없음. 6%" }, { syncDb: true });
  });
  it("계약 행이 없으면 아무것도 안 쓴다", async () => {
    findContractRow.mockResolvedValue(null);
    expect(await syncContractMemo("s1", { 계약일: "2026-12-16", 업체명: "가나상회" }, "x")).toBeNull();
    expect(persistContractRow).not.toHaveBeenCalled();
  });
});

describe("실무/수납 → 일정·계약", () => {
  it("다를 때만 미팅 메모를 바꾼다", async () => {
    getMeetingRecord.mockResolvedValue(meeting({ 계약조건: "옛 메모" }));
    await syncMeetingMemo(ctx, cp({ 계약비고: "새 메모" }));
    expect(patchMeetingRecord).toHaveBeenCalledWith(ctx, "m1", { 계약조건: "새 메모" });
  });
  it("같으면 안 쓴다(자동 저장마다 쓰지 않게)", async () => {
    getMeetingRecord.mockResolvedValue(meeting({ 계약조건: "같은 메모" }));
    await syncMeetingMemo(ctx, cp({ 계약비고: "같은 메모 " }));
    expect(patchMeetingRecord).not.toHaveBeenCalled();
  });
  it("빈 메모·직접 추가 업체(manual:)는 미팅을 건드리지 않는다", async () => {
    await syncMeetingMemo(ctx, cp({ 계약비고: "" }));
    await syncMeetingMemo(ctx, cp({ 계약비고: "메모", linkedMeetingId: "manual:abc" }));
    expect(getMeetingRecord).not.toHaveBeenCalled();
    expect(patchMeetingRecord).not.toHaveBeenCalled();
  });
});

describe("예전 계약 — 목록에 미팅 메모를 실어 보낸다", () => {
  it("계약 메모가 빈 연결 계약에만 계약조건을 싣는다", async () => {
    listAllMeetingsRecord.mockResolvedValue([meeting({ 계약조건: "수임비 없음. 6%" }), meeting({ id: "m2", 계약조건: "다른 메모" })]);
    const rows = await withMeetingTerms(ctx, [cp({}), cp({ row: 6, linkedMeetingId: "m2", 계약비고: "내 메모" }), cp({ row: 7, linkedMeetingId: "manual:x" })]);
    expect(rows.map((r) => r.계약조건)).toEqual(["수임비 없음. 6%", undefined, undefined]);
  });
  it("실을 게 없으면 미팅을 읽지 않는다", async () => {
    await withMeetingTerms(ctx, [cp({ 계약비고: "내 메모" })]);
    expect(listAllMeetingsRecord).not.toHaveBeenCalled();
  });
});
