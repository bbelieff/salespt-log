/**
 * DB관리시트 저장 엔진 — React 와 무관한 상태 저장소(2026-10-19 구조 개선 ⑪).
 *
 * 전에는 use-db-sheet 훅 안의 ref 7개에 숨어 있어 화면을 그려야만 시험할 수 있었다.
 * 규칙은 그대로 옮겼다:
 *  - 칸 수정은 0.5초 모아서 저장(mutate → saveSnapshot), 저장은 한 줄로 차례대로(enqueue).
 *  - 아직 저장되지 않은 글이 있는 줄은 서버 답을 받아도 화면 값을 지키고 서버 결과 칸만 반영(accept, unsaved).
 *  - 같은 업체의 일은 누른 순서대로 하나씩 보낸다(inTurn).
 *  - 저장이 실패하면 그 업체만 멈추고 다른 업체는 계속 저장한다(2026-12-26, failed). 적은 내용은 화면에 그대로 있고, 그 업체를 또 고치거나 「다시 저장」을
 *    누르면 안 된 것부터 순서대로 다시 보낸다(catchUp). 그래도 안 되면 그 업체에 이어질 일(컨택결과·예약 등)은 보내지 않는다.
 *  - 기록 설정·삭제는 미리보기를 본 그 버전 그대로일 때만 확정(previews).
 *  - 여러 줄 삭제는 10초 동안 화면에서만 숨기고(서버 무변경) 「되돌리기」가 없으면 그때 확정한다.
 * 화면(use-db-sheet)은 subscribe/getState 로 읽고, 쿼리 무효화·오늘 날짜·전송은 바깥에서 넣는다.
 */
import { ZodError } from "zod";
import { DbSheetLeadInput, type DbSheetLead, type DbSheetManualStage, type DbSheetAbsence, type DbSheetTrashItem } from "@/types/db-sheet";
import { apiFetch } from "@/util/api-fetch";
import type { Row, Key } from "./model";
import type { ContactDraft } from "./ContactPanel";
import type { SaveFailure } from "./SaveFailNotice";
import { DEFAULT_RECORDING, dropsEdits, hasAbsence, isMine, missedHour, noticeAbsence, overlay, perCompany, stored } from "./saved-row";
import { refused, SheetRequestError, type Recording, type RecordingImpact, type sheetRequest } from "./recording-client";
import type { ImportResult } from "./ImportResultNotice";

/** 10초 되돌리기 동안 숨겨 둔 삭제 — 확정 전이라 서버에는 아직 그대로 있다. 숫자는 함께 정리될 일별 기록. */
export type PendingDelete = { count: number; inflow: number; contacts: number; meetings: number };
/** 표에서 「부재」를 고른 뒤 뜨는 알림 한 건 — hour = 함께 저장한 시각(null = 8시 전·21시 뒤라 안 남김), kept = 이 저장 전부터 그날 있던 시각(알림이 지우지 않는다). */
export type CalledNotice = { id: string; date: string; hour: number | null; kept: readonly number[] };
/** 여러 줄 작업 결과 — 바꾼 수 · 이미 그 상태 · 바꾸지 못한 줄(이유). */
export type BulkOutcome = { done: number; unchanged: number; blocked: { id: string; company: string; reason: string }[] };

export type DbSheetState = {
  leads: DbSheetLead[];
  deleting: PendingDelete | null;
  /** 저장 오류와 별개로 보여 줄 안내(예: 삭제 확정 실패). */
  notice: string;
  called: CalledNotice | null;
  suppliers: string[];
  addition: ImportResult | null;
  loading: boolean;
  pending: number;
  /** 예약을 보내는 중인 업체 — 답이 오면 미팅예약·업체정보 칸이 미팅의 값으로 바뀌므로, 그동안 그 칸을 잠근다. */
  booking: readonly string[];
  failed: SaveFailure[];
  /** 목록을 불러오지 못한 이유(저장 실패는 failed). */
  error: string;
  /** 불러오기 실패 코드 — "unsupported" 면 DB 목록이 없는 기수(일별 기록으로 보낸다). */
  errorCode?: string;
};

export type DbSheetStoreDeps = {
  transport: typeof sheetRequest;
  /** 저장 뒤 다른 화면 캐시 새로고침. */
  invalidate: () => Promise<unknown>;
  today: () => string;
  /** 지금 시각(8~21시, 밖이면 null) — 부재로 저장할 때 건 시각으로 함께 남긴다. */
  callHour: () => number | null;
  /** 가져온 행의 첫 상담 초안(ContactPanel 규칙). */
  contactDraft: (row: Row) => ContactDraft;
  /** 0.5초 모으기 — 시험에서 가짜 타이머로 바꾼다. */
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (t: ReturnType<typeof setTimeout>) => void;
};

