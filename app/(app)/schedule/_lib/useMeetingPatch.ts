"use client";
/**
 * 미팅 저장(계약·완료·취소·내용 고침) — 일정·계약 탭 page.tsx 에서 그대로 옮김(2026-11-12).
 * 캘린더 한 달 보드도 같은 함수를 쓴다. 계약 저장 시 02 장부 행 보장 규칙 = ./contract-fanout.ts
 * weekStart = 저장 뒤 다시 읽을 주(일정·계약 탭의 보이는 7일 키). findMeeting = patch 전 미팅(장부 중복 방지에 필요).
 */
import type { FirstTodoInput, Meeting } from "@/types";
import { usePatchMeeting } from "@/query/contact-hooks";
import { useAddContractPayment, useEditContractLinkedFields, useSyncContractFee, useSyncContractMemo } from "@/query/contract-payment-hooks";
import { useSaveFirstTodo } from "@/query/todos-hooks";
import { failLine } from "@/util/api-fetch";
import { decideContractFanout } from "./contract-fanout";
import { shortDay } from "./next-step";
import type { useManualLinkPrompt } from "./use-manual-link-prompt";

/** 계약은 저장됐는데 장부 행이 없을 때 미팅 창에 뜨는 버튼 이름 — 안내 문구와 버튼이 같은 낱말을 쓰게 한곳에 둔다. */
export const CONTRACT_RETRY_LABEL = "실무/수납에 넣기";

/** quiet = 자동 저장(성공 알림 없음, 실패는 throw 로 큐에 전달). shown = 실패한 이유를 부른 칸이 보여 준다(알림을 또 띄우지 않는다).
 * firstTodo = 계약과 함께 잡을 첫 할 일 — 계약, 장부 줄이 모두 저장된 뒤에 저장한다. 이것만 실패하면 계약 알림에 「다시 저장」이 남는다. */
export type PatchOpts = { quiet?: boolean; shown?: boolean; firstTodo?: FirstTodoInput | undefined };

