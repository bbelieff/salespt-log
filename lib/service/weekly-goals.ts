import { canOrgManagerView, getSessionEmail, getEffectiveRole, resolveStudentViewContext } from "@/auth/identity";
import { findUserByEmail, listAllUsers, listDistinctUsers, parseAssignedTrainers } from "@/repo/users";
import { pickCrmUser } from "@/repo/trainer-qualification";
import { findActiveArenaRowByEmail } from "@/repo/users-arena";
import { readSalesRowsFromDb } from "@/repo/db/client";
import { readMeetingsFromDb } from "@/repo/db/read-daily";
import { readWeeklyGoal, readWeeklyGoalPrivate, saveWeeklyGoal, saveWeeklyGoalPrivate } from "@/repo/db/weekly-goals";
import { usesDbStorage } from "./daily-source";
import { weeklyGoalActuals } from "./weekly-goals-actuals";
import { addDays, fmtISO, goalWeekOf, goalWeekWindow, isValidISODate, parseISO, todayKST } from "@/util/week";
import { WeeklyGoalInput, WeeklyGoalPrivateInput, type WeeklyGoalKey, type WeeklyGoalView, type GoalStudent } from "@/types/weekly-goals";
import { canAccessManagedStudent } from "./trainer-student-access";
import { activeAssigned, activeTrainerEmails } from "./trainer-pool";
import { adminEmails, adminNames } from "@/config";
import { ceremonyISO } from "@/config/cohort-dates";
import type { TrainerAccessOperation, TrainerStudentTarget } from "@/types/trainer-access";
import { isOrgCohortLabel, isPausedOrgMember, type User } from "@/types";

/** Exact enrollment key. Email alone is insufficient when a person has several registrations. */
function targetOf(u: User): TrainerStudentTarget {
  return { email: u.email, spreadsheetId: u.spreadsheetId ?? "", cohort: u.cohort ?? "", courseStart: u.courseStartISO ?? "" };
}

export class WeeklyGoalError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
async function actor() {
  const email = await getSessionEmail();
  if (!email) throw new WeeklyGoalError(401, "로그인이 필요해요.");
  const role = await getEffectiveRole(email);
  if (role.status === "pending" || (role.role === "trainer" && role.status !== "active")) {
    throw new WeeklyGoalError(403, "접근 권한이 없어요.");
  }
  return { email, role: role.role, internal: role.role === "admin" || role.role === "trainer" };
}
/** Recheck the actual freshly resolved row, including current saved grants between roster and detail. */
export async function assertGoalStudentAccess(u: User, operation: TrainerAccessOperation = "read") {
  const a = await actor();
  // 조직 관리자 「기록 보기」(ADR-0046) — 보기 쿠키가 가리키는 자기 조직 사람을 보기만. 트레이너용 내부 기록은 열지 않는다.
  if (operation === "read" && a.role !== "admin" && u.status !== "pending" && await canOrgManagerView(a.email, u.email)) {
    return { ...a, internal: false };
  }
  // 보관한 조직원이 트레이너로도 일할 때 — 멈춘 본인 기록은 여기서도 열지 않는다(ADR-0046 결정 9).
  if (u.role !== "trainee" || u.status === "pending" ||
    (isPausedOrgMember(u) && a.email.toLowerCase() === u.email.toLowerCase()) ||
    (a.role !== "admin" && a.email.toLowerCase() !== u.email.toLowerCase() &&
      a.role !== "trainer")) {
    throw new WeeklyGoalError(403, "이 수강생을 조회할 권한이 없어요.");
  }
  // #958: assignment is display data, not an access prerequisite. A trainer acting on another enrollment must
  // hold the saved grade/grants for this exact enrollment. Admin and self keep their existing boundary.
  if (a.role === "trainer" && a.email.toLowerCase() !== u.email.toLowerCase() &&
    !await canAccessManagedStudent(a.email, targetOf(u), operation)) {
    throw new WeeklyGoalError(403, "이 수강생을 조회할 권한이 없어요.");
  }
  // A trainer's own student enrollment does not inherit trainer-only note rights.
  const ownRows = a.role === "trainer" ? await listAllUsers() : [];
  const self = a.email.toLowerCase() === u.email.toLowerCase() ||
    ownRows.some(row => row.role === "trainee" && row.email.toLowerCase() === a.email.toLowerCase() &&
      row.spreadsheetId === u.spreadsheetId && row.cohort === u.cohort && row.courseStartISO === u.courseStartISO);
  return { ...a, internal: a.role === "admin" || (a.role === "trainer" && !self) };
}