export function createDbSheetStore(deps: DbSheetStoreDeps) {
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((t) => clearTimeout(t));
  let state: DbSheetState = { leads: [], deleting: null, notice: "", called: null, suppliers: [], addition: null, loading: true, pending: 0, booking: [], failed: [], error: "" };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<DbSheetState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
  const bumpPending = (n: number) => set({ pending: state.pending + n });

  let local: DbSheetLead[] = [];
  let server = new Map<string, DbSheetLead>();
  let tail: Promise<void> = Promise.resolve();
  const lanes = new Map<string, Promise<void>>();
  /** 저장하지 못한 일, 한 순서대로 — 열쇠는 「업체:일」(칸 저장 save·최초상담일 first·컨택결과 contact:고른 차례·예약 meeting). */
  const failures = new Map<string, SaveFailure & { again: () => Promise<void> }>();
  /** 답을 못 받은 요청 — 서버에는 들어갔을 수 있다. 보낸 것, 들어갔다면 그 업체가 어떤 모습일지, 들어간 것을 알았을 때 화면에 옮기는 법을 적어 둔다. */
  const unanswered = new Map<string, { sent: string; landed: (row: DbSheetLead) => boolean; take: (rows: DbSheetLead[]) => void }>();
  /** 고치거나 고를 때마다 하나씩 커지는 차례 — 무엇을 나중에 했는지, 보낸 뒤에 또 고쳤는지를 이것으로 가린다. */
  let turn = 0;
  /** 저장되지 않은 글을 마지막으로 고친 차례 — 저장되면 지운다. */
  const unsaved = new Map<string, number>();
  /** 마지막으로 고른 다음 연락일과 그 차례 · 아직 저장되지 않은 최초상담일을 고른 차례. */
  const pickedNext = new Map<string, { turn: number; next: string }>(), pickedFirst = new Map<string, number>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const previews = new Map<string, { revision: number; recording: string; deleting: boolean }>();
  const scheduleVersions = new Map<string, number>();

  const request = async (body?: unknown) => (await deps.transport(body)).leads;
  function remember(rows: DbSheetLead[]) {
    set({ suppliers: [...new Set([...state.suppliers, ...rows.map((r) => r.supplier)].filter(Boolean))] });
  }
  /** 줄이 사라지면(삭제·다시 읽기) 그 줄의 건 시각 알림도 닫는다. */
  function show(rows: DbSheetLead[]) {
    const { called } = state;
    local = rows; set({ leads: rows, ...(called && !rows.some((r) => r.id === called.id) ? { called: null } : {}) });
  }

  /** 처음 불러오기 — 돌려주는 함수를 부르면 늦게 온 응답을 버린다(화면이 먼저 닫힌 경우). */
  function load(): () => void {
    let active = true;
    deps.transport().then((payload) => {
      if (!active) return;
      const rows = payload.leads;
      set({ suppliers: payload.suppliers ?? rows.map((r) => r.supplier) });
      server = new Map(rows.map((r) => [r.id, r]));
      unsaved.clear();
      show(rows);
    }).catch((e: Error & { code?: string }) => { if (active) set({ error: e.message, errorCode: e.code }); })
      .finally(() => { if (active) set({ loading: false }); });
    return () => { active = false; };
  }

  function enqueue(work: () => Promise<void>): Promise<void> {
    bumpPending(1);
    const job = tail.then(async () => { await work(); await deps.invalidate(); });
    tail = job.catch(() => {}).finally(() => bumpPending(-1));
    return job;
  }
  /** 남은 실패를 화면에 — 목록에서 사라진 업체 것은 버린다. */
  function showFailed() {
    for (const [key, { id }] of failures) if (!server.has(id)) failures.delete(key);
    if (failures.size || state.failed.length) set({ failed: perCompany(failures) });
  }
  /** 같은 업체의 일은 누른 순서대로 하나씩 — 앞의 것이 끝나야(안 됐어도) 다음 것을 시작한다. 겹치면 먼저 고른 결과가 나중에 가서 새 결과를 덮는다. */
  function inTurn(id: string, work: () => Promise<void>): Promise<void> {
    bumpPending(1);
    const job = (lanes.get(id) ?? Promise.resolve()).then(work);
    lanes.set(id, job.catch(() => {}).finally(() => bumpPending(-1)));
    return job;
  }
  /** 보내 본다 — 안 되면 이유와 다시 할 일을 남기고 던진다. 되면 지운다. */
  async function attempt(id: string, kind: string, work: () => Promise<void>): Promise<void> {
    const key = `${id}:${kind}`;
    if (kind === "meeting") set({ booking: [...state.booking, id] });
    try { await work(); failures.delete(key); }
    catch (raw) {
      const e = raw instanceof ZodError ? new SheetRequestError("날짜·유입채널·필수 입력값을 확인해 주세요.", undefined, [], undefined, 400) : (raw as Error);
      const waiting = kind !== "save" && failures.has(`${id}:save`); // 칸 저장이 안 돼서 아직 보내지 않은 일
      failures.set(key, { id, message: e.message, retry: waiting || !refused(e), reload: !waiting && e instanceof SheetRequestError && e.status === 409, again: () => attempt(id, kind, work) });
      throw e;
    } finally { if (kind === "meeting") set({ booking: state.booking.filter((b) => b !== id) }); showFailed(); }
  }
  /** 되돌려 둔 다음 연락일이 있으면 이어서 저장한다(accept) — 안 되면 칸 저장 실패로 남는다. */
  const saveNext = async (id: string) => { if (unsaved.has(id) && !timers.has(id)) await saveSnapshot(id).catch(() => {}); };
  /** 밀린 저장을 끝낸 다음 보낸다. */
  async function afterCatchUp(id: string, work: () => Promise<void>, key?: string) { await catchUp(id, key); await enqueue(work); await saveNext(id); }
  /** 이 업체에 새로 고른 일 — 안 되면 failed 에 남겨 나중에 다시 보낸다. 앞서 안 된 같은 일과 서버가 거절한 컨택결과는 이것이 대신한다. 거절된 예약은 고를 때 이미 안내한 것(told)만 접는다 — 답을 기다리는 사이에 골랐으면 예약이 안 된 것을 모른다. */
  function track(id: string, kind: string, work: () => Promise<void>): Promise<void> {
    const key = `${id}:${kind}`, told = failures.get(`${id}:meeting`);
    return inTurn(id, () => {
      for (const [k, f] of failures) if (k === key || (kind !== "first" && !f.retry && (f === told || k.startsWith(`${id}:contact`)))) failures.delete(k);
      return attempt(id, kind, () => afterCatchUp(id, work, key));
    });
  }
  /** 안 되면 누른 자리에 이유를 바로 보여 주는 일 — failed 에 남기지 않는다. */
  const once = (id: string, work: () => Promise<void>) => inTurn(id, () => afterCatchUp(id, work));
  /** 답을 못 받은 요청이 있으면 서버를 다시 읽어, 들어가 있으면 그 버전 위에 잇고 보냈던 것을 돌려준다 — 내가 보낸 것을 「다른 화면에서 변경」으로 막지 않게. */
  async function settle(id: string): Promise<string | undefined> {
    const mine = unanswered.get(id); if (!mine) return;
    const known = server.get(id)!, latest = (await request()).find((r) => r.id === id);
    if (!latest || !isMine(known, latest, mine.landed)) return; // 정말 다른 화면이 바꿨으면 예전처럼 서버가 거절한다
    unanswered.delete(id); mine.take([latest]);
    return mine.sent;
  }
  /** 이 업체의 요청 하나 — 들어가면 take 로 화면에 옮긴다. 앞서 답을 못 받은 것이 같은 요청이었고 들어가 있으면 또 보내지 않는다. */
  async function send(id: string, body: (lead: DbSheetLead) => object | null, landed: (row: DbSheetLead) => boolean, take: (rows: DbSheetLead[]) => void = accept) {
    const sent = JSON.stringify(body(server.get(id)!));
    if (await settle(id) === sent) return take([server.get(id)!]);
    const lead = server.get(id)!, now = body(lead); // 다시 읽는 사이에 더 고쳤을 수 있다
    if (!now) return;
    const rows = await request({ ...now, revision: lead.revision }).catch((e) => {
      if (!refused(e)) unanswered.set(id, { sent: JSON.stringify(now), landed, take });
      throw e;
    });
    unanswered.delete(id); take(rows);
  }
  /** 화면에 둘 줄 — 저장되지 않은 글이 있으면 서버 줄을 얹기만 한다. */
  const merge = (row: DbSheetLead | undefined, saved: DbSheetLead) => (row && unsaved.has(saved.id) ? overlay(row, saved, scheduleVersions.has(saved.id)) : saved);
  /** 서버 줄을 화면에 옮긴다. since = 결과·부재를 고른 차례 — 서버가 다음 연락일을 다시 잡으므로, 그 뒤에 고른 날짜는 화면에 두고 아직 안 보낸 것으로 되돌린다. */
  function accept(rows: DbSheetLead[], since = Infinity) {
    remember(rows);
    for (const row of rows) {
      const later = pickedNext.get(row.id), shown = local.find((r) => r.id === row.id), known = server.get(row.id); server.set(row.id, row);
      if (shown && known && dropsEdits(shown, known, row)) set({ notice: `${row.company || "이름 없는 업체"} 미팅이 먼저 잡혀, 그 뒤에 고친 값은 저장되지 않았어요. 지금 값을 보고 다시 고쳐 주세요.` });
      if (later && later.turn > since && later.next !== row.next) { scheduleVersions.set(row.id, later.turn); unsaved.set(row.id, ++turn); }
    }
    show(local.map((row) => { const saved = rows.find((r) => r.id === row.id); return saved ? merge(row, saved) : row; }));
  }
  /** 화면의 이 줄을 그대로 저장한다 — 앞서 실패한 칸도 함께 간다. */
  function saveSnapshot(id: string) {
    return attempt(id, "save", () => enqueue(async () => {
      let edit: number | undefined, scheduled: number | undefined, lead: DbSheetLeadInput;
      await send(id, () => { // send 가 서버를 다시 읽어 화면 줄이 달라졌으면 달라진 줄을 보낸다
        edit = unsaved.get(id); scheduled = scheduleVersions.get(id); lead = DbSheetLeadInput.parse(local.find((r) => r.id === id));
        return { action: "save", lead, ...(scheduled ? { scheduleNext: true } : {}) };
      }, (row) => stored(row) === stored(lead), (rows) => {
        if (scheduleVersions.get(id) === scheduled) scheduleVersions.delete(id);
        if (unsaved.get(id) === edit) unsaved.delete(id);
        accept(rows);
      });
    }));
  }
  function mutate(id: string, update: (row: DbSheetLead) => DbSheetLead) {
    const row = local.find((r) => r.id === id); if (!row) return;
    const next = update(row);
    unsaved.set(id, ++turn); show(local.map((r) => (r.id === id ? next : r)));
    const previous = timers.get(id);
    if (previous) { clearTimer(previous); bumpPending(-1); }
    bumpPending(1);
    timers.set(id, setTimer(() => { void flush(id).catch(() => {}); }, 500));
  }
  /**
   * 이 업체의 밀린 저장을 끝낸다 — 칸 저장 먼저, 그다음 앞서 안 된 일을 한 순서대로(서버가 거절한 일은 건너뛴다). 나중 일이 앞지르면 예전 컨택결과가 새 결과를 덮는다.
   * before = 지금 하려는 일의 열쇠(그 뒤에 안 된 일은 다음 차례).
   */
  async function catchUp(id: string, before?: string) {
    const timer = timers.get(id);
    if (timer) { clearTimer(timer); timers.delete(id); bumpPending(-1); } else await tail;
    if (unsaved.has(id)) await saveSnapshot(id);
    for (const key of [...failures.keys()]) {
      if (key === before) break;
      const failure = failures.get(key); // 앞의 것을 보내는 사이에 접었으면(날짜를 고침·「무시하고 이동」) 없다
      if (failure?.id === id && failure.retry) await failure.again().catch((e) => { if (!refused(e)) throw e; });
    }
  }
  const flush = (id: string) => inTurn(id, async () => { await catchUp(id); if (unanswered.has(id)) await enqueue(async () => { await settle(id); }); await saveNext(id); });
  function firstDate(id: string, first: string) {
    const chosen = ++turn; pickedFirst.set(id, chosen);
    return track(id, "first", async () => {
      await send(id, () => ({ action: "first-date", id, first }), (row) => row.first === first);
      if (pickedFirst.get(id) === chosen) pickedFirst.delete(id);
    });
  }
  /** 시각을 바꾸지 못한 채 떠 있는 알림 — 이유는 그 알림에만 적혀 있다. */
  let missed: CalledNotice | null = null;
  const missedLine = ({ id }: CalledNotice) => missedHour(local.find((r) => r.id === id));
  /** 다른 저장 때문에 알림이 바뀌거나 닫힐 때 — 시각을 바꾸지 못했다는 말이 함께 사라지지 않게 안내 줄로 옮긴다. */
  const swapCalled = (called: CalledNotice | null) => set({ called, ...(missed && missed === state.called ? missedLine(missed) : {}) });
  const endCalled = (id: string) => { if (state.called?.id === id) swapCalled(null); };
  /**
   * 컨택결과 저장. 오늘 부재로 적으면 누른 순간의 시각을 건 시각으로 함께 남긴다 — 어제·그제로 적으면 지금은 건 시각이 아니고, 미팅이 이어진 DB 는 부재 기록 칸이 없다.
   * notify = 표에서 고름: 저장되면 남긴 시각을 알림으로 보여 준다(DB정보는 바로 아래 「부재 기록」에 보인다).
   * 저장이 안 돼 나중에 다시 보낼 때도 건 시각은 누른 순간 그대로다. 그사이 다른 결과를 골라도 앞의 것을 먼저 보낸다 — 그날의 컨택·건 시각이 끊기지 않았을 때와 똑같이 남는다.
   */
  function record(id: string, result: string, date: string, notify = false) {
    const calledNow = result === "부재" && date === deps.today() && !local.find((r) => r.id === id)?.meetingId;
    const hour = calledNow ? deps.callHour() : null;
    // 같은 줄을 또 부재로 적으면 앞 저장의 알림은 바로 닫는다 — 열어 두면 거기서 고른 시각과 곧 뜰 새 알림의 시각이 어긋난다.
    if (calledNow) endCalled(id);
    const chosen = ++turn; let kept: number[] | undefined;
    return track(id, `contact:${chosen}`, async () => {
      // 처음 보내기 전에 한 번만 읽는다 — 답을 못 받아 다시 보낼 때는 이미 들어간 내 시각이 섞여 있다.
      kept ??= (server.get(id)!.absences ?? []).filter((a) => a.date === date).map((a) => a.hour);
      await send(id, (lead) => ({ action: "contact", id, date, result, note: lead.contact.note, ...(hour === null ? {} : { hour }) }), (row) => row.result === result && row.contact.date === date && (hour === null || hasAbsence(row, { date, hour })), (rows) => accept(rows, chosen));
      if (notify && calledNow) swapCalled({ id, date, hour, kept });
      else endCalled(id);
    });
  }
  function edit(id: string, key: Key, value: string) {
    if (key === "first") {
      // 칸을 눌렀다 떼기만 한 경우(값 그대로)는 저장하지 않는다 — 빈 「직접 입력」이 자동 기록을 막던 원인. 앞서 고른 날짜가 아직 저장 전이면 되돌리는 것도 고른 것이다.
      if (!pickedFirst.has(id) && (local.find((row) => row.id === id)?.first ?? "") === value) return;
      void firstDate(id, value).catch(() => {}); return;
    }
    if (key === "result") { void record(id, value, deps.today(), true).catch(() => {}); return; }
    if (key === "next") {
      if (local.find((row) => row.id === id)?.next === value) return;
      pickedNext.set(id, { turn: turn + 1, next: value }); scheduleVersions.set(id, turn + 1);
    }
    if (["stage", "memo", "inflow"].includes(key)) return;
    mutate(id, (row) => ({ ...row, [key]: value }));
  }
  function asInfo(id: string, patch: { asReceived?: boolean; asNote?: string }) {
    mutate(id, (row) => ({ ...row, ...patch }));
  }
  function contact(id: string, value: ContactDraft) {
    // 미팅 날짜·시간을 고치면 앞서 안 된 예약은 접는다 — 고치는 중의 값으로 예약되지 않게. 칸이 다 차 있으면 미팅예약 칸이 다시 예약한다(ContactPanel).
    const old = local.find((r) => r.id === id)?.contact;
    if (old && (old.meetingDate !== value.meetingDate || old.time !== value.time) && failures.delete(`${id}:meeting`)) showFailed();
    mutate(id, (row) => ({ ...row, contact: { ...value, companyName: value.companyName ?? row.company } }));
  }
  function register(id: string) {
    set({ booking: [...state.booking, id] }); // 앞선 저장을 기다리는 동안에도 잠근다
    return track(id, "meeting", () => send(id, () => ({ action: "meeting", id }), (row) => !!row.meetingId));
  }
  async function add(rows: Row[], batchId: string, allowDuplicateIds: string[] = []) {
    return enqueue(async () => {
      const inputs = rows.map((row) => DbSheetLeadInput.parse({ ...row, contact: { ...deps.contactDraft(row), companyName: row.company } }));
      const payload = await deps.transport({ action: "import", batchId, leads: inputs, allowDuplicateIds });
      const saved = payload.leads; remember(saved);
      if (payload.impact) set({ addition: { total: saved.length, impact: payload.impact } });
      for (const row of saved) { server.set(row.id, row); unsaved.delete(row.id); }
      show([...saved, ...local.filter((r) => !saved.some((s) => s.id === r.id))]);
    });
  }
  /** 밀린 저장을 업체마다 끝낸다(한 곳이 안 되어도 나머지는 계속) — 「다시 저장」·화면을 떠날 때. 남은 것이 있으면 던진다. */
  async function flushAll() {
    await commitDelete();
    for (const id of new Set([...lanes.keys(), ...timers.keys()])) await flush(id).catch(() => {});
    await tail;
    if (failures.size) throw new Error("저장하지 못한 업체가 있어요.");
  }
  async function reload() {
    await flushAll().catch(() => {});
    const payload = await deps.transport();
    // 다른 화면이 바꾼 업체에 저장하지 못한 글이 있으면 적은 내용과 알고 있던 버전을 그대로 둔다 — 새 버전으로 바꾸면 다른 화면의 변경을 모른 채 덮어쓴다. 읽는 사이에 저장된 업체도 아는 것이 더 새것이다.
    const failed = new Set(state.failed.map((f) => f.id)), mine = new Map(local.map((r) => [r.id, r])), known = server;
    const revision = (id: string) => known.get(id)?.revision ?? 0;
    const keep = (r: DbSheetLead) => revision(r.id) > r.revision || (revision(r.id) < r.revision && (failed.has(r.id) || unsaved.has(r.id)));
    server = new Map(payload.leads.map((r) => [r.id, keep(r) ? known.get(r.id)! : r]));
    show(payload.leads.map((r) => (keep(r) ? mine.get(r.id)! : merge(mine.get(r.id), r))));
    showFailed();
    if (payload.suppliers) set({ suppliers: payload.suppliers });
    // 이어진 미팅에서 온 칸이 그사이 달라져 거절된 저장은 새 값을 읽었으니 한 번 더 보낸다.
    for (const r of payload.leads) if (failures.has(`${r.id}:save`) && !keep(r)) void flush(r.id).catch(() => {});
  }
  async function recordingPreview(id: string, recording: Recording, deleting = false): Promise<RecordingImpact> {
    await flush(id);
    const revision = server.get(id)!.revision;
    const payload = await deps.transport({ action: deleting ? "delete-preview" : "recording-preview", id, revision, recording });
    previews.set(id, { revision, recording: JSON.stringify(recording), deleting });
    if (!payload.impact) throw new SheetRequestError("반영 내용을 확인하지 못했습니다. 다시 시도해 주세요.");
    return payload.impact;
  }
  async function configure(id: string, recording: Recording, deleting = false) {
    await flush(id);
    return enqueue(async () => {
      const preview = previews.get(id);
      if (!preview || preview.revision !== server.get(id)?.revision || preview.recording !== JSON.stringify(recording) || preview.deleting !== deleting) throw new Error("기록이 바뀌었어요. 변경 내용을 다시 확인해 주세요.");
      const payload = await deps.transport({ action: deleting ? "delete" : "recording", id, revision: preview.revision, recording, ...(deleting ? { confirmed: true } : {}) });
      previews.delete(id);
      if (deleting) { server.delete(id); unsaved.delete(id); show(local.filter((r) => r.id !== id)); showFailed(); }
      else accept(payload.leads);
    });
  }
  async function inflowPreview(id: string, inflow: boolean): Promise<RecordingImpact> {
    await flush(id);
    const revision = server.get(id)!.revision;
    const payload = await deps.transport({ action: "inflow-preview", id, revision, inflow });
    previews.set("inflow:" + id, { revision, recording: JSON.stringify(inflow), deleting: false });
    if (!payload.impact) throw new SheetRequestError("반영 내용을 확인하지 못했습니다. 다시 시도해 주세요.");
    return payload.impact;
  }
  async function configureInflow(id: string, inflow: boolean) {
    await flush(id);
    return enqueue(async () => {
      const preview = previews.get("inflow:" + id);
      if (!preview || preview.revision !== server.get(id)?.revision || preview.recording !== JSON.stringify(inflow)) throw new Error("기록이 바뀌었어요. 변경 내용을 다시 확인해 주세요.");
      const payload = await deps.transport({ action: "inflow", id, revision: preview.revision, inflow });
      previews.delete("inflow:" + id);
      accept(payload.leads);
    });
  }
  function stage(id: string, value: DbSheetManualStage) {
    return once(id, () => send(id, () => ({ action: "stage", id, stage: value }), (row) => row.manualStage === value));
  }
  /** 부재 기록 한 줄 고치기 — pick 은 보내는 순간의 서버 줄을 보고 무엇을 할지 정한다(할 일이 없으면 null). */
  function changeAbsence(id: string, pick: (row: DbSheetLead) => { entry: DbSheetAbsence; remove?: boolean; replace?: DbSheetAbsence | null } | null) {
    const chosen = ++turn; let last: ReturnType<typeof pick>;
    return once(id, () => send(id, (lead) => (last = pick(lead)) && { action: "absence", id, ...last }, (row) => hasAbsence(row, last!.entry) !== !!last!.remove, (rows) => accept(rows, chosen)));
  }
  /** 부재 기록 한 줄 더하기·빼기(2026-10-23) — 표 값과 무관하게 바로 저장. */
  const absence = (id: string, entry: DbSheetAbsence, remove = false) => changeAbsence(id, () => ({ entry, ...(remove ? { remove } : {}) }));
  /** 알림마다 거기서 고른 시각 — 답만 못 받은 것이 서버에 들어가 있으면, 다음에 고를 때 그것을 바꾸거나 뺀다. */
  const chosenHours = new WeakMap<CalledNotice, number[]>();
  /**
   * 알림에서 건 시각 바꾸기·빼기 — 바꾸기는 한 명령(replace)이라 옛 시각만 빠지고 새 시각이 안 남는 일이 없다.
   * 알림을 닫거나 다른 줄 알림으로 바뀐 뒤에도 고른 시각은 저장한다. 그때 실패하면 이유를 보여 줄 알림이 없으니 안내 줄로 알린다.
   */
  async function changeCalled(called: CalledNotice, from: number | null, to: number | null) {
    const { id, date } = called, before = chosenHours.get(called) ?? [];
    if (to !== null) chosenHours.set(called, [to, ...before]);
    if (missed === called) missed = null; // 다시 고르면 알림에서도 앞 실패의 이유가 지워진다
    try {
      await changeAbsence(id, (row) => {
        const old = noticeAbsence(row, called, before, from);
        return to === null ? old && { entry: old, remove: true } : { entry: { date, hour: to }, replace: old };
      });
    } catch (e) {
      if (state.called === called) missed = called; else set(missedLine(called));
      throw e;
    }
  }
  /** 따로 잡은 미팅 연결·풀기(2026-10-23) — 표시만 바꾸고 실적은 그대로. */
  function linkMeeting(id: string, meetingId: string | null) {
    return once(id, () => send(id, () => (meetingId ? { action: "link-meeting", id, meetingId } : { action: "unlink-meeting", id }), (row) => (row.meetingId ?? null) === meetingId));
  }
  /** 미팅이 잡힌 DB 의 유형 바꾸기(2026-12-07) — DB·이어진 미팅·일별 숫자를 서버가 한 번에 옮긴다. */
  function changeChannel(id: string, channel: string) {
    return once(id, () => send(id, () => ({ action: "channel", id, channel }), (row) => row.channel === channel));
  }
  /** 고른 줄의 유입 반영을 한 줄씩 미리보기 → 확정. 이미 그 상태이거나 막힌 줄은 건너뛴다. */
  async function bulkInflow(ids: readonly string[], inflow: boolean): Promise<BulkOutcome> {
    const out: BulkOutcome = { done: 0, unchanged: 0, blocked: [] };
    for (const id of ids) {
      const row = local.find((r) => r.id === id); if (!row) continue;
      const status = row.inflowStatus;
      if (!status) { out.blocked.push({ id, company: row.company, reason: "유입 표시를 불러오지 못했어요" }); continue; }
      if ((status.state === "recorded") === inflow) { out.unchanged++; continue; }
      try {
        const impact = await inflowPreview(id, inflow);
        if (impact.blockedReason) { out.blocked.push({ id, company: row.company, reason: impact.blockedReason }); continue; }
        await configureInflow(id, inflow); out.done++;
      } catch (e) { out.blocked.push({ id, company: row.company, reason: (e as Error).message }); }
    }
    return out;
  }
  /**
   * 체크한 줄의 공급처 유형·공급처 이름 한꺼번에(2026-10-26 belie). 빈 값은 그대로. 줄마다 바로 저장한다.
   * 미팅이 연결된 DB의 유형은 여기서 바꾸지 않는다 — 미팅·숫자가 함께 옮겨 가므로 DB정보에서 한 번 더 묻고 하나씩 바꾼다. 공급처 이름은 바꾼다.
   */
  async function bulkSupplier(ids: readonly string[], patch: { channel?: string; supplier?: string }): Promise<BulkOutcome> {
    const out: BulkOutcome = { done: 0, unchanged: 0, blocked: [] };
    for (const id of ids) {
      const row = local.find((r) => r.id === id); if (!row) continue;
      const lockedChannel = !!patch.channel && !!row.meetingId && row.channel !== patch.channel;
      const next = { ...(patch.channel && !lockedChannel ? { channel: patch.channel as DbSheetLead["channel"] } : {}), ...(patch.supplier ? { supplier: patch.supplier } : {}) };
      const changes = (next.channel !== undefined && next.channel !== row.channel) || (next.supplier !== undefined && next.supplier !== row.supplier);
      if (lockedChannel) out.blocked.push({ id, company: row.company, reason: "미팅이 잡힌 DB는 DB정보에서 바꿔 주세요" });
      if (!changes) { if (!lockedChannel) out.unchanged++; continue; }
      try { mutate(id, (r) => ({ ...r, ...next })); await flush(id); if (!lockedChannel) out.done++; }
      catch (e) { if (!lockedChannel) out.blocked.push({ id, company: row.company, reason: (e as Error).message }); }
    }
    return out;
  }
  /**
   * 여러 줄 삭제 = 휴지통으로(2026-10-26 belie 「10초가 아니라 휴지통에서 되돌리기」). 줄마다 막힘을 확인하고 바로 서버에서 휴지통으로 옮긴다.
   * 예전 10초 숨김은 서버에 그대로 남아 있어서, 그 사이 같은 DB를 다시 등록하면 「이미 등록된 업체」로 막혔다.
   */
  async function scheduleDelete(ids: readonly string[]): Promise<BulkOutcome> {
    const out: BulkOutcome = { done: 0, unchanged: 0, blocked: [] };
    const total = { inflow: 0, contacts: 0, meetings: 0 };
    for (const id of ids) {
      const row = local.find((r) => r.id === id); if (!row) continue;
      try {
        const recording = row.recording ?? DEFAULT_RECORDING;
        const impact = await recordingPreview(id, recording, true);
        if (impact.blockedReason) { out.blocked.push({ id, company: row.company, reason: impact.blockedReason }); continue; }
        await configure(id, recording, true);
        out.done++; total.inflow -= impact.inflow; total.contacts -= impact.contacts; total.meetings -= impact.meetings;
      } catch (e) { out.blocked.push({ id, company: row.company, reason: (e as Error).message }); }
    }
    if (out.done) set({ deleting: { count: out.done, ...total }, notice: "" });
    return out;
  }
  /** 휴지통 안내 줄 닫기. */
  function undoDelete() { set({ deleting: null }); }
  /** 예전 10초 숨김 확정 자리 — 이제 삭제는 바로 확정되므로 할 일이 없다(호출부 호환). */
  async function commitDelete() {}
  /** 휴지통 목록. */
  async function listTrash(): Promise<DbSheetTrashItem[]> {
    const response = await apiFetch("/api/db-sheet?trash=1", { cache: "no-store" });
    const body = await response.json().catch(() => ({})) as { trash?: DbSheetTrashItem[]; error?: string };
    if (!response.ok) throw new SheetRequestError(body.error || "휴지통을 불러오지 못했어요.");
    return body.trash ?? [];
  }
  /** 휴지통에서 되돌리기 — 같은 업체가 이미 있으면 SheetRequestError(code=duplicate). */
  async function restoreTrash(ids: readonly string[], allowDuplicate = false): Promise<number> {
    let count = 0;
    await enqueue(async () => {
      const payload = await deps.transport({ action: "trash-restore", ids: [...ids], ...(allowDuplicate ? { allowDuplicate: true } : {}) });
      const back = payload.leads; remember(back);
      for (const row of back) { server.set(row.id, row); unsaved.delete(row.id); }
      show([...back, ...local.filter((r) => !back.some((b) => b.id === r.id))]);
      set({ deleting: null });
      count = back.length;
    });
    return count;
  }
  /** 영구 삭제(ids 없으면 휴지통 비우기). */
  async function emptyTrash(ids?: readonly string[]) {
    await deps.transport({ action: "trash-empty", ...(ids ? { ids: [...ids] } : {}) });
  }
  function discard() {
    undoDelete();
    for (const timer of timers.values()) { clearTimer(timer); bumpPending(-1); }
    timers.clear(); failures.clear(); unsaved.clear(); scheduleVersions.clear(); pickedNext.clear(); pickedFirst.clear(); showFailed();
    show([...server.values()]);
  }

  return {
    getState: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load,
    clearAddition: () => set({ addition: null }),
    clearNotice: () => set({ notice: "" }),
    clearCalled: () => set({ called: null }), changeCalled,
    stage, absence, linkMeeting, changeChannel, bulkInflow, bulkSupplier, scheduleDelete, undoDelete, commitDelete, listTrash, restoreTrash, emptyTrash,
    edit, asInfo, contact, record, register, add, flush, flushAll, discard, reload,
    recordingPreview, configure, inflowPreview, configureInflow,
  };
}

export type DbSheetStore = ReturnType<typeof createDbSheetStore>;
