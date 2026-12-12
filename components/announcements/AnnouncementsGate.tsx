/**
 * AnnouncementsGate — (app) layout mount 시 새소식 자동 팝업 (announcement-popup §3).
 *
 * 자동 팝업 조건(둘 다 아니면 안 띄움):
 *   ① 안 본 새 업데이트 — localStorage `lastSeenPr` < latestPr
 *   ② 아직 한 번도 닫지 않은 활성 공지 — `noticeSeen:{id}` 없음
 * 공지는 어떻게 닫든(✕·[확인]·배경·Esc) 다시 자동으로 띄우지 않는다 — 빈도(display_mode) 무관
 * (2026-12-08 belie 「업데이트 소식이 있는 경우를 빼고는 한 번 닫으면 다시 안 뜨게」). 업데이트는 ✕·[확인]으로만 본 것으로 친다.
 * 기록은 전부 클라 localStorage — 서버 기록 금지 (시트 쓰기 과다, SoR §3).
 *
 * 수동 재열람: TopHeader 가 window CustomEvent `salespt:open-announcements` 발신 → 조건 무관 열림.
 *
 * 영업 3단계 안내(ThreeStepGuide, 2026-12-07): 아직 끝까지 안 봤으면 새소식보다 먼저 띄운다.
 * 안내가 떠 있는 동안 새소식은 뒤에서 기다렸다가 안내를 마치면 뜬다. 통화 중이면 둘 다 미룬다.
 */
"use client";

import { useEffect, useState } from "react";
import { useAnnouncements } from "@/query/announcements-hook";
import type { AnnouncementsView } from "@/service";
import NoticePopup from "./NoticePopup";
import { CALL_FOCUS_END, callFocusHeld } from "./call-focus";
import ThreeStepGuide, { OPEN_THREE_STEP_GUIDE_EVENT, THREE_STEP_GUIDE_KEY, threeStepGuideDue } from "./ThreeStepGuide";

export const OPEN_ANNOUNCEMENTS_EVENT = "salespt:open-announcements";
/** [확인] 후 발신 — TopHeader 점 뱃지 즉시 갱신용. */
export const ANNOUNCEMENTS_SEEN_EVENT = "salespt:announcements-seen";

function lastSeenPr(): number {
  const v = Number(localStorage.getItem("lastSeenPr") ?? "0");
  return Number.isFinite(v) ? v : 0;
}

/** 이 공지를 닫은 적이 있나. 예전 「하루 1회」 기록(`noticeSeen:{id}:{날짜}`)도 닫은 것으로 본다. */
function noticeClosed(id: string): boolean {
  if (localStorage.getItem(`noticeSeen:${id}`) !== null) return true;
  for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(`noticeSeen:${id}:`)) return true;
  return false;
}

/** 자동 팝업 여부 — ① 새 업데이트 or ② 안 닫은 공지. */
function shouldAutoShow(view: AnnouncementsView): boolean {
  if (view.latestPr > lastSeenPr()) return true;
  return view.notices.some((n) => !noticeClosed(n.id));
}

export default function AnnouncementsGate() {
  const q = useAnnouncements();
  const [open, setOpen] = useState(false);
  const [autoChecked, setAutoChecked] = useState(false);
  const [deferred, setDeferred] = useState(false);
  const guide = useThreeStepGuide();

  // 데이터 도착 시 1회 자동 판정 (localStorage 는 클라 전용 → effect 안에서만).
  useEffect(() => {
    if (!q.data || autoChecked) return;
    setAutoChecked(true);
    if (!shouldAutoShow(q.data)) return;
    // 통화 중(거는 창·대본·녹음 올리기·정리 확인)이면 끝난 뒤에 띄운다(2026-11-07 belie). 헤더 「새소식」은 바로.
    if (callFocusHeld()) setDeferred(true);
    else setOpen(true);
  }, [q.data, autoChecked]);

  useEffect(() => {
    if (!deferred) return;
    const later = () => { setDeferred(false); setOpen(true); };
    if (!callFocusHeld()) { later(); return; }
    window.addEventListener(CALL_FOCUS_END, later, { once: true });
    return () => window.removeEventListener(CALL_FOCUS_END, later);
  }, [deferred]);

  // 헤더 "새소식" 수동 재열람.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_ANNOUNCEMENTS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ANNOUNCEMENTS_EVENT, onOpen);
  }, []);

  if (guide.open) return <ThreeStepGuide onDone={guide.done} />;
  if (!open || !q.data) return null;

  // 공지는 어떻게 닫든 닫은 것으로 기록. 업데이트는 ✕·[확인]만(배경·Esc 로 닫으면 다음 접속에 다시 뜬다).
  const close = () => {
    for (const n of q.data!.notices) localStorage.setItem(`noticeSeen:${n.id}`, "1");
    setOpen(false);
  };
  const confirm = () => {
    if (q.data!.latestPr > 0)
      localStorage.setItem("lastSeenPr", String(q.data!.latestPr));
    window.dispatchEvent(new CustomEvent(ANNOUNCEMENTS_SEEN_EVENT));
    close();
  };

  return (
    <NoticePopup notices={q.data.notices} updates={q.data.updates} onConfirm={confirm} onDismiss={close} />
  );
}

/** 3단계 안내 — 아직 안 봤으면 바로(통화 중이면 끝난 뒤) 연다. 새소식의 「다시 보기」로도 연다. */
function useThreeStepGuide() {
  const [state, setState] = useState<"off" | "wait" | "on">("off");
  useEffect(() => {
    if (threeStepGuideDue()) setState(callFocusHeld() ? "wait" : "on");
    const reopen = () => setState("on");
    window.addEventListener(OPEN_THREE_STEP_GUIDE_EVENT, reopen);
    return () => window.removeEventListener(OPEN_THREE_STEP_GUIDE_EVENT, reopen);
  }, []);
  useEffect(() => {
    if (state !== "wait") return;
    const later = () => setState("on");
    if (!callFocusHeld()) { later(); return; }
    window.addEventListener(CALL_FOCUS_END, later, { once: true });
    return () => window.removeEventListener(CALL_FOCUS_END, later);
  }, [state]);
  const done = () => { localStorage.setItem(THREE_STEP_GUIDE_KEY, "1"); setState("off"); };
  return { open: state === "on", done };
}

/** TopHeader 점 뱃지용 — 안 본 새 업데이트 존재 여부 (클라 전용). */
export function hasUnseenUpdates(latestPr: number): boolean {
  if (typeof window === "undefined") return false;
  return latestPr > lastSeenPr();
}
