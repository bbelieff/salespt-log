"use client";
/**
 * 대시보드 「오늘 챙길 일」의 첫 연락·다시 연락 줄을 그 자리에서 끝내기(2026-12-04 belie 「다음 컨택 결과 입력도」).
 * DB관리 탭 DB정보 창과 같은 입력: 컨택결과(부재·단순거절·재통화·미팅예약·컨택완료·AS신청) · 다음 연락일(익일·1주일·1개월) ·
 * 상담메모 · 장기관리/진행종료. 저장도 그 탭과 같은 서버 명령(POST /api/db-sheet — contact · schedule · save+meeting · stage).
 * 결과는 늘 오늘 날짜로 기록한다(DbContactActions 와 같은 규칙). 부재·재통화는 다음 연락일이 비면 서버가 다음날로 잡는다.
 * 부재는 「건 시각」을 지금 시각으로 미리 채워 결과와 한 번에 저장한다(2026-12-26) — 몰아서 적을 땐 바꾸거나 「기록 안 함」.
 * 저장하면 줄이 목록에서 빠지므로 토스트는 줄이 아니라 이 훅을 부르는 대시보드 페이지가 띄운다(elements).
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { turnDate } from "@/components/ui/click-motion";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import { DbSheetLeadInput, dbSheetCallHour, dbSheetResultLabel, isDbSheetFollowUpResult, type DbSheetLead, type DbSheetManualStage } from "@/types/db-sheet";
import { DATE_PICKS, formatPhone, shiftISODate } from "@/lib/analytics/db-import/model";
import { useDbSheetLeads } from "@/query/db-sheet-hooks";
import DateInputCustom from "@/components/ui/DateInputCustom";
import AppToast from "@/components/ui/AppToast";
import { hourKST, todayKST } from "@/util/week";
import { CallHourSelect } from "../../db-sheet/_components/CallHour";
import { sheetRequest } from "../../db-sheet/_components/recording-client";
import "../../schedule/_components/board/week-board.css";

/** 이 줄을 대시보드에서 바로 입력할 수 있나 — DB관리(STEP 2) 연락 줄. */
export const isLeadContactItem = (item: FollowUpItem) => item.kind === "initial" || item.kind === "recontact";

