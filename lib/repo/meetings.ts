/**
 * Layer: repo — 04 업체관리(앱자동작성용) 탭 I/O.
 * 1행 = 1미팅. 19컬럼 A~S (+업체정보 T~AN·AQ~AS·AU~CJ, 이월깃발 AO/AP, gcal맵 AT).
 *
 * 가드레일:
 *   • N/O/Q/S는 시트 수식 자동 — 쓰기 안 함 (split write 가 비접촉)
 *   • UUID 고유성: id로 행 식별
 *
 * 행 코덱(Meeting↔행 배열·컬럼 좌표)은 meetings-rows.ts — 여기서 재수출(임포터 불변).
 * SSOT: docs/domains/sheet-structure.md §3
 */
import { SHEET_RANGES } from "@/config";
import { Meeting } from "@/types";
import { ensureGridColumns, sheetsClient } from "./sheets-client";
import { isGridLimitsError } from "./grid-limits";
import { mirrorSheetRow, mirrorClearRow } from "./db/mirror";
import {
  COL,
  COMPANY_CUSTOM_COL,
  COMPANY_EXT_START,
  COMPANY_EXT2_START,
  COMPANY_FIELDS_EXT2,
  COMPANY_FIELDS_EXT3,
  COMPANY_FIELDS_EXT4,
  COMPANY_FIELDS_EXT5,
  COMPANY_FIELDS_EXT6,
  COMPANY_FIELD_START,
  MEETING_READ_WIDTHS,
  MEETING_ROW_WIDTH,
  headerBackfillPlan,
  meetingToRow,
  rowToMeeting,
  serialToISODate,
} from "./meetings-rows";

// 무동작 추출(R3-2) 재수출 — 기존 임포터(read-daily 등) 경로 보존.
export {
  COMPANY_FIELDS,
  COMPANY_FIELDS_EXT,
  COMPANY_FIELD_START,
  COMPANY_CUSTOM_COL,
  COMPANY_EXT_START,
  COMPANY_FIELDS_EXT2,
  COMPANY_EXT2_START,
  COMPANY_FIELDS_EXT3,
  COMPANY_EXT3_START,
  COMPANY_FIELDS_EXT4,
  COMPANY_EXT4_START,
  COMPANY_FIELDS_EXT5,
  COMPANY_EXT5_START,
  COMPANY_FIELDS_EXT6,
  COMPANY_FIELDS_DB_ONLY,
  MEETING_ROW_WIDTH,
  rowToMeeting,
} from "./meetings-rows";
import { colName } from "@/util/sheet-column";
import { isSheetDetached } from "./sheet-detach";

function tabRef(tab: string): string {
  return /[\s()]/.test(tab) ? `'${tab}'` : tab;
}

const TAB = SHEET_RANGES.meetings.tab;
const ID_COL_RANGE = `${tabRef(TAB)}!A2:A`; // id 검색용
const EXT2_FIRST = colName(COMPANY_EXT2_START); // AU
const LAST_COL = colName(MEETING_ROW_WIDTH - 1); // CJ
/** AU~CJ 확장 헤더 라벨(확장2 20 + 확장3 15 + 확장4 1 + 확장5 5 + 확장6 1) — 맞닿아 있어 한 범위로 다룬다. */
const EXT23_LABELS = [
  ...COMPANY_FIELDS_EXT2, ...COMPANY_FIELDS_EXT3, ...COMPANY_FIELDS_EXT4, ...COMPANY_FIELDS_EXT5, ...COMPANY_FIELDS_EXT6,
];

/**
 * 04 행 읽기(UNFORMATTED·SERIAL) — `rangeFor(lastCol)` 로 A:CJ 를 먼저 읽고, grid 가 CI 까지
 * 안 넓혀진 시트("exceeds grid limits" 400)면 한 단계씩 좁혀(A:CD → A:CC → A:BN → A:AS) 다시 읽는다
 * (없는 열 값 = 없음). CD·CC·BN 까지만 넓혀진 시트에서 더 좁게 바로 떨어지면 그 사이 값이 사라지므로
 * 단계를 건너뛰지 않는다. **읽기 경로는 grid 를 넓히지 않는다** — 확장은 쓰기 경로(split write·
 * clear·이월 쓰기)만(gcal-event-ids 규약, 2026-07-12 카나리아 실측). 그 외 오류는 그대로 throw.
 */
