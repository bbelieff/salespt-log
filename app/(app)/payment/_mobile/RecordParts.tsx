import { useRef, useEffect, type ReactNode, type Dispatch, type SetStateAction } from "react";
import {
  AlertCircle,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Clock3,
  MoreHorizontal,
  Plus,
  Search,
  X,
} from "lucide-react";
import DateField from "@/components/ui/DateInputCustom";
import { iso, delta, md, dateText, tone, activeOf, type Task, type Case, type Draft, type Directory } from "./model";

type Click = () => void;
type PickId = (id: string) => void;
export function Time({ row }: { row: Task }) {
  if (!row.date) return null;
  const gap = delta(row.date);
  return (
    <span className={"due " + (gap > 0 ? "past" : gap === 0 ? "today" : "soon")}>
      <b>
        {gap > 0 ? <AlertCircle /> : <Clock3 />}
        {gap > 0 ? "D+" + gap : gap === 0 ? "오늘" : gap === -1 ? "내일" : "D" + gap}
      </b>
      <time>
        {gap > 0 || gap < -1 ? md(row.date) + " " : ""}
        {row.time}
      </time>
    </span>
  );
}
export function Sign({ num }: { num: number }) {
  return (
    <span className="num" data-s={tone(num)}>
      {num}
    </span>
  );
}
export const normalized = (s: string) => s.replace(/\s/g, "").toLocaleLowerCase("ko-KR");
export function CompanyList({
  companies,
  filter,
  setFilter,
  select,
  add,
  folded,
  setFolded,
  remember,
  settings,
}: {
  companies: Directory;
  filter: string;
  setFilter: PickId;
  select: PickId;
  add: PickId;
  folded: Record<string, boolean>;
  setFolded: Dispatch<SetStateAction<Record<string, boolean>>>;
  remember: { current: number };
  settings: Click;
}) {
  const input = useRef<HTMLInputElement>(null);
  const query = normalized(filter);
  const matches = [...companies.values()]
    .map((co) => ({
      ...co,
      entries: co.entries.filter((c) => normalized([co.name, c.bank, c.product].join(" ")).includes(query)),
    }))
    .filter((co) => co.entries.length);
  const count = matches.reduce((sum, co) => sum + co.entries.length, 0);
  function search(value: string) {
    setFilter(value);
    remember.current = 0;
  }
  function closeSearch() {
    search("");
    input.current?.focus();
  }
  return (
    <>
      <div className="journalSearch">
        <Search aria-hidden="true" />
        <input
          ref={input}
          type="text"
          name="filter"
          autoComplete="off"
          aria-label="진행건 검색"
          placeholder="업체·기관·상품 검색"
          value={filter}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") closeSearch();
          }}
        />
        {filter && (
          <button aria-label="검색어 지우기" onClick={closeSearch}>
            <X />
          </button>
        )}
      </div>
      <div className="indexTitle">
        <h2 role="status">
          업체 {matches.length}곳 · {count}건
        </h2>
        <button aria-label="실무 메뉴" onClick={settings}>
          <MoreHorizontal />
        </button>
      </div>
      <div className="companyList">
        {matches.map((co) => {
          const id = "cases-" + co.cp.row,
            sub = co.id + (query ? "/" + query : ""),
            expanded = !folded[sub];
          return (
            <section className="companyGroup" aria-labelledby={"name-" + co.cp.row} key={co.id}>
              <div className="companyHead">
                <h2 id={"name-" + co.cp.row}>
                  <button
                    className="foldCompany"
                    aria-expanded={expanded}
                    aria-controls={id}
                    onClick={() => setFolded((prev) => ({ ...prev, [sub]: expanded }))}
                  >
                    <Building2 aria-hidden="true" />
                    <strong>{co.name}</strong>
                    <span>{co.entries.length}건</span>
                    {expanded ? <ChevronUp /> : <ChevronDown />}
                  </button>
                </h2>
                <button className="addCase" aria-label={co.name + " 진행건 추가"} title="진행건 추가" onClick={() => add(co.id)}>
                  <Plus />
                </button>
              </div>
              <div id={id} hidden={!expanded}>
                {co.entries.map((c) => {
                  const task = activeOf(c),
                    late = task?.date && delta(task.date) > 0;
                  return (
                    <button
                      key={c.id}
                      className="caseLink"
                      data-s={tone(c.slot)}
                      onClick={() => select(c.id)}
                      aria-label={co.name + " 진행 " + c.slot + " " + c.bank + " " + c.product}
                    >
                      <span className="caseSummary">
                        <span className="bankProduct">
                          <Sign num={c.slot} />
                          {[c.bank, c.product].filter(Boolean).join(" · ") || "진행건 등록"}
                        </span>
                        <span className="caseTask">
                          {task ? (
                            <>
                              <Clock3 />
                              {task.title}
                            </>
                          ) : c.original.done ? (
                            "수납 완료"
                          ) : c.original.muted ? (
                            "종료"
                          ) : c.original.long ? (
                            "장기관리"
                          ) : (
                            <>
                              <Plus />할 일 등록
                            </>
                          )}
                        </span>
                      </span>
                      {task?.date && <span className={"diaryDue" + (late ? " late" : "")}>{dateText(task.date)}</span>}
                      <ChevronRight />
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
        {!count && (
          <div className="noResults">
            <Blank>검색 결과가 없어요.</Blank>
            <button className="inline" onClick={closeSearch}>
              전체 업체 보기
            </button>
          </div>
        )}
      </div>
    </>
  );
}
export function CaseLabel({ work }: { work: Case }) {
  return (
    <span className="workPath">
      <Sign num={work.slot} />
      <span>{[work.bank, work.product].filter(Boolean).join(" · ") || "진행건 등록"}</span>
    </span>
  );
}
export function Origin({ work }: { work: Case }) {
  return (
    <div className="where">
      <strong>{work.company}</strong>
      <CaseLabel work={work} />
    </div>
  );
}
export function PlanFields({
  value,
  change,
  attached = false,
}: {
  value: Draft;
  change: (v: Partial<Draft>) => void;
  attached?: boolean;
}) {
  const label = attached ? "다음 할 일" : "할 일";
  return (
    <div className="planfields">
      <label htmlFor="title0">{label}</label>
      <input
        id="title0"
        name="title0"
        autoComplete="off"
        maxLength={100}
        value={value.title}
        placeholder="무엇을 해야 하나요?"
        onChange={(e) => change({ title: e.target.value })}
      />
      <button
        className="inline chooseDay"
        type="button"
        aria-expanded={!!value.scheduled}
        onClick={() => change({ scheduled: !value.scheduled })}
      >
        <CalendarDays />
        {value.scheduled ? "일정 빼기" : "일정 지정"}
      </button>
      {value.scheduled && (
        <div className="dates">
          <DateField
            ariaLabel={label + " 날짜"}
            id="date0"
            min={iso()}
            compact
            value={value.date}
            onChange={(date) => change({ date })}
          />
          <input
            type="time"
            aria-label={label + " 시각 (선택)"}
            value={value.time}
            onChange={(e) => change({ time: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
export function Header({ back, caption, right }: { back: Click; caption: string; right?: ReactNode }) {
  return (
    <div className="navrow">
      <button aria-label={caption} onClick={back}>
        <ChevronLeft />
        {caption}
      </button>
      {right}
    </div>
  );
}
export function Popup({ onClose, children, title }: { onClose: Click; children: ReactNode; title: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={onClose}>
      <div className="row spread">
        <h2>{title}</h2>
        <button className="square" aria-label="닫기" onClick={onClose}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Blank({ children }: { children: ReactNode }) {
  return (
    <div className="blank">
      <ClipboardCheck />
      {children}
    </div>
  );
}
export function Base({
  children,
  onClick,
  disabled = false,
  err,
  busy = false,
}: {
  children: ReactNode;
  onClick: Click;
  disabled?: boolean;
  err?: string;
  busy?: boolean;
}) {
  return (
    <div className="base">
      {err && <p role="alert">{err}</p>}
      <button className="prime" disabled={busy || disabled} onClick={onClick}>
        {busy ? "저장중.." : children}
      </button>
    </div>
  );
}
