import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_GOALS } from "@/types/weekly-goals";

const m = vi.hoisted(() => ({
  grant: vi.fn(),
  getSessionEmail: vi.fn(), getActiveUserEmail: vi.fn(), getEffectiveRole: vi.fn(), resolveStudentViewContext: vi.fn(), canOrgManagerView: vi.fn(), findActiveArenaRowByEmail: vi.fn(),
  findUserByEmail: vi.fn(), listAllUsers: vi.fn(), listDistinctUsers: vi.fn(), dbEnabled: vi.fn(), chooseDailySource: vi.fn(), sourceCohort: (u: { cohort: string }) => u.cohort,
  readSalesRowsFromDb: vi.fn(), readMeetingsFromDb: vi.fn(), readContractsFromDb: vi.fn(),
  readWeeklyGoal: vi.fn(), readWeeklyGoalPrivate: vi.fn(), saveWeeklyGoal: vi.fn(), saveWeeklyGoalPrivate: vi.fn(),
  todayKST: vi.fn(),
}));
vi.mock("@/auth/identity", () => m);
vi.mock("@/repo/users-arena", () => m);
vi.mock("@/repo/users", () => ({ ...m, parseAssignedTrainers: (s: string) => s.toLowerCase().split(",").map(v => v.trim()).filter(Boolean) }));
vi.mock("@/repo/db/client", () => m);
vi.mock("@/repo/db/read-daily", () => m);
vi.mock("@/repo/db/weekly-goals", () => m);
vi.mock("@/service/daily-source", () => ({ ...m, usesDbStorage: (...a: unknown[]) => m.chooseDailySource(...a) === "db" }));
vi.mock("@/util/week", async importOriginal => ({
  ...await importOriginal<typeof import("@/util/week")>(),
  todayKST: () => m.todayKST(),
}));
// #958: seed the trainer-access facts these legacy trainer fixtures imply. Without an explicit
// grant the new ACL is fail-closed by design, so the intent must be stated rather than assumed.
vi.mock("@/repo/db/trainer-student-access", () => ({
  readTrainerStudentAccessFacts: async (actor: string, target: string | { email: string; spreadsheetId: string; cohort: string; courseStart: string }) => {
    const found = (m.listAllUsers.getMockImplementation() ? await m.listAllUsers() : []) as { email: string; role: string; status: string; cohort?: string; spreadsheetId?: string; courseStartISO?: string }[];
    const email = (typeof target === "string" ? target : target.email).toLowerCase();
    const rows = found.filter(u => u.email.toLowerCase() === email && u.role === "trainee");
    const match = typeof target === "string" ? rows
      : rows.filter(u => u.spreadsheetId === target.spreadsheetId && u.cohort === target.cohort && u.courseStartISO === target.courseStart);
    return {
      qualifications: [{ email: actor.toLowerCase(), status: "active" }],
      settings: [{ grade: "senior", grants: { active: { read: m.grant(), write: m.grant() }, arena: { read: m.grant(), write: m.grant() }, archived: { read: m.grant(), write: m.grant() } }, version: 1 }],
      students: match.map(u => ({ email: u.email, role: u.role, status: u.status, cohort: u.cohort ?? "", cohort_label: u.cohort ?? "", spreadsheet_id: u.spreadsheetId, course_start_iso: u.courseStartISO })),
      cohorts: [...new Set(match.flatMap(u => {
        const label = (u.cohort ?? "").trim();
        if (!label) return [];
        // Arena participant label "A{season}-{gisu}" resolves against both the gisu and season rows.
        const arena = label.match(/^A(\d+)-(\d+)기?$/);
        return arena ? [arena[2]!, `A${arena[1]}`] : [label];
      }))].map(label => ({
        label, status: "active", type: /^A\d+$/i.test(label) ? "arena" : "cohort",
      })),
    };
  },
}));

