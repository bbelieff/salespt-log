"use client";
/**
 * DB관리시트에 붙는 통화 정리 앞단 묶음 — 페이지는 slot(모바일 카드)·bar(DB정보)·layer(대화상자·알림)만 꽂는다.
 * 꺼진 사람(GET /api/calls 404)에게는 아무것도 그리지 않는다.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ClipboardCheck, FileAudio, ScrollText, X } from "lucide-react";
import type { CallRecord } from "@/types/call";
import type { DbSheetLead } from "@/types/db-sheet";
import { CallConfirmScreen } from "./CallConfirmScreen";
import type { Row } from "./model";
import { CallButton, CallChip, CallDialDialog } from "./CallDial";
import { CallScriptSheet } from "./CallScriptSheet";
import { CallUploadDialog } from "./CallUploadDialog";
import { useCalls } from "./use-calls";
import { discardCall, DISCARD_CALL_MESSAGE, isCallTextFile, phoneDigits, readCallTextFile, startCall, uploadCallAudio, uploadCallText } from "./call-client";
import { useCallFocus } from "@/components/announcements/call-focus";
import "../call.css";
import "@/components/ui/top-layer.css";

/** 이어서 올릴 수 있는 통화 — 전화만 건(녹음 필요) 또는 정리 실패. */
const resumable = (c?: CallRecord) => c && (c.status === "dialed" || c.status === "failed") ? c : null;

/** popover 를 최상단 층에 띄운다(지원 안 하는 브라우저·jsdom 은 그냥 fixed 로 보인다). */
const showOnTop = (el: HTMLElement | null) => { try { if (el && typeof el.showPopover === "function" && !el.matches(":popover-open")) el.showPopover(); } catch { /* 지원 안 함 */ } };

/** 맨 위 모달 창(<dialog>.showModal) — 열려 있으면 그 바깥은 눌리지 않으므로(inert) 알림을 그 안에 넣는다. */
function topModal(): HTMLElement | null {
  try { return [...document.querySelectorAll("dialog")].filter(d => d.matches(":modal")).pop() ?? null; } catch { return null; }
}

/** 알림 — DB정보·통화 창이 열려 있어도 「확인하기」·✕ 가 눌리게 맨 위 모달 안으로 옮겨 그린다(오류신고 2026-12-13 좀비 팝업). */
export function CallToast({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setHost(topModal()); }, [children]);
  return host ? createPortal(children, host) : <>{children}</>;
}