export async function readMeetingRows(
  spreadsheetId: string,
  rangeFor: (lastCol: string) => string,
): Promise<unknown[][]> {
  if (await isSheetDetached(spreadsheetId)) return []; // ADR-0038: 시트 없음 — 미팅은 DB 정본에만
  const get = async (lastCol: string) => {
    const res = await sheetsClient().spreadsheets.values.get({
      spreadsheetId,
      range: rangeFor(lastCol),
      valueRenderOption: "UNFORMATTED_VALUE",
      dateTimeRenderOption: "SERIAL_NUMBER",
    });
    return (res.data.values ?? []) as unknown[][];
  };
  const widths = MEETING_READ_WIDTHS;
  for (let i = 0; ; i++) {
    try {
      return await get(colName(widths[i]! - 1));
    } catch (e) {
      if (!isGridLimitsError(e) || i === widths.length - 1) throw e;
    }
  }
}

/** 04 전체 데이터 행(A2:<lastCol>) 범위. */
const allRows = (lastCol: string) => `${tabRef(TAB)}!A2:${lastCol}`;

// 확장2·3·4·5(AU~CJ) 헤더 라벨 보강 — 시트당 프로세스 1회(promise 캐시, 실패 시 재시도 허용).
const ext2HeaderEnsured = new Map<string, Promise<void>>();

/** AU1:CI1 중 **빈 셀에만** 필드 키를 라벨로 쓴다(§2.5 — 사용자가 바꾼 헤더 보존). */
function ensureExt2HeaderLabels(spreadsheetId: string): Promise<void> {
  let p = ext2HeaderEnsured.get(spreadsheetId);
  if (!p) {
    p = (async () => {
      const res = await sheetsClient().spreadsheets.values.get({
        spreadsheetId,
        range: `${tabRef(TAB)}!${EXT2_FIRST}1:${LAST_COL}1`,
        valueRenderOption: "FORMULA",
      });
      const plan = headerBackfillPlan(res.data.values?.[0] ?? [], COMPANY_EXT2_START, EXT23_LABELS);
      if (plan.length === 0) return;
      await sheetsClient().spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: {
          valueInputOption: "RAW",
          data: plan.map(({ col, label }) => ({
            range: `${tabRef(TAB)}!${colName(col)}1`,
            values: [[label]],
          })),
        },
      });
    })().catch((e) => {
      ext2HeaderEnsured.delete(spreadsheetId);
      throw e;
    });
    ext2HeaderEnsured.set(spreadsheetId, p);
  }
  return p;
}

// ── Public API ─────────────────────────────────────────────────

/**
 * 헤더 다음 첫 빈 행(1-based) — values.append 는 데이터검증 phantom 행(K열 FALSE)
 * 너머에 붙기 때문에 A열(id) 기준으로 직접 탐색.
 */
async function findFirstEmptyRow(spreadsheetId: string): Promise<number> {
  const res = await sheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range: ID_COL_RANGE,
  });
  const ids = (res.data.values ?? []).map((r) => String(r[0] ?? "").trim());
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i]) return i + 2; // 데이터 시작은 행 2
  }
  return ids.length + 2; // 모두 차있으면 끝에 추가
}

/** 미팅 1건 append — A열 빈 행에 split write (N/O/Q/S 수식 보존, id 중복 검증은 호출 측). */
export async function appendMeeting(
  spreadsheetId: string,
  meeting: Meeting,
  opts: { mirror?: boolean } = {},
): Promise<void> {
  const validated = Meeting.parse(meeting);
  const row = meetingToRow(validated);
  const targetRow = await findFirstEmptyRow(spreadsheetId);
  await writeMeetingRowSplit(spreadsheetId, targetRow, row);
  // R3-2: DB 정본 경로는 mirror:false(시트만, DB 는 서비스가 동기 저장).
  if (opts.mirror !== false) mirrorSheetRow({ spreadsheetId, tab: "meetings", rowKey: validated.id, payload: validated }); // P1
}

