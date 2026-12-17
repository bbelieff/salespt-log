/**
 * Layer: repo — 05 실무투두 탭 I/O.
 * 1행 = 1투두. 앱 본문 A~N, O는 gcal_event_ids, P는 Todo/History 구분, Q 진행건, R 결과, S 이전 기록 id.
 *
 * 04 미팅·02 수납과 완전 격리 (미팅 집계 수식 영향 0, ADR-0006).
 * 수식 컬럼 없음 → meetings 의 split-write 불필요, 전체 행 A:M 한 번에 write.
 *
 * 신규 탭이라 사전 존재 가정 X → ensureTodoTab 으로 lazy 자동 생성
 * (탭 없으면 addSheet + 헤더). cohorts.ts:ensureCohortsTab 패턴.
 * update 는 자기 id 행만, append 는 빈 행만 → 타 사용자값 침범 0
 * (bulk-write 가드 §2-5 정신 준수; values.update 단일 행이라 가드 비대상).
 *
 * SSOT: docs/domains/sheet-structure.md §5-2
 */
import { sameContractRef } from "@/util/contract-ref";
import { isSheetlessTenantKey } from "@/util/tenant-key";
import { SHEET_RANGES } from "@/config";
import { Todo, type TodoType } from "@/types";
import { ensureGridColumns, sheetsClient } from "./sheets-client";
import { mirrorSheetRow, mirrorClearRow } from "./db/mirror";

function tabRef(tab: string): string {
  return /[\s()]/.test(tab) ? `'${tab}'` : tab;
}

// ── 시트 직렬값 ↔ ISO 변환 (meetings.ts 와 동일 — repo 격리상 복제) ──
// USER_ENTERED 로 쓴 "2026-05-22" / "14:00" 은 시트가 날짜·시간 값으로
// 저장 → SERIAL_NUMBER 로 읽어 ISO/HHMM 복원.

function serialToISODate(v: unknown): string {
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return toISO(d);
    return "";
  }
  if (typeof v === "number") {
    const ms = (v - 25569) * 86_400_000; // Sheets serial: days since 1899-12-30
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return "";
    return toISO(d);
  }
  return "";
}

function serialToHHMM(v: unknown): string {
  if (typeof v === "string") {
    if (/^\d{2}:\d{2}$/.test(v)) return v;
    const m = v.match(/^(\d{2}):(\d{2})/);
    if (m) return `${m[1]}:${m[2]}`;
    return "";
  }
  if (typeof v === "number") {
    const fraction = ((v % 1) + 1) % 1; // 음수 안전
    const totalMinutes = Math.round(fraction * 24 * 60);
    const h = Math.floor(totalMinutes / 60) % 24;
    const mm = totalMinutes % 60;
    return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }
  return "";
}

