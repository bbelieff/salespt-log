"use client";
/**
 * 주간 보드 미팅 창의 본문 — 시안 v44(docs/design/prototypes/schedule-week-board.html) 구성 그대로:
 * 「업체정보 | 길찾기」 → 결과 4칸(계약·완료·변경·취소) → 고른 결과의 입력칸 → 보라 저장 버튼.
 * 결과가 이미 난 미팅은 요약 상자 + 「되돌리기」. 저장 함수는 목록 화면 미팅 카드와 같은 것을 받는다.
 * 계약일은 따로 받지 않는다 — 앱 규칙이 「계약일 = 미팅 날짜」(lib/service/contract-meeting-link.ts).
 *
 * 2026-12-06 3STEP 정리:
 *  - 계약 칸(업체명·수임비·계약일·메모)은 실무/수납이 고친다 — 계약 미팅은 읽기만 + 「실무/수납에서 고치기」(그 장부 행으로).
 *    장부 행이 없으면(저장 중 끊김 등) 「실무/수납에 넣기」 — 같은 계약 저장을 다시 태운다(멱등, contract-fanout.ts).
 *  - 삭제는 맨 아래 「더 보기(⋯)」 한 곳, 결과가 난 미팅도. 확인은 모두 앱 확인 창(브라우저 confirm 없음).
 *
 * 계약(2026-12-27 belie 승인 목업): 수임비·첫 할 일 칸 = ContractFields.tsx. 첫 할 일은 계약·장부가 저장된 뒤 함께 잡힌다(useMeetingPatch).
 * 0원 계약은 고른 값이라 「0원」으로 보인다(빈칸과 다르다).
 *
 * 「다음은?」(2026-12-27 belie 승인 목업, NextPicker.tsx): 완료·취소는 사유를 고르고 다음 할 일을 누르면 한 번에 저장된다. 고른 날 이 창이
 * 「답이 왔나요?」를 묻는다. onSaveNext 가 없으면(시트만 쓰는 기수) 전처럼 사유를 글로 적고 저장 단추를 누른다.
 *
 * 저장은 결과를 기다렸다가 됐을 때만 칸을 비운다(2026-12-29). 저장 함수는 못 했으면 이유를, 됐으면 undefined 를 돌려준다.
 */
import { useId, useRef, useState } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { CompanyInfo, type Meeting } from "@/types";
import { NotReadyError, useDirtyEntry, useGuardedNav } from "@/components/DirtyGuard";
import { useMeetingConfirm } from "@/components/meeting-safety/use-meeting-confirm";
import { useContractPayments } from "@/query/contract-payment-hooks";
import { useContractPresets } from "@/query/contract-presets-hooks";
import { useAllTodos } from "@/query/todos-hooks";
import CompanyInfoEditor from "@/components/CompanyInfoEditor";
import CarryoverBadge from "@/components/CarryoverBadge";
import DateInputCustom from "@/components/ui/DateInputCustom";
import { formatWon } from "@/lib/format/money";
import { todayKST } from "@/util/week";
import { dayLabelKO, parseISO } from "../../_lib/week";
import AddMeetingForm from "../AddMeetingForm";
import BasicEditDetails from "../BasicEditDetails";
import { findFirstTodo } from "@/util/first-todo-id";
import { meetingMinutes } from "@/util/schedule-length";
import BoardCompanyRoute from "./BoardCompanyRoute";
import ResearchDrawer from "@/components/research/ResearchDrawer";
import { queryFromRecord } from "@/lib/analytics/research";
import { useBoardPopHold, useBoardPopWide } from "./BoardPopover";
import MeetingNameFix from "./MeetingNameFix";
import MeetingMoreMenu from "./MeetingMoreMenu";
import { FeeField, feeProblem, FirstTodoField } from "./ContractFields";
import NextPicker, { BookRow, TIMES, type Booking } from "./NextPicker";
import { useNextSms } from "./useNextSms";
import "./meeting-pop.css";
import { findMeetingContract, paymentHref } from "../../_lib/contract-row";
import { ANSWER_NEXT, ANSWERS, BOOK, daysLater, HEAR, nextOptions, REFUSED, shortDay, type Answer, type NextOption } from "../../_lib/next-step";
import type { SaveNext } from "../../_lib/useMeetingSaving";
import { CONTRACT_RETRY_LABEL, type PatchOpts } from "../../_lib/useMeetingPatch";

