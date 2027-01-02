/**
 * useManualLinkPrompt — 미팅을 계약으로 저장할 때 뜨는 창들을 한곳에서 띄운다.
 *  ① 연결 제안(ask): 같은 이름의 「영업기록 없이 추가」 업체가 실무/수납에 있으면 "기존 업체와 연결할까요?"
 *     (belie 2026-09-29, contract-meeting-link). 연결 = 새 계약 행을 만들지 않는다(매출 이중계상 방지).
 *     [따로 등록] = 지금처럼 새 행. 목록을 못 읽으면 묻지 않고 기존 흐름(새 행)으로 — 장부 누락보다 낫다.
 *  ② 저장 뒤 알림(handoff): 「계약 저장, 실무/수납에 추가됐어요」 + 「실무/수납에서 열기」(2026-12-06 3STEP 정리).
 * 일정·캘린더·대시보드가 모두 이 훅의 element 를 페이지에 그린다 — 미팅 창이 닫혀도 두 창이 끊기지 않는다.
 */
"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import MeetingLinkDialog from "@/components/payment/MeetingLinkDialog";
import { cpKey } from "@/query/contract-payment-hooks";
import { isTerminatedContract, type ContractPayment } from "@/types";
import { isManualContractLink } from "@/util/contract-link";
import { sameCompanyName } from "@/util/record-merge";
import ContractHandoff, { type Handoff } from "../_components/ContractHandoff";

/** linked = 기존 업체 행(row)에 연결했다 · skip = 새 행으로 진행. */
export type LinkOutcome = { kind: "linked"; row: number } | { kind: "skip" };

const HANDOFF_MS = 10_000;

export function useManualLinkPrompt() {
  const qc = useQueryClient();
  const [open, setOpen] = useState<{ row: number; meetingId: string; done: (o: LinkOutcome) => void } | null>(null);
  const [card, setCard] = useState<(Handoff & { key: number }) | null>(null);

  useEffect(() => {
    if (!card || (card.first && card.first.state !== "saved")) return; // 첫 할 일을 아직 못 저장했으면 사람이 닫을 때까지 남긴다
    const t = setTimeout(() => setCard(null), HANDOFF_MS);
    return () => clearTimeout(t);
  }, [card]);

  const ask = async (meetingId: string, 업체명: string): Promise<LinkOutcome> => {
    let rows: ContractPayment[];
    try {
      rows = (
        await qc.fetchQuery({
          queryKey: cpKey(),
          queryFn: async () => (await fetch("/api/contract-payment")).json() as Promise<{ rows: ContractPayment[] }>,
          staleTime: 30_000,
        })
      ).rows;
    } catch {
      return { kind: "skip" };
    }
    const cand = rows.find(
      (r) => r.row && isManualContractLink(r.linkedMeetingId) && !isTerminatedContract(r) && sameCompanyName(r.업체명, 업체명),
    );
    if (!cand?.row) return { kind: "skip" };
    const row = cand.row;
    return new Promise<LinkOutcome>((resolve) =>
      setOpen({ row, meetingId, done: (o) => { setOpen(null); resolve(o); } }),
    );
  };

  /** 계약 저장이 실무/수납까지 끝났을 때 — 그 행을 열 수 있는 알림 카드. */
  const handoff = (h: Handoff) => setCard({ ...h, key: Date.now() });
  /** 알림의 「다시 저장」 — 첫 할 일만 다시. 같은 미팅이면 늘 같은 줄이라 둘이 되지 않는다. */
  const retryFirst = async () => {
    const first = card?.first;
    if (!card || !first) return;
    const mark = (state: "saving" | "saved" | "failed") => setCard((c) => (c?.key === card.key && c.first ? { ...c, first: { ...c.first, state } } : c));
    mark("saving");
    await first.save().then(() => mark("saved"), () => mark("failed"));
  };

  const element = (
    <>
      {open && (
        <MeetingLinkDialog
          row={open.row}
          meetingId={open.meetingId}
          onClose={() => open.done({ kind: "skip" })}
          onSkip={() => open.done({ kind: "skip" })}
          onLinked={() => open.done({ kind: "linked", row: open.row })}
        />
      )}
      {card && <ContractHandoff key={card.key} handoff={card} onRetryFirst={() => void retryFirst()} onClose={() => setCard(null)} />}
    </>
  );

  return { ask, handoff, element };
}