/** Same-email trainer+arena convention used by me/profile; no name-based privilege expansion. */
export async function resolveGoalStudent(email: string): Promise<User | null> {
  const preferred = await findUserByEmail(email);
  if (preferred?.role !== "trainer") return preferred;
  const arena = await findActiveArenaRowByEmail(email);
  return arena?.role === "trainee" && arena.status === "active" &&
    arena.email.toLowerCase() === email.toLowerCase() ? arena : null;
}

/** 관리자 이메일에 붙은 수강생 행(예: 관리자 본인 0기 GM) — 명단(listGoalStudents)과 같은 규칙. */
async function adminOwnTraineeRow(email: string): Promise<User | null> {
  const lc = email.toLowerCase();
  const own = pickCrmUser((await listAllUsers()).filter(u => u.email.toLowerCase() === lc));
  return own?.role === "trainee" && own.status === "active" ? own : null;
}

export async function listGoalStudents(): Promise<GoalStudent[]> {
  const a = await actor();
  if (!a.internal) throw new WeeklyGoalError(403, "트레이너만 조회할 수 있어요.");
  const users = await listAllUsers();
  const fresh = await actor();
  if (!fresh.internal || fresh.email !== a.email) throw new WeeklyGoalError(403, "접근 권한이 바뀌었어요.");
  const byEmail = new Map<string, User[]>();
  for (const u of users) {
    const email = u.email.toLowerCase();
    byEmail.set(email, [...(byEmail.get(email) ?? []), u]);
  }
  const seen = new Set<string>();
  const candidates = users.filter(u => {
    // Preserve exact enrollment resolution and dedupe; assignment does not narrow saved grants.
    if (u.role !== "trainee" || u.status === "pending" || !u.spreadsheetId) return false;
    const mine = byEmail.get(u.email.toLowerCase())!;
    const addressable = pickCrmUser(mine);
    // Keep the same email-resolution convention as detail; never link an old enrollment to a new one.
    if (addressable !== u) return false;
    const key = JSON.stringify([u.spreadsheetId, u.cohort, u.courseStartISO]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // #958: a trainer's roster is narrowed to enrollments its saved grade/grants actually allow.
  // Admin keeps the existing boundary; a self enrollment is not a managed student.
  if (fresh.role !== "trainer") return candidates.map(u => ({ email: u.email, name: u.name, cohort: u.cohort }));
  const allowed = await Promise.all(candidates.map(async u =>
    u.email.toLowerCase() === fresh.email.toLowerCase() ||
    await canAccessManagedStudent(fresh.email, targetOf(u), "read")));
  return candidates.filter((_, i) => allowed[i]).map(u => ({ email: u.email, name: u.name, cohort: u.cohort }));
}

/** Resolve every request on the server; never trust a submitted cohort, role or sheet id. */
async function context(params: URLSearchParams, operation: TrainerAccessOperation = "read") {
  const a = await actor();
  const explicitTarget = params.get("student")?.trim() ?? "";
  const view = await resolveStudentViewContext();
  if (!explicitTarget && !view.ok) throw new WeeklyGoalError(view.status, "학생 화면 권한을 확인해 주세요.");
  const target = explicitTarget || (view.ok ? view.email : "");
  const resolved = await resolveGoalStudent(target);
  const u = resolved?.role !== "trainee" && a.role === "admin" ? await adminOwnTraineeRow(target) ?? resolved : resolved;
  if (!u || u.role !== "trainee" || u.status === "pending") throw new WeeklyGoalError(403, "수강생 계정을 확인해 주세요.");
  const viewMatchesUser = view.ok && (view.mode === "own" || view.mode === "arena") &&
    view.email.toLowerCase() === u.email.toLowerCase();
  if (viewMatchesUser && view.mode === "arena" && view.sheetOverride !== u.spreadsheetId) {
    throw new WeeklyGoalError(403, "수강생 계정을 확인해 주세요.");
  }
  // An own/arena student view may edit public goals, but never inherits trainer-only notes.
  // A different explicit target remains governed by the saved managed-student ACL.
  const checkedActor = viewMatchesUser
    ? { ...await actor(), internal: false }
    : await assertGoalStudentAccess(u, operation);
  if (!isValidISODate(u.courseStartISO)) throw new WeeklyGoalError(422, "수강 시작일 확인이 필요해요.");
  if (!u.spreadsheetId || !usesDbStorage(u)) {
    throw new WeeklyGoalError(503, "이 계정의 주간 목표를 아직 불러올 수 없어요.");
  }
  const date = params.get("date") || todayKST();
  if (!isValidISODate(date)) throw new WeeklyGoalError(400, "날짜를 확인해 주세요.");
  const selected = params.get("week");
  const week = selected === null ? goalWeekOf(date, u.courseStartISO) : Number(selected);
  if (!Number.isSafeInteger(week) || week < 1 || week > 5200) throw new WeeklyGoalError(400, "주차를 확인해 주세요.");
  const start = goalWeekWindow(u.courseStartISO, week).start;
  // Enrollment echo prevents an old open editor silently writing into a newly assigned cohort.
  const enrollment = params.get("enrollment");
  if (enrollment !== null && enrollment !== JSON.stringify([u.cohort, u.courseStartISO])) {
    throw new WeeklyGoalError(409, "수강 정보가 바뀌었어요. 새로 불러와 주세요.");
  }
  const key: WeeklyGoalKey = { studentId: u.spreadsheetId, cohort: u.cohort, courseStart: u.courseStartISO, weekStart: start };
  return { a: checkedActor, u, key, week };
}

/** 대시보드 진행 줄과 같은 끝 날짜(총회일, 없으면 수료일) — 그 다음 날부터 수료 후. 끝 날짜를 모르면 수료 전으로 본다.
 *  상시형 조직(ADR-0044)은 PT과제가 없어 수료생과 같은 화면이다(ADR-0045). */
export function isGraduatedOn(courseStart: string, cohort: string | undefined, graduationISO: string | undefined, today: string): boolean {
  if (isOrgCohortLabel(cohort ?? "")) return true;
  const end = ceremonyISO(courseStart, cohort) || graduationISO || "";
  return isValidISODate(end) && today > end;
}

export async function loadWeeklyGoals(params: URLSearchParams): Promise<WeeklyGoalView> {
  const { a, u, key, week } = await context(params);
  const window = goalWeekWindow(key.courseStart, week);
  const previousStart = window.prevStart;
  const [record, previous, sales, meetings] = await Promise.all([
    readWeeklyGoal(key),
    week > 1 ? readWeeklyGoal({ ...key, weekStart: previousStart }) : Promise.resolve(null),
    readSalesRowsFromDb(u.spreadsheetId), readMeetingsFromDb(u.spreadsheetId),
  ]);
  const all = await listDistinctUsers();
  // 담당T = 수강생관리 「담당」과 같은 활성 트레이너만 — 퇴출 트레이너 잔재가 저장 칸에 남아 있어도 빼고 보인다(2026-11-06 belie).
  const pool = activeTrainerEmails(all, adminEmails());
  const names = adminNames();
  const trainers = activeAssigned(parseAssignedTrainers(u.assignedTrainer), pool).map(email =>
    all.find(t => t.email.toLowerCase() === email)?.name || names[email] || email);
  const weekData = (start: string, number: number, saved: typeof record) => {
    const end = fmtISO(addDays(parseISO(start), 6));
    return { week: number, start, end, record: saved, actuals: weeklyGoalActuals(sales, meetings, [], start, end) };
  };
  // Meeting-report copy uses the previous week relative to the selected planning week
  // (week4 goals -> week3 actuals), never server today or selected current actuals.
  // Week 1 reports the genuine immediately preceding Fri-Thu raw records (0 if none).
  const reportingStart = previousStart;
  const reportingEnd = window.prevEnd;
  // Same metric definitions, widened to week 1 … end of the previous week. Week 1 has no history.
  const cumulative = week > 1
    ? weeklyGoalActuals(sales, meetings, [], window.firstStart, window.prevEnd)
    : { production: 0, inflow: 0, contacts: 0, meetings: 0, contracts: 0 };
  // Explicit public projection: never spread User (tokens) or private record into a response.
  return {
    student: { email: u.email, name: u.name, cohort: u.cohort, courseStart: u.courseStartISO, region: u.team, trainers },
    current: weekData(key.weekStart, week, record),
    previous: previous ? weekData(previousStart, week - 1, previous) : null,
    reporting: { start: reportingStart, end: reportingEnd, actuals: weeklyGoalActuals(sales, meetings, [], reportingStart, reportingEnd) },
    cumulative,
    canReadInternal: a.internal,
    graduated: isGraduatedOn(u.courseStartISO, u.cohort, u.graduationISO, todayKST()),
  };
}

export async function updateWeeklyGoals(params: URLSearchParams, body: unknown) {
  if (!params.get("student")?.trim()) throw new WeeklyGoalError(400, "저장할 수강생을 확인해 주세요.");
  const { key } = await context(params, "write");
  if (!params.has("week") || !params.has("enrollment")) throw new WeeklyGoalError(400, "저장할 주차와 수강 정보를 확인해 주세요.");
  const parsed = WeeklyGoalInput.safeParse(body);
  if (!parsed.success) throw new WeeklyGoalError(400, "목표는 0 이상의 정수 또는 빈칸으로 입력해 주세요.");
  if (!(await saveWeeklyGoal(key, parsed.data))) throw new WeeklyGoalError(409, "다른 곳에서 수정했어요. 입력을 보관한 뒤 최신 내용을 불러와 주세요.");
  return { revision: parsed.data.revision + 1 };
}
export async function loadWeeklyGoalInternal(params: URLSearchParams) {
  const { a, key } = await context(params);
  if (!a.internal) throw new WeeklyGoalError(403, "내부 기록을 조회할 권한이 없어요.");
  return readWeeklyGoalPrivate(key);
}
export async function updateWeeklyGoalInternal(params: URLSearchParams, body: unknown) {
  if (!params.get("student")?.trim()) throw new WeeklyGoalError(400, "저장할 수강생을 확인해 주세요.");
  const { a, key } = await context(params, "write");
  if (!a.internal) throw new WeeklyGoalError(403, "내부 기록을 수정할 권한이 없어요.");
  if (!params.has("week") || !params.has("enrollment")) throw new WeeklyGoalError(400, "저장할 주차와 수강 정보를 확인해 주세요.");
  const parsed = WeeklyGoalPrivateInput.safeParse(body);
  if (!parsed.success) throw new WeeklyGoalError(400, "내부 기록 입력을 확인해 주세요.");
  if (!(await saveWeeklyGoalPrivate(key, parsed.data))) throw new WeeklyGoalError(409, "내부 기록이 다른 곳에서 수정됐어요. 입력을 보관한 뒤 최신 내용을 불러와 주세요.");
  return { revision: parsed.data.revision + 1 };
}
