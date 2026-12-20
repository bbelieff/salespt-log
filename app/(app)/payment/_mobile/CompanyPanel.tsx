import { useRef, useState, useLayoutEffect, type KeyboardEvent } from "react";
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, Search, X } from "lucide-react";
import { InfoEditor } from "./CompanyFields";
import type { Book } from "./useCompanyBook";
import { tone, activeOf, type Case, type Owner, type Directory } from "./model";
import { CaseLabel } from "./RecordParts";
import { normalized } from "./RecordParts";

type Click = () => void;
type PickId = (id: string) => void;
type HasDraft = (c: Case) => boolean;
export type Pane = "record" | "info";
export function CompanyNav({
  editing,
  pane,
  switchPane,
  busy,
}: {
  editing: boolean;
  pane: Pane;
  switchPane: (id: Pane) => void;
  busy: boolean;
}) {
  const tab = (id: Pane, label: string) => (
    <button
      type="button"
      id={"tab-" + id}
      data-editing={id === "info" && editing}
      role="tab"
      aria-selected={pane === id}
      aria-controls={pane === id ? "panel-" + id : undefined}
      tabIndex={pane === id ? 0 : -1}
      onClick={() => switchPane(id)}
    >
      {label}
    </button>
  );
  function keys(e: KeyboardEvent) {
    const dest = (
      {
        ArrowLeft: pane === "record" ? "info" : "record",
        ArrowRight: pane === "info" ? "record" : "info",
        Home: "record",
        End: "info",
      } as Record<string, Pane>
    )[e.key];
    if (!dest || busy) return;
    e.preventDefault();
    switchPane(dest);
    document.getElementById("tab-" + dest)?.focus({ preventScroll: true });
  }
  return (
    <div className="workTabs" role="tablist" aria-label="업체 화면" onKeyDown={keys}>
      {tab("record", "진행 기록")}
      {tab("info", "업체 정보")}
    </div>
  );
}
export function CompanyTitle({
  companies,
  owner,
  busy,
  find,
  choose,
  back,
  more,
}: {
  companies: Directory;
  owner: Owner;
  busy: boolean;
  find: Click;
  choose: (co: Owner) => void;
  back: Click;
  more: Click | null;
}) {
  const group = [...companies.values()],
    index = group.findIndex((o) => o.id === owner.id);
  const step = (n: number) => group[(index + n + group.length) % group.length]!;
  return (
    <div className="companyLine" aria-live="polite" aria-atomic="true">
      <button type="button" disabled={busy} className="returnIndex" aria-label="진행건 목록" onClick={back}>
        <ChevronLeft />
        <span>목록</span>
      </button>
      <h1>
        <button
          type="button"
          className="pickCompany"
          data-long={owner.name.length > 12}
          aria-haspopup="dialog"
          aria-label={owner.name + " · 업체 전환"}
          disabled={busy}
          onClick={find}
        >
          <span>{owner.name}</span>
          <ChevronDown />
        </button>
      </h1>
      {group.length > 1 && (
        <div className="companyArrows">
          <button type="button" aria-label="이전 업체" title={step(-1).name} disabled={busy} onClick={() => choose(step(-1))}>
            <ChevronLeft />
          </button>
          <button type="button" aria-label="다음 업체" title={step(1).name} disabled={busy} onClick={() => choose(step(1))}>
            <ChevronRight />
          </button>
        </div>
      )}
      <button
        className="caseMore"
        type="button"
        aria-label={more ? "더보기" : "업체 검색"}
        aria-haspopup="dialog"
        disabled={busy}
        onClick={more || find}
      >
        {more ? <MoreHorizontal /> : <Search />}
      </button>
    </div>
  );
}
export function CompanyProfile({
  owner,
  work,
  hasDraft,
  open,
  book,
}: {
  owner: Owner;
  work: Case;
  hasDraft: HasDraft;
  open: PickId;
  book: Book;
}) {
  return (
    <div className="surface companyProfile" id="panel-info" role="tabpanel" aria-labelledby="tab-info">
      <InfoEditor key={owner.id} book={book} companyId={owner.id} />
      <section className="profileWork">
        <h2>
          진행건 <span>{owner.entries.length}건</span>
        </h2>
        {owner.entries.map((c) => (
          <button
            type="button"
            className="profileRow"
            key={c.id}
            data-s={tone(c.slot)}
            onClick={() => open(c.id)}
            aria-current={work.id === c.id ? "true" : undefined}
          >
            <span>
              <CaseLabel work={c} />
              <span className="caseNote">
                {hasDraft(c) && <b>작성 중</b>}
                {activeOf(c)?.title || "남은 할 일 없음"}
              </span>
            </span>
            <span className="casePct">{c.pct}%</span>
            <ChevronRight />
          </button>
        ))}
      </section>
    </div>
  );
}
export function SwitchCompany({
  book,
  companies,
  owner,
  previous,
  remembered,
  hasDraft,
  select,
  onClose,
}: {
  book: Book;
  companies: Directory;
  owner: Owner;
  previous: string;
  remembered: (o: Owner) => Case;
  hasDraft: HasDraft;
  select: PickId;
  onClose: Click;
}) {
  const [term, setTerm] = useState("");
  const ref = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!,
      trigger = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      trigger?.focus({ preventScroll: true });
    };
  }, []);
  const query = normalized(term);
  const candidates = [...companies.values()]
    .map((co) => {
      const rep = (book.pending[co.id] || book.saved[co.id])?.대표자이름;
      const hits = co.entries.filter((c) => normalized([co.name, rep, c.bank, c.product].join(" ")).includes(query));
      const work = hits.find((c) => c.id === remembered(co).id) || hits[0];
      return work ? { co, work, rep } : null;
    })
    .filter((x) => x !== null);
  const sorted = previous
    ? [...candidates.filter((x) => x.co.id === previous), ...candidates.filter((x) => x.co.id !== previous)]
    : candidates;
  return (
    <dialog
      ref={ref}
      className="sheet companyMenu"
      aria-label="업체 전환"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current!.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose();
        }
      }}
    >
      <div className="row spread">
        <h2>업체 전환</h2>
        <button type="button" className="square" aria-label="닫기" onClick={onClose}>
          <X />
        </button>
      </div>
      <div className="companyQuery">
        <Search />
        <input
          ref={input}
          name="companySearch"
          type="text"
          aria-label="업체 검색"
          placeholder="업체명, 기관, 상품 검색…"
          autoComplete="off"
          enterKeyHint="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing && sorted.length === 1) select(sorted[0]!.work.id);
          }}
        />
        {term && (
          <button
            type="button"
            aria-label="검색어 지우기"
            onClick={() => {
              setTerm("");
              input.current?.focus();
            }}
          >
            <X />
          </button>
        )}
      </div>
      <div className="companyHits" key={query}>
        {sorted.map(({ co, work, rep }) => {
          const isCurrent = owner.id === co.id && remembered(co).id === work.id;
          return (
            <button
              type="button"
              key={co.id}
              className="companyHit"
              onClick={() => select(work.id)}
              aria-current={isCurrent ? "true" : undefined}
            >
              <span className="hitName">
                <strong>{co.name}</strong>
                {rep && <span>{rep} 대표</span>}
                {co.id === previous && <em>직전 업체</em>}
                {book.pending[co.id] && <em>정보 수정 중</em>}
              </span>
              <span className="hitCase">
                {hasDraft(work) && <b>작성 중</b>}
                {[work.bank, work.product].filter(Boolean).join(" · ") || "진행건 등록"}
              </span>
              {isCurrent ? <Check aria-label="현재 선택" /> : <ChevronRight />}
            </button>
          );
        })}
        {!sorted.length && <p role="status">일치하는 업체가 없어요.</p>}
      </div>
    </dialog>
  );
}
