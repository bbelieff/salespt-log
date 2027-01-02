"use client";
/**
 * 대시보드 「오늘 챙길 일」의 「미팅 결과 입력」 줄을 그 자리에서 끝내기(2026-12-03 belie 요청).
 * 일정·계약 탭 미팅 창(BoardMeetingPop)을 그대로 쓴다 — 계약·완료·변경·취소 입력칸, 저장 함수(계약 → 장부 연결 포함)가 같다.
 * 완료·취소 뒤에 다시 뜬 줄(next:)은 같은 창이 「답이 왔나요?」만 묻는다(asking).
 * 저장하면 미팅 상태가 「예약」에서 바뀌어 줄이 목록에서 빠진다. 그래서 토스트·장부 연결 확인 창·삭제 확인 창은
 * 줄이 아니라 이 훅을 부르는 대시보드 페이지가 띄운다(elements) — 줄이 사라져도 계약 저장 뒤 확인 단계가 끊기지 않게.
 */
import { useMemo, useState, type ReactNode } from "react";
import type { Meeting } from "@/types";
import { isNextStepItem, nowKSTClock, type FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import { useFollowUpMeetings } from "@/query/follow-up-hooks";
import { useMeetingDeleteConfirm } from "@/components/meeting-safety/use-meeting-delete-confirm";
import AppToast from "@/components/ui/AppToast";
import BoardMeetingPop from "../../schedule/_components/board/BoardMeetingPop";
import { useManualLinkPrompt } from "../../schedule/_lib/use-manual-link-prompt";
import { useMeetingSaving } from "../../schedule/_lib/useMeetingSaving";
import "../../schedule/_components/board/week-board.css";

/**
 * 이 줄을 대시보드에서 바로 입력할 수 있나 — 결과를 적을 때가 된 미팅, 그리고 시작 시각이 지난 오늘 미팅.
 * 결과를 묻는 알림과 줄 이름은 전처럼 3시간 뒤에 바뀐다(meetingResultDue) — 일찍 끝난 미팅을 여기서도 적을 수 있게만 한다.
 */
export const isMeetingResultItem = (item: FollowUpItem, now = nowKSTClock()) => {
  if (item.kind !== "meeting") return false;
  const time = item.facts.find((f) => f.label === "시간")?.value ?? "";
  return item.action === "미팅 결과 입력" || (item.overdueDays === 0 && /^\d{2}:\d{2}$/.test(time) && time <= now);
};

export function useFollowUpMeetingResult(todayISO: string) {
  // 할 일 구역(useTodayFollowUps)과 같은 조회 키 — 캐시를 같이 쓴다. 미팅 결과 줄이 이미 그려졌으면 데이터도 이미 있다.
  const meetings = useFollowUpMeetings(todayISO, { enabled: false });
  const all = useMemo(() => meetings.data?.meetings ?? [], [meetings.data]);
  const [toast, setToast] = useState("");
  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2200); };
  const deleteConfirm = useMeetingDeleteConfirm();
  const manualLink = useManualLinkPrompt();
  const saving = useMeetingSaving({ weekStart: "", showToast, manualLink, deleteConfirm, findMeeting: (id) => all.find((m) => m.id === id) });

  const render = (item: FollowUpItem): ReactNode => {
    const asking = isNextStepItem(item);
    if (!asking && !isMeetingResultItem(item)) return null;
    const m: Meeting | undefined = all.find((x) => x.id === item.key.slice(item.key.indexOf(":") + 1));
    if (!m) return null;
    return <BoardMeetingPop key={m.id} meeting={m} pending={saving.pendingId === m.id} asking={asking} onSaveNext={saving.saveNextOf(m)}
      onPatch={(partial, opts) => saving.handlePatch(m.id, partial, opts)} onReschedule={(d, t, r) => saving.handleReschedule(m, d, t, r)}
      onRevert={() => saving.handleRevert(m.id)} onAddMeeting={(d, t) => saving.handleAddMeeting(m, d, t)} onDelete={() => saving.handleDelete(m)}
      hasFollowUp={false} onReviveCase={() => saving.handleReviveCase(m)} />;
  };
  const elements = <>
    {deleteConfirm.element}
    {manualLink.element}
    {saving.nextElement}
    {toast && <AppToast>{toast}</AppToast>}
  </>;
  return { render, elements };
}
