import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyTrainerQualifications, pickCrmUser } from "@/repo/trainer-qualification";
import { User } from "@/types";
import { EMPTY_GOALS, type WeeklyGoalInput, type WeeklyGoalKey, type WeeklyGoalPrivateInput, type WeeklyGoalPrivateRecord, type WeeklyGoalRecord } from "@/types/weekly-goals";

const m = vi.hoisted(() => ({
  grant: vi.fn(),
  getSessionEmail: vi.fn(), getActiveUserEmail: vi.fn(), getEffectiveRole: vi.fn(), resolveStudentViewContext: vi.fn(), canOrgManagerView: vi.fn(),
  findUserByEmail: vi.fn(), findActiveArenaRowByEmail: vi.fn(), listAllUsers: vi.fn(), listDistinctUsers: vi.fn(),
  dbEnabled: vi.fn(), chooseDailySource: vi.fn(), sourceCohort: (u: { cohort: string }) => u.cohort, readSalesRowsFromDb: vi.fn(), readMeetingsFromDb: vi.fn(), readContractsFromDb: vi.fn(),
  readWeeklyGoal: vi.fn(), saveWeeklyGoal: vi.fn(), readWeeklyGoalPrivate: vi.fn(), saveWeeklyGoalPrivate: vi.fn(),
}));
vi.mock("@/auth/identity", () => m);
vi.mock("@/repo/users", () => ({ ...m, parseAssignedTrainers: (value: string) => value.toLowerCase().split(",").map(s => s.trim()).filter(Boolean) }));
vi.mock("@/repo/users-arena", () => m);
vi.mock("@/repo/db/client", () => m);
vi.mock("@/repo/db/read-daily", () => m);
vi.mock("@/repo/db/weekly-goals", () => m);
vi.mock("@/service/daily-source", () => ({ ...m, usesDbStorage: (...a: unknown[]) => m.chooseDailySource(...a) === "db" }));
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
import { listGoalStudents, loadWeeklyGoals, loadWeeklyGoalInternal, updateWeeklyGoals, updateWeeklyGoalInternal, resolveGoalStudent } from "@/service/weekly-goals";
import { loadGoalOverview } from "@/service/weekly-goals-overview";