/** 화면 순서는 DB관리 탭 선택지 순서 그대로(미컨택 제외 — 고를 일이 없다). */
const RESULTS = ["부재", "단순거절", "재통화", "컨택진행", "상담 후 거절", "AS예정"] as const;
type Result = (typeof RESULTS)[number];
/** 결과마다 점 색(dashboard-task-zone.css .tz-lead-acts) — 미팅예약만 성공색. */
const TONE: Record<Result, string> = { 부재: "absent", 단순거절: "reject", 재통화: "recall", 컨택진행: "book", "상담 후 거절": "done", AS예정: "as" };
const TIMES = Array.from({ length: 60 }, (_, i) => `${String(7 + Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
/** 다시 읽을 화면 캐시 — DB관리 탭(use-db-sheet AFFECTED_QUERIES)과 같은 목록. */
const AFFECTED_QUERIES = ["day", "week", "month", "dashboard", "db-sheet", "db", "meeting-follow-ups"];
const md = (iso: string) => iso.slice(5).replace("-", "/");

type Mode = Result | "next";
export type LeadSave =
  | { kind: "result"; result: Result; next: string; note: string; /** 부재만 — 전화를 건 시각. */ hour?: number | null }
  | { kind: "meeting"; date: string; time: string; place: string; reservationNote: string; note: string }
  | { kind: "next"; next: string }
  | { kind: "stage"; stage: DbSheetManualStage };
type Draft = {mode: Mode | null; note: string; next: string; hour: number | null; date: string; time: string; place: string; reservationNote: string};
class DateSaveError extends Error {
  constructor(readonly lead: DbSheetLead, readonly date: string, readonly result: Result) {
    super("다음 연락일을 저장하지 못했어요.");
  }
}
type Send = (body: unknown) => Promise<{ leads: DbSheetLead[] }>;

/** 저장 한 번 — DB관리 탭과 같은 서버 명령을 차례로 보낸다. 돌려주는 값은 토스트 문구. */
export async function saveLeadContact(lead: DbSheetLead, input: LeadSave, today: string, send: Send = sheetRequest): Promise<string> {
  const after = (leads: DbSheetLead[]) => leads.find((l) => l.id === lead.id) ?? lead;
  if (input.kind === "stage") {
    await send({ action: "stage", id: lead.id, revision: lead.revision, stage: input.stage });
    return input.stage === "장기관리" ? "✓ 장기관리로 넘겼어요" : "✓ 진행종료로 바꿨어요";
  }
  if (input.kind === "next") {
    await send({ action: "schedule", id: lead.id, revision: lead.revision, next: input.next });
    return `✓ 다음 연락일 ${md(input.next)}`;
  }
  if (input.kind === "meeting") {
    // 미팅예약은 결과만 따로 저장하지 않는다 — 예약 칸을 저장한 뒤 예약 등록이 결과까지 함께 저장한다(DbDetail pickResult 와 같은 규칙).
    const contact = { ...lead.contact, date: today, meetingDate: input.date, time: input.time, reservationNote: input.reservationNote, note: input.note, companyName: lead.contact.companyName || lead.company };
    const saved = after((await send({ action: "save", lead: DbSheetLeadInput.parse({ ...lead, contact }), revision: lead.revision })).leads);
    await send({ action: "meeting", id: lead.id, revision: saved.revision, ...(input.place.trim() ? { place: input.place.trim() } : {}) });
    return `✓ 미팅예약 ${md(input.date)} ${input.time} · 일정·계약에 올렸어요`;
  }
  const saved = after((await send({ action: "contact", id: lead.id, revision: lead.revision, date: today, result: input.result, note: input.note, ...(input.hour == null ? {} : { hour: input.hour }) })).leads);
  if (input.next && input.next !== saved.next) {
    try { await send({ action: "schedule", id: lead.id, revision: saved.revision, next: input.next }); }
    catch { throw new DateSaveError(saved, input.next, input.result); }
  }
  const next = input.next || saved.next;
  return `✓ ${dbSheetResultLabel(input.result)}로 기록${next ? ` · 다음 연락 ${md(next)}` : ""}`;
}

function LeadContactPanel({ lead, pending, onSave, drafts }: { drafts: Map<string, Draft>; lead: DbSheetLead; pending: boolean; onSave: (input: LeadSave) => Promise<void> }) {
  const today = todayKST();
  const draft = drafts.get(lead.id);
  const [mode, setMode] = useState<Mode | null>(draft?.mode ?? null);
  const [note, setNote] = useState(draft?.note ?? lead.contact.note ?? "");
  const [next, setNext] = useState(draft?.next ?? ""), [hour, setHour] = useState(draft?.hour ?? null);
  const [date, setDate] = useState(draft?.date ?? ""), [time, setTime] = useState(draft?.time ?? "");
  const [place, setPlace] = useState(draft?.place ?? (lead.contact.ci?.소재지 || lead.address));
  const [reservationNote, setReservationNote] = useState(draft?.reservationNote ?? "");
  useEffect(() => {
    if (mode || note !== (lead.contact.note ?? "")) drafts.set(lead.id, {mode, note, next, hour, date, time, place, reservationNote});
  }, [drafts,lead.id,lead.contact.note,mode,note,next,hour,date,time,place,reservationNote]);
  const [warn, setWarn] = useState("");
  // 부재·재통화는 다음날이 기본(서버 autoDbSheetNextContact 와 같은 값) — 미리 채워 두고 바꿀 수 있게.
  const pick = (m: Mode) => {
    setWarn("");
    setMode((cur) => (cur === m ? null : m));
    setNext(m === "부재" || m === "재통화" ? shiftISODate(today, { days: 1 }) : m === "next" ? lead.next : "");
    setHour(m === "부재" ? dbSheetCallHour(hourKST()) : null);
  };
  const showsNext = mode === "next" || (mode !== null && mode !== "컨택진행" && isDbSheetFollowUpResult(mode));
  const fail = (e: unknown) => setWarn(e instanceof Error ? e.message : "저장하지 못했어요. 다시 시도해 주세요.");
  const submit = async () => {
    if (!mode) return;
    if (showsNext && next && next < today) { setWarn("다음 연락일은 오늘 이후로 골라 주세요"); return; }
    let input: LeadSave;
    if (mode === "next") {
      if (!next) { setWarn("다음 연락일을 골라 주세요"); return; }
      input = { kind: "next", next };
    } else if (mode === "컨택진행") {
      if (!date || !time) { setWarn("미팅 날짜와 시간을 모두 골라 주세요"); return; }
      if (date < today) { setWarn("지난 날짜로는 예약할 수 없어요"); return; }
      input = { kind: "meeting", date, time, place, reservationNote: reservationNote.trim(), note };
    } else input = { kind: "result", result: mode, next: showsNext ? next : "", note, hour };
    try { await onSave(input); } catch (e) { fail(e); }
  };
  const stage = async (s: DbSheetManualStage) => { setWarn(""); try { await onSave({ kind: "stage", stage: s }); } catch (e) { fail(e); } };
  const phone = lead.phone.trim();
  return <div className="tz-lead">
    {(phone || lead.owner) && <p className="tz-lead-who">
      {lead.owner && <span>{lead.owner}</span>}
      {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="tz-lead-call">{formatPhone(phone)}</a>}
    </p>}
    <div className="wb-acts tz-lead-acts" role="group" aria-label="컨택결과 선택">
      {RESULTS.map((r) => <button key={r} type="button" className="wb-act" data-tone={TONE[r]} aria-pressed={mode === r} disabled={pending} onClick={() => pick(r)}>{dbSheetResultLabel(r)}</button>)}
    </div>
    {note !== (lead.contact.note ?? "") && <div className="plan-draft">작성 중인 상담메모 · 이 화면에서 보관 중
      <button type="button" className="ml-2 underline" disabled={pending} onClick={() => {
        drafts.delete(lead.id); setNote(lead.contact.note ?? ""); setMode(null); setWarn(""); setNext("");
        setDate(""); setTime(""); setPlace(lead.contact.ci?.소재지 || lead.address); setReservationNote("");
      }}>작성 취소</button></div>}
    {mode && <form className="wb-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {mode === "컨택진행" && <>
        <div className="wb-row2">
          <div className="wb-fld">미팅 날짜<DateInputCustom value={date} min={today} onChange={setDate} ariaLabel="미팅 날짜" compact className="wb-date" /></div>
          <label>시간
            <select className="wb-in" value={time} onChange={(e) => setTime(e.target.value)}>
              <option value="">선택</option>
              {TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
        <label>장소<input className="wb-in" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="업체 소재지" /></label>
        <label>예약비고<input className="wb-in" value={reservationNote} onChange={(e) => setReservationNote(e.target.value)} placeholder="미팅 전 준비정보" /></label>
      </>}
      {mode === "부재" && <label className="tz-lead-hour">건 시각<CallHourSelect className="wb-in" value={hour} disabled={pending} onChange={setHour} /></label>}
      {showsNext && <div className="wb-fld">
        <span className="tz-lead-nexthead">다음 연락일
          <span className="tz-lead-picks" role="group" aria-label="다음 연락일 바로 넣기">
            {DATE_PICKS.next.map(([text, shift]) => { const iso = shiftISODate(today, shift); return <button key={text} type="button" aria-pressed={next === iso} onClick={(event) => { if (next !== iso) turnDate(event.currentTarget.closest(".tz-lead")); setNext(iso); }}>{text}</button>; })}
          </span>
        </span>
        <DateInputCustom value={next} min={today} onChange={setNext} ariaLabel="다음 연락일" compact className="wb-date" />
      </div>}
      {mode !== "next" && <label>상담메모<textarea className="wb-in" value={note} onChange={(e) => setNote(e.target.value)} placeholder="통화 내용·요청사항" /></label>}
      {warn && <p role="alert" className="wb-warn">{warn}</p>}
      <button type="submit" className="wb-save" disabled={pending}>
        {pending ? "저장하는 중…" : mode === "next" ? "다음 연락일 저장" : mode === "컨택진행" ? "미팅 예약하기" : `${dbSheetResultLabel(mode)}로 저장`}
      </button>
    </form>}
    {!mode && warn && <p role="alert" className="wb-warn">{warn}</p>}
    <div className="wb-links">
      <button type="button" disabled={pending} aria-pressed={mode === "next"} onClick={() => pick("next")}>다음 연락일만 정하기</button>
      <button type="button" disabled={pending} title="가벼운 거절·나중에 다시 연락할 업체" onClick={() => void stage("장기관리")}>장기관리로 넘기기</button>
      <button type="button" disabled={pending} data-tone="danger" title="다시 연락하지 않을 업체" onClick={() => void stage("진행종료")}>진행종료</button>
    </div>
  </div>;
}

export function useFollowUpLeadContact(accountKey = "") {
  const drafts = useMemo(() => new Map<string, Draft>(), [accountKey]);
  useEffect(() => { setPartial(null); setRetryError(""); }, [accountKey]);
  const [partial, setPartial] = useState<DateSaveError | null>(null);
  const [retryError, setRetryError] = useState("");
  const qc = useQueryClient();
  // 할 일 구역(useTodayFollowUps)과 같은 조회 키 — 연락 줄이 그려졌으면 데이터도 이미 있다.
  const leads = useDbSheetLeads({ enabled: false });
  const byKey = useMemo(() => new Map((leads.data?.leads ?? []).map((l) => [`lead:${l.id}`, l])), [leads.data]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const refresh = () => Promise.all(AFFECTED_QUERIES.map((key) => qc.invalidateQueries({ queryKey: [key] })));
  const save = async (lead: DbSheetLead, input: LeadSave) => {
    setPendingId(lead.id);
    try {
      const msg = await saveLeadContact(lead, input, todayKST());
      drafts.delete(lead.id);
      setToast(msg); setTimeout(() => setToast(""), 2200);
    } catch (e) {
      if (e instanceof DateSaveError) {
        drafts.delete(lead.id); setPartial(e); setRetryError("");
        await refresh().catch(() => {});
        return;
      }
      // 다른 화면에서 먼저 고쳤으면(버전 충돌) 새로 읽어 와야 다시 저장된다. 앞 단계만 저장된 경우도 새로 읽어 보여 준다.
      await refresh().catch(() => {});
      const message = e instanceof Error ? e.message : "";
      throw new Error(/CONFLICT|다른 화면에서 변경|바뀌었|충돌/.test(message) ? "다른 곳에서 먼저 바뀌었어요. 새로 불러왔으니 다시 저장해 주세요." : message || "저장하지 못했어요.");
    } finally { setPendingId(null); }
    await refresh();
  };
  const render = (item: FollowUpItem): ReactNode => {
    if (!isLeadContactItem(item)) return null;
    const lead = byKey.get(item.key);
    if (!lead) return null;
    return <LeadContactPanel drafts={drafts} key={accountKey + lead.id} lead={lead} pending={!!pendingId || !!partial} onSave={(input) => save(lead, input)} />;
  };
  const cached = partial && byKey.get("lead:" + partial.lead.id);
  const current = partial && (cached && cached.revision > partial.lead.revision ? cached : partial.lead);
  const elements = partial && current ? <div className="plan-retry" role="alert">
    <strong>{current.company} · {dbSheetResultLabel(partial.result)} 기록 완료</strong>
    <p>다음 연락일 {current.next ? md(current.next) : "미지정"} · {current.next === partial.date ? "저장됐어요." : retryError || "날짜 변경에 실패했어요."}</p>
    {current.next !== partial.date && <button type="button" disabled={!!pendingId} onClick={async () => {
      try { await save(current, {kind:"next", next:partial.date}); setPartial(null); }
      catch (e) { setRetryError(e instanceof Error ? e.message : "날짜 저장 실패"); }
    }}>{md(partial.date)}로 날짜만 다시 저장</button>}
    <button type="button" className="retry-dismiss" disabled={!!pendingId} onClick={() => setPartial(null)}>닫기</button>
  </div> : toast ? <AppToast>{toast}</AppToast> : null;
  return { render, elements };
}
