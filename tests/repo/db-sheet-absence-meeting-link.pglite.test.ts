/** 부재 기록 · 따로 잡은 미팅 연결(2026-10-23 belie) — 실제 저장소 + 합성 PostgreSQL. 실제 이름·전화 없음. */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, it, expect, vi, describe } from "vitest";
import { DbSheetLeadInput, dbSheetAbsenceHint, dbSheetCallHour, isSimilarDbSheetCompany } from "@/types/db-sheet";
import { Meeting } from "@/types/meeting";
import { buildRecontactLeads } from "@/lib/analytics/dashboard-follow-ups";
const fixture = vi.hoisted(() => ({ db: null as PGlite | null }));
vi.mock("@/repo/db/client", () => ({ dbEnabled: () => true, getDbPool: () => ({ query, connect: async () => ({ query, release() {} }) }) }));
vi.mock("@/util/week", async (original) => ({ ...(await original<typeof import("@/util/week")>()), todayKST: () => "2027-05-10" }));
async function query(sql: string, params: unknown[] = []) { const r = await fixture.db!.query(sql, params); return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length }; }
import {
  listDbSheet, saveDbSheetLead, saveDbSheetContact, scheduleDbSheetContact, addDbSheetAbsence, removeDbSheetAbsence, setDbSheetManualStage,
  setDbSheetFirstDate, changeDbSheetRecording, changeDbSheetInflow, deleteDbSheetLead, restoreDbSheetTrash,
  listDbSheetMeetingCandidates, linkDbSheetMeeting, unlinkDbSheetMeeting, DbSheetConflict, DbSheetOperationBlocked,
} from "@/repo/db/db-sheet";
import { dueReminders } from "@/service/push-reminders";
const ctx = { spreadsheetId: "absence-link-synthetic", cohort: "fixture", email: "link@example.test" };
let serial = 0;
const input = (company: string) => DbSheetLeadInput.parse({ id: randomUUID(), date: "2027-05-01", channel: "매입DB", supplier: "합성공급", company, phone: "010-0000-" + String(++serial).padStart(4, "0") });
const fresh = async (company = "합성 부재 " + serial) => (await saveDbSheetLead(ctx, input(company), null)).lead;
const get = async (id: string) => (await listDbSheet(ctx)).find(x => x.id === id)!;
async function step2Meeting(company: string, extra: Record<string, unknown> = {}) {
  const m = Meeting.parse({ id: randomUUID(), 예약일: "2027-05-03", 예약시각: "10:00", 미팅날짜: "2027-05-08", 미팅시간: "14:00", channel: "매입DB", 업체명: company, 장소: "사무실", ...extra });
  await query("insert into sheet_rows(cohort,email,spreadsheet_id,tab,row_key,payload) values($1,$2,$3,'meetings',$4,$5::jsonb)", [ctx.cohort, ctx.email, ctx.spreadsheetId, m.id, JSON.stringify(m)]);
  return m.id;
}
const salesSnapshot = async () => JSON.stringify((await query("select row_key,payload from sheet_rows where spreadsheet_id=$1 and tab='sales' order by row_key", [ctx.spreadsheetId])).rows);
beforeAll(async () => {
  fixture.db = new PGlite();
  await fixture.db.exec(`create table sheet_rows(cohort text,email text,spreadsheet_id text,tab text,row_key text,payload jsonb,mirror_pending boolean default false,updated_at timestamptz default now(),unique(spreadsheet_id,tab,row_key));`);
  await fixture.db.exec(readFileSync("lib/repo/db/migrations/0008_db_sheet.sql", "utf8"));
  await fixture.db.exec(readFileSync("lib/repo/db/migrations/0014_call_records.sql", "utf8")); // 되돌리기가 통화 정리도 함께 살린다(#1570)
}, 60000);
afterAll(async () => { await fixture.db?.close(); });

