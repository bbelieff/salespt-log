/**
 * GET  /api/todos?contractRef=...  → { todos: Todo[] } (한 계약의 ToDo 목록)
 * POST /api/todos                  → { ok, todo } 새 ToDo 생성 (id/생성시각 서버 생성)
 *
 * 슬롯 ToDo 섹션(payment)이 사용. 캘린더는 month API(loadMonthMeetings)에서 함께 조회.
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createTodo, listAllTodos, listTodos, TodoOperationConflict } from "@/service";
import {
  getWritableUserEmail,
  requireStudentViewContext,
  StudentViewContextError,
} from "@/auth/identity";
import { validTodoSchedule } from "@/types/todo";
import { TodoRecordKind, TodoType } from "@/types";
import { withApiTiming } from "@/lib/analytics/api-timing";

const CreateBody = z.object({
  // 일반이벤트(type=일반)는 계약 비연동 → contractRef 빈값 허용 (consultation-log §1-3).
  contractRef: z.string().default(""),
  institutionRef: z.string().default(""),
  업체명: z.string().default(""),
  type: TodoType.default("기타"),
  분류: z.string().default(""), // 일반이벤트 카테고리 "기존"|"기타"
  제목: z.string().min(1, "제목 필수"),
  예정일자: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").or(z.literal("")),
  예정시각: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "HH:MM")
    .or(z.literal(""))
    .default(""),
  장소: z.string().default(""),
  상세: z.string().default(""),
  종료시각: z.string().regex(/^\d{2}:\d{2}$/, "HH:MM").or(z.literal("")).optional(),
  showOnCalendar: z.boolean().default(true),
  기록종류: TodoRecordKind.default("todo"),
  /** 몇 번째 진행건(1~3)의 기록인가. 없으면 옛 방식(기관 이름으로만 연결). */
  slot: z.number().int().min(1).nullable().optional(),
  /** 「+ 다음」으로 이어 만든 할 일이면 원래 기록 id(S 컬럼). */
  prevId: z.string().max(100).optional(),
  // 초안당 클라이언트 발행 안정 키(UUID) — 있으면 Todo id 로 사용해
  // 커밋 후 응답 유실 재시도·동시 같은 키를 정확히 1행으로 수렴시킨다.
  // 없으면 기존 동작(서버 발행 id) — 하위 호환.
  operationId: z.string().uuid().optional(),
}).refine(validTodoSchedule, {message: "일정 미정은 진행건의 할 일에만 쓸 수 있어요."}).refine((d) => d.type === "일반" || d.contractRef.trim() !== "", {
  message: "contractRef 필수 (일반이벤트 제외)",
});

async function GET_handler(req: NextRequest) {
  try {
    const contractRef = req.nextUrl.searchParams.get("contractRef");
    const all = req.nextUrl.searchParams.get("all") === "1";
    const context = await requireStudentViewContext();
    if (all) {
      return NextResponse.json({
        todos: await listAllTodos(context.email, context.sheetOverride),
      });
    }
    if (!contractRef) {
      return NextResponse.json({ error: "contractRef 필수" }, { status: 400 });
    }
    const todos = await listTodos(
      context.email,
      contractRef,
      context.sheetOverride,
    );
    return NextResponse.json({ todos });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    if (e instanceof StudentViewContextError) {
      return NextResponse.json(
        { error: e.code, code: e.code },
        { status: e.status },
      );
    }
    if (msg.startsWith("[no-sheet]")) {
      return NextResponse.json({ error: "no_sheet" }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

async function POST_handler(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CreateBody.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.message }, { status: 400 });
    }
    const context = await requireStudentViewContext();
    const writableEmail = await getWritableUserEmail();
    if (writableEmail.toLowerCase() !== context.email.toLowerCase()) {
      return NextResponse.json(
        { error: "invalid_student_target", code: "invalid_student_target" },
        { status: 403 },
      );
    }
    const { operationId, ...input } = parsed.data;
    const todo = await createTodo(context.email, input, {
      operationId,
      spreadsheetIdOverride: context.sheetOverride,
    });
    return NextResponse.json({ ok: true, todo });
  } catch (e) {
    if (e instanceof TodoOperationConflict) {
      return NextResponse.json(
        { error: e.message, todo: e.existing },
        { status: 409 },
      );
    }
    if (e instanceof StudentViewContextError) {
      return NextResponse.json(
        { error: e.code, code: e.code },
        { status: e.status },
      );
    }
    const msg = e instanceof Error ? e.message : "unknown";
    if (msg.startsWith("[no-sheet]")) {
      return NextResponse.json({ error: "no_sheet" }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// API 타이밍 계측 (db-migration-pilot §1 P0)
export const GET = withApiTiming("api/todos:GET", GET_handler);
export const POST = withApiTiming("api/todos:POST", POST_handler);
