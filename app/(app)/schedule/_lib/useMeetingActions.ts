/**
 * 일정·계약 탭 미팅 동작(변경·되돌리기·추가 미팅·삭제·케이스 되살리기) — page.tsx 에서 옮김(주간 보드 추가로 500줄 넘김, 2026-11-11).
 * weekStart = 지금 보이는 7일 조회 키(금~목이면 금, 월~일이면 월) — 저장 뒤 그 주 목록을 다시 읽는다.
 */
import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Meeting } from "@/types";
import { useAppendMeeting, usePatchMeeting, useRemoveMeeting, useRevertMeeting, useReviveCaseClosure } from "@/query/contact-hooks";
import type { useMeetingDeleteConfirm } from "@/components/meeting-safety/use-meeting-delete-confirm";
import { failLine } from "@/util/api-fetch";
import { fmtISO } from "./week";

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useMeetingActions({ weekStart, setPendingId, showToast, deleteConfirm }: {
  weekStart: string;
  setPendingId: (id: string | null) => void;
  showToast: (msg: string, quiet?: boolean) => void;
  deleteConfirm: ReturnType<typeof useMeetingDeleteConfirm>;
}) {
  const patchMeeting = usePatchMeeting();
  const appendMeeting = useAppendMeeting();
  const removeMeeting = useRemoveMeeting();
  const revertMeeting = useRevertMeeting();
  const reviveCaseClosure = useReviveCaseClosure();
  const qc = useQueryClient();
  /**
   * 아직 못 끝낸 변경·추가 미팅이 만들던 새 미팅 — 답을 못 받고 다시 누르거나 창을 닫았다 열어 다시 눌러도 같은 미팅에 이어서 저장한다.
   * booked = 새 미팅까지는 만든 일정(원래 미팅만 못 고쳤다).
   * 끝났거나 그 미팅을 지우려 했으면 잊는다(답을 못 받아도 지워졌을 수 있다) — 지운 미팅의 id 로 다시 만들면 지운 표시가 남아 화면에 안 보인다.
   */
  const unfinished = useRef(new Map<string, { id: string; booked?: string }>());
  const newMeetingFor = (key: string) => {
    const next = unfinished.current.get(key) ?? { id: uuid() };
    unfinished.current.set(key, next);
    return next;
  };
  /** 이 미팅과, 이 미팅에서 이어 만들던 미팅을 잊는다. */
  const forget = (id: string) => unfinished.current.forEach((next, key, all) => { if (next.id === id || key.endsWith(id)) all.delete(key); });

  /**
   * 일정 변경 트랜잭션:
   *  1) 새 미팅 row append (id=uuid, 모든 필드 복사 + 새 미팅날짜/시간
   *     + 상태="예약" + previousMeetingId=원본 id)
   *  2) 원본 미팅 patch (상태="변경" + 미팅사유=변경사유)
   *
   * append 성공 후에만 patch 시도. 실패하면 이유를 돌려준다(부른 창이 적던 칸을 남기고 보여 준다) — 다시 누르면
   * 남은 것만 이어서 한다(unfinished).
   */
  const handleReschedule = async (
    original: Meeting,
    newDate: string,
    newTime: string,
    reason: string,
  ): Promise<string | undefined> => {
    setPendingId(original.id);
    const next = newMeetingFor(original.id);
    // 변경 미팅은 업체명 앞에 "(변경) " prefix를 붙여 한눈에 식별 가능하게 함.
    // 이미 한 번 변경된 카드(이미 prefix 있음)는 중복 추가 방지.
    const prefixedName = original.업체명.startsWith("(변경)")
      ? original.업체명
      : `(변경) ${original.업체명}`;
    const newMeeting: Meeting = {
      ...original,
      id: next.id,
      업체명: prefixedName,
      미팅날짜: newDate,
      미팅시간: newTime,
      상태: "예약",
      계약여부: false,
      수임비: 0,
      미팅사유: "",
      계약조건: "",
      previousMeetingId: original.id,
      // 시트 수식 컬럼은 자동 — 보내지 않음
      표시상세: undefined,
      표시요약: undefined,
      계약합성라인: undefined,
      주차: undefined,
    };
    const booking = `${newDate} ${newTime}`;
    try {
      if (next.booked !== booking) {
        await appendMeeting.mutateAsync({
          date: original.예약일, // 컨택탭 day-key invalidate
          meeting: newMeeting,
        });
        next.booked = booking;
      }
      try {
        // 미팅사유 누적: 기존이 있으면 회차 prefix 추가
        const prev = (original.미팅사유 ?? "").trim();
        const trimmed = reason.trim();
        const accumulated =
          !trimmed
            ? prev
            : !prev
              ? trimmed
              : `${prev}\n${prev.split("\n").length + 1}회차: ${trimmed}`;
        await patchMeeting.mutateAsync({
          date: "",
          weekStart,
          id: original.id,
          partial: { 상태: "변경", 미팅사유: accumulated },
        });
        unfinished.current.delete(original.id);
        showToast("✓ 일정 변경 완료");
      } catch (e) {
        // 같은 미팅이 두 번 잡혀 보인다 — 다시 누르면 원래 미팅만 고쳐 정리된다.
        // 원래 미팅을 고치려던 저장이 새 미팅을 읽어 오던 조회를 멈춰 놓았으니 목록을 다시 읽는다.
        for (const key of ["week", "day", "month"]) void qc.invalidateQueries({ queryKey: [key] });
        return failLine("새 일정은 잡았지만 원래 미팅이 「예약」으로 남았어요.", e);
      }
    } catch (e) {
      return failLine("일정을 옮기지 못했어요.", e);
    } finally {
      setPendingId(null);
    }
  };

  /**
   * 미팅 결과 되돌리기 (2026-05-17 [2a]). 서버가 상태별로 함께 지울 것을 지운다(계약 → 장부 행, 변경 → 새로 잡은 미팅).
   * 응답의 cascade 요약은 개발용 문구라 화면에는 결과만 띄운다(2026-12-06).
   */
  const handleRevert = async (id: string) => {
    setPendingId(id);
    forget(id);
    try {
      await revertMeeting.mutateAsync({ id, weekStart });
      showToast("✓ 예약으로 되돌렸어요");
    } catch {
      showToast("되돌리지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setPendingId(null);
    }
  };

  /**
   * 추가 미팅 (2026-05-17 [2b], 2026-05-19 갱신).
   * 완료/취소/계약 카드에서 같은 업체로 새 미팅 row append.
   * 채널/장소/예약비고 동일, 새 id, 상태=예약, **previousMeetingId=원본 id**.
   * → 원본 카드는 "케이스 종료" 표시 + 추가미팅 버튼 hide (자식 1건만 허용).
   * 실패하면 이유를 돌려준다. 다시 누르면 같은 새 미팅에 이어서 저장한다(unfinished).
   */
  const handleAddMeeting = async (
    base: Meeting,
    newDate: string,
    newTime: string,
    /** 만들 새 미팅의 id 를 먼저 받는다(답을 못 받았어도 지울 수 있게). 주면 성공 알림은 부른 쪽이 띄운다. */
    onId?: (id: string) => void,
  ): Promise<string | undefined> => {
    setPendingId(base.id);
    const key = `추가 ${base.id}`;
    // 업체명에서 "(변경)" prefix 가 있으면 제거 (추가 미팅은 변경 흐름 아님).
    const cleanVendor = base.업체명.replace(/^\(변경\)\s*/, "");
    const todayISO = fmtISO(new Date());
    const newMeeting: Meeting = {
      ...base,
      id: newMeetingFor(key).id,
      예약일: todayISO,
      예약시각: new Date().toTimeString().slice(0, 5),
      업체명: cleanVendor,
      미팅날짜: newDate,
      미팅시간: newTime,
      상태: "예약",
      계약여부: false,
      수임비: 0,
      미팅사유: "",
      계약조건: "",
      previousMeetingId: base.id, // 2026-05-19: 원본 → 새 미팅 체인 (케이스 종료 표시)
      표시상세: undefined,
      표시요약: undefined,
      계약합성라인: undefined,
      주차: undefined,
    };
    onId?.(newMeeting.id);
    try {
      await appendMeeting.mutateAsync({
        date: newMeeting.예약일,
        meeting: newMeeting,
      });
      unfinished.current.delete(key);
      if (!onId) showToast(`✓ 추가 미팅을 잡았어요 · ${newDate.slice(5).replace("-", "/")} ${newTime}`);
    } catch (e) {
      return failLine("추가 미팅을 잡지 못했어요.", e);
    } finally {
      setPendingId(null);
    }
  };

  /**
   * 일정 삭제 (2026-05-19) — 컨택탭 cascade 와 동일. 결과가 난 미팅도 지울 수 있다(서버가 계약 행·이어 잡은 미팅까지 정리).
   * 확인 창(앱 공용 MeetingSafetyDialog)이 함께 사라지는 것을 보여 준다. reschedule = 창의 「날짜·시간만 바꾸기」를
   * 그 자리에서 처리할 화면(일정·계약 탭 미팅 창)이 넘긴다 — 없으면 일정·계약 탭으로 보낸다.
   */
  const handleDelete = async (meeting: Meeting, opts?: { reschedule?: () => void }) => {
    const hasContract = meeting.상태 === "계약";
    if (!await deleteConfirm.request(meeting, opts)) return;
    setPendingId(meeting.id);
    forget(meeting.id);
    try {
      // DELETE 라우트가 cascade 처리 (PR #241). UI 측은 invalidate 만 의존.
      await removeMeeting.mutateAsync({
        date: meeting.예약일 || meeting.미팅날짜,
        id: meeting.id,
      });
      showToast(hasContract ? `✓ ${meeting.업체명} 미팅과 실무/수납 계약을 지웠어요` : `✓ ${meeting.업체명} 미팅을 지웠어요`);
    } catch {
      showToast("지우지 못했어요. 잠시 뒤 다시 해 주세요.", true);
    } finally {
      setPendingId(null);
    }
  };

  /** 케이스 종료 되살리기 (2026-05-19) — 이어서 잡은 추가 미팅을 지우고 이 미팅으로 돌아온다. 확인은 앱 공용 창. */
  const handleReviveCase = async (meeting: Meeting) => {
    const ok = await deleteConfirm.ask({
      title: "추가 미팅을 지울까요?",
      body: `${meeting.업체명} 다음에 잡은 추가 미팅이 지워지고, 이 미팅에서 다시 이어 가요. 추가 미팅이 계약이었으면 실무/수납 계약도 함께 지워져요. 되돌릴 수 없어요.`,
      confirmLabel: "추가 미팅 지우기",
    });
    if (!ok) return;
    setPendingId(meeting.id);
    forget(meeting.id);
    try {
      await reviveCaseClosure.mutateAsync({
        id: meeting.id,
        weekStart,
      });
      showToast("✓ 추가 미팅을 지웠어요");
    } catch {
      showToast("지우지 못했어요. 잠시 뒤 다시 해 주세요.", true);
    } finally {
      setPendingId(null);
    }
  };

  return { forget, handleReschedule, handleRevert, handleAddMeeting, handleDelete, handleReviveCase };
}