function toISO(d: Date): string {
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${day}`;
}

const TAB = SHEET_RANGES.todos.tab;
const RANGE_ALL = `${tabRef(TAB)}!${SHEET_RANGES.todos.range}`; // A2:S
const HEADER_RANGE = `${tabRef(TAB)}!${SHEET_RANGES.todos.headerRow}`; // A1:N1
const KIND_HEADER_RANGE = `${tabRef(TAB)}!P1`;
const SLOT_HEADER_RANGE = `${tabRef(TAB)}!Q1`;
const RESULT_HEADER_RANGE = `${tabRef(TAB)}!R1`;
const PREV_HEADER_RANGE = `${tabRef(TAB)}!S1`;
const ID_COL_RANGE = `${tabRef(TAB)}!A2:A`;

// 컬럼 인덱스 (0-based, A=0)
const COL = {
  id: 0,
  contractRef: 1,
  institutionRef: 2,
  업체명: 3,
  type: 4,
  제목: 5,
  예정일자: 6,
  예정시각: 7,
  장소: 8,
  상세: 9,
  showOnCalendar: 10,
  완료여부: 11,
  생성시각: 12,
  분류: 13, // N — 일반이벤트 카테고리(기존/기타), consultation-log §1-3
  기록종류: 15, // P — O(gcal_event_ids)를 보존, 기존 빈칸은 todo
  slot: 16, // Q — 진행건 번호(1부터, 4번부터 추가진행). 빈칸 = 옛 기록(기관 이름으로만 묶임)
  result: 17, // R — 완료한 할 일의 결과 한 줄. 빈칸 = 결과 없음
  prevId: 18, // S — 「+ 다음」으로 이어 만든 할 일의 원래 기록 id. 빈칸 = 연결 없음
} as const;

const HEADER: string[] = [
  "id",
  "contractRef",
  "institutionRef",
  "업체명",
  "type",
  "제목",
  "예정일자",
  "예정시각",
  "장소",
  "상세",
  "showOnCalendar",
  "완료여부",
  "생성시각",
  "분류",
];

/** 자유/키 텍스트는 apostrophe prefix 로 plain text 강제 (날짜·`%`·`=` 자동 변환 방지).
 *  Sheets 는 `'` 시작 입력을 텍스트로 저장하고 읽을 때 `'` 없이 원본 복원. */
function text(v: string): string {
  return v ? `'${v}` : "";
}

/** Todo → 시트 앱 본문 배열 (A~N, 14칸). O는 캘린더 ID라 절대 포함하지 않는다. */
function todoToRow(t: Todo): (string | number | boolean)[] {
  const row: (string | number | boolean)[] = new Array(14).fill("");
  row[COL.id] = t.id;
  row[COL.contractRef] = text(t.contractRef);
  row[COL.institutionRef] = text(t.institutionRef);
  row[COL.업체명] = text(t.업체명);
  row[COL.type] = t.type;
  row[COL.제목] = text(t.제목);
  row[COL.예정일자] = t.예정일자; // 날짜 셀 의도 (USER_ENTERED 변환)
  row[COL.예정시각] = t.예정시각; // 시간 셀 의도 (빈 허용)
  row[COL.장소] = text(t.장소);
  row[COL.상세] = text(t.상세);
  row[COL.showOnCalendar] = t.showOnCalendar;
  row[COL.완료여부] = t.완료여부;
  row[COL.생성시각] = text(t.생성시각); // ISO 텍스트 (serial 변환 방지)
  row[COL.분류] = text(t.분류);
  return row;
}

