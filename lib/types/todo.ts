/**
 * Layer: types — 05 실무투두(계약×기관 단위 ToDo). 다른 레이어 import 안 함.
 * index.ts 배럴에서 재수출(2026-07-19, 500줄 캡 분리). 소비자는 `@/types` 유지.
 * SSOT: sheet-structure.md §5-2 · ADR-0006.
 */
import { z } from "zod";

// ── 실무투두 (05 실무투두 1행 = 1투두) — Scope 2, ADR-0006 ──────
// 시트 매핑: docs/domains/sheet-structure.md §5-2 (A~M 13컬럼)
//   A=id, B=contractRef, C=institutionRef, D=업체명, E=type, F=제목,
//   G=예정일자, H=예정시각, I=장소, J=상세, K=showOnCalendar,
//   L=완료여부, M=생성시각, (N=분류, O=캘린더ID, P=기록종류, Q=진행건 번호, R=결과, S=이전 기록 id)
// (계약 × 기관) 단위. 04 미팅·02 수납과 격리(미팅 집계 수식 영향 0).
// 수식 컬럼 없음 → split-write 불필요.
// "일반" = 캘린더 일반이벤트(기존고객/개인 일정, 통계·아레나 비집계 — consultation-log §1-3).
export const TodoType = z.enum(["기타", "미팅", "전화", "메시지", "일반"]);
export type TodoType = z.infer<typeof TodoType>;
export const TodoRecordKind = z.enum(["todo", "history"]);
export type TodoRecordKind = z.infer<typeof TodoRecordKind>;

/** Only a contract task with a known slot may be kept off the schedule.
 * Empty means no deadline; never assign a made-up date to satisfy the calendar. */
export function validTodoSchedule(t: {
  예정일자: string; 예정시각: string; 종료시각?: string; showOnCalendar: boolean;
  type: TodoType; 기록종류: TodoRecordKind; slot?: number | null; contractRef: string;
}) {
  return !!t.예정일자 || (t.type !== "일반" && t.기록종류 === "todo" && !!t.slot &&
    !!t.contractRef.trim() && !t.showOnCalendar && !t.예정시각 && !t.종료시각);
}

export const Todo = z.object({
  id: z.string(),
  contractRef: z.string(), // "계약일|업체명" — 02 계약 안정키 (행번호 아님)
  institutionRef: z.string().default(""), // 슬롯 진행기관 (Scope 3 조인 키)
  업체명: z.string().default(""),
  type: TodoType.default("기타"),
  제목: z.string().min(1, "제목 필수"),
  예정일자: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").or(z.literal("")),
  예정시각: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "HH:MM")
    .or(z.literal(""))
    .default(""), // 빈 허용
  장소: z.string().default(""),
  상세: z.string().default(""),
  showOnCalendar: z.boolean().default(true),
  완료여부: z.boolean().default(false),
  생성시각: z.string().default(""), // ISO
  /** 일반이벤트(type=일반) 카테고리 — N 컬럼: "기존"(기존 고객) | "기타"(개인 일정). 그 외 type 은 빈값. */
  분류: z.string().default(""),
  /** Todo=할 일, History=이미 한 일. 기존 행은 Todo로 읽는다. */
  기록종류: TodoRecordKind.default("todo"),
  /** 몇 번째 진행건(1부터, 4번부터는 추가진행)의 기록인가 — Q 컬럼. null = 진행건 번호 없이 기관 이름으로만 묶이던 옛 기록
   *  (2026-10-23: 같은 기관을 쓰는 진행건 1·2에 기록이 함께 붙던 문제 → 새 기록부터 번호로 연결). */
  slot: z.number().int().min(1).nullable().default(null),
  /** 완료한 할 일의 결과 한 줄 — R 컬럼(2026-10-23). 옛 기록·null = 빈값. */
  result: z.string().nullish().transform((v) => v ?? ""),
  /** 「+ 다음」으로 이어 만든 할 일이면 원래 기록의 id — S 컬럼(2026-10-23). 빈값 = 연결 없음. 화면에는 표시 안 함. */
  prevId: z.string().nullish().transform((v) => v ?? ""),
  /** 구글 캘린더에서 가져온 일반 일정이면 그 구글 일정 id·마지막 수정시각(2026-11-21 gcal-import).
   *  DB 정본에만 저장(시트 열 없음). 있으면 이 일정은 구글이 원본 — 앱이 구글로 다시 올리지 않는다. */
  gcalSource: z.object({ eventId: z.string().min(1), updated: z.string() }).optional(),
  /** 끝나는 시각(일반 일정, gcal 개선 2b) — 빈값·없음 = 시작 + 1시간. 예정시각보다 늦어야 쓴다(아니면 1시간). DB payload 전용·시트 열 없음. */
  종료시각: z.string().regex(/^\d{2}:\d{2}$/, "HH:MM").or(z.literal("")).optional(),
}).refine(validTodoSchedule, {message: "일정 미정은 진행건의 할 일에만 쓸 수 있어요."});
export type Todo = z.infer<typeof Todo>;
