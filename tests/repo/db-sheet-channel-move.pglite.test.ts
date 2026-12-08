/** 미팅이 잡힌 DB 의 유형 바꾸기(2026-12-07, ADR-0040 후속) — 실제 저장소 + 합성 PostgreSQL. 실제 이름·전화 없음. */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, it, expect, vi, describe } from "vitest";
import { DbSheetLeadInput } from "@/types/db-sheet";
import { Meeting } from "@/types/meeting";
const fixture = vi.hoisted(() => ({ db: null as PGlite | null }));
vi.mock("@/repo/db/client", () => ({ dbEnabled: () => true, getDbPool: () => ({ query, connect: async () => ({ query, release() {} }) }) }));
async function query(sql: string, params: unknown[] = []) { const r = await fixture.db!.query(sql, params); return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length }; }
import { listDbSheet, saveDbSheetLead, registerDbSheetMeeting, changeDbSheetChannel, DbSheetConflict } from "@/repo/db/db-sheet";
const ctx = { spreadsheetId: "channel-move-synthetic", cohort: "fixture", email: "channel@example.test" };
let serial = 0;
const input = (date: string) => DbSheetLeadInput.parse({ id: randomUUID(), date, channel: "매입DB", supplier: "합성공급", company: "합성 유형 " + (++serial), phone: "010-0000-" + String(serial).padStart(4, "0") });
const get = async (id: string) => (await listDbSheet(ctx)).find(x => x.id === id)!;
const sales = async (key: string) => ((await query("select payload from sheet_rows where spreadsheet_id=$1 and tab='sales' and row_key=$2", [ctx.spreadsheetId, key])).rows[0] as { payload: Record<string, number> } | undefined)?.payload ?? {};
const meeting = async (id: string) => (await query("select payload,mirror_pending from sheet_rows where spreadsheet_id=$1 and tab='meetings' and row_key=$2", [ctx.spreadsheetId, id])).rows[0] as { payload: Record<string, unknown>; mirror_pending: boolean };
async function rawMeeting(extra: Record<string, unknown>) {
  const m = { ...Meeting.parse({ id: randomUUID(), 예약일: "2027-08-06", 예약시각: "10:00", 미팅날짜: "2027-08-12", 미팅시간: "15:00", channel: "매입DB", 업체명: "합성 다른 업체", 장소: "사무실" }), ...extra };
  await query("insert into sheet_rows(cohort,email,spreadsheet_id,tab,row_key,payload) values($1,$2,$3,'meetings',$4,$5::jsonb)", [ctx.cohort, ctx.email, ctx.spreadsheetId, m.id, JSON.stringify(m)]);
  return m.id as string;
}
async function booked(date: string, reserved: string) {
  let lead = (await saveDbSheetLead(ctx, input(date), null)).lead;
  const m = Meeting.parse({ id: "ignored", 예약일: reserved, 예약시각: "09:00", 미팅날짜: "2027-08-10", 미팅시간: "14:00", channel: lead.channel, 업체명: lead.company, 장소: "합성 장소" });
  lead = (await registerDbSheetMeeting(ctx, lead.id, m, lead.revision)).lead;
  return lead;
}
beforeAll(async () => {
  fixture.db = new PGlite();
  await fixture.db.exec(`create table sheet_rows(cohort text,email text,spreadsheet_id text,tab text,row_key text,payload jsonb,mirror_pending boolean default false,updated_at timestamptz default now(),unique(spreadsheet_id,tab,row_key));`);
  await fixture.db.exec(readFileSync("lib/repo/db/migrations/0008_db_sheet.sql", "utf8"));
  const { lockedMeetingCounts } = await import("@/repo/db/sales-meeting-counts"); await lockedMeetingCounts({ query } as never, ctx.spreadsheetId);
}, 60000);
afterAll(async () => { await fixture.db?.close(); });