describe("부재 기록", () => {
  it("adds sorted entries once per date·hour, removes one, and keeps result·STEP 2 counts", async () => {
    let lead = await fresh();
    lead = (await saveDbSheetContact(ctx, lead.id, { date: "2027-05-09", result: "부재", note: "" }, lead.revision)).lead;
    const before = await salesSnapshot();
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 14 }, lead.revision)).lead;
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-08", hour: 10 }, lead.revision)).lead;
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 14 }, lead.revision)).lead;
    expect((await get(lead.id)).absences).toEqual([{ date: "2027-05-08", hour: 10 }, { date: "2027-05-09", hour: 14 }]);
    expect((await get(lead.id)).result).toBe("부재");
    expect(await salesSnapshot()).toBe(before);
    lead = (await removeDbSheetAbsence(ctx, lead.id, { date: "2027-05-08", hour: 10 }, lead.revision)).lead;
    expect((await get(lead.id)).absences).toEqual([{ date: "2027-05-09", hour: 14 }]);
  });
  it("rejects hours outside 08~21", async () => {
    const lead = await fresh();
    await expect(addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 22 }, lead.revision)).rejects.toThrow();
  });
  it("pre-fills only hours the record accepts", () => {
    expect([0, 7, 8, 13, 21, 22, 23].map(dbSheetCallHour)).toEqual([null, null, 8, 13, 21, null, null]);
  });
  it("hint names tried hours and untried bands", () => {
    expect(dbSheetAbsenceHint([{ date: "2027-05-09", hour: 10 }, { date: "2027-05-10", hour: 11 }])).toBe("지금까지 10시·11시에 걸었어요. 점심·오후·저녁에 걸어 보세요.");
    expect(dbSheetAbsenceHint([])).toBe("");
  });
});

