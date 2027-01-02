/**
 * 미팅 창의 저장 한 벌 — 일정·계약, 캘린더, 대시보드 「오늘 챙길 일」이 같은 것을 쓴다.
 * useMeetingPatch(계약·내용) + useMeetingActions(변경·추가·삭제) + 결과와 함께 잡는 다음 할 일(saveNext)과 그 뒤의 알림.
 *
 * saveNext 의 순서: 결과를 먼저 저장하고(만나기면 「만날 날 잡기」와 오늘 날짜를 함께), 그다음 새 미팅을 만든다.
 * 새 미팅만 실패해도 그 고객은 오늘 줄에 남고, 알림에 「다시 잡기」가 남는다.
 * 되돌리기: 새 미팅을 먼저 지우고(예약 수와 구글 일정까지 서버가 정리) 저장 전 값을 PATCH 한 번으로 보낸다.
 */
"use client";

import { useRef, useState } from "react";
import type { Meeting } from "@/types";
import type { useMeetingDeleteConfirm } from "@/components/meeting-safety/use-meeting-delete-confirm";
import { useRemoveMeeting } from "@/query/contact-hooks";
import { useMe } from "@/query/me-hook";
import { failLine } from "@/util/api-fetch";
import { todayKST } from "@/util/week";
import NextSaved, { type SavedNext } from "../_components/NextSaved";
import type { Booking } from "../_components/board/NextPicker";
import type { useManualLinkPrompt } from "./use-manual-link-prompt";
import { useMeetingActions } from "./useMeetingActions";
import { useMeetingPatch } from "./useMeetingPatch";

type Partial_ = Partial<Omit<Meeting, "id">>;
/** 결과(또는 답)와 다음 할 일 — partial 에 상태·사유·다음 세 칸이 모두 들어 있다. what = 알림에 보일 글. */
export interface NextSave { partial: Partial_; what: string; book?: Booking | undefined }
/** saved = 결과가 저장됐나. why = 못 한 것의 이유 — 결과는 됐는데 새 미팅만 실패했으면 둘 다 온다. */
export type SaveNext = (save: NextSave) => Promise<{ saved: boolean; why?: string | undefined }>;

interface Card extends SavedNext { key: number; id: string; base: Meeting; before: Partial_; newId?: string | undefined }

export function useMeetingSaving({ weekStart, showToast, deleteConfirm, manualLink, findMeeting }: {
  weekStart: string;
  showToast: (msg: string, quiet?: boolean) => void;
  deleteConfirm: ReturnType<typeof useMeetingDeleteConfirm>;
  manualLink: Pick<ReturnType<typeof useManualLinkPrompt>, "ask" | "handoff">;
  findMeeting: (id: string) => Meeting | undefined;
}) {
  const canNext = useMe().data?.nextStep === true;
  const [pendingId, setPending] = useState<string | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const own = useRef(false); // 알림이 스스로 하는 저장
  // 다른 저장이 시작되면 알림을 닫는다 — 그 뒤에 옛 「되돌리기」를 누르면 방금 한 저장(계약까지)이 지워진다.
  const setPendingId = (id: string | null) => { if (id && !own.current) setCard(null); setPending(id); };

  const handlePatch = useMeetingPatch({ weekStart, setPendingId, showToast, manualLink, findMeeting });
  const actions = useMeetingActions({ weekStart, setPendingId, showToast, deleteConfirm });
  const removeMeeting = useRemoveMeeting();

  const mine = async <T,>(work: () => Promise<T>): Promise<T> => {
    own.current = true;
    try { return await work(); } finally { own.current = false; }
  };
  /** 알림 없이 저장 — 실패한 이유만. */
  const quiet = (id: string, partial: Partial_, what = "저장하지 못했어요.") =>
    handlePatch(id, partial, { quiet: true }).then(() => undefined, (e: unknown) => failLine(what, e));
  const update = (key: number, next: Partial<Card>) => setCard((c) => (c?.key === key ? { ...c, ...next } : c));

  const book = async (c: Card): Promise<Partial<Card>> => {
    let newId: string | undefined;
    const why = await actions.handleAddMeeting(c.base, c.book!.date, c.book!.time, (id) => { newId = id; });
    return { newId, booked: !why, problem: why && `결과는 저장했어요. ${why}` };
  };

  const saveNext = (m: Meeting): SaveNext => ({ partial, what, book: booking }) => mine(async () => {
    setCard(null);
    const before: Partial_ = { 상태: m.상태, 계약여부: m.계약여부, 미팅사유: m.미팅사유, 다음할일: m.다음할일 ?? "", 다음날짜: m.다음날짜 ?? "", 다음꼬리: m.다음꼬리 ?? "" };
    const why = await quiet(m.id, partial);
    if (why) return { saved: false, why };
    // 새 미팅은 방금 저장한 값을 합친 미팅에서 만든다 — 저장 전 것을 베끼면 같은 창에서 고친 업체정보가 옛것으로 돌아간다.
    const c: Card = { key: Date.now(), id: m.id, base: { ...m, ...partial }, before, name: m.업체명.replace(/^\(변경\)\s*/, ""), what,
      date: partial.다음날짜 ?? "", booked: false, busy: false, ...(booking && { book: booking }) };
    const done = booking ? { ...c, ...(await book(c)) } : c;
    setCard(done);
    return { saved: true, why: done.problem };
  });

  const act = (work: (c: Card) => Promise<Partial<Card> | null>) => async () => {
    if (!card || card.busy) return;
    const { key } = card;
    update(key, { busy: true });
    const next = await mine(() => work(card));
    if (next) update(key, { busy: false, ...next }); else setCard((c) => (c?.key === key ? null : c));
  };
  const undo = act(async (c) => {
    actions.forget(c.id);
    if (c.newId) {
      try {
        await removeMeeting.mutateAsync({ date: todayKST(), id: c.newId });
      } catch (e) {
        // 만들지 못했거나, 답만 못 받고 지워졌으면 「못 찾음」이 온다 — 지울 것이 없다.
        if (!(e instanceof Error && e.message.includes("못 찾음"))) return { undoing: true, problem: failLine("되돌리지 못했어요.", e) };
      }
    }
    const why = await quiet(c.id, c.before, "되돌리지 못했어요.");
    if (why) return { undoing: true, problem: why, newId: undefined };
    showToast("✓ 되돌렸어요");
    return null;
  });
  const move = (date: string) => act(async (c) => {
    const why = await quiet(c.id, { 다음날짜: date }, "날짜를 바꾸지 못했어요.");
    return why ? { problem: why } : { date, problem: undefined };
  })();

  return {
    pendingId, handlePatch, ...actions,
    /** 다음 할 일을 저장할 곳이 없는 기수(시트만 쓰는)는 undefined — 미팅 창이 전처럼 보인다. */
    saveNextOf: (m: Meeting): SaveNext | undefined => (canNext ? saveNext(m) : undefined),
    nextElement: card && <NextSaved key={card.key} saved={card} onMove={(d) => void move(d)} onRebook={() => void act(book)()} onUndo={() => void undo()} onClose={() => setCard(null)} />,
  };
}