/** Q 칸 → 진행건 번호(1부터, 4번부터는 추가진행). 양의 정수가 아니면 null(옛 기록). */
function slotFromCell(v: unknown): number | null {
  const n = Number(String(v ?? "").trim());
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

/** 시트 1행 배열 → Todo (parse 실패 시 null). R2-6 DB read 가 열문자 복원 후 재사용. */
export function rowToTodo(r: unknown[]): Todo | null {
  const idStr = String(r[COL.id] ?? "");
  if (!idStr) return null;

  const due = serialToISODate(r[COL.예정일자]);
  if (!due && String(r[COL.예정일자] ?? "").trim()) return null;
  const parsed = Todo.safeParse({
    id: idStr,
    contractRef: String(r[COL.contractRef] ?? ""),
    institutionRef: String(r[COL.institutionRef] ?? ""),
    업체명: String(r[COL.업체명] ?? ""),
    type: (r[COL.type] ?? "기타") as TodoType,
    제목: String(r[COL.제목] ?? ""),
    예정일자: due,
    예정시각: serialToHHMM(r[COL.예정시각]),
    장소: String(r[COL.장소] ?? ""),
    상세: String(r[COL.상세] ?? ""),
    // 기본 ON: 명시적 FALSE 만 false, 빈 셀/그 외는 true
    showOnCalendar: !(
      r[COL.showOnCalendar] === false || r[COL.showOnCalendar] === "FALSE"
    ),
    완료여부: r[COL.완료여부] === true || r[COL.완료여부] === "TRUE",
    생성시각: String(r[COL.생성시각] ?? ""),
    분류: String(r[COL.분류] ?? "").trim(),
    기록종류: String(r[COL.기록종류] ?? "todo").trim() || "todo",
    slot: slotFromCell(r[COL.slot]),
    result: String(r[COL.result] ?? ""),
    prevId: String(r[COL.prevId] ?? "").trim(),
  });
  return parsed.success ? parsed.data : null;
}

// ── 탭 자동 생성 ───────────────────────────────────────────────

// spreadsheetId 별 in-flight/완료 promise — 같은 프로세스의 동시 호출을 직렬화.
// 캘린더 month + 슬롯 listTodos + create 가 거의 동시에 ensureTodoTab 을 부르면
// "탭 존재 확인 → addSheet" TOCTOU race 로 셋 다 생성하여 "05 실무투두_conflictNNN"
// 중복 탭이 생기던 버그 (2026-06 QA). promise 캐시로 첫 호출만 실제 생성하도록 직렬화.
const ensuring = new Map<string, Promise<void>>();

/**
 * `05 실무투두` 탭 보장 (없으면 addSheet + 헤더행). 모든 read/write 진입 전 호출.
 * 동시 호출은 같은 promise 를 공유 → addSheet 는 1회만 (중복 탭 방지).
 */
export function ensureTodoTab(spreadsheetId: string): Promise<void> {
  if (isSheetlessTenantKey(spreadsheetId)) return Promise.resolve(); // ADR-0038: 만들 시트가 없다
  let p = ensuring.get(spreadsheetId);
  if (!p) {
    p = doEnsureTodoTab(spreadsheetId).catch((e) => {
      ensuring.delete(spreadsheetId); // 실패 시 캐시 제거 → 다음 호출 재시도
      throw e;
    });
    ensuring.set(spreadsheetId, p);
  }
  return p;
}

async function doEnsureTodoTab(spreadsheetId: string): Promise<void> {
  const meta = await sheetsClient().spreadsheets.get({
    spreadsheetId,
    fields: "sheets(properties(title))",
  });
  const exists = meta.data.sheets?.some((s) => s.properties?.title === TAB);
  if (!exists) {
    // 다른 경로로 이미 동시 생성된 경우 Sheets 가 _conflict 탭을 만들 수 있으므로
    // addSheet 실패는 무시(이미 존재로 간주).
    try {
      await sheetsClient().spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [{ addSheet: { properties: { title: TAB } } }],
        },
      });
    } catch {
      /* 이미 존재 — 무시 */
    }
  }

  // 헤더 확인 → 없으면 write (RAW: 헤더 텍스트 자동 변환 방지).
  const header = await sheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: HEADER_RANGE,
  });
  if (!header.data.values?.[0]?.[0]) {
    await sheetsClient().spreadsheets.values.update({
      spreadsheetId,
      range: HEADER_RANGE,
      valueInputOption: "RAW",
      requestBody: { values: [HEADER] },
    });
  }
  await ensureGridColumns(spreadsheetId, TAB, 19);
  const kindHeader = await sheetsClient().spreadsheets.values.get({ spreadsheetId, range: KIND_HEADER_RANGE });
  if (!kindHeader.data.values?.[0]?.[0]) {
    await sheetsClient().spreadsheets.values.update({
      spreadsheetId,
      range: KIND_HEADER_RANGE,
      valueInputOption: "RAW",
      requestBody: { values: [["기록종류"]] },
    });
  }
  const slotHeader = await sheetsClient().spreadsheets.values.get({ spreadsheetId, range: SLOT_HEADER_RANGE });
  if (!slotHeader.data.values?.[0]?.[0]) {
    await sheetsClient().spreadsheets.values.update({
      spreadsheetId,
      range: SLOT_HEADER_RANGE,
      valueInputOption: "RAW",
      requestBody: { values: [["진행건"]] },
    });
  }
  // R1·S1 머리글 — 비었을 때만 쓴다(사람이 적은 머리글 보존).
  for (const [range, label] of [[RESULT_HEADER_RANGE, "결과"], [PREV_HEADER_RANGE, "이전 기록"]] as const) {
    const header = await sheetsClient().spreadsheets.values.get({ spreadsheetId, range });
    if (header.data.values?.[0]?.[0]) continue;
    await sheetsClient().spreadsheets.values.update({
      spreadsheetId,
      range,
      valueInputOption: "RAW",
      requestBody: { values: [[label]] },
    });
  }
}