/** rows = DB관리시트 원본(revision·contact.ci 포함). onSaved = 확정 뒤 목록 다시 읽기. */
export function useCallUi(rows: DbSheetLead[], onSaved: () => void | Promise<void>) {
  // 「＋ DB 추가」로 녹음부터 올린 새 DB는 업체명이 비어 있다 — 정리가 끝나기 전까지는 전화번호로 부른다.
  const company = (leadId: string) => { const r = rows.find(v => v.id === leadId); return r?.company || r?.phone || "새 DB"; };
  const calls = useCalls(company);
  const [dial, setDial] = useState<Row | null>(null);
  const [upload, setUpload] = useState<{ row: Row; call: CallRecord | null; asked: boolean } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  // 📜 대본 창(2026-11-07 belie 모바일 기획 2판). 📞 로 실제로 건 뒤 거는 창이 닫히면 대본이 열려 있게 —
  // 전화 앱에서 돌아오면 대본이 먼저 보인다. 「번호를 복사했어요」 안내는 가리지 않는다(닫힐 때 연다).
  const [script, setScript] = useState<Row | null>(null);
  const dialedRow = useRef<Row | null>(null);
  const closeDial = () => { const r = dialedRow.current; dialedRow.current = null; setDial(null); if (r) setScript(r); };
  const review = (leadId: string) => { const c = calls.latest.get(leadId); return c?.status === "review" && c.extraction ? c : null; };
  const confirming = confirm ? { lead: rows.find(r => r.id === confirm), call: review(confirm) } : null;

  const deleted = async (leadId: string) => { await calls.refresh(); calls.say(`${company(leadId)} 통화 정리를 지웠어요.`); };
  /** DB정보 「통화」 줄의 삭제 — 확인할 것이 없는 통화(정리 실패·녹음 필요)도 여기서 지운다. */
  async function remove(c: CallRecord) {
    if (!window.confirm(DISCARD_CALL_MESSAGE)) return;
    try { await discardCall(c.id); await deleted(c.leadId); } catch (e) { calls.say((e as Error).message); }
  }

  const returnedRow = calls.returned && rows.find(r => r.id === calls.returned!.leadId);
  // 대본을 보는 동안은 「방금 통화하셨나요?」를 미룬다 — 대본을 닫으면 묻는다.
  const asking = !upload && !dial && !script && returnedRow ? {
    row: returnedRow,
    call: calls.calls.find(c => c.id === calls.returned!.id && (c.status === "dialed" || c.status === "failed")) ?? null,
  } : null;

  // 번호 없는 줄도 같은 폭을 비워 둬 날짜·›가 다른 줄과 맞게.
  const slot = (r: Row) => ({ chip: <CallChip call={calls.latest.get(r.id)} />, button: phoneDigits(r.phone) ? <CallButton row={r} onDial={() => setDial(r)} /> : <span className="dbs-call-btn" aria-hidden="true" /> });
  const bar = (r: Row) => { const last = calls.latest.get(r.id); return calls.enabled ? <div className="dbs-call-bar">
    <strong>통화</strong><CallChip call={last} />
    {last && last.status !== "processing" && <button type="button" className="dbs-call-del" aria-label="통화 정리 삭제" onClick={() => void remove(last)}>삭제</button>}
    <span className="dbs-call-actions">
      {review(r.id) && <button type="button" className="dbs-button primary" onClick={() => setConfirm(r.id)}><ClipboardCheck size={16} aria-hidden="true" />확인하기</button>}
      <CallButton row={r} label onDial={() => setDial(r)} />
      <button type="button" className="dbs-button dbs-call-text" onClick={() => setUpload({ row: r, call: resumable(calls.latest.get(r.id)), asked: false })}><FileAudio size={16} aria-hidden="true" />녹음 올리기</button>
    </span>
    <button type="button" className="dbs-button dbs-call-script" onClick={() => setScript(r)}><ScrollText size={16} aria-hidden="true" />대본 보기</button>
  </div> : null; };

  // 「정리 기다리는 통화 N건」(2026-11-07 belie 모바일 기획 2판 ③) — 최근 7일, 내가 할 일이 남은 통화
  // (녹음 필요·정리 실패·확인 필요). 0건이면 줄이 없다. 누르면 그 업체만 걸러 보고, 다시 누르면 전체.
  const pending = rows.filter(r => { const s = calls.latest.get(r.id)?.status; return s === "dialed" || s === "failed" || s === "review"; }).map(r => r.id);
  const strip = (on: boolean, toggle: () => void) => calls.enabled && (pending.length > 0 || on) ? <button type="button" className={`dbs-pending-strip${on ? " is-on" : ""}`} aria-pressed={on} onClick={toggle}>
    <FileAudio size={16} aria-hidden="true" /><span>정리 기다리는 통화 <b className="num">{pending.length}</b>건</span><em>{on ? "전체 보기" : "모아 보기 ›"}</em>
  </button> : null;

  // 통화 창이 하나라도 열려 있으면 새소식 팝업을 미룬다(2026-11-07 PR4).
  useCallFocus(!!(dial || upload || asking || confirming || script));

  const layer = <>
    {dial && <CallDialDialog row={dial} onDialed={p => { dialedRow.current = dial; calls.dialed(p); }} onClose={closeDial} />}
    {script && <CallScriptSheet company={script.company || "이 업체"} phone={script.phone} onClose={() => setScript(null)} />}
    {upload && <CallUploadDialog row={upload.row} call={upload.call} asked={upload.asked} onUploaded={id => calls.uploaded(id, upload.row.id)} onClose={() => setUpload(null)} />}
    {asking && <CallUploadDialog row={asking.row} call={asking.call} asked onUploaded={id => calls.uploaded(id, asking.row.id)} onClose={calls.clearReturned} />}
    {confirming?.lead && confirming.call && <CallConfirmScreen lead={confirming.lead} call={confirming.call} onClose={() => setConfirm(null)} onDeleted={() => { const id = confirming.lead!.id; setConfirm(null); void deleted(id); }} onSaved={async () => {
      const company = confirming.lead!.company || "이 업체";
      setConfirm(null); await onSaved(); await calls.refresh(); calls.say(`${company} 저장했어요.`);
    }} />}
    {/* 알림은 popover(최상단 층) — DB정보·통화 창(최상단 층)이 열려 있어도 그 위에 보이고 눌린다. 글이 바뀌면 다시 띄워 맨 위로. */}
    {calls.toast && <CallToast><div key={calls.toast.text} ref={showOnTop} popover="manual" className="sheet-toast dbs-call-toast top-layer-plain" role="status"><span>{calls.toast.text}</span>
      {calls.toast.open && <button type="button" onClick={() => { setConfirm(calls.toast!.open!); calls.clearToast(); }}>확인하기</button>}
      <button type="button" aria-label="알림 닫기" onClick={calls.clearToast}><X size={16} aria-hidden="true" /></button></div></CallToast>}
  </>;
  /** 「＋ DB 추가」에서 고른 녹음·받아쓴 글을 그 줄의 통화로 올린다(고지는 부르는 쪽이 이미 확인). */
  async function uploadFile(leadId: string, file: File, calledAt?: string) {
    const id = await startCall(leadId, calledAt);
    await (isCallTextFile(file.name) ? uploadCallText(id, await readCallTextFile(file)) : uploadCallAudio(id, file));
    calls.uploaded(id, leadId);
  }
  return { enabled: calls.enabled, slot, bar, layer, pending, strip, uploadFile };
}