/** 부재로 저장하며 건 시각 남기기(2026-12-26) — 결과와 시각을 한 번에 저장한다. 오늘 = 2027-05-10. */
describe("부재로 저장하며 건 시각 남기기", () => {
  const missed = (hour?: number, date = "2027-05-09") => ({ date, result: "부재", note: "", ...(hour === undefined ? {} : { hour }) });
  it("keeps the called hour with the result, shows the hint, and becomes an absence_retry target on the next contact day", async () => {
    let lead = await fresh("합성건시각");
    lead = (await saveDbSheetContact(ctx, lead.id, missed(13), lead.revision)).lead;
    const saved = await get(lead.id);
    expect(saved).toMatchObject({ result: "부재", next: "2027-05-10", absences: [{ date: "2027-05-09", hour: 13 }] });
    expect(dbSheetAbsenceHint(saved.absences!)).toBe("지금까지 13시에 걸었어요. 오전·오후·저녁에 걸어 보세요.");
    const prefs = { reminderKinds: ["absence_retry" as const], meetingLeadMinutes: 60 as const, showCompanyNames: true };
    const due = dueReminders({ leads: [saved] }, prefs, { date: "2027-05-10", weekday: 1, time: "09:45" });
    expect(due.map(r => r.body)).toEqual(["어제 오후 1시엔 부재였던 합성건시각, 오전 10시에 다시 걸어 볼까요?"]);
    // 시각이 없던 옛 저장은 알림 대상이 아니었다.
    expect(dueReminders({ leads: [{ ...saved, absences: undefined }] }, prefs, { date: "2027-05-10", weekday: 1, time: "09:45" })).toEqual([]);
    // 장기관리로 넘긴 업체는 대시보드에서 빠지므로 알림도 보내지 않는다.
    await setDbSheetManualStage(ctx, lead.id, "장기관리", lead.revision);
    expect(dueReminders({ leads: [await get(lead.id)] }, prefs, { date: "2027-05-10", weekday: 1, time: "09:45" })).toEqual([]);
  });
  it.each([0, 7, 22, 23])("saves the result but no hour at %i시", async (hour) => {
    let lead = await fresh();
    lead = (await saveDbSheetContact(ctx, lead.id, missed(hour), lead.revision)).lead;
    const saved = await get(lead.id);
    expect(saved).toMatchObject({ result: "부재", next: "2027-05-10" });
    expect(saved.absences).toBeUndefined();
  });
  it("keeps 08시 and 21시, and ignores the hour for other results or when none is sent", async () => {
    let lead = await fresh();
    lead = (await saveDbSheetContact(ctx, lead.id, missed(8, "2027-05-08"), lead.revision)).lead;
    lead = (await saveDbSheetContact(ctx, lead.id, missed(21), lead.revision)).lead;
    const both = [{ date: "2027-05-08", hour: 8 }, { date: "2027-05-09", hour: 21 }];
    expect((await get(lead.id)).absences).toEqual(both);
    lead = (await saveDbSheetContact(ctx, lead.id, missed(), lead.revision)).lead;
    lead = (await saveDbSheetContact(ctx, lead.id, { ...missed(14), result: "재통화" }, lead.revision)).lead;
    expect((await get(lead.id)).absences).toEqual(both);
  });
  it("records the same date·hour once, also against a hand-added line", async () => {
    let lead = await fresh();
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 13 }, lead.revision)).lead;
    lead = (await saveDbSheetContact(ctx, lead.id, missed(13), lead.revision)).lead;
    lead = (await saveDbSheetContact(ctx, lead.id, missed(13), lead.revision)).lead;
    expect((await get(lead.id)).absences).toEqual([{ date: "2027-05-09", hour: 13 }]);
    lead = (await saveDbSheetContact(ctx, lead.id, missed(10), lead.revision)).lead;
    expect((await get(lead.id)).absences).toEqual([{ date: "2027-05-09", hour: 10 }, { date: "2027-05-09", hour: 13 }]);
  });
  it("never moves a hand-picked 다음 연락일, neither on save nor when the hour is changed", async () => {
    let lead = await fresh();
    lead = (await scheduleDbSheetContact(ctx, lead.id, "2027-05-24", lead.revision)).lead;
    lead = (await saveDbSheetContact(ctx, lead.id, missed(13), lead.revision)).lead;
    const { next, followUp } = await get(lead.id);
    expect(next).toBe("2027-05-24");
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 10 }, lead.revision, { date: "2027-05-09", hour: 13 })).lead;
    expect(await get(lead.id)).toMatchObject({ next, followUp, absences: [{ date: "2027-05-09", hour: 10 }] });
    // 저장 직후 「그날 다시」로 당긴 날짜도 시각을 바꾼다고 다음날로 밀리지 않는다.
    lead = (await scheduleDbSheetContact(ctx, lead.id, "2027-05-09", lead.revision)).lead;
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 11 }, lead.revision, { date: "2027-05-09", hour: 10 })).lead;
    expect(await get(lead.id)).toMatchObject({ next: "2027-05-09", absences: [{ date: "2027-05-09", hour: 11 }] });
    // 「기록 안 함」으로 뺐다가 다시 고를 때도 같다(replace: null = 뺄 줄 없음). 그냥 더하기는 새로 건 전화라 다음날로 간다.
    lead = (await removeDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 11 }, lead.revision)).lead;
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 12 }, lead.revision, null)).lead;
    expect(await get(lead.id)).toMatchObject({ next: "2027-05-09", absences: [{ date: "2027-05-09", hour: 12 }] });
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 15 }, lead.revision)).lead;
    expect((await get(lead.id)).next).toBe("2027-05-10");
  });
  it("keeps the newest 60 lines", async () => {
    let lead = await fresh();
    const lines = Array.from({ length: 60 }, (_, i) => ({ date: `2027-04-${String(1 + Math.floor(i / 14)).padStart(2, "0")}`, hour: 8 + (i % 14) }));
    await query("update db_sheet_leads set data=jsonb_set(data,'{absences}',$3::jsonb) where spreadsheet_id=$1 and id=$2", [ctx.spreadsheetId, lead.id, JSON.stringify(lines)]);
    lead = (await saveDbSheetContact(ctx, lead.id, missed(13), lead.revision)).lead;
    expect((await get(lead.id)).absences).toEqual([...lines.slice(1), { date: "2027-05-09", hour: 13 }]);
  });
  it("changes the hour in one step and folds into an existing line", async () => {
    let lead = await fresh();
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 10 }, lead.revision)).lead;
    lead = (await saveDbSheetContact(ctx, lead.id, missed(13), lead.revision)).lead;
    const revision = lead.revision;
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 10 }, revision, { date: "2027-05-09", hour: 13 })).lead;
    expect(lead.revision).toBe(revision + 1);
    expect((await get(lead.id)).absences).toEqual([{ date: "2027-05-09", hour: 10 }]);
  });
  it("does not change 컨택결과 or STEP 2 counts because of the hour", async () => {
    let lead = await fresh();
    lead = (await saveDbSheetContact(ctx, lead.id, missed(), lead.revision)).lead;
    const before = await salesSnapshot();
    lead = (await saveDbSheetContact(ctx, lead.id, missed(13), lead.revision)).lead;
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-09", hour: 10 }, lead.revision, { date: "2027-05-09", hour: 13 })).lead;
    expect((await get(lead.id)).result).toBe("부재");
    expect(await salesSnapshot()).toBe(before);
  });
  it("saves result and hour together or not at all; a later step failing leaves both", async () => {
    let lead = await fresh();
    const stale = lead.revision;
    lead = (await scheduleDbSheetContact(ctx, lead.id, "2027-05-24", lead.revision)).lead;
    await expect(saveDbSheetContact(ctx, lead.id, missed(13), stale)).rejects.toBeInstanceOf(DbSheetConflict);
    expect((await get(lead.id)).result).toBe("미컨택");
    expect((await get(lead.id)).absences).toBeUndefined();
    const revision = lead.revision;
    lead = (await saveDbSheetContact(ctx, lead.id, missed(13), revision)).lead;
    // 결과와 시각은 한 판으로 남는다 — 둘로 나눠 저장하면 판이 두 번 올라간다.
    const versions = (await query("select data->>'result' as result,data->'absences' as absences from db_sheet_history where spreadsheet_id=$1 and lead_id=$2 and revision>$3", [ctx.spreadsheetId, lead.id, revision])).rows;
    expect(versions).toEqual([{ result: "부재", absences: [{ date: "2027-05-09", hour: 13 }] }]);
    // 대시보드는 이어서 다음 연락일을 보낸다 — 그쪽이 실패해도 앞에서 저장한 결과·시각은 남는다.
    await expect(scheduleDbSheetContact(ctx, lead.id, "2027-05-31", revision)).rejects.toBeInstanceOf(DbSheetConflict);
    expect(await get(lead.id)).toMatchObject({ result: "부재", next: "2027-05-24", absences: [{ date: "2027-05-09", hour: 13 }] });
  });
});