type Act = "con" | "done" | "chg" | "can";
const ACTS: [Act, string][] = [["con", "계약"], ["done", "완료"], ["chg", "변경"], ["can", "취소"]];
/** 사유 빠른 선택 — 누르면 「업체명, 사유」로 채운다(옛 미팅 카드 폼과 같은 낱말·형식). 아래에서 올라오는 창에서만 보인다(week-board.css). */
const PRESETS: Record<Exclude<Act, "con">, string[]> = {
  done: ["결정권 X", "예산 부족", "타사 비교", "재방문 요청", "긍정적, 검토중"],
  chg: ["사장님 사유", "내 사유", "긴급일정", "더 좋은 시간 협의"],
  can: ["노쇼", "사장님 사유", "내 사유", "일정 충돌", "기타"],
};
const DONE_WORD = { 계약: "계약으로 종료", 완료: "완료로 종료", 변경: "일정 변경됨", 취소: "취소로 종료" } as const;
const NEXT_FIRST = "다음 할 일을 골라 주세요";
const dateKO = (iso: string) => `${iso} (${dayLabelKO(parseISO(iso))})`;

export default function BoardMeetingPop({ meeting, pending: sending, onPatch, onSaveNext, onReschedule, onRevert, onAddMeeting, onDelete, hasFollowUp, onReviveCase, initialAct, asking = false }: {
  meeting: Meeting; pending: boolean;
  /** 결과·사유·다음 할 일을 한 번에. 없으면 다음 할 일을 묻지 않는다. */
  onSaveNext?: SaveNext | undefined;
  /** 고른 날 「오늘 챙길 일」에 다시 뜬 줄 — 요약 없이 「답이 왔나요?」만. */
  asking?: boolean;
  /** 예약 미팅을 열 때 미리 골라 둘 결과(「날짜·시간 고치기」로 들어오면 변경). */
  initialAct?: Act;
  onPatch: (partial: Partial<Omit<Meeting, "id">>, opts?: PatchOpts) => Promise<string | undefined>;
  onReschedule: (newDate: string, newTime: string, reason: string) => Promise<string | undefined>;
  onRevert: () => void; onAddMeeting: (newDate: string, newTime: string) => Promise<string | undefined>;
  /** reschedule = 삭제 확인 창의 「날짜·시간만 바꾸기」를 이 창에서 처리(「변경」을 골라 둔다). 무시하는 화면은 일정·계약 탭으로 보낸다. */
  onDelete: (opts?: { reschedule?: () => void }) => void;
  hasFollowUp: boolean; onReviveCase: () => void;
}) {
  // 저장하는 동안은 누른 순간의 미팅을 보인다 — 목록이 먼저 「완료」로 바뀌어 고르던 칸이 요약으로 바뀌는 것을 막는다.
  const [held, setHeld] = useState<Meeting | null>(null);
  const m = held ?? meeting, pending = sending || held !== null;
  const st = m.상태;
  const [act, setAct] = useState<Act | null>(st === "예약" ? initialAct ?? null : null);
  const [basic, setBasic] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [research, setResearch] = useState(false); // 맞춤검색엔진 서랍(2026-11-30)
  const [nameFix, setNameFix] = useState(false); // 결과가 난 미팅의 업체명·장소 고치기
  const [ciDraft, setCiDraft] = useState<CompanyInfo | undefined>(m.업체정보);
  const [ciSaved, setCiSaved] = useState(ciDraft);
  const [ciEdit, setCiEdit] = useState(false);
  const [fee, setFee] = useState<number | null>(null); // null = 아직 고르지 않음
  const [first, setFirst] = useState<string | null>(null); // null = 손대지 않음 → 첫 단추 글자
  const [firstDate, setFirstDate] = useState(() => daysLater(todayKST(), 1));
  const [terms, setTerms] = useState(m.계약조건);
  const [reason, setReason] = useState("");
  const [newDate, setNewDate] = useState(m.미팅날짜);
  const [newTime, setNewTime] = useState(m.미팅시간);
  const [warn, setWarn] = useState("");
  const [why, setWhy] = useState(""); // 완료·취소의 사유 단추
  const [memo, setMemo] = useState("");
  const [memoOpen, setMemoOpen] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null); // 미팅 뒤의 답
  const [booking, setBooking] = useState<Booking | null>(null); // 만나기를 골라 날짜를 고르는 중
  const [told, setTold] = useState(""); // 이 창에서 방금 저장한 사유 — 곧바로 또 묻지 않는다. 되돌리면 사유가 달라져 다시 묻는다

  const confirm = useMeetingConfirm();
  const router = useRouter();
  const guarded = useGuardedNav();
  const contractPresets = useContractPresets();
  const con = act === "con" || answer === "con"; // 계약 칸을 적는 중 — 예약에서, 또는 미팅 뒤의 답으로
  /** 다음 할 일을 골라야 저장되는 중. */
  const picking = !!onSaveNext && (act === "done" || act === "can" || (answer !== null && !con));
  /** 결과가 났고 이어 잡은 미팅이 없다 — 그 뒤 어떻게 됐는지 물을 수 있다. */
  const ended = (st === "완료" || st === "취소") && !hasFollowUp;
  const openSms = useNextSms(m, picking);
  const newBooking = (): Booking => ({ date: daysLater(todayKST(), 1), time: TIMES.includes(m.미팅시간) ? m.미팅시간 : "14:00" });
  const firstText = first ?? contractPresets.firsts[0] ?? "";
  /** 계약과 함께 보낼 첫 할 일 — 지웠으면 만들지 않는다. */
  const firstTodo = contractPresets.firstTodo && firstText.trim() ? { 제목: firstText.trim(), 예정일자: firstDate } : undefined;
  const todos = useAllTodos({ enabled: st === "계약", background: true });
  const savedFirst = findFirstTodo(todos.data?.todos ?? [], m.id);
  // 계약 미팅의 장부 행 — 「실무/수납에서 고치기」가 그 행을 펼쳐 연다. 화면을 막지 않는 보조 조회(전역 로딩 없음).
  const cp = useContractPayments({ enabled: st === "계약" || st === "예약", background: true });
  const contractRow = st === "계약" && cp.data ? findMeetingContract(cp.data.rows, m) : undefined;
  const ledgerMissing = st === "계약" && cp.isSuccess && !cp.isFetching && !pending && !contractRow; // 저장·다시 읽기가 도는 동안은 아직 모른다
  const openPayment = () => guarded(() => router.push(paymentHref(contractRow?.row) as Route));

  useBoardPopWide(ciEdit); // 업체정보 입력칸이 열리면 창을 넓힌다 — 320px 에 두 묶음이 나란히 끼던 것(2026-11-16 belie)
  useBoardPopHold(pending && (act !== null || answer !== null || nameFix || addOpen || basic)); // 저장하는 동안 닫히면, 실패했을 때 적던 글이 남을 자리가 없다
  /** 고치던 업체정보는 다음 저장에 함께 보낸다. */
  const ciTouched = ciDraft !== ciSaved;
  const patch = async (p: Partial<Omit<Meeting, "id">>, opts?: PatchOpts) => {
    const why = await onPatch(ciTouched ? { ...p, 업체정보: ciDraft } : p, opts);
    if (!why) setCiSaved(ciDraft);
    return why;
  };
  const settle = () => { setAct(null); setReason(""); setWarn(""); setWhy(""); setMemo(""); setMemoOpen(false); setAnswer(null); setBooking(null); };
  const vendor = m.업체명.replace(/^\(변경\)\s*/, "");
  // 사유는 회차별로 쌓는다 — 목록 화면 미팅 카드와 같은 규칙.
  const stack = (next: string) => {
    const t = next.trim(), prev = (m.미팅사유 ?? "").trim();
    return !t ? prev : !prev ? t : `${prev}\n${prev.split("\n").length + 1}회차: ${t}`;
  };
  /** 저장이 됐나. 아니면 적은 글을 그대로 두고 이유를 저장 단추 위에 보여 준다. */
  const save = async (): Promise<boolean> => {
    if (con && feeProblem(fee)) { setWarn(feeProblem(fee)); return false; }
    if (act === "chg") {
      if (!newDate || !newTime) { setWarn("새 날짜와 시각을 모두 골라 주세요"); return false; }
      if (newDate < todayKST()) { setWarn("지난 날짜로는 옮길 수 없어요"); return false; }
      if (newDate === m.미팅날짜 && newTime === m.미팅시간) { setWarn("지금과 같은 일정이에요"); return false; }
    }
    setWarn("");
    const failed = con ? await patch({ 상태: "계약", 계약여부: true, 수임비: fee ?? 0, 계약조건: terms.trim() }, { shown: true, firstTodo })
      : act === "chg" ? await onReschedule(newDate, newTime, reason.trim())
      : await patch({ 상태: act === "done" ? "완료" : "취소", 계약여부: false, 미팅사유: stack(reason) }, { shown: true });
    if (failed) { setWarn(failed); return false; }
    settle();
    return true;
  };
  /** 완료·취소와 미팅 뒤의 답 — 사유와 다음 할 일을 한 번에. next 가 없으면 「여기서 끝」. */
  const result = act === "done" ? "완료" : act === "can" ? "취소" : st;
  const saveNext = async (next?: { todo: string; date: string; book?: Booking }): Promise<boolean> => {
    if (!onSaveNext) return false;
    if (next?.book && (!next.book.date || next.book.date < todayKST())) { setWarn("오늘이나 그 뒤의 날짜를 골라 주세요"); return false; }
    setWarn("");
    const said = answer ? ANSWERS.find(([k]) => k === answer)![1] : why;
    const line = [said, memo.trim().replace(/\s*\n\s*/g, " ")].filter(Boolean).join(" · ");
    // 답만 못 받고 저장은 된 것을 다시 누르면, 그사이 목록에 들어온 같은 사유를 또 쌓지 않는다.
    const reasons = tried.current?.line === line && tried.current.reasons === m.미팅사유 ? m.미팅사유 : stack(line && `${vendor}, ${line}`);
    tried.current = { line, reasons };
    const { saved, why: problem } = await onSaveNext({
      partial: { 상태: result, 계약여부: false, 미팅사유: reasons, ...(ciTouched && { 업체정보: ciDraft }),
        다음할일: next?.todo ?? "", 다음날짜: next?.date ?? "", 다음꼬리: next ? said || result : "" },
      what: answer ? said : [result, said].filter(Boolean).join(" · "), book: next?.book,
    });
    if (!saved) { setWarn(problem ?? ""); return false; }
    tried.current = null;
    setCiSaved(ciDraft);
    if (!problem) setTold(`${result} ${reasons}`); // 새 미팅을 못 잡았으면 계속 묻는다 — 알림을 닫아도 다시 고를 수 있게
    settle();
    unbooked.current = problem ?? "";
    return !problem;
  };
  const tried = useRef<{ line: string; reasons: string } | null>(null);
  const unbooked = useRef(""); // 결과는 저장됐고 새 미팅만 못 잡은 까닭 — 「저장하고 이동」이 그 말을 보이고 멈춘다
  const saveBooking = () => saveNext({ todo: BOOK, date: todayKST(), ...(booking && { book: booking }) });
  /** 저장 단추를 누른 뒤 답이 오기 전에 「저장하고 이동」을 눌러도 한 번만 보낸다. */
  const saving = useRef<Promise<boolean> | null>(null);
  const once = (work: () => Promise<boolean>, hold = false) => (saving.current ??= (hold && setHeld(m), work()).finally(() => { saving.current = null; setHeld(null); }));
  const submit = () => once(save, answer !== null);

  const choosing = st === "예약";
  const feeWarn = con && warn !== "" && warn === feeProblem(fee); // 수임비 칸의 까닭은 그 칸 바로 아래에
  // 답만 못 받고 저장은 됐으면, 목록을 다시 읽은 뒤 결과가 보인다 — 그때는 저장하지 못한 글이 아니다.
  const writing = (act !== null && (choosing || pending)) || answer !== null;
  useDirtyEntry(useId(), writing || ciTouched, async () => {
    // 다음을 고르지 않았으면 조용히 「여기서 끝」으로 저장하지 않는다.
    if (writing && picking && !booking && !saving.current) { setWarn(NEXT_FIRST); throw new NotReadyError(NEXT_FIRST); }
    unbooked.current = "";
    if (writing ? !(await (picking ? once(saveBooking, true) : submit())) : await patch({})) throw unbooked.current ? new NotReadyError(unbooked.current) : new Error("저장하지 못했어요");
  }, () => { settle(); setCiDraft(ciSaved); }, `${m.업체명} · ${st}`);

  // 길찾기에서 직접 적은 주소를 업체정보 소재지로 저장 — 열려 있던 입력칸은 닫아 옛 값으로 덮어쓰지 않게 한다.
  const saveAddress = async (addr: string) => {
    const next = CompanyInfo.parse({ ...ciDraft, 소재지: addr });
    setCiDraft(next); setCiEdit(false);
    if (!(await onPatch({ 업체정보: next }))) setCiSaved(next);
  };
  const presets = act && act !== "con" && (onSaveNext ? (
    <div className="wb-chips" role="group" aria-label="사유">
      {[...PRESETS[act], ...(act === "done" ? [REFUSED] : [])].map((p) => act === "chg"
        ? <button key={p} type="button" className="wb-chip" aria-pressed={reason === `${m.업체명}, ${p}`} onClick={() => setReason(`${m.업체명}, ${p}`)}>{p}</button>
        : <button key={p} type="button" className="wb-chip" disabled={pending} aria-pressed={why === p} onClick={() => { setWarn(""); setBooking(null); setWhy((w) => (w === p ? "" : p)); }}>{p}</button>)}
      {act !== "chg" && <button type="button" className="wb-chip" data-add aria-expanded={memoOpen} onClick={() => setMemoOpen((v) => !v)}>메모</button>}
    </div>
  ) : (
    <div className="wb-presets" role="group" aria-label="사유 빠른 선택">
      {PRESETS[act].map((p) => <button key={p} type="button" className="hit-44 " onClick={() => setReason(`${m.업체명}, ${p}`)}>{p}</button>)}
    </div>
  ));
  const pick = (a: Act) => { setWarn(""); setReason(""); setWhy(""); setBooking(null); setAct((cur) => (cur === a ? null : a)); };
  const tone = st === "계약" ? "con" : st === "완료" ? "done" : st === "변경" ? "chg" : "can";
  const rows: [string, string][] = st === "계약" ? [["수임비", formatWon(m.수임비)], ["계약일", dateKO(m.미팅날짜)],
    ...(savedFirst ? [["첫 할 일", `${savedFirst.예정일자 ? `${shortDay(savedFirst.예정일자)} ` : ""}${savedFirst.제목}${savedFirst.완료여부 ? " · 끝냄" : ""}`] as [string, string]] : []), ["메모", m.계약조건]]
    : st === "완료" ? [["미팅 결과", m.미팅사유]] : st === "변경" ? [["변경 사유", m.미팅사유]] : [["취소 사유", m.미팅사유]];
  const revert = async () => {
    const ok = await confirm.ask(
      st === "계약" ? { title: "예약으로 되돌릴까요?", confirmLabel: "예약으로 되돌리기",
        body: `수임비·메모가 비워지고, 실무/수납의 계약(${formatWon(m.수임비)})${savedFirst && !savedFirst.완료여부 ? `과 첫 할 일(${savedFirst.제목})` : !todos.isSuccess ? "과 아직 안 끝낸 첫 할 일" : ""}도 함께 지워져요.` }
      : st === "변경" ? { title: "일정 변경을 되돌릴까요?", confirmLabel: "일정 변경 되돌리기",
        body: "변경으로 새로 잡은 미팅이 지워지고, 이 미팅이 다시 예약이 돼요." }
      : { title: "예약으로 되돌릴까요?", confirmLabel: "예약으로 되돌리기",
        body: `적어 둔 ${st === "완료" ? "미팅 결과" : "취소 사유"}가 비워져요.` },
    );
    if (!ok) return;
    onRevert();
    setFee(null); setFirst(null); setTerms(""); // 다시 계약할 때 지운 계약의 값이 남아 있지 않게
  };
  // 「날짜·시간만 바꾸기」(삭제 확인 창) — 예약 미팅은 이 창에서 바로 「변경」을 골라 둔다.
  const askDelete = () => onDelete(st === "예약" ? { reschedule: () => { setWarn(""); setReason(""); setAct("chg"); } } : undefined);
  const firstField = contractPresets.firstTodo && <FirstTodoField text={firstText} date={firstDate} onText={setFirst} onDate={setFirstDate} />;
  const more = <MeetingMoreMenu disabled={pending} onDelete={askDelete} />;
  const conFields = (
    <>
      <FeeField value={fee} onChange={(n) => { setWarn(""); setFee(n); }} dateText={shortDay(m.미팅날짜)} warn={feeWarn ? warn : ""} />
      {firstField}
      <textarea className="wb-memo" rows={1} aria-label="메모" value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="메모 · 계약 조건, 특이사항" />
    </>
  );
  const alert = warn && !feeWarn && <p role="alert" className="wb-warn">{warn}</p>;
  /** 사유(답)에 맞는 다음 단추. 만나기를 누르면 날짜와 시각 칸으로 바뀐다. */
  const nextOf = (options: NextOption[]) => booking
    ? <BookRow value={booking} pending={pending} onChange={(b) => { setWarn(""); setBooking(b); }} onSave={() => void once(saveBooking, true)} {...(answer !== "again" && { onBack: () => { setWarn(""); setBooking(null); } })} />
    : <NextPicker options={options} pending={pending} onEnd={() => void once(() => saveNext(), true)}
        onPick={(o, date) => {
          if (!date) { setWarn(""); setBooking(newBooking()); return; }
          void once(() => saveNext({ todo: o.todo, date }), true);
          if (o.sms) openSms?.(); // 저장을 기다렸다 열면 아이폰이 막을 수 있어 누른 그 순간에 연다
        }} />;
  const askBox = onSaveNext && ended && told !== `${st} ${m.미팅사유}` && (
    <div className="wb-form" data-ask>
      <div className="wb-next-h"><b>{m.다음할일 === HEAR ? "답이 왔나요?" : "어떻게 됐나요?"}</b></div>
      <div className="wb-chips" role="group" aria-label="답">
        {ANSWERS.map(([k, l]) => (
          <button key={k} type="button" className="wb-chip" disabled={pending} aria-pressed={answer === k}
            onClick={() => { const next = answer === k ? null : k; setWarn(""); setAnswer(next); setBooking(next === "again" ? newBooking() : null); }}>{l}</button>
        ))}
      </div>
      {answer === "con" && (
        <form className="wb-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {conFields}{alert}
          <button type="submit" className="wb-save" disabled={pending}>{pending ? "저장하는 중…" : "계약으로 저장"}</button>
        </form>
      )}
      {answer && answer !== "con" && <>{nextOf(answer === "again" ? [] : ANSWER_NEXT[answer])}{alert}</>}
    </div>
  );

  return (
    <div className="wb-body">
      <CarryoverBadge 구분={m.구분} variant="note" />
      <BoardCompanyRoute meetingId={m.id} place={m.장소} info={ciDraft} editing={ciEdit} onEdit={() => setCiEdit((v) => !v)} onSaveAddress={saveAddress} onResearch={() => setResearch(true)} />
      {research && <ResearchDrawer initial={queryFromRecord(m.업체명.replace(/^\(변경\)\s*/, ""), ciDraft ?? {})} onClose={() => setResearch(false)} />}
      {ciEdit && (
        <div className="mt-2" id="wb-qinfo">
          {/* value 는 고치던 값(ciDraft) — 입력칸을 닫았다 다시 열어도 적던 내용이 그대로 보인다. */}
          <CompanyInfoEditor key={m.id} value={ciDraft} busy={pending} txtCompanyName={m.업체명} identityKey={m.id} vaultTarget={{ meetingId: m.id }} hideSave stacked
            onChange={setCiDraft} onSave={async (ci) => { await onPatch({ 업체정보: ci }); }} />
          <div className="wb-links"><button type="button" onClick={() => setCiEdit(false)}>업체정보 입력칸 닫기</button></div>
        </div>
      )}

      {asking ? askBox || null : !choosing && (
        <>
          <div className="wb-dsum">
            <div className="wb-dsum-h">
              <span className={`wb-dsum-ico wb-st-${tone}`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <path d={st === "변경" ? "M12 7v5l3 2" : st === "취소" ? "M18 6L6 18M6 6l12 12" : "M5 12l5 5 9-10"} />
                </svg>
              </span>
              <b>{DONE_WORD[st as keyof typeof DONE_WORD]}</b>
            </div>
            <dl className="wb-qds wb-dsum-ds">
              {(ended && m.다음날짜 ? [...rows, ["다음", `${m.다음할일} · ${shortDay(m.다음날짜)}`]] : rows).map(([k, v]) => (
                <div key={k} className="contents"><dt>{k}</dt><dd className="whitespace-pre-wrap">{v?.trim() || <span className="wb-qnone">기록 없음</span>}</dd></div>
              ))}
            </dl>
            {st === "계약" && (ledgerMissing ? (
              <div className="wb-dsum-miss">
                <p>실무/수납에 아직 없어요</p>
                {todos.isSuccess && !savedFirst && firstField}
                <button type="button" className="wb-save" disabled={pending}
                  onClick={() => onPatch({ 상태: "계약", 계약여부: true, 수임비: m.수임비, 계약조건: m.계약조건 }, todos.isSuccess && !savedFirst && firstTodo ? { firstTodo } : undefined)}>
                  {pending ? "넣는 중…" : CONTRACT_RETRY_LABEL}
                </button>
              </div>
            ) : (
              <div className="wb-dsum-foot"><button type="button" onClick={openPayment}>실무/수납에서 고치기</button></div>
            ))}
          </div>
          {askBox}
          <div className="wb-foot">
            <div className="wb-links">
              <button type="button" disabled={pending} onClick={() => void revert()}>{st === "변경" ? "일정 변경 되돌리기" : "예약으로 되돌리기"}</button>
              {st !== "변경" && !hasFollowUp && !addOpen && <button type="button" disabled={pending} onClick={() => setAddOpen(true)}>추가 미팅 잡기</button>}
              {st !== "변경" && hasFollowUp && <button type="button" disabled={pending} onClick={onReviveCase}>추가 미팅에서 진행 중 · 되살리기</button>}
              {!nameFix && <button type="button" disabled={pending} onClick={() => setNameFix(true)}>{st === "계약" ? "장소 고치기" : "업체명·장소 고치기"}</button>}
            </div>
            {more}
          </div>
          {nameFix && <MeetingNameFix name={m.업체명} place={m.장소} contract={st === "계약"} pending={pending} onSave={(partial) => onPatch(partial, { shown: true })} onCancel={() => setNameFix(false)} />}
          {addOpen && (
            <div className="mt-2">
              <AddMeetingForm vendor={m.업체명.replace(/^\(변경\)\s*/, "")} defaultDate={todayKST()} minDate={m.미팅날짜} pending={pending}
                onConfirm={async (d, t) => {
                  const why = await onAddMeeting(d, t);
                  if (!why) setAddOpen(false);
                  return why;
                }} onCancel={() => setAddOpen(false)} />
            </div>
          )}
        </>
      )}

      {choosing && (
        <>
          <div className="wb-acts" role="group" aria-label="결과 선택" data-first-steps="meeting-actions">
            {ACTS.map(([k, l]) => (
              <button key={k} type="button" disabled={pending} className={`wb-act wb-st-${k}`} aria-pressed={act === k} onClick={() => pick(k)}>{l}</button>
            ))}
          </div>
          {act && onSaveNext && (act === "done" || act === "can") ? (
            <div className="wb-form">
              {presets}
              {memoOpen && <textarea className="wb-in" autoFocus aria-label="메모" value={memo} maxLength={300} onChange={(e) => setMemo(e.target.value)} placeholder={act === "done" ? "무엇을 이야기했나요?" : "왜 취소됐나요?"} />}
              {nextOf(nextOptions(act === "done" ? "완료" : "취소", why))}
              {alert}
            </div>
          ) : act && (
            <form className="wb-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
              {act === "con" && conFields}
              {act === "done" && presets}
              {act === "done" && (
                <label>미팅 결과<textarea className="wb-in" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="무엇을 이야기했고, 왜 계약이 안 됐나요?" /></label>
              )}
              {act === "chg" && (
                <>
                  <div className="wb-row2">
                    <div className="wb-fld">새 날짜<DateInputCustom value={newDate} min={todayKST()} onChange={setNewDate} ariaLabel="새 날짜" compact className="wb-date" /></div>
                    <label>새 시각
                      <select className="wb-in" value={newTime} onChange={(e) => setNewTime(e.target.value)}>
                        {(TIMES.includes(newTime) ? TIMES : [newTime, ...TIMES]).map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </label>
                  </div>
                  {presets}
                  <label>변경 사유<input className="wb-in" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예: 대표 일정 변경" /></label>
                </>
              )}
              {act === "can" && presets}
              {act === "can" && (
                <label>취소 사유<input className="wb-in" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예: 노쇼, 대표 거절" /></label>
              )}
              {alert}
              <button type="submit" className="wb-save" disabled={pending}>
                {pending ? "저장하는 중…" : act === "con" ? "계약으로 저장" : act === "done" ? "완료로 저장" : act === "chg" ? "새 일정으로 옮기기" : "취소로 저장"}
              </button>
            </form>
          )}
          <div className="wb-foot">
            <div className="wb-links">
              <button type="button" aria-expanded={basic} onClick={() => setBasic((v) => !v)}>{basic ? "일정·업체명 입력칸 닫기" : "일정·업체명 고치기"}</button>
            </div>
            {more}
          </div>
        </>
      )}
      {/* 결과를 저장하는 동안에는 결과가 먼저 보인다 — 그때 이 칸을 없애면, 실패해 돌아왔을 때 적던 글이 없다. */}
      {basic && (choosing || pending) && (
        <div className="mt-2" hidden={!choosing}>
          <BasicEditDetails targetKey={m.id} pending={pending}
            initial={{ 미팅날짜: m.미팅날짜, 미팅시간: m.미팅시간, 업체명: m.업체명, 장소: m.장소, 예약비고: m.예약비고, 미팅길이: meetingMinutes(m) }}
            onSave={async (partial) => { await patch(partial, { quiet: true }); }} />
        </div>
      )}
      {confirm.element}
    </div>
  );
}