import { listGoalStudents, loadWeeklyGoals, loadWeeklyGoalInternal, updateWeeklyGoals, updateWeeklyGoalInternal } from "@/service/weekly-goals";

const student = { email: "student@example.test", name: "Test Student", role: "trainee", status: "active", cohort: "test-cohort", courseStartISO: "2026-09-04", spreadsheetId: "fixture-sheet", assignedTrainer: "trainer@example.test", team: "test-region", refreshToken: "PRIVATE-TOKEN" };
const emptyRecord = () => ({ goals: { ...EMPTY_GOALS }, task: "", revision: 0, updatedAt: null });
const input = () => ({ goals: { ...EMPTY_GOALS }, task: "PT task\nsecond line", revision: 0 });
const params = (week = "1") => new URLSearchParams({ student: student.email, week, enrollment: JSON.stringify([student.cohort, student.courseStartISO]) });

beforeEach(() => {
  vi.resetAllMocks();
  m.grant.mockReturnValue(true);
  m.getSessionEmail.mockResolvedValue(student.email);
  m.getActiveUserEmail.mockResolvedValue(student.email);
  m.getEffectiveRole.mockResolvedValue({ role: "trainee", status: "active" });
  m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "own", email: student.email });
  m.findActiveArenaRowByEmail.mockResolvedValue(null);
  m.findUserByEmail.mockResolvedValue({ ...student });
  m.listAllUsers.mockResolvedValue([{ ...student }]);
  m.listDistinctUsers.mockResolvedValue([{ ...student }, { email: "trainer@example.test", name: "Test Trainer", role: "trainer", status: "active", cohort: "" }]);
  m.dbEnabled.mockReturnValue(true);
  m.chooseDailySource.mockReturnValue("db");
  m.readSalesRowsFromDb.mockResolvedValue([]);
  m.readMeetingsFromDb.mockResolvedValue([]);
  m.readContractsFromDb.mockResolvedValue([]);
  m.todayKST.mockReturnValue("2026-09-23");
  m.readWeeklyGoal.mockImplementation(async () => emptyRecord());
  m.readWeeklyGoalPrivate.mockResolvedValue({ specialNotes: "PRIVATE-NOTE", priorOutcome: "PRIVATE-OUTCOME", revision: 1 });
  m.saveWeeklyGoal.mockResolvedValue(true);
  m.saveWeeklyGoalPrivate.mockResolvedValue(true);
});