// ── 행 위치 헬퍼 ───────────────────────────────────────────────

/** 헤더 다음 첫 빈 행 번호(1-based). A열(id) 기준 진짜 빈 행 탐색. */
async function findFirstEmptyRow(spreadsheetId: string): Promise<number> {
  const res = await sheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: ID_COL_RANGE,
  });
  const ids = (res.data.values ?? []).map((r) => String(r[0] ?? "").trim());
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i]) return i + 2; // 데이터 시작 = 행 2
  }
  return ids.length + 2;
}

/** id로 행 번호 찾기 (1-based, 없으면 null). */
export async function findRowById(
  spreadsheetId: string,
  id: string,
): Promise<number | null> {
  const res = await sheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: ID_COL_RANGE,
  });
  const ids = (res.data.values ?? []).map((r) => String(r[0] ?? ""));
  const idx = ids.indexOf(id);
  return idx < 0 ? null : idx + 2;
}

/** A~N + P~S 분리 write. O(gcal_event_ids)는 캘린더 연동 정본/미러라 비접촉. */
async function writeTodoRow(
  spreadsheetId: string,
  sheetRow: number,
  row: (string | number | boolean)[],
  recordKind: Todo["기록종류"],
  slot: Todo["slot"] = null,
  result = "",
  prevId = "",
): Promise<void> {
  await sheetsClient().spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data: [
        { range: `${tabRef(TAB)}!A${sheetRow}:N${sheetRow}`, values: [row] },
        { range: `${tabRef(TAB)}!P${sheetRow}:S${sheetRow}`, values: [[recordKind, slot ?? "", text(result), text(prevId)]] },
      ],
    },
  });
}

// ── Public API ─────────────────────────────────────────────────

/** id로 ToDo 조회. */
export async function findById(
  spreadsheetId: string,
  id: string,
): Promise<Todo | null> {
  const sheetRow = await findRowById(spreadsheetId, id);
  if (sheetRow === null) return null;
  const res = await sheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: `${tabRef(TAB)}!A${sheetRow}:S${sheetRow}`,
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER",
  });
  const r = res.data.values?.[0];
  return r ? rowToTodo(r as unknown[]) : null;
}

/** ToDo 1건 append. id/생성시각은 호출(service) 측이 채워 전달. */
export async function appendTodo(
  spreadsheetId: string,
  todo: Todo,
  opts: { mirror?: boolean } = {},
): Promise<Todo> {
  await ensureTodoTab(spreadsheetId);
  const validated = Todo.parse(todo);
  const targetRow = await findFirstEmptyRow(spreadsheetId);
  await writeTodoRow(spreadsheetId, targetRow, todoToRow(validated), validated.기록종류, validated.slot, validated.result, validated.prevId);
  // dual-write 미러 (P1) — fire-and-forget. R3-2: DB 정본 경로는 mirror:false(시트만, DB 는 서비스가 동기).
  if (opts.mirror !== false) mirrorSheetRow({ spreadsheetId, tab: "todos", rowKey: validated.id, payload: validated });
  return validated;
}