export function useMeetingPatch({ weekStart, findMeeting, setPendingId, showToast, manualLink }: {
  weekStart: string;
  findMeeting: (id: string) => Meeting | undefined;
  setPendingId: (id: string | null) => void;
  showToast: (msg: string) => void;
  manualLink: Pick<ReturnType<typeof useManualLinkPrompt>, "ask" | "handoff">;
}) {
  const patchMeeting = usePatchMeeting();
  const addContractPayment = useAddContractPayment();
  const syncContractFee = useSyncContractFee();
  const syncContractMemo = useSyncContractMemo();
  const editLinked = useEditContractLinkedFields();
  const saveFirst = useSaveFirstTodo();

  /** 미팅을 저장하지 못했으면 그 이유를 돌려준다 — 부른 화면은 적던 칸을 그대로 두고 보여 준다. 저장됐으면 undefined. */
  const handlePatch = async (
    id: string,
    partial: Partial<Omit<Meeting, "id">>,
    opts?: PatchOpts,
  ): Promise<string | undefined> => {
    const say = (msg: string) => {
      if (!opts?.quiet) showToast(msg);
    };
    setPendingId(id);
    try {
      // patch 전에 현재 미팅 상태를 lookup — fan-out 중복 방지에 필요.
      // (예약→계약 전환에만 새 row 생성, 계약→계약 수정 시는 skip)
      const prevMeeting = findMeeting(id);
      const wasAlreadyContract = prevMeeting?.상태 === "계약";

      // 계약 미팅의 업체명만 고칠 때 — 장부(02)·업체정보(06)의 이름도 같이 옮긴다(실무/수납에서 고칠 때와 같은 경로).
      // 미팅만 바꾸면 장부에 옛 이름이 남아 같은 계약이 두 이름으로 갈린다.
      const newName = partial.상태 === undefined ? partial.업체명?.trim() : undefined;
      let renameFailed: string[] = [];
      if (wasAlreadyContract && prevMeeting && newName && newName !== prevMeeting.업체명) {
        renameFailed = (await editLinked.mutateAsync({
          meetingId: id, old: { 계약일: prevMeeting.미팅날짜, 업체명: prevMeeting.업체명 }, next: { 업체명: newName },
        })).failures;
      }

      await patchMeeting.mutateAsync({
        date: "", // 일정·계약 탭에선 day-key 무관
        weekStart,
        id,
        partial,
      });

      // 계약된 미팅의 메모를 고치면 실무/수납 「계약 메모」도 같은 글로(lib/service/contract-memo-sync).
      let memoFailed = false;
      const memo = partial.계약조건?.trim();
      if (wasAlreadyContract && prevMeeting && memo !== undefined && memo !== (prevMeeting.계약조건 ?? "").trim()) {
        try {
          await syncContractMemo.mutateAsync({ 계약일: prevMeeting.미팅날짜, 업체명: prevMeeting.업체명, meetingId: id, 계약비고: memo });
        } catch {
          memoFailed = true;
        }
      }

      // Fan-out: 계약 저장 시 02 장부 행 보장. ⚠️ 매출이 사라졌던 자리다
      // (2026-09-01 · 10기 문병규 ₩1,100,000). 규칙·근거 = ./_lib/contract-fanout.ts
      const fanout = decideContractFanout(partial, prevMeeting);
      if (fanout.kind === "blocked") {
        say(`⚠ 계약은 저장했지만 실무/수납에 넣지 못했어요. 미팅 창의 「${CONTRACT_RETRY_LABEL}」를 눌러 주세요.`);
        return;
      }
      if (fanout.kind === "run") {
        const payload = fanout.payload;
        // 계약 저장 뒤 알림 카드(「실무/수납에서 열기」)는 페이지가 띄운다 — 미팅 창이 닫혀도 남게(use-manual-link-prompt).
        const done = async (row: number | null, linked = false) => {
          const first = opts?.firstTodo;
          const save = () => saveFirst.mutateAsync({ meetingId: id, todo: first! });
          const failed = first ? await save().then(() => false, () => true) : false;
          if (!opts?.quiet) manualLink.handoff({ row, linked, ...(first && { first: { text: `${shortDay(first.예정일자)} ${first.제목}`, state: failed ? "failed" as const : "saved" as const, save } }) });
        };
        if (!wasAlreadyContract) {
          const link = await manualLink.ask(id, payload.업체명);
          if (link.kind === "linked") { await done(link.row, true); return; }
        }
        const add = async () => (await addContractPayment.mutateAsync(payload)).row ?? null;
        try {
          await done(await add().catch(add)); // 일시적 실패(네트워크·쿼터)로 매출이 사라지지 않게 한 번 더. 멱등이라 안전.
        } catch {
          say(`⚠ 계약은 저장했지만 실무/수납에 넣지 못했어요. 미팅 창의 「${CONTRACT_RETRY_LABEL}」를 다시 눌러 주세요.`);
          return;
        }
      } else if (
        wasAlreadyContract &&
        partial.수임비 !== undefined &&
        prevMeeting &&
        partial.수임비 !== prevMeeting.수임비
      ) {
        // 이미 계약 상태인 카드의 수임비가 변경된 경우 →
        // 02 계약수납관리 매칭 row(E열)도 sync update.
        try {
          const result = await syncContractFee.mutateAsync({
            계약일: prevMeeting.미팅날짜,
            업체명: prevMeeting.업체명,
            수임비: partial.수임비,
          });
          say(result.synced ? "✓ 저장 완료 · 실무/수납 수임비도 바꿨어요" : "✓ 저장 완료 · 실무/수납에서 수임비를 확인해 주세요");
        } catch {
          say("⚠ 미팅은 저장했지만 실무/수납 수임비는 못 바꿨어요. 실무/수납에서 고쳐 주세요.");
        }
      } else if (renameFailed.length) {
        say("⚠ 미팅 이름은 바꿨지만 실무/수납 업체명은 못 바꿨어요. 실무/수납에서 고쳐 주세요.");
      } else if (memoFailed) {
        say("⚠ 미팅은 저장했지만 실무/수납 계약 메모는 못 바꿨어요. 실무/수납에서 고쳐 주세요.");
      } else {
        say("✓ 저장 완료");
      }
    } catch (e) {
      if (opts?.quiet) throw e; // 자동 저장 큐가 실패로 인식해 초안 유지+재시도
      const why = failLine("저장하지 못했어요.", e);
      if (!opts?.shown) showToast(why);
      return why;
    } finally {
      setPendingId(null);
    }
  };

  return handlePatch;
}