const trainerEmail = "trainer@example.test";
const trainee = (email: string, overrides: Partial<User> = {}): User => User.parse({
  email, name: "Synthetic Student", role: "trainee", status: "active", cohort: "fixture-cohort", courseStartISO: "2026-09-04",
  spreadsheetId: "shared-fixture-sheet", assignedTrainer: trainerEmail, ...overrides,
});
const e1 = trainee("alias-one@example.test");
const e2 = trainee("alias-two@example.test");
const other = trainee("other@example.test", { spreadsheetId: "other-fixture-sheet" });
const instructor = trainee(trainerEmail, { role: "trainer", cohort: "T", spreadsheetId: "" });
const params = (u = e1, week = "1") => new URLSearchParams({ student: u.email, week, enrollment: JSON.stringify([u.cohort, u.courseStartISO]) });
const publicInput = (revision = 0, task = "Synthetic PT task"): WeeklyGoalInput => ({ goals: { ...EMPTY_GOALS, production: 0 }, task, revision });
const privateInput = (revision = 0): WeeklyGoalPrivateInput => ({ specialNotes: "PRIVATE-NOTE-SENTINEL", priorOutcome: "PRIVATE-OUTCOME-SENTINEL", revision });
const empty = (): WeeklyGoalRecord => ({ goals: { ...EMPTY_GOALS }, task: "", revision: 0, updatedAt: null });
const blankPrivate = (): WeeklyGoalPrivateRecord => ({ specialNotes: "", priorOutcome: "", revision: 0, updatedAt: null });
const keyString = (key: WeeklyGoalKey) => JSON.stringify([key.studentId, key.cohort, key.courseStart, key.weekStart]);
let users: Map<string, User>, arenas: Map<string, User>;
let publicRows: Map<string, WeeklyGoalRecord>, privateRows: Map<string, WeeklyGoalPrivateRecord>;
function login(email: string, role: "trainee" | "trainer" | "admin" = "trainee") {
  m.getSessionEmail.mockResolvedValue(email);
  m.getActiveUserEmail.mockResolvedValue(email);
  m.getEffectiveRole.mockResolvedValue({ role, status: "active" });
  m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: role === "trainee" ? "own" : "assigned", email });
}
beforeEach(() => {
  vi.resetAllMocks();
  m.grant.mockReturnValue(true);
  users = new Map([e1, e2, other, instructor].map(u => [u.email, { ...u }]));
  arenas = new Map(); publicRows = new Map(); privateRows = new Map();
  login(e2.email);
  m.findUserByEmail.mockImplementation(async (email: string) => users.get(email) ?? null);
  m.findActiveArenaRowByEmail.mockImplementation(async (email: string) => arenas.get(email) ?? null);
  m.listAllUsers.mockImplementation(async () => [...users.values(), ...arenas.values()]);
  // Real distinct roster selects one representative; it does not include login alias E2.
  m.listDistinctUsers.mockImplementation(async () => [users.get(e1.email), users.get(other.email), instructor]);
  m.dbEnabled.mockReturnValue(true); m.chooseDailySource.mockReturnValue("db");
  m.readSalesRowsFromDb.mockResolvedValue([]); m.readMeetingsFromDb.mockResolvedValue([]); m.readContractsFromDb.mockResolvedValue([]);
  m.readWeeklyGoal.mockImplementation(async (key: WeeklyGoalKey) => structuredClone(publicRows.get(keyString(key)) ?? empty()));
  m.readWeeklyGoalPrivate.mockImplementation(async (key: WeeklyGoalKey) => structuredClone(privateRows.get(keyString(key)) ?? blankPrivate()));
  m.saveWeeklyGoal.mockImplementation(async (key: WeeklyGoalKey, input: WeeklyGoalInput) => {
    const id = keyString(key), existing = publicRows.get(id);
    if ((existing?.revision ?? 0) !== input.revision) return false;
    publicRows.set(id, structuredClone({ ...input, revision: input.revision + 1, updatedAt: "2026-09-11T00:00:00.000Z" }));
    return true;
  });
  m.saveWeeklyGoalPrivate.mockImplementation(async (key: WeeklyGoalKey, input: WeeklyGoalPrivateInput) => {
    const id = keyString(key), existing = privateRows.get(id);
    if ((existing?.revision ?? 0) !== input.revision) return false;
    privateRows.set(id, { ...input, revision: input.revision + 1, updatedAt: "2026-09-11T00:00:00.000Z" });
    return true;
  });
});

