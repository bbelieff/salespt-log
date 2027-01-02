/**
 * React Query 훅 — 실무투두 (Scope 2).
 *
 * 캐시 키: ['todos', contractRef] (슬롯 ToDo 섹션은 계약 단위로 조회).
 * mutation 성공 시 해당 계약 + 캘린더(['month']) 무효화.
 */
"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import type { FirstTodoInput, Todo, TodoRecordKind, TodoType } from "@/types";
import { track, EVENTS } from "@/analytics";
import { fetchJSON } from "@/util/api-fetch";

export const todosKey = (contractRef: string) =>
  ["todos", contractRef] as const;

interface ListResponse {
  todos: Todo[];
}

/** 한 계약(contractRef)의 ToDo 목록. */
export function useTodosByContract(
  contractRef: string,
): UseQueryResult<ListResponse> {
  return useQuery({
    queryKey: todosKey(contractRef),
    queryFn: () =>
      fetchJSON<ListResponse>(
        `/api/todos?contractRef=${encodeURIComponent(contractRef)}`,
      ),
    enabled: !!contractRef,
    // BBE-242 처방4(2026-08-27) — lib/query/contact-hooks.ts useDay 주석 참고.
    gcTime: 10 * 60_000,
  });
}

/** 실무/수납 상단 업무현황용 전체 기록. */
/** background = 화면을 막지 않는 보조 조회(좌하단 「오늘 챙길 일」). 미지정 = 기존 그대로. */
export function useAllTodos(opts: { enabled?: boolean; background?: boolean } = {}): UseQueryResult<ListResponse> {
  return useQuery({
    queryKey: ["todos", "all"],
    queryFn: () => fetchJSON<ListResponse>("/api/todos?all=1"),
    gcTime: 10 * 60_000,
    ...(opts.enabled === undefined ? {} : { enabled: opts.enabled }),
    ...(opts.background ? { meta: { background: true } } : {}),
  });
}

export interface CreateTodoArgs {
  contractRef: string;
  institutionRef: string;
  업체명: string;
  type: TodoType;
  제목: string;
  예정일자: string;
  예정시각: string;
  장소: string;
  상세: string;
  /** 끝나는 시각(일반 일정, gcal 개선 2b). */
  종료시각?: string;
  showOnCalendar: boolean;
  기록종류?: TodoRecordKind;
  /** 몇 번째 진행건(1~3)의 기록인가. */
  slot?: number | null;
  /** 「+ 다음」으로 이어 만든 할 일이면 원래 기록 id. */
  prevId?: string;
  /** N 열 — 일반이벤트 분류, 또는 공고 할 일 "공고:<id>"(맞춤공고 4b). */
  분류?: string;
  /** 초안당 안정 멱등 키(UUID) — 있으면 서버가 Todo id 로 사용한다.
   * 같은 키 재시도는 원본 반환, 다른 내용이면 409. 없으면 서버 발행 id(하위 호환). */
  operationId?: string;
}

/** 초안당 멱등 키 발행 — 항상 UUID 형(route uuid 검증 통과). */
export function newTodoOperationId(): string {
  try {
    if (
      typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
    ) {
      return crypto.randomUUID();
    }
  } catch {
    /* 아래 폴백 */
  }
  // SSR·구형 환경 폴백 — UUIDv4 직접 생성.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** ToDo 생성 → 해당 계약 + 캘린더 무효화. */
export function useCreateTodo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTodoArgs) =>
      fetchJSON<{ ok: true; todo: Todo }>(`/api/todos`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: (_, { contractRef, type }) => {
      track(EVENTS.TODO_CREATED, { todo_type: type });
      qc.invalidateQueries({ queryKey: todosKey(contractRef) });
      qc.invalidateQueries({ queryKey: ["month"] }); // 캘린더 갱신
      qc.invalidateQueries({ queryKey: ["todos", "all"] });
    },
  });
}

/** 계약과 함께 잡는 첫 할 일 — 미팅마다 한 줄(서버가 같은 줄을 찾아 쓴다). 실패는 부른 곳이 보여 준다. */
export function useSaveFirstTodo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ meetingId, todo }: { meetingId: string; todo: FirstTodoInput }) =>
      fetchJSON<{ ok: true; id: string }>(`/api/meeting/${encodeURIComponent(meetingId)}/first-todo`, { method: "PUT", body: JSON.stringify(todo) }),
    onSuccess: () => {
      track(EVENTS.TODO_CREATED, { todo_type: "기타" });
      qc.invalidateQueries({ queryKey: ["month"] });
      qc.invalidateQueries({ queryKey: ["todos"] });
    },
  });
}

export interface PatchTodoArgs {
  contractRef: string; // 캐시 invalidate용
  id: string;
  partial: Partial<Omit<Todo, "id">>;
}

/** ToDo 부분 수정 (완료 토글 등). 낙관적 업데이트로 체크 즉시 반영(서버 왕복 대기 X). */
export function usePatchTodo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, partial }: PatchTodoArgs) =>
      fetchJSON<{ ok: true }>(`/api/todos/${id}`, {
        method: "PATCH",
        body: JSON.stringify(partial),
      }),
    onMutate: async ({ contractRef, id, partial }) => {
      await qc.cancelQueries({ queryKey: todosKey(contractRef) });
      const prev = qc.getQueryData<ListResponse>(todosKey(contractRef));
      if (prev) {
        qc.setQueryData<ListResponse>(todosKey(contractRef), {
          todos: prev.todos.map((t) => (t.id === id ? { ...t, ...partial } : t)),
        });
      }
      return { prev, contractRef };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(todosKey(ctx.contractRef), ctx.prev);
    },
    onSuccess: () => {
      track(EVENTS.TODO_UPDATED);
    },
    onSettled: (_d, _e, { contractRef }) => {
      qc.invalidateQueries({ queryKey: todosKey(contractRef) });
      qc.invalidateQueries({ queryKey: ["month"] });
      qc.invalidateQueries({ queryKey: ["todos", "all"] });
    },
  });
}

export interface RemoveTodoArgs {
  contractRef: string;
  id: string;
}

/** ToDo 삭제. */
export function useRemoveTodo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: RemoveTodoArgs) =>
      fetchJSON<{ ok: true }>(`/api/todos/${id}`, { method: "DELETE" }),
    onSuccess: (_, { contractRef }) => {
      track(EVENTS.TODO_REMOVED);
      qc.invalidateQueries({ queryKey: todosKey(contractRef) });
      qc.invalidateQueries({ queryKey: ["month"] });
      qc.invalidateQueries({ queryKey: ["todos", "all"] });
    },
  });
}