describe("weekly goals server access and public projection", () => {
  it("rejects unauthenticated reads before any repository access", async () => {
    m.getSessionEmail.mockResolvedValue("");
    await expect(loadWeeklyGoals(params())).rejects.toMatchObject({ status: 401 });
    expect(m.findUserByEmail).not.toHaveBeenCalled();
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
  });
  it.each([{ role: "trainee", status: "pending" }, { role: "trainer", status: "inactive" }])("rejects blocked actor %j", async role => {
    m.getEffectiveRole.mockResolvedValue(role);
    await expect(loadWeeklyGoals(params())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
  });
  it("checks saved grants for the real actor, not submitted role or active target", async () => {
    m.getSessionEmail.mockResolvedValue("trainer@example.test");
    m.getEffectiveRole.mockResolvedValue({ role: "trainer", status: "active" });
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "assigned", email: student.email });
    m.findUserByEmail.mockResolvedValue({ ...student, assignedTrainer: "other-trainer@example.test" });
    m.grant.mockReturnValue(false);
    const p = params(); p.set("role", "admin");
    await expect(loadWeeklyGoals(p)).rejects.toMatchObject({ status: 403 });
    expect(m.findUserByEmail).toHaveBeenCalledWith(student.email);
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
  });
  it("projects only public fields without reading internal records", async () => {
    const view = await loadWeeklyGoals(params());
    expect(view.student).toEqual({ email: student.email, name: student.name, cohort: student.cohort, courseStart: student.courseStartISO, region: student.team, trainers: ["Test Trainer"] });
    expect(view.canReadInternal).toBe(false);
    expect(JSON.stringify(view)).not.toMatch(/PRIVATE|refreshToken|specialNotes|priorOutcome|spreadsheetId/);
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it("담당T 는 수강생관리처럼 활성 트레이너만 — 저장 칸에 남은 퇴출 트레이너는 빠진다 (2026-11-06 belie)", async () => {
    m.findUserByEmail.mockResolvedValue({ ...student, assignedTrainer: "gone@example.test,trainer@example.test" });
    m.listDistinctUsers.mockResolvedValue([{ ...student }, { email: "trainer@example.test", name: "Test Trainer", role: "trainer", status: "active", cohort: "" },
      { email: "gone@example.test", name: "Gone Trainer", role: "trainer", status: "inactive", cohort: "" }]);
    const view = await loadWeeklyGoals(params());
    expect(view.student.trainers).toEqual(["Test Trainer"]);
  });
  it("denies direct private reads and writes for students", async () => {
    await expect(loadWeeklyGoalInternal(params())).rejects.toMatchObject({ status: 403 });
    await expect(updateWeeklyGoalInternal(params(), { specialNotes: "injection", priorOutcome: "x", revision: 0 })).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
    expect(m.saveWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it("allows assigned trainer private reads but still excludes private data from common view", async () => {
    m.getSessionEmail.mockResolvedValue("trainer@example.test");
    m.getEffectiveRole.mockResolvedValue({ role: "trainer", status: "active" });
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "assigned", email: student.email });
    expect(await loadWeeklyGoalInternal(params())).toMatchObject({ specialNotes: "PRIVATE-NOTE" });
    const view = await loadWeeklyGoals(params());
    expect(view.canReadInternal).toBe(true);
    expect(JSON.stringify(view)).not.toContain("PRIVATE");
  });
  it("denies revoked grants in fresh policy data despite an obsolete impersonation approval", async () => {
    m.getSessionEmail.mockResolvedValue("trainer@example.test");
    m.getEffectiveRole.mockResolvedValue({ role: "trainer", status: "active" });
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "assigned", email: student.email });
    m.findUserByEmail.mockResolvedValue({ ...student, assignedTrainer: "new-trainer@example.test" });
    m.grant.mockReturnValue(false);
    await expect(loadWeeklyGoals(params())).rejects.toMatchObject({ status: 403 });
    await expect(loadWeeklyGoalInternal(params())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it("denies a student targeting another account despite an obsolete impersonation approval", async () => {
    m.getSessionEmail.mockResolvedValue("other-student@example.test");
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "own", email: "other-student@example.test" });
    await expect(updateWeeklyGoals(params(), input())).rejects.toMatchObject({ status: 403 });
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
  it.each([{ role: "trainer", status: "active" }, { role: "trainee", status: "pending" }])("denies changed target role or status %j", async change => {
    m.findUserByEmail.mockResolvedValue({ ...student, ...change });
    await expect(loadWeeklyGoals(params())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
  });
  it("preserves administrator access to an unassigned trainee", async () => {
    m.getSessionEmail.mockResolvedValue("admin@example.test");
    m.getEffectiveRole.mockResolvedValue({ role: "admin", status: "active" });
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "assigned", email: student.email });
    m.findUserByEmail.mockResolvedValue({ ...student, assignedTrainer: "" });
    await expect(loadWeeklyGoals(params())).resolves.toMatchObject({ canReadInternal: true });
  });
  it("rechecks actor status before reading records", async () => {
    m.getEffectiveRole.mockResolvedValueOnce({ role: "trainer", status: "active" }).mockResolvedValue({ role: "trainer", status: "pending" });
    await expect(loadWeeklyGoals(params())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
  });
  it("does not retain private access if the actor is downgraded to student during fresh-row authorization", async () => {
    m.getEffectiveRole.mockResolvedValueOnce({ role: "admin", status: "active" }).mockResolvedValue({ role: "trainee", status: "active" });
    await expect(loadWeeklyGoalInternal(params())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it("deduplicates grant-allowed non-pending trainees independent of assignment", async () => {
    m.getSessionEmail.mockResolvedValue("trainer@example.test");
    m.getEffectiveRole.mockResolvedValue({ role: "trainer", status: "active" });
    m.listAllUsers.mockResolvedValue([student, { ...student, email: "other@example.test", assignedTrainer: "other-trainer@example.test" }, { ...student, email: "pending@example.test", status: "pending" }]);
    expect(await listGoalStudents()).toEqual([{ email: student.email, name: student.name, cohort: student.cohort }]);
  });
  it("denies student roster enumeration", async () => {
    await expect(listGoalStudents()).rejects.toMatchObject({ status: 403 });
    expect(m.listAllUsers).not.toHaveBeenCalled();
  });
  it.each([
    { role: "trainee", status: "active" },
    { role: "trainer", status: "archived" },
    { role: "trainer", status: "pending" },
  ])("does not return a roster after actor downgrade during the roster await: %j", async changedRole => {
    m.getSessionEmail.mockResolvedValue("trainer@example.test");
    m.getEffectiveRole.mockResolvedValue({ role: "trainer", status: "active" });
    m.listAllUsers.mockImplementation(async () => {
      m.getEffectiveRole.mockResolvedValue(changedRole);
      return [student];
    });
    await expect(listGoalStudents()).rejects.toMatchObject({ status: 403 });
    expect(m.listAllUsers).toHaveBeenCalledTimes(1);
    expect(m.getEffectiveRole).toHaveBeenCalledTimes(2);
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it("does not return the prior actor's roster when the session identity changes during lookup", async () => {
    m.getSessionEmail.mockResolvedValue("trainer@example.test");
    m.getEffectiveRole.mockResolvedValue({ role: "trainer", status: "active" });
    m.listAllUsers.mockImplementation(async () => {
      m.getSessionEmail.mockResolvedValue("other-trainer@example.test");
      return [student];
    });
    await expect(listGoalStudents()).rejects.toMatchObject({ status: 403 });
    expect(m.getEffectiveRole).toHaveBeenLastCalledWith("other-trainer@example.test");
  });
  it("uses fresh trainer grants after an administrator is downgraded during roster lookup", async () => {
    m.getSessionEmail.mockResolvedValue("trainer@example.test");
    m.getEffectiveRole.mockResolvedValue({ role: "admin", status: "active" });
    m.listAllUsers.mockImplementation(async () => {
      m.getEffectiveRole.mockResolvedValue({ role: "trainer", status: "active" });
      m.grant.mockReturnValue(false);
      return [student, { ...student, email: "unassigned@example.test", assignedTrainer: "other-trainer@example.test" }];
    });
    expect(await listGoalStudents()).toEqual([]);
    expect(m.getEffectiveRole).toHaveBeenCalledTimes(2);
  });
});

describe("weekly goals validation, key isolation, and failure semantics", () => {
  it("allows week-one PT task with null goals and preserves zero as an explicit goal", async () => {
    const body = input(); body.goals.production = 0;
    expect(await updateWeeklyGoals(params(), body)).toEqual({ revision: 1 });
    expect(m.saveWeeklyGoal.mock.calls[0]?.[1]).toEqual(body);
  });
  it.each([-1, 0.5, 2147483648, "0", undefined])("rejects invalid count %s", async count => {
    const body = { ...input(), goals: { ...EMPTY_GOALS, production: count } };
    await expect(updateWeeklyGoals(params(), body)).rejects.toMatchObject({ status: 400 });
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
  it.each(["specialNotes", "priorOutcome", "role", "email", "cohort"])("rejects public write injection field %s", async field => {
    await expect(updateWeeklyGoals(params(), { ...input(), [field]: "injected" })).rejects.toMatchObject({ status: 400 });
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
  it.each(["0", "-1", "1.1", "NaN", "5201", ""])("rejects invalid week %s", async week => {
    await expect(loadWeeklyGoals(params(week))).rejects.toMatchObject({ status: 400 });
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
  });
  it("derives Friday week bounds and previous-week key from the course SSOT", async () => {
    const view = await loadWeeklyGoals(params("2"));
    expect(view.current).toMatchObject({ week: 2, start: "2026-09-11", end: "2026-09-17" });
    expect(view.previous).toMatchObject({ week: 1, start: "2026-09-04", end: "2026-09-10" });
    expect(m.readWeeklyGoal.mock.calls.map(call => call[0])).toEqual([
      { studentId: student.spreadsheetId, cohort: student.cohort, courseStart: student.courseStartISO, weekStart: "2026-09-11" },
      { studentId: student.spreadsheetId, cohort: student.cohort, courseStart: student.courseStartISO, weekStart: "2026-09-04" },
    ]);
  });
  it("uses the previous week relative to the selected planning week for reporting actuals", async () => {
    const previous = [
      { 미팅날짜: "2026-09-18", 상태: "완료" },
      { 미팅날짜: "2026-09-20", 상태: "완료" },
      { 미팅날짜: "2026-09-22", 상태: "계약" },
      { 미팅날짜: "2026-09-24", 상태: "계약" },
    ];
    m.readMeetingsFromDb.mockResolvedValue([...previous, { 미팅날짜: "2026-09-25", 상태: "계약" }]);
    const p = params("4");
    p.set("date", "2026-10-02");
    const view = await loadWeeklyGoals(p);
    expect(view.current).toMatchObject({ week: 4, start: "2026-09-25", end: "2026-10-01", actuals: { meetings: 1, contracts: 1 } });
    expect(view.reporting).toEqual({ start: "2026-09-18", end: "2026-09-24", actuals: expect.objectContaining({ meetings: 4, contracts: 2 }) });
  });
  it("keeps week4 reporting on week3 whether server today is Thursday or Friday", async () => {
    const meetings = [
      { 미팅날짜: "2026-09-18", 상태: "완료" },
      { 미팅날짜: "2026-09-20", 상태: "완료" },
      { 미팅날짜: "2026-09-22", 상태: "계약" },
      { 미팅날짜: "2026-09-24", 상태: "계약" },
      { 미팅날짜: "2026-09-25", 상태: "계약" },
    ];
    m.readMeetingsFromDb.mockResolvedValue(meetings);
    m.todayKST.mockReturnValue("2026-09-24");
    const thursday = await loadWeeklyGoals(params("4"));
    m.todayKST.mockReturnValue("2026-09-25");
    const friday = await loadWeeklyGoals(params("4"));
    for (const view of [thursday, friday]) {
      expect(view.reporting).toEqual({ start: "2026-09-18", end: "2026-09-24", actuals: expect.objectContaining({ meetings: 4, contracts: 2 }) });
      expect(view.current).toMatchObject({ week: 4, start: "2026-09-25", actuals: { meetings: 1, contracts: 1 } });
    }
    expect(friday.reporting).toEqual(thursday.reporting);
  });
  it("reports week2 actuals when week3 is selected", async () => {
    const row = (date: string) => ({ date, channel: "직접생산", production: 10, inflow: 5, contactProgress: 1, meetingReservation: 0 });
    m.readSalesRowsFromDb.mockResolvedValue([row("2026-09-11"), row("2026-09-18")]);
    m.readMeetingsFromDb.mockResolvedValue([{ 미팅날짜: "2026-09-12", 상태: "계약" }, { 미팅날짜: "2026-09-19", 상태: "계약" }]);
    const view = await loadWeeklyGoals(params("3"));
    expect(view.current).toMatchObject({ week: 3, start: "2026-09-18" });
    expect(view.reporting.start).toBe("2026-09-11");
    expect(view.reporting.end).toBe("2026-09-17");
    expect(view.reporting.actuals).toMatchObject({ production: 10, meetings: 1, contracts: 1 });
    expect(view.current.actuals).toMatchObject({ production: 10, meetings: 1, contracts: 1 });
  });
  it("keeps a selected future week and ignores a fake client date for the canonical reporting week", async () => {
    m.readMeetingsFromDb.mockResolvedValue([{ 미팅날짜: "2026-10-03", 상태: "계약" }, { 미팅날짜: "2026-10-10", 상태: "계약" }]);
    const p = params("6");
    p.set("date", "2026-09-04");
    const view = await loadWeeklyGoals(p);
    expect(view.current).toMatchObject({ week: 6, start: "2026-10-09", end: "2026-10-15" });
    expect(view.reporting.start).toBe("2026-10-02");
    expect(view.reporting.end).toBe("2026-10-08");
    expect(view.reporting.actuals).toMatchObject({ meetings: 1, contracts: 1 });
    expect(view.current.actuals).toMatchObject({ meetings: 1, contracts: 1 });
  });
  it("reports the genuine preceding calendar week for week1 without a previous saved goal", async () => {
    const row = (date: string) => ({ date, channel: "직접생산", production: 10, inflow: 5, contactProgress: 1, meetingReservation: 0 });
    m.readSalesRowsFromDb.mockResolvedValue([row("2026-08-28"), row("2026-09-03"), row("2026-09-04")]);
    m.readMeetingsFromDb.mockResolvedValue([{ 미팅날짜: "2026-08-29", 상태: "계약" }, { 미팅날짜: "2026-09-04", 상태: "계약" }]);
    const view = await loadWeeklyGoals(params("1"));
    expect(view.previous).toBeNull();
    expect(view.reporting.start).toBe("2026-08-28");
    expect(view.reporting.end).toBe("2026-09-03");
    expect(view.reporting.actuals).toMatchObject({ production: 20, meetings: 1, contracts: 1 });
    expect(view.current.actuals).toMatchObject({ production: 10, meetings: 1, contracts: 1 });
  });
  it("returns zero reporting actuals for week1 when no preceding raw records exist", async () => {
    const view = await loadWeeklyGoals(params("1"));
    expect(view.previous).toBeNull();
    expect(view.reporting).toEqual({ start: "2026-08-28", end: "2026-09-03", actuals: { production: 0, inflow: 0, contacts: 0, meetings: 0, contracts: 0 } });
  });
  it("shows previous-week actuals even when no previous saved goal exists", async () => {
    m.readWeeklyGoal.mockImplementation(async (key: { weekStart: string }) =>
      key.weekStart === "2026-09-11" ? null : emptyRecord());
    m.readMeetingsFromDb.mockResolvedValue([{ 미팅날짜: "2026-09-12", 상태: "계약" }]);
    const view = await loadWeeklyGoals(params("3"));
    expect(view.previous).toBeNull();
    expect(view.reporting).toMatchObject({ start: "2026-09-11", end: "2026-09-17", actuals: { meetings: 1, contracts: 1 } });
  });
  it("derives the reporting window from the enrollment course start, not another enrollment", async () => {
    const other = { ...student, spreadsheetId: "other-sheet", cohort: "other-cohort", courseStartISO: "2026-09-11" };
    m.findUserByEmail.mockResolvedValue({ ...other });
    m.readSalesRowsFromDb.mockImplementation(async (sheet: string) => (sheet === "other-sheet" ? [] : [{ date: "2026-09-11", channel: "직접생산", production: 99, inflow: 0, contactProgress: 0, meetingReservation: 0 }]));
    const p = new URLSearchParams({ student: other.email, week: "3", enrollment: JSON.stringify([other.cohort, other.courseStartISO]) });
    const view = await loadWeeklyGoals(p);
    expect(view.current).toMatchObject({ week: 3, start: "2026-09-25" });
    expect(view.reporting).toMatchObject({ start: "2026-09-18", end: "2026-09-24" });
    expect(m.readSalesRowsFromDb).toHaveBeenCalledWith("other-sheet");
    expect(view.reporting.actuals).toMatchObject({ production: 0 });
  });
  it("accumulates week 1 through the previous week for the back-calculation basis", async () => {
    // Weeks 1–3 start 2026-09-04 / 09-11 / 09-18. Viewing week 3 counts weeks 1–2 only.
    const row = (date: string) => ({ date, channel: "직접생산", production: 10, inflow: 5, contactProgress: 1, meetingReservation: 0 });
    m.readSalesRowsFromDb.mockResolvedValue([row("2026-09-04"), row("2026-09-11"), row("2026-09-18")]);
    const view = await loadWeeklyGoals(params("3"));
    expect(view.current).toMatchObject({ week: 3, start: "2026-09-18" });
    expect(view.cumulative).toMatchObject({ production: 20, inflow: 10, contacts: 2 });
    expect(view.current.actuals).toMatchObject({ production: 10 });
  });
  it("reports an empty basis in week 1, where no completed week exists to divide by", async () => {
    m.readSalesRowsFromDb.mockResolvedValue([{ date: "2026-09-04", channel: "직접생산", production: 10, inflow: 5, contactProgress: 1, meetingReservation: 0 }]);
    const view = await loadWeeklyGoals(params("1"));
    expect(view.cumulative).toEqual({ production: 0, inflow: 0, contacts: 0, meetings: 0, contracts: 0 });
  });
  it("uses server target identity and sheet, ignoring submitted cohort and sheet", async () => {
    const p = params(); p.set("cohort", "forged"); p.set("spreadsheetId", "forged-sheet");
    await loadWeeklyGoals(p);
    expect(m.readWeeklyGoal).toHaveBeenCalledWith(expect.objectContaining({ cohort: student.cohort }));
    expect(m.readSalesRowsFromDb).toHaveBeenCalledWith(student.spreadsheetId);
    expect(m.readMeetingsFromDb).toHaveBeenCalledWith(student.spreadsheetId);
    expect(m.readContractsFromDb).not.toHaveBeenCalled();
  });
  it.each(["stale-enrollment", ""])("rejects stale or empty enrollment %s without writing", async enrollment => {
    const p = params(); p.set("enrollment", enrollment);
    await expect(updateWeeklyGoals(p, input())).rejects.toMatchObject({ status: 409 });
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
  it.each(["week", "enrollment"])("requires explicit %s on writes", async field => {
    const p = params(); p.delete(field);
    await expect(updateWeeklyGoals(p, input())).rejects.toMatchObject({ status: 400 });
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
  it("reports concurrent save conflict instead of success", async () => {
    m.saveWeeklyGoal.mockResolvedValue(false);
    await expect(updateWeeklyGoals(params(), input())).rejects.toMatchObject({ status: 409 });
  });
  it("reports internal concurrent save conflict independently", async () => {
    m.getEffectiveRole.mockResolvedValue({ role: "admin", status: "active" });
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "assigned", email: student.email });
    m.saveWeeklyGoalPrivate.mockResolvedValue(false);
    await expect(updateWeeklyGoalInternal(params(), { specialNotes: "test", priorOutcome: "", revision: 1 })).rejects.toMatchObject({ status: 409 });
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
  it("propagates actual read failures instead of inventing empty counts or saving defaults", async () => {
    m.readSalesRowsFromDb.mockRejectedValue(new Error("fixture-read-failure"));
    await expect(loadWeeklyGoals(params())).rejects.toThrow("fixture-read-failure");
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
  it("fails closed when database source is unavailable", async () => {
    m.chooseDailySource.mockReturnValue("sheet");
    await expect(loadWeeklyGoals(params())).rejects.toMatchObject({ status: 503 });
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
  });
});