describe("미팅이 잡힌 DB 유형 바꾸기", () => {
  it("moves the lead, its whole meeting lineage, inflow·contact·production and meeting counts in one command", async () => {
    let lead = await booked("2027-08-01", "2027-08-05");
    const first = lead.meetingId!;
    // 일정 변경으로 이어진 새 미팅(계보) · 지운 계보 행 · 같은 날 다른 업체 미팅
    const child = await rawMeeting({ 예약일: "2027-08-07", previousMeetingId: first, 업체명: lead.company });
    const cleared = await rawMeeting({ 예약일: "2027-08-07", previousMeetingId: child, _cleared: true });
    const unrelated = await rawMeeting({ 예약일: "2027-08-05" });
    lead = (await listDbSheet(ctx)).find(x => x.id === lead.id)!;
    expect(await sales("2027-08-01:매입DB")).toMatchObject({ inflow: 1, _dbSheetInflow: 1 });
    expect(await sales("2027-08-05:매입DB")).toMatchObject({ contactProgress: 1, meetingReservation: 1 });

    const out = await changeDbSheetChannel(ctx, lead.id, "직접생산", lead.revision);
    expect(out.lead).toMatchObject({ channel: "직접생산", meetingId: first });
    expect(out.movedMeetingIds.sort()).toEqual([first, child].sort());
    expect(out.changedSales).toEqual(expect.arrayContaining([
      { date: "2027-08-01", channel: "매입DB" }, { date: "2027-08-01", channel: "직접생산" },
      { date: "2027-08-05", channel: "매입DB" }, { date: "2027-08-05", channel: "직접생산" },
      { date: "2027-08-07", channel: "매입DB" }, { date: "2027-08-07", channel: "직접생산" },
    ]));
    // 유입·컨택(이 DB 기여분)은 새 유형으로, 생산=유입 채널은 생산도
    expect(await sales("2027-08-01:매입DB")).toMatchObject({ inflow: 0, _dbSheetInflow: 0 });
    expect(await sales("2027-08-01:직접생산")).toMatchObject({ inflow: 1, production: 1, _dbSheetInflow: 1 });
    expect(await sales("2027-08-05:매입DB")).toMatchObject({ contactProgress: 0, _dbSheetContacts: 0 });
    expect(await sales("2027-08-05:직접생산")).toMatchObject({ contactProgress: 1, _dbSheetContacts: 1 });
    // 미팅예약은 카드 수로 다시 센다 — 다른 업체 미팅은 옛 유형에 남는다
    expect((await sales("2027-08-05:매입DB")).meetingReservation).toBe(1);
    expect((await sales("2027-08-05:직접생산")).meetingReservation).toBe(1);
    expect((await sales("2027-08-07:매입DB")).meetingReservation).toBe(0);
    expect((await sales("2027-08-07:직접생산")).meetingReservation).toBe(1);
    expect(out.impact?.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ date: "2027-08-05", channel: "매입DB", meetings: -1 }),
      expect.objectContaining({ date: "2027-08-07", channel: "직접생산", meetings: 1 }),
    ]));
    // 계보 미팅만 유형이 바뀌고 시트 미러 대기로 표시된다
    expect(await meeting(first)).toMatchObject({ payload: { channel: "직접생산" }, mirror_pending: true });
    expect(await meeting(child)).toMatchObject({ payload: { channel: "직접생산" }, mirror_pending: true });
    expect((await meeting(cleared)).payload.channel).toBe("매입DB");
    expect((await meeting(unrelated)).payload.channel).toBe("매입DB");
    // 다시 읽어도 같고, 이어서 일반 저장도 된다(옛 리비전은 거절)
    const reread = await get(lead.id);
    expect(reread).toMatchObject({ channel: "직접생산", meetingId: first, revision: out.lead.revision });
    await expect(changeDbSheetChannel(ctx, lead.id, "현수막", lead.revision)).rejects.toBeInstanceOf(DbSheetConflict);
    const saved = await saveDbSheetLead(ctx, { ...reread, supplier: "합성공급2" }, reread.revision);
    expect(saved.lead).toMatchObject({ channel: "직접생산", supplier: "합성공급2" });
  });

  it("same channel changes nothing; unknown channel is refused", async () => {
    const lead = await booked("2027-09-01", "2027-09-02");
    const before = JSON.stringify((await query("select row_key,payload from sheet_rows where spreadsheet_id=$1 order by tab,row_key", [ctx.spreadsheetId])).rows);
    const out = await changeDbSheetChannel(ctx, lead.id, "매입DB", lead.revision);
    expect(out).toMatchObject({ changedSales: [], movedMeetingIds: [] });
    expect(out.lead.revision).toBe(lead.revision);
    expect(JSON.stringify((await query("select row_key,payload from sheet_rows where spreadsheet_id=$1 order by tab,row_key", [ctx.spreadsheetId])).rows)).toBe(before);
    await expect(changeDbSheetChannel(ctx, lead.id, "없는유형", lead.revision)).rejects.toThrow();
  });
});
