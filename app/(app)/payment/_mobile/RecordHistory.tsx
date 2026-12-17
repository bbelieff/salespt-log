import { type ReactNode } from "react";
import { CalendarDays, Check, ChevronRight, Clock3, CornerDownRight, Pencil, Plus } from "lucide-react";
import { dateText, tBy, order, won, type Task, type Case, type Entry } from "./model";
import { Blank } from "./RecordParts";

type Click = () => void;
type PickId = (id: string) => void;
type PickTask = (t: Task) => void;
type Viewer = { work: Case; select: PickTask; focus: PickId };
export function Trace({
  work,
  log,
  focus,
  select,
  attach,
  compact = false,
}: Viewer & { log: Entry; attach?: PickTask | null; compact?: boolean }) {
  const owner = tBy(work, log.task);
  return (
    <article className={"trace " + (compact ? "compact" : "")}>
      <div className="trhead">
        <span className={"mark " + log.kind}>
          {log.kind === "done" ? (
            <Check />
          ) : log.kind === "move" ? (
            <CalendarDays />
          ) : log.kind === "link" ? (
            <CornerDownRight />
          ) : (
            <Pencil />
          )}
        </span>
        <div>
          <div className="row spread mini">
            <b>
              {
                {
                  done: "완료",
                  note: "중간 기록",
                  move: "일정 변경",
                  link: "다음 할 일 추가",
                  status: "진행률·수납",
                  memo: "별도 기록",
                }[log.kind]
              }
            </b>
            <time>
              {log.date ? dateText(log.date) : ""} {log.time}
            </time>
          </div>
          {owner ? (
            <button type="button" className="source" onClick={() => focus(owner.id)}>
              {owner.title}
              <ChevronRight />
            </button>
          ) : (
            <strong>{[work.bank, work.product].filter(Boolean).join(" · ") || "진행건 등록"}</strong>
          )}
        </div>
      </div>
      <div className="trbody">
        {log.note && (
          <p className={"noteText n" + log.kind}>
            {log.kind === "done" && <b>결과</b>}
            {log.note}
          </p>
        )}
        {log.children.map((id) => {
          const x = tBy(work, id);
          if (!x) return null;
          return (
            <button key={id} className="linked" aria-label={"다음 할 일 열기 " + x.title} onClick={() => select(x)}>
              <CornerDownRight />
              <div>
                <small>
                  {x.done ? "다음 할 일 · 완료" : !x.date ? "다음 할 일" : "다음 할 일 · " + dateText(x.date) + " " + x.time}
                </small>
                <b>{x.title}</b>
              </div>
              <ChevronRight />
            </button>
          );
        })}
        {owner && owner.done && attach && log.kind === "done" && (
          <button className="inline" onClick={() => attach(owner)}>
            <Plus />
            다음 할 일 연결
          </button>
        )}
      </div>
    </article>
  );
}
export function Threads({ work, select, focus }: Viewer) {
  const lastChild = (id: string) => work.tasks.filter((t) => t.parent === id);
  const recency = (t: Task): number =>
    Math.max(0, ...work.logs.map((r, i) => (r.task === t.id ? i + 1 : 0)), ...lastChild(t.id).map(recency));
  const roots = work.tasks.filter((t) => !t.parent).sort((a, b) => recency(b) - recency(a) || order(a, b));
  const row = (t: Task, level = 0): ReactNode => {
    const actions = work.logs.filter((l) => l.task === t.id && l.kind !== "link");
    const last = actions.at(-1);
    const children = lastChild(t.id);
    return (
      <div className={"node level" + Math.min(2, level)} key={t.id} data-node={t.id}>
        <button className="stepTitle" onClick={() => (last ? focus(t.id) : select(t))}>
          <span className={"spot" + (t.done ? " isDone" : "")}>{t.done ? <Check /> : <Clock3 />}</span>
          <span className="lineText">
            <b>{t.title}</b>
            <span className="stamp">
              {t.done
                ? (last?.date ? dateText(last.date) + " " + last.time + " " : "") + "완료"
                : t.date
                  ? dateText(t.date) + " " + t.time + " 예정"
                  : "진행 중"}
            </span>
          </span>
          <ChevronRight />
        </button>
        <div className="stepResult">
          {actions.map((a) => (
            <div className={a.kind} key={a.id}>
              <b>{a.kind === "note" ? "중간 기록" : a.kind === "move" ? "일정 변경" : "결과"}</b>
              <span>{a.note}</span>
            </div>
          ))}
          {!t.done && (
            <button className="inline" onClick={() => select(t)}>
              {actions.length ? "이어서 기록" : "결과 기록"}
              <ChevronRight />
            </button>
          )}
          {children.length > 1 && <small>연결된 다음 할 일 {children.length}개</small>}
        </div>
        {children.map((x) => row(x, level + 1))}
      </div>
    );
  };
  return (
    <div className="byTask">
      {roots.length ? (
        roots.map((t) => (
          <div className="thread" key={t.id}>
            {row(t)}
          </div>
        ))
      ) : (
        <Blank>아직 할 일이 없어요.</Blank>
      )}
      {work.logs.some((l) => !l.task) && <p className="hint">별도 기록과 진행률 변경은 시간순에서 확인할 수 있어요.</p>}
    </div>
  );
}
export function ReadingContext({
  work,
  current,
  lastDone,
  journal,
  memos,
  busy,
}: {
  work: Case;
  current?: Task;
  lastDone?: Task;
  journal: Click;
  memos: Click;
  busy: boolean;
}) {
  const chain = new Set<string>();
  for (let t = current || lastDone; t && !chain.has(t.id); t = tBy(work, t.parent)) chain.add(t.id);
  const events = work.logs.filter((l) => chain.has(l.task) && (l.kind === "done" || l.kind === "note")).slice(-2);
  const memo = [...work.logs].reverse().find((l) => l.kind === "memo");
  const showPayment = work.pct === 100 && work.amount > 0;
  if (!events.length && !memo && !showPayment) return null;
  return (
    <section className={"contextRead" + (current ? " toCurrent" : "")} aria-label="진행건 참고 정보">
      <div className="contextHead">
        <h2>{events.length ? "이전 기록" : "진행 정보"}</h2>
        <button type="button" disabled={busy} onClick={events.length ? journal : memos}>
          전체 기록
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      {showPayment && (
        <div className="paymentRead">
          {work.approved > 0 && <span>승인 {won(work.approved)}</span>}
          <span>수납 {won(work.amount)}</span>
        </div>
      )}
      {memo && (
        <button type="button" className="memoRead" onClick={memos} disabled={busy} aria-label={"진행건 메모 보기 " + memo.note}>
          <span>메모</span>
          <span>{memo.note}</span>
          <ChevronRight aria-hidden="true" />
        </button>
      )}
      {events.length > 0 && (
        <ol className="pastSteps">
          {events.map((log) => {
            const task = tBy(work, log.task),
              interim = log.kind === "note";
            return (
              <li key={log.id} className={interim ? "pastEvent interim" : "pastEvent"}>
                <span className="eventMark">{interim ? <Pencil aria-hidden="true" /> : <Check aria-hidden="true" />}</span>
                <div className="eventData">
                  <div className="eventLine">
                    <strong>{interim ? "중간 기록" : task?.title}</strong>
                    <time dateTime={log.date && log.time ? log.date + "T" + log.time : undefined}>
                      {log.date ? dateText(log.date) : ""} {log.time}
                    </time>
                  </div>
                  <p>{log.note}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