describe("따로 잡은 미팅 연결", () => {
  it("matches same or similar company names, ignoring (주)·spaces", () => {
    expect(isSimilarDbSheetCompany("(주)합성이엔지", "합성 이엔지")).toBe(true);
    expect(isSimilarDbSheetCompany("합성이엔지", "합성이엔지 본점")).toBe(true);
    expect(isSimilarDbSheetCompany("합성", "다른상사")).toBe(false);
    expect(isSimilarDbSheetCompany("가", "가나")).toBe(false);
  });
  it("lists unlinked similar meetings, links without touching STEP 2·3 counts, clears 지연, and unlinks", async () => {
    let lead = await fresh("(주)합성연결상사");
    const other = await fresh("합성연결상사 2호");
    lead = (await saveDbSheetContact(ctx, lead.id, { date: "2027-05-03", result: "재통화", note: "" }, lead.revision)).lead;
    const mid = await step2Meeting("합성연결상사");
    await step2Meeting("합성연결상사", { 상태: "취소" });
    await step2Meeting("전혀다른회사");
    const candidates = await listDbSheetMeetingCandidates(ctx, lead.id);
    expect(candidates.map(c => c.id)).toEqual([mid]);
    const before = await salesSnapshot();
    lead = (await linkDbSheetMeeting(ctx, lead.id, mid, lead.revision)).lead;
    const linked = await get(lead.id);
    expect(linked).toMatchObject({ meetingId: mid, linkedExisting: true, stage: "미팅예약" });
    expect(await salesSnapshot()).toBe(before);
    expect(buildRecontactLeads([linked], "2027-05-20")).toEqual([]);
    expect(await listDbSheetMeetingCandidates(ctx, other.id)).toEqual([]);
    lead = (await unlinkDbSheetMeeting(ctx, lead.id, linked.revision)).lead;
    const back = await get(lead.id);
    expect(back.meetingId).toBeNull();
    expect(back.linkedExisting).toBeUndefined();
    expect(back.stage).toBe("DB컨택중");
    expect(await salesSnapshot()).toBe(before);
  });
  it("shows 미컨택 leads linked later as 미팅예약(컨택진행) without changing STEP 2, keeps other results, and reverts on unlink", async () => {
    let lead = await fresh("합성사후연결");
    lead = (await addDbSheetAbsence(ctx, lead.id, { date: "2027-05-02", hour: 10 }, lead.revision)).lead;
    const mid = await step2Meeting("합성사후연결");
    const before = await salesSnapshot();
    lead = (await linkDbSheetMeeting(ctx, lead.id, mid, lead.revision)).lead;
    expect((await get(lead.id)).result).toBe("컨택진행");
    expect(await salesSnapshot()).toBe(before);
    lead = (await saveDbSheetLead(ctx, { ...input("합성사후연결"), id: lead.id, contact: (await get(lead.id)).contact }, lead.revision)).lead;
    expect((await get(lead.id)).absences).toEqual([{ date: "2027-05-02", hour: 10 }]);
    lead = (await unlinkDbSheetMeeting(ctx, lead.id, lead.revision)).lead;
    expect((await get(lead.id)).result).toBe("미컨택");
    let kept = await fresh("합성거절연결");
    kept = (await saveDbSheetContact(ctx, kept.id, { date: "2027-05-03", result: "단순거절", note: "" }, kept.revision)).lead;
    kept = (await linkDbSheetMeeting(ctx, kept.id, await step2Meeting("합성거절연결"), kept.revision)).lead;
    expect((await get(kept.id)).result).toBe("단순거절");
  });
  // 저장 답이 저장값(미컨택)을 그대로 주면 화면이 새로고침 전까지 「미컨택」으로 되돌아간다(2026-12-27).
  describe("연결된 업체를 고친 답 = 새로고침한 목록, 저장값은 그대로", () => {
    type Lead = Awaited<ReturnType<typeof get>>;
    const seen = ({ result, stage, contact, effectiveMeetingId, meetingLineageIds }: Lead) => ({ result, stage, contact, effectiveMeetingId, meetingLineageIds });
    const stored = async (id: string) => ((await query("select data->>'result' as result from db_sheet_leads where spreadsheet_id=$1 and id=$2", [ctx.spreadsheetId, id])).rows[0] as { result: string }).result;
    const day = "2027-05-02";
    const edits: [string, (lead: Lead) => Promise<{ lead: Lead }>, boolean?][] = [
      ["칸 고치기", lead => saveDbSheetLead(ctx, DbSheetLeadInput.parse({ ...lead, memo: "합성 메모" }), lead.revision)],
      ["칸 고치기 + 다음 연락일", lead => saveDbSheetLead(ctx, DbSheetLeadInput.parse({ ...lead, next: "2027-05-20" }), lead.revision, true)],
      ["다음 연락일", lead => scheduleDbSheetContact(ctx, lead.id, "2027-05-20", lead.revision)],
      ["최초상담일", lead => setDbSheetFirstDate(ctx, lead.id, day, lead.revision)],
      ["부재 더하기", lead => addDbSheetAbsence(ctx, lead.id, { date: day, hour: 11 }, lead.revision)],
      ["부재 빼기", lead => removeDbSheetAbsence(ctx, lead.id, { date: day, hour: 10 }, lead.revision)],
      ["결과를 미컨택으로", lead => saveDbSheetContact(ctx, lead.id, { date: day, result: "미컨택", note: "" }, lead.revision)],
      ["기록 설정", lead => changeDbSheetRecording(ctx, lead.id, lead.revision, { inflow: true, activities: false })],
      ["유입 반영", lead => changeDbSheetInflow(ctx, lead.id, lead.revision, false), true],
    ];
    it.each(edits)("%s", async (name, edit, movesInflow) => {
      const company = "합성답 " + name;
      let lead = await fresh(company);
      lead = (await addDbSheetAbsence(ctx, lead.id, { date: day, hour: 10 }, lead.revision)).lead;
      await linkDbSheetMeeting(ctx, lead.id, await step2Meeting(company, { 상태: "계약" }), lead.revision);
      lead = await get(lead.id);
      expect(lead).toMatchObject({ result: "컨택진행", stage: "계약" });
      const before = await salesSnapshot();
      const answer = (await edit(lead)).lead;
      const reloaded = await get(lead.id);
      expect(seen(answer)).toEqual(seen(reloaded));
      expect(answer).toMatchObject({ result: "컨택진행", stage: "계약", revision: reloaded.revision });
      expect(await stored(lead.id)).toBe("미컨택");
      if (!movesInflow) expect(await salesSnapshot()).toBe(before);
      // 화면은 받은 답을 그대로 다음 저장에 쓴다 — 일정이 빈 답이면 「일정·계약에서 수정해 주세요」로 막힌다.
      const again = (await saveDbSheetLead(ctx, DbSheetLeadInput.parse(answer), answer.revision)).lead;
      const back = (await unlinkDbSheetMeeting(ctx, lead.id, again.revision)).lead;
      expect(back.result).toBe("미컨택");
      expect((await get(lead.id)).result).toBe("미컨택");
    });
    it("미팅을 지운 업체를 휴지통에서 되돌리기", async () => {
      let lead = await fresh("합성답 되돌리기");
      const mid = await step2Meeting("합성답 되돌리기");
      lead = (await linkDbSheetMeeting(ctx, lead.id, mid, lead.revision)).lead;
      await query("update sheet_rows set payload=payload||'{\"_cleared\":true}'::jsonb where spreadsheet_id=$1 and tab='meetings' and row_key=$2", [ctx.spreadsheetId, mid]);
      await deleteDbSheetLead(ctx, lead.id, lead.revision);
      const [answer] = await restoreDbSheetTrash(ctx, [lead.id]);
      expect(seen(answer!.lead)).toEqual(seen(await get(lead.id)));
    });
  });
  it("refuses to link a meeting already linked elsewhere, or to unlink a meeting registered from the DB sheet", async () => {
    const mid = await step2Meeting("합성중복상사");
    let a = await fresh("합성중복상사");
    const b = await fresh("합성중복상사 지점");
    a = (await linkDbSheetMeeting(ctx, a.id, mid, a.revision)).lead;
    await expect(linkDbSheetMeeting(ctx, b.id, mid, b.revision)).rejects.toBeInstanceOf(DbSheetOperationBlocked);
    const c = await fresh("합성직접등록");
    await query("update db_sheet_leads set data=jsonb_set(data,'{meetingId}',to_jsonb($3::text)),meeting_id=$3::uuid where spreadsheet_id=$1 and id=$2", [ctx.spreadsheetId, c.id, randomUUID()]);
    await expect(unlinkDbSheetMeeting(ctx, c.id, c.revision)).rejects.toBeInstanceOf(DbSheetOperationBlocked);
  });
});
