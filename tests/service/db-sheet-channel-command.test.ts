/** DB 목록 「channel」 명령 — 받는 값 검사, 옮긴 일별 칸·미팅마다 시트 미러를 건다(2026-12-07). 가상 값만. */
import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  changeDbSheetChannel: vi.fn(), queueSalesRowSync: vi.fn(), queueDbSheetProductionSync: vi.fn(), queueMeetingSheetSync: vi.fn(),
}));
vi.mock("@/repo/db/db-sheet", () => ({ changeDbSheetChannel: m.changeDbSheetChannel, listDbSheetSuppliers: vi.fn(), listDbSheetTrash: vi.fn() }));
vi.mock("@/service/sales-write", () => ({ queueSalesRowSync: m.queueSalesRowSync }));
vi.mock("@/service/db-sheet-sync", () => ({ queueDbSheetProductionSync: m.queueDbSheetProductionSync }));
vi.mock("@/service/meetings-write", () => ({ queueMeetingSheetSync: m.queueMeetingSheetSync }));
vi.mock("@/service/db-sheet-status", () => ({ loadDbSheetWorkProjector: async () => (rows: unknown[]) => rows, projectDbSheetWorkStatus: (_: unknown, rows: unknown[]) => rows }));
vi.mock("@/repo/users", () => ({ findUserByEmail: vi.fn() }));
import { DbSheetCommand, executeDbSheet } from "@/service/db-sheet";
import { DbSheetLeadInput } from "@/types/db-sheet";

const ctx = { spreadsheetId: "sheet-synthetic", cohort: "연습", email: "owner@example.test" };
const ID = "00000000-0000-4000-8000-0000000000c1";
beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); });

it("accepts only a known channel with id·revision", () => {
  expect(DbSheetCommand.parse({ action: "channel", id: ID, revision: 3, channel: "직접생산" })).toMatchObject({ action: "channel", channel: "직접생산" });
  expect(() => DbSheetCommand.parse({ action: "channel", id: ID, revision: 3, channel: "없는유형" })).toThrow();
  expect(() => DbSheetCommand.parse({ action: "channel", id: ID, channel: "직접생산" })).toThrow();
});

it("queues every moved sales row and every moved meeting for the sheet mirror", async () => {
  m.changeDbSheetChannel.mockResolvedValue({
    lead: { ...DbSheetLeadInput.parse({ id: ID, date: "2026-12-01", channel: "직접생산", company: "합성상사" }), revision: 4, _recorded: { inflow: true, contacts: [], meeting: true } },
    changedSales: [{ date: "2026-12-01", channel: "매입DB" }, { date: "2026-12-01", channel: "직접생산" }, { date: "2026-12-03", channel: "직접생산" }],
    movedMeetingIds: ["meeting-a", "meeting-b"],
    impact: { inflow: 0, contacts: 0, meetings: 0, rows: [] },
  });
  const out = await executeDbSheet(ctx, DbSheetCommand.parse({ action: "channel", id: ID, revision: 3, channel: "직접생산" }));
  expect(m.changeDbSheetChannel).toHaveBeenCalledWith(ctx, ID, "직접생산", 3);
  expect(m.queueSalesRowSync.mock.calls.map((c) => `${c[1]}:${c[2]}`)).toEqual(["2026-12-01:매입DB", "2026-12-01:직접생산", "2026-12-03:직접생산"]);
  expect(m.queueDbSheetProductionSync.mock.calls.map((c) => c[1])).toEqual(["2026-12-01", "2026-12-03"]);
  expect(m.queueMeetingSheetSync.mock.calls.map((c) => c[1])).toEqual(["meeting-a", "meeting-b"]);
  expect(out.leads).toEqual([expect.objectContaining({ id: ID, channel: "직접생산", revision: 4 })]);
  expect(out.leads[0]).not.toHaveProperty("_recorded");
});