/** 특정 ToDo 부분 update (자기 id 행만 read-merge-write). */
export async function updateTodo(
  spreadsheetId: string,
  id: string,
  partial: Partial<Omit<Todo, "id">>,
  opts: { mirror?: boolean } = {},
): Promise<void> {
  await ensureTodoTab(spreadsheetId);
  const sheetRow = await findRowById(spreadsheetId, id);
  if (sheetRow === null) {
    throw new Error(`[todos.ts] id를 찾을 수 없음: ${id}`);
  }
  const current = await findById(spreadsheetId, id);
  if (!current) {
    throw new Error(`[todos.ts] id로 행은 찾았으나 파싱 실패: ${id}`);
  }
  const merged: Todo = Todo.parse({ ...current, ...partial });
  await writeTodoRow(spreadsheetId, sheetRow, todoToRow(merged), merged.기록종류, merged.slot, merged.result, merged.prevId);
  // R3-2: DB 정본 경로는 mirror:false(시트만, DB 는 서비스가 동기 저장).
  if (opts.mirror !== false) mirrorSheetRow({ spreadsheetId, tab: "todos", rowKey: id, payload: merged }); // P1
}

/** id로 행 클리어 (빈 값으로 update). */
export async function clearTodo(
  spreadsheetId: string,
  id: string,
  opts: { mirror?: boolean } = {},
): Promise<void> {
  const sheetRow = await findRowById(spreadsheetId, id);
  if (sheetRow === null) return;
  await sheetsClient().spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data: [
        { range: `${tabRef(TAB)}!A${sheetRow}:N${sheetRow}`, values: [Array(14).fill("")] },
        { range: `${tabRef(TAB)}!P${sheetRow}:S${sheetRow}`, values: [["", "", "", ""]] },
      ],
    },
  });
  // R3-2: DB 정본 경로는 mirror:false(시트만, DB 는 서비스가 동기 clear).
  if (opts.mirror !== false) mirrorClearRow({ spreadsheetId, tab: "todos", rowKey: id }); // P1
}

/** 한 계약(contractRef)에 속한 ToDo 전부 (슬롯 ToDo 섹션용). */
export async function listTodosByContract(
  spreadsheetId: string,
  contractRef: string,
): Promise<Todo[]> {
  await ensureTodoTab(spreadsheetId);
  const res = await sheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: RANGE_ALL,
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER",
  });
  const all = (res.data.values ?? []) as unknown[][];
  const out: Todo[] = [];
  const seen = new Set<string>();
  for (const r of all) {
    const t = rowToTodo(r);
    if (!t || !sameContractRef(t.contractRef, contractRef)) continue;
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}

/** 현재 사용자 시트의 전체 실무 기록. 상단 업무현황 파생 집계용. */
export async function listAllTodos(spreadsheetId: string): Promise<Todo[]> {
  await ensureTodoTab(spreadsheetId);
  const res = await sheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: RANGE_ALL,
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER",
  });
  const out: Todo[] = [];
  const seen = new Set<string>();
  for (const r of (res.data.values ?? []) as unknown[][]) {
    const todo = rowToTodo(r);
    if (!todo || seen.has(todo.id)) continue;
    seen.add(todo.id);
    out.push(todo);
  }
  return out;
}

/**
 * 여러 날짜를 한 번의 read 로 조회 (캘린더 월간 뷰).
 * `showOnCalendar=true` & `예정일자 ∈ dates` 만. 빠진 날짜는 빈 배열.
 */
export async function findTodosByDateRange(
  spreadsheetId: string,
  dates: string[],
): Promise<Map<string, Todo[]>> {
  const wanted = new Set(dates);
  const result = new Map<string, Todo[]>();
  for (const d of dates) result.set(d, []);

  await ensureTodoTab(spreadsheetId);
  const res = await sheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: RANGE_ALL,
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER",
  });
  const all = (res.data.values ?? []) as unknown[][];
  const seen = new Set<string>();
  for (const r of all) {
    const t = rowToTodo(r);
    if (!t || !t.showOnCalendar) continue;
    if (!wanted.has(t.예정일자)) continue;
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    result.get(t.예정일자)!.push(t);
  }
  return result;
}
