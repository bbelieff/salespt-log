/**
 * Layer: service — 구글 캘린더 → 경영일지 「일반 일정」 가져오기 실행부(gcal-import, 2026-11-21 belie).
 *
 * 2026-07 설계는 앱→구글 단방향이었다(google-calendar-sync §0). belie 가 「구글에서 넣은 일정도
 * 경영일지에 기록」을 요청해, 구글에서 직접 만든 일정만 **일반 일정(분류 기타)** 으로 들인다.
 * 미팅·통계에는 들어가지 않는다(일반 = 비집계, consultation-log §1-3).
 *
 * - 대상: 연결된 사용자 본인의 대상 캘린더, 오늘 기준 7일 전 ~ 90일 뒤.
 * - 판단은 gcal-import-plan(순수). 여기서는 읽기·저장만.
 * - 가져온 일정은 todo.gcalSource 로 표시 → gcal-sync 가 구글로 다시 올리지 않는다.
 * - 행 id = (이메일·캘린더·구글 일정 id) 해시 → 동시에 두 번 돌아도, 앱에서 지운 뒤 다시 돌아도
 *   새 행이 생기지 않는다(createTodo operationId 멱등 경로).
 * - DB 저장 기수만(시트 저장 기수는 멱등 생성이 불가해 건너뜀 — todos.createTodo 주석).
 * - 같은 사용자 1분 안 재호출은 건너뜀(화면을 열 때마다 부르므로).
 * - 앱이 올린 일정을 구글에서 옮기거나 늘렸으면 앱 기록도 맞춘다(gcal 개선 3, 판단은 gcal-pullback-plan).
 * - 화면을 열 때와 서버 시계(15분, dispatchGcalImports) 두 곳에서 돈다.
 */
import { createHash } from "node:crypto";
import { noteGcalFailure, noteGcalSuccess } from "@/service/gcal-health";
import { getGcalConnection } from "@/repo/gcal-token";
import { listEventsInRange } from "@/repo/gcal-client";
import { findUserByEmail } from "@/repo/users";
import { usesDbStorage, sourceCohort } from "./daily-source";
import { listConnectedGcalEmails } from "@/repo/db/gcal-tokens";
import { readRowsUpdatedAt } from "@/repo/db/row-updated-at";
import { createTodo, listAllTodos, patchTodo, removeTodo, TodoOperationConflict } from "./todos";
import { importTodoId, planGcalImport } from "./gcal-import-plan";
import { planPullback } from "./gcal-pullback-plan";
import { patchMeeting, resolveCtx } from "./contact";
import { listAllMeetingsRecord } from "./meetings-write";
import { isPausedAccount } from "./paused-member";

const PAST_DAYS = 7;
const FUTURE_DAYS = 90;
const MIN_INTERVAL_MS = 60_000;
const MAX_CREATES = 200;

export interface GcalImportResult {
  ran: boolean;
  /** ran=false 일 때 이유 */
  reason?: "not_connected" | "sheet_storage" | "throttled" | "no_user";
  created: number;
  updated: number;
  removed: number;
  /** 구글에서 고친 앱 일정을 앱에 맞춘 수 */
  pulled: number;
}

const lastRun = new Map<string, number>();
const inFlight = new Map<string, Promise<GcalImportResult>>();

const empty = (reason: GcalImportResult["reason"]): GcalImportResult => ({
  ran: false,
  reason,
  created: 0,
  updated: 0,
  removed: 0,
  pulled: 0,
});

/** 화면이 부르는 진입점 — 같은 사용자 동시 호출은 하나로 합치고, 1분 안 재호출은 건너뛴다. */
export function importGcalEvents(email: string, now: Date = new Date()): Promise<GcalImportResult> {
  const running = inFlight.get(email);
  if (running) return running;
  const last = lastRun.get(email) ?? 0;
  if (now.getTime() - last < MIN_INTERVAL_MS) return Promise.resolve(empty("throttled"));
  lastRun.set(email, now.getTime());
  const p = runImport(email, now).finally(() => inFlight.delete(email));
  inFlight.set(email, p);
  return p;
}

