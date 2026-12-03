"use client";
/**
 * 대시보드 「오늘 챙길 일」의 「미팅 결과 입력」 줄을 그 자리에서 끝내기(2026-12-03 belie 요청).
 * 일정·계약 탭 미팅 창(BoardMeetingPop)을 그대로 쓴다 — 계약·완료·변경·취소 입력칸, 저장 함수(계약 → 장부 연결 포함)가 같다.
 * 저장하면 미팅 상태가 「예약」에서 바뀌어 줄이 목록에서 빠진다. 그래서 토스트·장부 연결 확인 창·삭제 확인 창은
 * 줄이 아니라 이 훅을 부르는 대시보드 페이지가 띄운다(elements) — 줄이 사라져도 계약 저장 뒤 확인 단계가 끊기지 않게.
 */
import { useMemo, useState, type ReactNode } from "react";
import type { Meeting } from "@/types";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import { useFollowUpMeetings } from "@/query/follow-up-hooks";
import { useMeetingDeleteConfirm } from "@/components/meeting-safety/use-meeting-delete-confirm";
import AppToast from "@/components/ui/AppToast";
import BoardMeetingPop from "../../schedule/_components/board/BoardMeetingPop";
import { useManualLinkPrompt } from "../../schedule/_lib/use-manual-link-prompt";
import { useMeetingActions } from "../../schedule/_lib/useMeetingActions";
import { useMeetingPatch } from "../../schedule/_lib/useMeetingPatch";
import "../../schedule/_components/board/week-board.css";

/** 이 줄을 대시보드에서 바로 입력할 수 있나 — 결과를 적을 때가 된 미팅만. */
export const isMeetingResultItem = (item: FollowUpItem) => item.kind === "meeting" && item.action === "미팅 결과 입력";

export function useFollowUpMeetingResult(todayISO: string) {
  // 할 일 구역(useTodayFollowUps)과 같은 조회 키 — 캐시를 같이 쓴다. 미팅 결과 줄이 이미 그려졌으면 데이터도 이미 있다.
  const meetings = useFollowUpMeetings(todayISO, { enabled: false });
  const all = useMemo(() => meetings.data?.meetings ?? [], [meetings.data]);
  const followUps = useMemo(() => new Set(all.flatMap((m) => (m.previousMeetingId ? [m.previousMeetingId] : []))), [all]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2200); };
  const deleteConfirm = useMeetingDeleteConfirm();
  const manualLink = useManualLinkPrompt();
  const patch = useMeetingPatch({ weekStart: "", setPendingId, showToast, manualLink, findMeeting: (id) => all.find((m) => m.id === id) });
  const act = useMeetingActions({ weekStart: "", setPendingId, showToast, deleteConfirm });

  const render = (item: FollowUpItem): ReactNode => {
    if (!isMeetingResultItem(item)) return null;
    const m: Meeting | undefined = all.find((x) => `meeting:${x.id}` === item.key);
    if (!m) return null;
    return <BoardMeetingPop key={m.id} meeting={m} pending={pendingId === m.id}
      onPatch={(partial, opts) => patch(m.id, partial, opts)} onReschedule={(d, t, r) => act.handleReschedule(m, d, t, r)}
      onRevert={() => act.handleRevert(m.id)} onAddMeeting={(d, t) => act.handleAddMeeting(m, d, t)} onDelete={() => act.handleDelete(m)}
      hasFollowUp={followUps.has(m.id)} onReviveCase={() => act.handleReviveCase(m)} />;
  };
  const elements = <>
    {deleteConfirm.element}
    {manualLink.element}
    {toast && <AppToast>{toast}</AppToast>}
  </>;
  return { render, elements };
}
