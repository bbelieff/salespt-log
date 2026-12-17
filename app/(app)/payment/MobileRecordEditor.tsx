"use client";
import DateInputCustom from "@/components/ui/DateInputCustom";
import { useRef, useState } from "react";
import { CalendarDays, Check, ChevronDown, Plus } from "lucide-react";
import type { Progress } from "@/types";
import { withSlot } from "@/lib/analytics/contract-slots";
import { companyStage } from "@/lib/analytics/long-term";
import { contractRef } from "@/util/contract-ref";
import { useDirtyEntry } from "@/components/DirtyGuard";
import { useCreateTodo, newTodoOperationId } from "@/query/todos-hooks";
import type { Work, Receipt, Props } from "./MobileRecord";
const iso = (n = 0) => new Date(Date.now() + 86400000 * n).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const md = (d: string) => (d ? Number(d.slice(5, 7)) + "월 " + Number(d.slice(8, 10)) + "일" : "");
const won = (v: string | number) => Number(v || 0).toLocaleString("ko-KR") + "원";
const amt = (s: string) =>
  String(s)
    .replace(/[^0-9]/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, 13);
export default function Editor({
  w,
  available,
  initial,
  save,
  complete,
}: {
  w: Work;
  available: boolean;
  initial: string;
  save: Props["save"];
  complete: (result: Receipt) => void;
}) {
  const [original] = useState(w.s);
  const s = original,
    base = s.진행률 || "0%",
    [p, setProgress] = useState<Progress>(base),
    [memo, setMemo] = useState(s.현황 || ""),
    [bank, setBank] = useState(s.진행기관 || ""),
    [product, setProduct] = useState(s.진행상품 || "");
  const [amount, setAmount] = useState(String(s.수납액 || "")),
    [date, setDate] = useState(s.수납일 || ""),
    [approved, setApproved] = useState(String(s.승인금액 || ""));
  const [todo, setTodo] = useState(""),
    [due, setDue] = useState(iso(1)),
    [time, setTime] = useState("10:00");
  const [payOpen, showPay] = useState(base === "100%" && (initial === "수납" || w.done)),
    [taskOpen, showTask] = useState(false);
  const [err, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false),
    create = useCreateTodo(),
    op = useRef(""),
    lock = useRef(false);
  const [committed, setCommitted] = useState<{ money: boolean; stage: boolean } | null>(null);
  const canPay = p === "100%",
    paying = canPay && payOpen;
  const progressDirty =
    p !== base || memo !== (s.현황 || "") || bank !== (s.진행기관 || "") || product !== (s.진행상품 || "");
  const moneyDirty =
    Number(amount) !== Number(s.수납액 || 0) || date !== (s.수납일 || "") || Number(approved) !== Number(s.승인금액 || 0);
  const [defaultDue] = useState(() => iso(1));
  const taskDirty = !!todo.trim() || due !== defaultDue || time !== "10:00";
  const changed = progressDirty || moneyDirty || taskDirty || !!committed;
  const money = (label: string, n: string, fn: (value: string) => void, name: string) => (
    <label>
      {label}
      <div className="money">
        <input
          name={name}
          autoComplete="off"
          inputMode="numeric"
          value={n ? Number(n).toLocaleString("ko-KR") : ""}
          placeholder="0"
          onChange={(e) => {
            if (e.target.value.replace(/[^0-9]/g, "").length > 13) {
              setError("금액은 13자리까지 입력해 주세요.");
              return;
            }
            fn(amt(e.target.value));
            setError("");
          }}
        />
        <span>원</span>
      </div>
    </label>
  );
  const days = (v: string, set: (date: string) => void, n: boolean) => (
    <div className="dates">
      <DateInputCustom
        ariaLabel={n ? "예정일" : "수납일"}
        id={n ? "record-due" : "record-date"}
        compact
        placeholder="날짜 선택"
        max={n ? undefined : iso()}
        value={v}
        onChange={(value) => { set(value); setError(""); }}
      />
      {[0, n ? 1 : -1].map((i) => (
        <button
          key={i}
          type="button"
          aria-pressed={v === iso(i)}
          onClick={() => {
            set(iso(i));
            setError("");
          }}
        >
          {i === 0 ? "오늘" : i === 1 ? "내일" : "어제"}
        </button>
      ))}
    </div>
  );
  function resetPay() {
    setAmount(String(s.수납액 || ""));
    setDate(s.수납일 || "");
    setApproved(String(s.승인금액 || ""));
    showPay(false);
    setError("");
    setFailed(false);
  }
  function resetTask() {
    setTodo("");
    setDue(defaultDue);
    setTime("10:00");
    showTask(false);
    setError("");
    setFailed(false);
  }
  function discard() {
    setProgress(base);
    setMemo(s.현황 || "");
    setBank(s.진행기관 || "");
    setProduct(s.진행상품 || "");
    resetPay();
    resetTask();
  }
  function invalid(msg: string, id: string) {
    setError(msg);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(".editor :is([name=" + id + "],#record-" + id + ")")?.focus());
    throw Error(msg);
  }
  function percent(value: Progress) {
    setProgress(value);
    showPay(value === "100%" && (w.done || moneyDirty));
    setError("");
    setFailed(false);
  }
  async function submit() {
    if (!changed) return;
    if (lock.current) throw Error("저장중..");
    if (!available || !w.cp.row) invalid("업체 정보를 다시 불러와 주세요.", "memo");
    if (!bank.trim()) invalid("진행기관을 입력해 주세요.", "bank");
    if (moneyDirty && !canPay) invalid("수납을 함께 저장하려면 진행률을 100%로 선택해 주세요.", "finish");
    if (moneyDirty) {
      showPay(true);
      if (!Number(amount)) invalid("받은 금액을 입력해 주세요.", "amount");
      if (!date || date > iso()) invalid("실제로 받은 날짜를 선택해 주세요.", "date");
    }
    if (taskDirty || committed) {
      showTask(true);
      if (!todo.trim()) invalid("다음에 할 일을 적어 주세요.", "todo");
      if (!due || !time) invalid("날짜와 시간을 확인해 주세요.", "due");
    }
    lock.current = true;
    setBusy(true);
    setFailed(false);
    setError("");
    let record = committed;
    try {
      if (!record && JSON.stringify(w.s) !== JSON.stringify(original)) throw new Error("changed");
      if (!record && (progressDirty || moneyDirty)) {
        const fresh = withSlot(w.cp, w.slot, {
          ...s,
          진행기관: bank.trim(),
          진행상품: product,
          진행률: p,
          현황: memo,
          ...(canPay && moneyDirty ? { 승인금액: +approved, 수납액: +amount, 수납일: date } : {}),
        });
        await save(fresh, { quiet: true });
        record = { money: moneyDirty, stage: moneyDirty && !w.long && companyStage(fresh) === "장기관리" };
        if (taskDirty) setCommitted(record);
      }
      if (taskDirty || committed) {
        op.current ||= newTodoOperationId();
        await create.mutateAsync({
          contractRef: contractRef(w.cp.계약일, w.cp.업체명),
          institutionRef: bank.trim(),
          slot: w.slot,
          업체명: w.company,
          기록종류: "todo",
          type: "기타",
          제목: todo.trim(),
          예정일자: due,
          예정시각: time,
          장소: "",
          상세: "",
          showOnCalendar: true,
          operationId: op.current,
        });
      }
      const paid = record?.money;
      const lines = paid
        ? [
            ["수납액", won(amount)],
            ["수납일", date.replaceAll("-", ".")],
            ["승인금액", approved ? won(approved) : ""],
          ]
        : [
            ["진행률", p],
            ["현황", memo],
          ];
      if (todo.trim()) lines.push(["다음 할 일", todo.trim()], ["예정", md(due) + " " + time]);
      complete({
        mode: paid ? "수납" : "진행",
        title: paid
          ? "수납을 기록했어요"
          : todo.trim()
            ? record
              ? "진행과 할 일을 저장했어요"
              : "할 일을 등록했어요"
            : "진행 상황을 저장했어요",
        lines,
        stage: record?.stage,
        offerPay: canPay && !paid && !w.done,
      });
    } catch (e) {
      setError(
        e instanceof Error && e.message === "changed"
          ? "다른 곳에서 먼저 수정했어요. 업체 상세에서 최신 값을 확인해 주세요."
          : record
            ? "기록은 저장됐어요. 할 일만 다시 등록해 주세요. 계속 실패하면 업체 상세에서 등록 여부를 확인해 주세요."
            : taskDirty && !progressDirty && !moneyDirty
              ? "할 일을 저장하지 못했어요. 업체 상세에서 등록 여부를 확인해 주세요."
              : "저장하지 못했어요. 입력은 그대로예요.",
      );
      setFailed(true);
      throw e;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useDirtyEntry("mobile-quick", changed, submit, discard, w.company + " · " + (paying ? "수납" : "진행"));
  return (
    <div className="editor one-flow">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit().catch(() => {});
        }}
      >
        <fieldset disabled={busy}>
          <div className="progress-body" inert={committed ? true : undefined}>
            {!s.진행기관 && (
              <>
                <label>
                  진행기관
                  <input name="bank" value={bank} placeholder="기관 이름" onChange={(e) => setBank(e.target.value)} />
                </label>
                <label>
                  진행상품
                  <input name="product" value={product} onChange={(e) => setProduct(e.target.value)} />
                </label>
              </>
            )}
            <div>
              <strong>진행률</strong>
              <div className="percent" role="group" aria-label="진행률">
                {[0, 20, 40, 60, 80, 100].map((n) => (
                  <button
                    key={n}
                    name={n === 100 ? "finish" : undefined}
                    type="button"
                    aria-pressed={p === n + "%"}
                    onClick={() => percent((n + "%") as Progress)}
                  >
                    {n}%
                  </button>
                ))}
              </div>
            </div>
            {canPay ? (
              <div className="receipt">
                <button
                  type="button"
                  className="add-receipt"
                  aria-expanded={paying}
                  onClick={() => {
                    showPay(!payOpen);
                    setError("");
                  }}
                >
                  {paying ? <Check /> : <Plus />}
                  {paying ? "수납 내역" : w.done ? "수납 내역 보기" : "수납 기록"}
                  <span>{paying ? "접기" : "선택"}</span>
                  <ChevronDown />
                </button>
                {paying && (
                  <div className="fields">
                    {money("수납액", amount, setAmount, "amount")}
                    <div>
                      <strong>수납일</strong>
                      {days(date, setDate, false)}
                    </div>
                    {money("승인금액 (선택)", approved, setApproved, "approved")}
                    {Number(amount) > 0 && date && (
                      <p className="hint">
                        {md(date)} 수납 · {won(amount)}
                      </p>
                    )}
                    {moneyDirty && (
                      <button type="button" className="undo-input" onClick={resetPay}>
                        수납 변경 취소
                      </button>
                    )}
                  </div>
                )}
                {!paying && moneyDirty && (
                  <div className="draft-warning">
                    입력한 수납 내역도 함께 저장됩니다.
                    <button type="button" onClick={resetPay}>
                      수납 변경 취소
                    </button>
                  </div>
                )}
              </div>
            ) : moneyDirty ? (
              <div className="draft-warning" role="status">
                입력한 수납 내역이 있어요. 100%로 돌아가거나 수납 변경을 취소해 주세요.
                <button type="button" onClick={resetPay}>
                  수납 변경 취소
                </button>
              </div>
            ) : (
              <small className="receipt-info">
                {w.done ? "기존 수납 내역은 유지됩니다." : "진행률이 100%가 되면 수납을 기록할 수 있어요."}
              </small>
            )}
            {w.todo && (
              <div className="task">
                <CalendarDays />
                <div>
                  <small>{w.todo.예정일자 ? md(w.todo.예정일자) + " · 예정된 할 일" : "일정 미정"}</small>
                  <b>{w.todo.제목}</b>
                </div>
              </div>
            )}
            <label>
              진행 현황
              <textarea
                name="memo"
                rows={2}
                value={memo}
                placeholder="오늘 처리한 내용을 적어 주세요"
                onChange={(e) => setMemo(e.target.value)}
              />
            </label>
          </div>
          <div className="task-extra">
            <button
              type="button"
              className="add-task"
              aria-expanded={taskOpen}
              disabled={!!committed}
              onClick={() => {
                showTask(!taskOpen);
                setError("");
              }}
            >
              <CalendarDays />
              {taskOpen ? "다음 할 일" : "다음 할 일 추가"}
              <ChevronDown />
            </button>
            {taskOpen ? (
              <div className="fields">
                <label>
                  할 일 내용
                  <input
                    name="todo"
                    value={todo}
                    autoComplete="off"
                    placeholder="예) 보완 서류 받기"
                    onChange={(e) => setTodo(e.target.value)}
                  />
                </label>
                <div>
                  <strong>예정일</strong>
                  {days(due, setDue, true)}
                </div>
                <label>
                  시간
                  <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </label>
                {taskDirty && !committed && (
                  <button type="button" className="undo-input" onClick={resetTask}>
                    할 일 추가 취소
                  </button>
                )}
              </div>
            ) : (
              taskDirty && (
                <small>
                  {todo || "내용 미입력"} · {md(due)} {time}
                </small>
              )
            )}
          </div>
        </fieldset>
        <div className="stick">
          {err && <p role="alert">{err}</p>}
          <button type="submit" className="prime" disabled={!available || busy || !changed}>
            {busy
              ? "저장중.."
              : committed
                ? "할 일만 다시 등록"
                : failed
                  ? "다시 시도"
                  : moneyDirty && canPay
                    ? taskDirty
                      ? "수납과 할 일 저장"
                      : "수납 저장"
                    : taskDirty
                      ? progressDirty
                        ? "진행과 할 일 저장"
                        : "할 일 등록"
                      : "진행 저장"}
          </button>
        </div>
      </form>
    </div>
  );
}