async function runImport(email: string, now: Date): Promise<GcalImportResult> {
  const conn = await getGcalConnection(email);
  if (!conn.connected || !conn.refreshToken) return empty("not_connected");
  const user = await findUserByEmail(email);
  if (!user) return empty("no_user");
  if (!usesDbStorage(sourceCohort(user))) return empty("sheet_storage");

  const calendarId = conn.settings.calendarId || "primary";
  const day = 86_400_000;
  let events;
  try {
    events = await listEventsInRange(
      conn.refreshToken,
      calendarId,
      new Date(now.getTime() - PAST_DAYS * day).toISOString(),
      new Date(now.getTime() + FUTURE_DAYS * day).toISOString(),
    );
  } catch (e) {
    await noteGcalFailure(email, conn.settings, e, "import"); // 토큰 거절이면 「연결이 풀렸어요」 표식
    throw e;
  }
  await noteGcalSuccess(email, conn.settings);
  const allTodos = await listAllTodos(email);
  const imported = allTodos.filter((t) => t.gcalSource);
  const actions = planGcalImport(events, imported);

  const result: GcalImportResult = { ran: true, created: 0, updated: 0, removed: 0, pulled: 0 };
  result.pulled = await pullBack(email, events, allTodos).catch((e) => {
    console.warn("[gcal-import] 구글 수정 반영 실패(건너뜀):", e instanceof Error ? e.message : e);
    return 0;
  });
  for (const a of actions) {
    try {
      if (a.kind === "remove") {
        await removeTodo(email, a.todo.id); // 휴지통으로 — 되살리기 가능
        result.removed++;
      } else if (a.kind === "update") {
        await patchTodo(email, a.todo.id, {
          ...a.fields,
          gcalSource: { eventId: a.event.id, updated: a.event.updated },
        });
        result.updated++;
      } else {
        if (result.created >= MAX_CREATES) continue;
        const id = importTodoId(
          createHash("sha1").update(`${email}|${calendarId}|${a.event.id}`).digest("hex"),
        );
        await createTodo(
          email,
          {
            contractRef: "",
            institutionRef: "",
            업체명: "",
            type: "일반",
            분류: "기타",
            ...a.fields,
            showOnCalendar: true,
            gcalSource: { eventId: a.event.id, updated: a.event.updated },
          },
          { operationId: id },
        );
        result.created++;
      }
    } catch (e) {
      // 같은 일정을 이미 가져왔거나 앱에서 지운 경우(같은 행 id) — 조용히 건너뜀.
      if (e instanceof TodoOperationConflict) continue;
      console.warn("[gcal-import] 일정 1건 처리 실패(건너뜀):", e instanceof Error ? e.message : e);
    }
  }
  return result;
}

/** 구글에서 옮기거나 늘린 앱 일정 → 앱 기록(나중에 고친 쪽 우선). 맞춘 수를 돌려준다. */
async function pullBack(
  email: string,
  events: Awaited<ReturnType<typeof listEventsInRange>>,
  todos: Awaited<ReturnType<typeof listAllTodos>>,
): Promise<number> {
  const appEvents = events.filter((e) => e.salesptId && e.status !== "cancelled");
  if (appEvents.length === 0) return 0;
  const ctx = await resolveCtx(email);
  const meetings = await listAllMeetingsRecord(ctx);
  const ids = new Set(appEvents.map((e) => e.salesptId));
  const refs = [
    ...meetings.filter((m) => ids.has(m.id)).map((m) => ({ tab: "meetings", rowKey: m.id })),
    ...todos.filter((t) => ids.has(t.id)).map((t) => ({ tab: "todos", rowKey: t.id })),
  ];
  const savedAt = await readRowsUpdatedAt(ctx.spreadsheetId, refs);
  let n = 0;
  for (const a of planPullback(appEvents, meetings, todos, savedAt)) {
    try {
      if (a.kind === "meeting") await patchMeeting(email, a.id, a.partial);
      else await patchTodo(email, a.id, a.partial);
      n++;
    } catch (e) {
      console.warn("[gcal-import] 구글 수정 1건 반영 실패(건너뜀):", e instanceof Error ? e.message : e);
    }
  }
  return n;
}

const DISPATCH_BUDGET_MS = 20_000;

/**
 * 서버 시계(15분)용 — 구글을 연결한 사람 모두를 차례로 가져온다(gcal 개선 3).
 * 정해진 시간 안에 못 끝낸 사람은 다음 시계에서. 1분 제한·동시 호출 합치기는 importGcalEvents 그대로.
 */
export async function dispatchGcalImports(
  now = new Date(),
  budgetMs = DISPATCH_BUDGET_MS,
): Promise<{ users: number; ran: number; failed: number; left: number }> {
  const stats = { users: 0, ran: 0, failed: 0, left: 0 };
  if (process.env.GCAL_AUTO_IMPORT === "0") return stats;
  const emails = await listConnectedGcalEmails();
  // 오래 안 돈 사람부터
  emails.sort((a, b) => (lastRun.get(a) ?? 0) - (lastRun.get(b) ?? 0));
  stats.users = emails.length;
  const deadline = Date.now() + budgetMs;
  let i = 0;
  for (; i < emails.length && Date.now() < deadline; i++) {
    if (await isPausedAccount(emails[i]!)) continue; // 보관한 조직원(ADR-0046)은 쉰다
    try {
      const r = await importGcalEvents(emails[i]!, now);
      if (r.ran) stats.ran++;
    } catch {
      stats.failed++; // 토큰 풀림은 noteGcalFailure 가 표식·계수
    }
  }
  stats.left = emails.length - i;
  return stats;
}

/** 시험용 — 사용자별 1분 제한 기록 초기화. */
export function resetGcalImportThrottle(): void {
  lastRun.clear();
  inFlight.clear();
}