describe("explicit save target never falls back to the active impersonation target", () => {
  it.each([null, "", "   "])("rejects absent or blank student %j on both writes even with matching enrollment", async student => {
    login(trainerEmail, "trainer");
    await loadWeeklyGoals(params(e1));
    m.getActiveUserEmail.mockResolvedValue(other.email); // B shares A's cohort/start, but not their sheet.
    const p = params(e1); if (student === null) p.delete("student"); else p.set("student", student);
    await expect(updateWeeklyGoals(p, publicInput())).rejects.toMatchObject({ status: 400 });
    await expect(updateWeeklyGoalInternal(p, privateInput())).rejects.toMatchObject({ status: 400 });
    expect(m.getActiveUserEmail).not.toHaveBeenCalled();
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled(); expect(m.saveWeeklyGoalPrivate).not.toHaveBeenCalled();
    expect(publicRows.size + privateRows.size).toBe(0);
  });
  it("explicit A writes only server-resolved A after cookie changes to B", async () => {
    login(trainerEmail, "trainer"); m.getActiveUserEmail.mockResolvedValue(other.email);
    const p = params(e1); p.set("studentId", other.spreadsheetId); p.set("spreadsheetId", other.spreadsheetId);
    await updateWeeklyGoals(p, publicInput()); await updateWeeklyGoalInternal(p, privateInput());
    for (const fn of [m.saveWeeklyGoal, m.saveWeeklyGoalPrivate]) {
      expect(fn).toHaveBeenCalledWith(expect.objectContaining({ studentId: e1.spreadsheetId }), expect.anything());
    }
    expect((await loadWeeklyGoals(params(other))).current.record.revision).toBe(0);
    expect((await loadWeeklyGoalInternal(params(other))).revision).toBe(0);
  });
  it("retains empty enrollment rejection for both write endpoints", async () => {
    login(trainerEmail, "trainer"); const p = params(e1); p.set("enrollment", "");
    await expect(updateWeeklyGoals(p, publicInput())).rejects.toMatchObject({ status: 409 });
    await expect(updateWeeklyGoalInternal(p, privateInput())).rejects.toMatchObject({ status: 409 });
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled(); expect(m.saveWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
});

describe("explicit managed links survive the real resolver's no-cookie outcomes", () => {
  it.each([
    ["trainer", "student_target_required"],
    ["trainer", "student_view_forbidden"],
    ["admin", "student_view_forbidden"],
  ] as const)("%s explicit target reaches its saved ACL when resolver returns %s", async (role, code) => {
    login(trainerEmail, role);
    m.resolveStudentViewContext.mockResolvedValue({ ok: false, status: 403, code });

    await expect(loadWeeklyGoals(params(e1))).resolves.toMatchObject({ student: { email: e1.email } });
    await expect(loadWeeklyGoalInternal(params(e1))).resolves.toMatchObject({ revision: 0 });

    expect(m.findUserByEmail).toHaveBeenCalledWith(e1.email);
    if (role === "trainer") expect(m.grant).toHaveBeenCalled();
    else expect(m.grant).not.toHaveBeenCalled();
  });

  it("keeps a resolver-assigned explicit target on the managed ACL instead of treating it as own", async () => {
    login(trainerEmail, "trainer");
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "assigned", email: e1.email });
    m.grant.mockReturnValue(false);

    await expect(loadWeeklyGoals(params(e1))).rejects.toMatchObject({ status: 403 });
    await expect(loadWeeklyGoalInternal(params(e1))).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
});

describe("stable enrollment identity across distinct-roster aliases (synthetic stateful store)", () => {
  it("E2 self save -> trainer representative E1 read/edit -> E2 reads same record and revision", async () => {
    await updateWeeklyGoals(params(e2), publicInput());
    login(trainerEmail, "trainer");
    expect((await loadWeeklyGoals(params(e1))).current.record).toMatchObject({ task: "Synthetic PT task", revision: 1 });
    await updateWeeklyGoals(params(e1), publicInput(1, "Trainer revision"));
    login(e2.email);
    expect((await loadWeeklyGoals(params(e2))).current.record).toMatchObject({ task: "Trainer revision", revision: 2 });
    expect(publicRows.size).toBe(1);
    await expect(updateWeeklyGoals(params(e2), publicInput(1, "Stale edit"))).rejects.toMatchObject({ status: 409 });
    expect((await loadWeeklyGoals(params(e2))).current.record.task).toBe("Trainer revision");
  });
  it.each(["sheet", "cohort", "course", "week"])("isolates a different %s while preserving the original enrollment", async dimension => {
    await updateWeeklyGoals(params(e2), publicInput());
    const changed = { ...e2 };
    if (dimension === "sheet") changed.spreadsheetId = "next-fixture-sheet";
    if (dimension === "cohort") changed.cohort = "next-cohort";
    if (dimension === "course") changed.courseStartISO = "2026-09-11";
    users.set(e2.email, changed);
    const p = params(changed, dimension === "week" ? "2" : "1");
    expect((await loadWeeklyGoals(p)).current.record.revision).toBe(0);
    await updateWeeklyGoals(p, publicInput(0, "Isolated task"));
    users.set(e2.email, { ...e2 });
    expect((await loadWeeklyGoals(params(e2))).current.record.task).toBe("Synthetic PT task");
    expect(publicRows.size).toBe(2);
  });
  it("private alias storage is shared only for authorized trainers and never in public projection", async () => {
    login(trainerEmail, "trainer");
    await updateWeeklyGoalInternal(params(e1), privateInput());
    expect(await loadWeeklyGoalInternal(params(e2))).toMatchObject({ revision: 1, specialNotes: "PRIVATE-NOTE-SENTINEL" });
    await updateWeeklyGoalInternal(params(e2), { ...privateInput(1), priorOutcome: "Revised private outcome" });
    expect((await loadWeeklyGoalInternal(params(e1))).revision).toBe(2);
    expect(privateRows.size).toBe(1);
    login(e2.email); m.readWeeklyGoalPrivate.mockClear();
    expect(JSON.stringify(await loadWeeklyGoals(params(e2)))).not.toMatch(/PRIVATE|specialNotes|priorOutcome/);
    await expect(loadWeeklyGoalInternal(params(e2))).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it("same sheet does not grant a student authority to address another login alias", async () => {
    await expect(updateWeeklyGoals(params(e1), publicInput())).rejects.toMatchObject({ status: 403 });
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
  it.each(["sheet", "cohort", "course", "week"])("also isolates private records by %s", async dimension => {
    login(trainerEmail, "trainer");
    await updateWeeklyGoalInternal(params(e1), privateInput());
    const changed = { ...e2 };
    if (dimension === "sheet") changed.spreadsheetId = "next-private-fixture-sheet";
    if (dimension === "cohort") changed.cohort = "next-cohort";
    if (dimension === "course") changed.courseStartISO = "2026-09-11";
    users.set(e2.email, changed);
    const p = params(changed, dimension === "week" ? "2" : "1");
    expect(await loadWeeklyGoalInternal(p)).toMatchObject({ revision: 0, specialNotes: "" });
    await updateWeeklyGoalInternal(p, { ...privateInput(), specialNotes: "Isolated note" });
    expect((await loadWeeklyGoalInternal(params(e1))).specialNotes).toBe("PRIVATE-NOTE-SENTINEL");
    expect(privateRows.size).toBe(2);
  });
});

describe("trainer login with same-email active arena enrollment", () => {
  const ownArena = trainee(trainerEmail, { cohort: "A1-1", spreadsheetId: "own-arena-sheet", assignedTrainer: "other-trainer@example.test" });
  beforeEach(() => {
    login(trainerEmail, "trainer");
    arenas.set(trainerEmail, { ...ownArena });
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "arena", email: ownArena.email, sheetOverride: ownArena.spreadsheetId });
  });
  it("resolves own public student enrollment and permits self save without internal rights", async () => {
    await updateWeeklyGoals(params(ownArena), publicInput());
    expect(await loadWeeklyGoals(params(ownArena))).toMatchObject({ student: { cohort: "A1-1" }, canReadInternal: false, current: { record: { revision: 1 } } });
    await expect(loadWeeklyGoalInternal(params(ownArena))).rejects.toMatchObject({ status: 403 });
    await expect(updateWeeklyGoalInternal(params(ownArena), privateInput())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled(); expect(m.saveWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it("another active assigned trainer can edit the arena's shared public and private records", async () => {
    login("other-trainer@example.test", "trainer");
    await updateWeeklyGoals(params(ownArena), publicInput());
    await updateWeeklyGoalInternal(params(ownArena), privateInput());
    expect((await loadWeeklyGoals(params(ownArena))).canReadInternal).toBe(true);
    expect((await loadWeeklyGoalInternal(params(ownArena))).revision).toBe(1);
  });
  it("own enrollment alias cannot bypass private denial even if the trainer is assigned to that alias", async () => {
    const ownAlias = { ...ownArena, email: "arena-alias@example.test", assignedTrainer: trainerEmail };
    users.set(ownAlias.email, ownAlias);
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "arena", email: ownAlias.email, sheetOverride: ownAlias.spreadsheetId });
    expect((await loadWeeklyGoals(params(ownAlias))).canReadInternal).toBe(false);
    await expect(loadWeeklyGoalInternal(params(ownAlias))).rejects.toMatchObject({ status: 403 });
    await expect(updateWeeklyGoalInternal(params(ownAlias), privateInput())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled(); expect(m.saveWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it.each([null, { ...ownArena, status: "archived" }, { ...ownArena, role: "trainer" }, { ...ownArena, email: "same-name-other@example.test" }])("fails safely when active same-email trainee resolution is invalid %j", async invalid => {
    m.findActiveArenaRowByEmail.mockResolvedValue(invalid);
    expect(await resolveGoalStudent(trainerEmail)).toBeNull();
    await expect(updateWeeklyGoals(params(ownArena), publicInput())).rejects.toMatchObject({ status: 403 });
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
  it("does not substitute a same-name student when the trainer has no active arena", async () => {
    arenas.clear();
    users.set("same-name@example.test", trainee("same-name@example.test", { name: instructor.name }));
    expect(await resolveGoalStudent(trainerEmail)).toBeNull();
    expect(m.listDistinctUsers).not.toHaveBeenCalled();
  });
  it("revokes internal read/write access after saved grants change despite prior successful reads", async () => {
    await loadWeeklyGoalInternal(params(e1));
    users.set(e1.email, { ...e1, assignedTrainer: "new-trainer@example.test" });
    m.grant.mockReturnValue(false);
    m.readWeeklyGoalPrivate.mockClear();
    await expect(loadWeeklyGoalInternal(params(e1))).rejects.toMatchObject({ status: 403 });
    await expect(updateWeeklyGoalInternal(params(e1), privateInput())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled(); expect(m.saveWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it("revokes internal read/write access when the real trainer becomes inactive", async () => {
    await loadWeeklyGoalInternal(params(e1));
    m.getEffectiveRole.mockResolvedValue({ role: "trainer", status: "archived" });
    m.readWeeklyGoalPrivate.mockClear();
    await expect(loadWeeklyGoalInternal(params(e1))).rejects.toMatchObject({ status: 403 });
    await expect(updateWeeklyGoalInternal(params(e1), privateInput())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled(); expect(m.saveWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
});

describe("all own enrollments deny private alias access, including archived rows", () => {
  it.each(["active", "archived"] as const)("denies private read and write for an alias of own %s enrollment", async status => {
    login(trainerEmail, "trainer");
    const oldSelf = trainee(trainerEmail, { status, spreadsheetId: e1.spreadsheetId });
    const currentArena = trainee(trainerEmail, { cohort: "A2-1", spreadsheetId: "different-current-arena", courseStartISO: "2026-09-11" });
    m.listAllUsers.mockResolvedValue([instructor, oldSelf, currentArena, e1, e2, other]);
    m.findActiveArenaRowByEmail.mockResolvedValue(currentArena);
    m.resolveStudentViewContext.mockResolvedValue({ ok: true, mode: "arena", email: e1.email, sheetOverride: e1.spreadsheetId });
    expect((await loadWeeklyGoals(params(e1))).canReadInternal).toBe(false);
    await expect(loadWeeklyGoalInternal(params(e1))).rejects.toMatchObject({ status: 403 });
    await expect(updateWeeklyGoalInternal(params(e1), privateInput())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled(); expect(m.saveWeeklyGoalPrivate).not.toHaveBeenCalled();
    // Denial must not remove trainer rights for a genuinely distinct assigned enrollment.
    expect((await loadWeeklyGoals(params(other))).canReadInternal).toBe(true);
    await updateWeeklyGoalInternal(params(other), privateInput());
    expect((await loadWeeklyGoalInternal(params(other))).revision).toBe(1);
  });
  it.each(["cohort", "course"])("does not merge separate own and assigned enrollments differing by %s", async dimension => {
    login(trainerEmail, "trainer");
    const self = trainee(trainerEmail, { status: "archived" });
    if (dimension === "cohort") self.cohort = "different-own-cohort";
    else self.courseStartISO = "2026-08-07";
    m.listAllUsers.mockResolvedValue([instructor, self, e1]);
    expect((await loadWeeklyGoals(params(e1))).canReadInternal).toBe(true);
    await updateWeeklyGoalInternal(params(e1), privateInput());
    expect((await loadWeeklyGoalInternal(params(e1))).revision).toBe(1);
  });
  it("preserves actual administrator private access despite a matching own archived row", async () => {
    login(trainerEmail, "admin");
    m.listAllUsers.mockResolvedValue([instructor, trainee(trainerEmail, { status: "archived" }), e1]);
    await updateWeeklyGoalInternal(params(e1), privateInput());
    expect((await loadWeeklyGoalInternal(params(e1))).revision).toBe(1);
  });
});

describe("cross-email arena student-view authority", () => {
  const legacyArena = trainee("legacy-arena@example.test", {
    status: "archived",
    cohort: "A1-1",
    spreadsheetId: "legacy-arena-sheet",
    assignedTrainer: "different-trainer@example.test",
  });

  beforeEach(() => {
    login(trainerEmail, "trainer");
    users.set(legacyArena.email, { ...legacyArena });
    m.resolveStudentViewContext.mockResolvedValue({
      ok: true,
      mode: "arena",
      email: legacyArena.email,
      sheetOverride: legacyArena.spreadsheetId,
    });
    m.grant.mockReturnValue(false);
  });

  it("uses the resolved arena target on the initial request without operator fallback", async () => {
    const view = await loadWeeklyGoals(new URLSearchParams({ week: "1" }));
    expect(view).toMatchObject({ student: { email: legacyArena.email, cohort: legacyArena.cohort }, canReadInternal: false });
    expect(m.readWeeklyGoal).toHaveBeenCalledWith(expect.objectContaining({
      studentId: legacyArena.spreadsheetId,
      cohort: legacyArena.cohort,
      courseStart: legacyArena.courseStartISO,
    }));
    expect(m.getActiveUserEmail).not.toHaveBeenCalled();
    expect(m.grant).not.toHaveBeenCalled();
  });

  it("allows own public save but denies private authority without managed grants", async () => {
    await expect(updateWeeklyGoals(params(legacyArena), publicInput())).resolves.toEqual({ revision: 1 });
    await expect(loadWeeklyGoalInternal(params(legacyArena))).rejects.toMatchObject({ status: 403 });
    await expect(updateWeeklyGoalInternal(params(legacyArena), privateInput())).rejects.toMatchObject({ status: 403 });
    expect(m.saveWeeklyGoal).toHaveBeenCalledWith(expect.objectContaining({ studentId: legacyArena.spreadsheetId }), publicInput());
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
    expect(m.saveWeeklyGoalPrivate).not.toHaveBeenCalled();
  });

  it("fails closed when the arena sheet binding does not match the resolved user", async () => {
    m.grant.mockReturnValue(true);
    m.resolveStudentViewContext.mockResolvedValue({
      ok: true,
      mode: "arena",
      email: legacyArena.email,
      sheetOverride: "different-sheet",
    });
    await expect(loadWeeklyGoals(new URLSearchParams({ week: "1" }))).rejects.toMatchObject({ status: 403 });
    await expect(updateWeeklyGoals(params(legacyArena), publicInput())).rejects.toMatchObject({ status: 403 });
    expect(m.readWeeklyGoal).not.toHaveBeenCalled();
    expect(m.saveWeeklyGoal).not.toHaveBeenCalled();
  });
});

describe("authorization precedes enrollment dedup in real roster and overview services", () => {
  beforeEach(() => {
    login(trainerEmail, "trainer"); users.delete(other.email);
    users.set(e1.email, { ...e1, assignedTrainer: "different-trainer@example.test" });
  });
  it("keeps the first grant-allowed alias regardless of assignment, including overview", async () => {
    expect(await listGoalStudents()).toEqual([{ email: e1.email, name: e1.name, cohort: e1.cohort }]);
    const overview = await loadGoalOverview();
    expect(overview).toHaveLength(1);
    expect(overview[0]).toMatchObject({ email: e1.email, error: null, record: { revision: 0 } });
    expect(m.readWeeklyGoal).toHaveBeenCalledWith(expect.objectContaining({ studentId: e1.spreadsheetId }));
    expect(m.listDistinctUsers).not.toHaveBeenCalled();
    expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
    expect(m.readSalesRowsFromDb).not.toHaveBeenCalled();
  });
  it("assignment changes preserve a single grant-allowed enrollment and private access", async () => {
    users.set(e1.email, { ...e1 });
    expect(await listGoalStudents()).toEqual([{ email: e1.email, name: e1.name, cohort: e1.cohort }]);
    users.set(e1.email, { ...e1, assignedTrainer: "different-trainer@example.test" });
    await expect(loadWeeklyGoalInternal(params(e1))).resolves.toMatchObject({ revision: 0 });
    expect(await listGoalStudents()).toEqual([{ email: e1.email, name: e1.name, cohort: e1.cohort }]);
  });
  it("assignment changed between roster and overview does not revoke saved grants", async () => {
    m.findUserByEmail.mockImplementation(async (email: string) => {
      const row = users.get(email);
      return row ? { ...row, assignedTrainer: "revoked-trainer@example.test" } : null;
    });
    expect(await loadGoalOverview()).toEqual([expect.objectContaining({ email: e1.email, error: null, record: expect.objectContaining({ revision: 0 }) })]);
    expect(m.readWeeklyGoal).toHaveBeenCalled(); expect(m.readWeeklyGoalPrivate).not.toHaveBeenCalled();
  });
  it("selects the exact current enrollment rather than an assigned historical enrollment", async () => {
    const prior = { ...e2, status: "archived" as const, courseStartISO: "2026-08-07" };
    const current = { ...e2, cohort: "A2-1", spreadsheetId: "new-course-sheet", assignedTrainer: "different-trainer@example.test" };
    m.listAllUsers.mockResolvedValue([instructor, prior, current]);
    expect(await listGoalStudents()).toEqual([{ email: current.email, name: current.name, cohort: current.cohort }]);
  });
});


describe("recruitment lifecycle never hides or retargets an existing goal enrollment",()=>{
  it.each(["active","archived","arena"] as const)("keeps %s student roster and detail keys through every qualification state",async(kind)=>{
    login(trainerEmail,"trainer");
    const enrollment=trainee("applicant@example.test",{status:kind==="archived"?"archived":"active",cohort:kind==="arena"?"A1-1":"8",spreadsheetId:"enrollment-key"});
    const prior=trainee(enrollment.email,{status:"archived",cohort:"4",spreadsheetId:"prior-key",courseStartISO:"2025-01-03",assignedTrainer:"different@example.test"});
    for(const status of ["pending","active","rejected","cancelled","revoked"] as const){
      const rows=applyTrainerQualifications([instructor,enrollment,prior],[{email:enrollment.email,name:"Applicant",status,department:"T"}]);
      m.listAllUsers.mockResolvedValue(rows);
      m.findUserByEmail.mockImplementation(async(email:string)=>pickCrmUser(rows.filter(u=>u.email===email)));
      expect(await listGoalStudents()).toEqual([{email:enrollment.email,name:enrollment.name,cohort:enrollment.cohort}]);
      expect(await resolveGoalStudent(enrollment.email)).toEqual(enrollment);
      await loadWeeklyGoals(params(enrollment));
      expect(m.readWeeklyGoal).toHaveBeenLastCalledWith(expect.objectContaining({studentId:enrollment.spreadsheetId,cohort:enrollment.cohort,courseStart:enrollment.courseStartISO}));
    }
  });
});

describe("관리자 본인 수강생 행", () => {
  it("관리자 이메일의 트레이너 행 대신 같은 이메일의 수강생 행으로 주간 목표를 연다", async () => {
    const adminEmail = "admin-self@example.test";
    const adminTrainer = trainee(adminEmail, { role: "trainer", cohort: "T", spreadsheetId: "" });
    const adminStudent = trainee(adminEmail, { cohort: "0", spreadsheetId: "admin-own-sheet" });
    users.set(adminEmail, adminTrainer);
    m.listAllUsers.mockImplementation(async () => [...users.values(), adminStudent]);
    login(adminEmail, "admin");
    const view = await loadWeeklyGoals(new URLSearchParams({ student: adminEmail, week: "1" }));
    expect(m.readWeeklyGoal).toHaveBeenCalledWith(expect.objectContaining({ studentId: "admin-own-sheet" }));
    expect(view).toBeTruthy();
  });

  it("트레이너는 같은 대체 경로를 쓰지 않는다", async () => {
    const tStudent = trainee(trainerEmail, { cohort: "0", spreadsheetId: "trainer-own-sheet" });
    m.listAllUsers.mockImplementation(async () => [...users.values(), tStudent]);
    login(trainerEmail, "trainer");
    await expect(loadWeeklyGoals(new URLSearchParams({ student: trainerEmail, week: "1" }))).rejects.toMatchObject({ status: 403 });
  });
});