/** R3-2 수렴 동기화 잡용 — 최신 DB 상태(full Meeting)를 update-or-append 로 시트에 반영.
 * updateMeeting(병합식) 재사용 금지: DB 에서 지워진 optional 키를 시트 잔존값이 되살린다.
 * 이월 행(m.구분)이면 AO:AP 깃발도 함께 기록. 미러 없음(정본은 이미 DB). */
export async function upsertMeetingRowSnapshot(
  spreadsheetId: string,
  meeting: Meeting,
): Promise<void> {
  const m = Meeting.parse(meeting);
  const row =
    (await findRowById(spreadsheetId, m.id)) ??
    (await findFirstEmptyRow(spreadsheetId));
  await writeMeetingRowSplit(spreadsheetId, row, meetingToRow(m));
  if (m.구분) {
    await sheetsClient().spreadsheets.values.update({
      spreadsheetId,
      range: `${tabRef(TAB)}!AO${row}:AP${row}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[m.구분, m.이월원본행id ?? ""]] },
    });
  }
}

/** Meeting row split write — 수식(N/O/Q/S)·이월(AO/AP) 보존. append/update 공용. */
async function writeMeetingRowSplit(
  spreadsheetId: string,
  sheetRow: number,
  fullRow: (string | number | boolean)[],
): Promise<void> {
  await ensureGridColumns(spreadsheetId, TAB, MEETING_ROW_WIDTH); // CI 까지 — grid limit 가드
  // 헤더 라벨은 부가 정보 — 실패해도 행 쓰기는 진행(다음 쓰기 때 재시도).
  await ensureExt2HeaderLabels(spreadsheetId).catch(() => {});
  const A_to_M = fullRow.slice(0, 13); // A=0 ~ M=12 (사용자 입력)
  const P_only = [fullRow[COL.계약조건]]; // P=15
  const R_only = [fullRow[COL.previousMeetingId]]; // R=17
  // 업체정보 T~AN (T=19~AN=39) + 확장 AQ~AS (42~44) + 확장2·3·4·5 AU~CJ (46~86, 맞닿은 한 범위).
  // 미팅(A:M/P/R)·수식(N/O/Q/S)·이월깃발(AO/AP)·gcal맵(AT)과 전부 분리 — 서로 보존.
  const T_to_AN = fullRow.slice(COMPANY_FIELD_START, COMPANY_CUSTOM_COL + 1);
  const AQ_to_AS = fullRow.slice(COMPANY_EXT_START, COMPANY_EXT_START + 3);
  const AU_to_CI = fullRow.slice(COMPANY_EXT2_START, MEETING_ROW_WIDTH);
  await sheetsClient().spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data: [
        {
          range: `${tabRef(TAB)}!A${sheetRow}:M${sheetRow}`,
          values: [A_to_M],
        },
        {
          range: `${tabRef(TAB)}!P${sheetRow}`,
          values: [P_only as (string | number | boolean)[]],
        },
        {
          range: `${tabRef(TAB)}!R${sheetRow}`,
          values: [R_only as (string | number | boolean)[]],
        },
        {
          range: `${tabRef(TAB)}!T${sheetRow}:AN${sheetRow}`,
          values: [T_to_AN],
        },
        {
          range: `${tabRef(TAB)}!AQ${sheetRow}:AS${sheetRow}`,
          values: [AQ_to_AS],
        },
        {
          range: `${tabRef(TAB)}!${EXT2_FIRST}${sheetRow}:${LAST_COL}${sheetRow}`,
          values: [AU_to_CI],
        },
      ],
    },
  });
}

/** id → 행 번호 (1-based, 없으면 null). 데이터는 2행부터. */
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
  if (idx < 0) return null;
  return idx + 2; // 헤더가 1행이므로 +2
}

/** id로 미팅 조회. */
export async function findById(
  spreadsheetId: string,
  id: string,
): Promise<Meeting | null> {
  const sheetRow = await findRowById(spreadsheetId, id);
  if (sheetRow === null) return null;
  // A:CJ — 업체정보(T~AN·AQ~AS·AU~CJ)·이월(AO/AP) 포함. (구 A:S — 업체정보 누락으로
  // 계약 06 스냅샷 경로(re-findById)가 빈 업체정보를 받던 잠복 결함, field-grid fix)
  // grid 가 CI 미만인 시트는 A:CD → A:CC → A:BN → A:AS 폴백(readMeetingRows) — 읽기에서 grid 를 넓히지 않는다.
  const rows = await readMeetingRows(
    spreadsheetId,
    (last) => `${tabRef(TAB)}!A${sheetRow}:${last}${sheetRow}`,
  );
  const r = rows[0];
  if (!r) return null;
  return rowToMeeting(r as unknown[]);
}

/** 특정 행 부분 update — 수식(N/O/Q/S) 자동 제외. */
export async function updateMeeting(
  spreadsheetId: string,
  id: string,
  partial: Partial<Omit<Meeting, "id">>,
  opts: { mirror?: boolean } = {},
): Promise<void> {
  const sheetRow = await findRowById(spreadsheetId, id);
  if (sheetRow === null) {
    throw new Error(`[meetings.ts] id를 찾을 수 없음: ${id}`);
  }
  // 행 번호는 방금 찾았다 — findById 로 id 열을 한 번 더 읽지 않는다(시트 읽기 1회 절약, 2026-12-18).
  const rows = await readMeetingRows(spreadsheetId, (last) => `${tabRef(TAB)}!A${sheetRow}:${last}${sheetRow}`);
  const current = rows[0] ? rowToMeeting(rows[0] as unknown[]) : null;
  if (!current) {
    throw new Error(`[meetings.ts] id로 행은 찾았으나 파싱 실패: ${id}`);
  }
  const merged: Meeting = Meeting.parse({ ...current, ...partial });
  const fullRow = meetingToRow(merged);

  // 수식 컬럼(N/O/Q/S) 보존을 위해 split write — appendMeeting과 동일 헬퍼 재사용.
  await writeMeetingRowSplit(spreadsheetId, sheetRow, fullRow);
  // R3-2: DB 정본 경로는 mirror:false(시트만, DB 는 서비스가 동기 저장).
  if (opts.mirror !== false) mirrorSheetRow({ spreadsheetId, tab: "meetings", rowKey: id, payload: merged }); // P1
}

/** 날짜로 미팅 조회. type='reservation'이면 예약일(B), 'meeting'이면 미팅날짜(D) 기준. */
export async function findByDate(
  spreadsheetId: string,
  date: string,
  type: "reservation" | "meeting" = "meeting",
): Promise<Meeting[]> {
  const map = await findByDateRange(spreadsheetId, [date], type);
  return map.get(date) ?? [];
}

/** 여러 날짜 1-read 조회 (주간 뷰 quota 절약). 반환: date→Meeting[] map. */
export async function findByDateRange(
  spreadsheetId: string,
  dates: string[],
  type: "reservation" | "meeting" = "meeting",
): Promise<Map<string, Meeting[]>> {
  const wanted = new Set(dates);
  const result = new Map<string, Meeting[]>();
  for (const d of dates) result.set(d, []);

  const all = await readMeetingRows(spreadsheetId, allRows);
  const targetCol = type === "reservation" ? COL.예약일 : COL.미팅날짜;
  // dedupe: 같은 id 첫 번째만
  const seenIds = new Set<string>();
  for (const r of all) {
    const rowDate = serialToISODate(r[targetCol]);
    if (!wanted.has(rowDate)) continue;
    const parsed = rowToMeeting(r);
    if (!parsed) continue;
    if (seenIds.has(parsed.id)) continue;
    seenIds.add(parsed.id);
    result.get(rowDate)!.push(parsed);
  }
  return result;
}

/** 전체 미팅 1-read — 발굴 후보 matched 파생용(콜·지·기·소 미팅의 발굴id·업체명 집합, lead-chain §7-1).
 * id 중복은 첫 행만. 시트는 발굴id 컬럼이 없으므로 비파일럿 미팅은 발굴id 미보유(업체명 폴백으로 매칭). */
export async function readAllMeetings(spreadsheetId: string): Promise<Meeting[]> {
  const all = await readMeetingRows(spreadsheetId, allRows);
  const out: Meeting[] = [];
  const seen = new Set<string>();
  for (const r of all) {
    const m = rowToMeeting(r);
    if (!m || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out;
}

/**
 * 1-read 로 두 기준(예약일/미팅날짜) 동시 추출 — 컨택 badge(예약일)·일정 카드
 * (미팅날짜)가 같은 데이터의 다른 필터. 사용처: loadWeekMeetings.
 */
export async function findByDateRangeBoth(
  spreadsheetId: string,
  dates: string[],
): Promise<{
  byMeetingDate: Map<string, Meeting[]>;
  byReservationDate: Map<string, Meeting[]>;
}> {
  const wanted = new Set(dates);
  const byMeetingDate = new Map<string, Meeting[]>();
  const byReservationDate = new Map<string, Meeting[]>();
  for (const d of dates) {
    byMeetingDate.set(d, []);
    byReservationDate.set(d, []);
  }

  const all = await readMeetingRows(spreadsheetId, allRows);
  const seenIds = new Set<string>();
  for (const r of all) {
    const parsed = rowToMeeting(r);
    if (!parsed) continue;
    if (seenIds.has(parsed.id)) continue;
    seenIds.add(parsed.id);
    const meetingDate = serialToISODate(r[COL.미팅날짜]);
    const reservationDate = serialToISODate(r[COL.예약일]);
    if (wanted.has(meetingDate))
      byMeetingDate.get(meetingDate)!.push(parsed);
    if (wanted.has(reservationDate))
      byReservationDate.get(reservationDate)!.push(parsed);
  }
  return { byMeetingDate, byReservationDate };
}

/** previousMeetingId==originalId 미팅 탐색 — 일정 변경 되돌리기 cascade 용. */
export async function findByPreviousMeetingId(
  spreadsheetId: string,
  originalId: string,
): Promise<Meeting | null> {
  const range = `${tabRef(TAB)}!A2:S`;
  const res = await sheetsClient().spreadsheets.values.get({
    spreadsheetId,
    range,
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER",
  });
  const rows = (res.data.values ?? []) as unknown[][];
  for (const r of rows) {
    const prev = String(r[COL.previousMeetingId] ?? "");
    if (prev === originalId) {
      try {
        return rowToMeeting(r);
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** id로 행 클리어 (실제 삭제 아니라 빈 값으로 update). */
export async function clearMeeting(
  spreadsheetId: string,
  id: string,
  opts: { mirror?: boolean } = {},
): Promise<void> {
  const sheetRow = await findRowById(spreadsheetId, id);
  if (sheetRow === null) return;
  await ensureGridColumns(spreadsheetId, TAB, MEETING_ROW_WIDTH); // AQ~CI 클리어 — grid limit 가드
  // A~M, P, R 비우기 (수식 컬럼 N/O/Q/S는 건드리지 않음)
  await sheetsClient().spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data: [
        {
          range: `${tabRef(TAB)}!A${sheetRow}:M${sheetRow}`,
          values: [Array(13).fill("")],
        },
        {
          range: `${tabRef(TAB)}!P${sheetRow}`,
          values: [[""]],
        },
        {
          range: `${tabRef(TAB)}!R${sheetRow}`,
          values: [[""]],
        },
        {
          range: `${tabRef(TAB)}!T${sheetRow}:AN${sheetRow}`,
          values: [Array(21).fill("")], // 업체정보(T~AN)도 함께 비움
        },
        {
          range: `${tabRef(TAB)}!AQ${sheetRow}:AS${sheetRow}`,
          values: [Array(3).fill("")], // 확장 3필드 — AO/AP(이월)는 비접촉
        },
        {
          range: `${tabRef(TAB)}!${EXT2_FIRST}${sheetRow}:${LAST_COL}${sheetRow}`,
          values: [Array(MEETING_ROW_WIDTH - COMPANY_EXT2_START).fill("")], // 확장2·3·4·5 41필드 — AT(gcal)는 비접촉
        },
      ],
    },
  });
  // R3-2: DB 정본 경로는 mirror:false(시트만, DB 는 서비스가 동기 clear).
  if (opts.mirror !== false) mirrorClearRow({ spreadsheetId, tab: "meetings", rowKey: id }); // P1
}
