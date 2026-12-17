"use client";
import "./record.css";
import type { ContractPayment, Todo, PaymentSlot } from "@/types";
import type { CompanyWorkItem } from "./_lib/company-work-view";
import type { InstitutionWorkItem } from "./_lib/institution-view";
import { todoSlotOf } from "@/lib/analytics/todo-slot";
import { normalizeContractRef } from "@/util/contract-ref";
import { firstOnPhone } from "@/components/ui/motion-once";
import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import {
  Building2,
  Landmark,
  Search,
  ChevronRight,
  ChevronLeft,
  Check,
  ArrowRight,
  ChevronDown,
  Plus,
  ArrowUpRight,
  X,
  Clock3,
  BriefcaseBusiness,
  ChartNoAxesCombined,
} from "lucide-react";
import { slotOf } from "@/lib/analytics/contract-slots";
import { isSlotClosed } from "@/lib/analytics/payment-work-status";
import { companyStage } from "@/lib/analytics/long-term";
import { contractRef } from "@/util/contract-ref";
import { useGuardedNav } from "@/components/DirtyGuard";
import Editor from "./MobileRecordEditor";
const iso = (n = 0) => new Date(Date.now() + 86400000 * n).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const md = (d: string) => (d ? Number(d.slice(5, 7)) + "월 " + Number(d.slice(8, 10)) + "일" : "");
const won = (v: string | number) => Number(v || 0).toLocaleString("ko-KR") + "원";
const normal = (s: string) => s.toLowerCase().replace(/\s/g, "");
export type Work = InstitutionWorkItem & {
  cp: ContractPayment;
  s: PaymentSlot;
  todo?: Todo;
  long: boolean;
  active: boolean;
  done: boolean;
};
export type Receipt = { title: string; mode: string; lines: string[][]; stage?: boolean; offerPay: boolean };
export type Props = {
  companies: CompanyWorkItem[];
  todos: Todo[];
  save: (row: ContractPayment, opts: { quiet: boolean }) => Promise<void>;
  full: (work: Work | null) => void;
  summary: React.ReactNode;
  loading: boolean;
  onEditing: (editing: boolean) => void;
};
export default function MobileRecord({ companies, todos, save, full, summary, loading, onEditing }: Props) {
  const [q, setQuery] = useState(""),
    [view, setView] = useState("업체"),
    [filter, setFilter] = useState("진행"),
    [sel, setSelection] = useState<(Work & { queue: string[] }) | null>(null),
    [summaryOpen, setSummaryOpen] = useState(false),
    [saved, setSaved] = useState<Receipt | null>(null),
    [refresh, setRefresh] = useState(0);
  const [turned, setTurned] = useState(false);
  const [first, setFirst] = useState(false);
  const pos = useRef(0),
    backId = useRef(""),
    [initial, setInitial] = useState("");
  const guard = useGuardedNav();
  const indexed = new Map<string, Todo[]>();
  for (const t of todos) {
    if (t.기록종류 === "history" || t.완료여부) continue;
    const k = normalizeContractRef(t.contractRef);
    const group = indexed.get(k) ?? [];
    group.push(t);
    indexed.set(k, group);
  }
  const today = iso();
  const all: Work[] = companies.flatMap((c) =>
    (c.hasProgress ? c.works : [c.work]).map((w) => {
      const cp = c.cp,
        s = slotOf(cp, w.slot),
        hist = indexed.get(normalizeContractRef(contractRef(cp.계약일, cp.업체명))) ?? [];
      const todo = hist
        .filter((t) => todoSlotOf(cp, t).slot === w.slot)
        .sort((a, b) => Number(!a.예정일자) - Number(!b.예정일자) || a.예정일자.localeCompare(b.예정일자))[0];
      const long = companyStage(cp) === "장기관리";
      const closed = isSlotClosed(s, today);
      return { ...w, cp, s, todo, long, active: !w.muted && !long && !closed, done: closed && s.수납액 > 0 };
    }),
  );
  const ordered = [...all].sort(
    (a, b) =>
      Number(a.long) - Number(b.long) ||
      Number(a.done) - Number(b.done) ||
      (a.activityKind === "todo" ? a.activityDate : "9999").localeCompare(
        b.activityKind === "todo" ? b.activityDate : "9999",
      ) ||
      Number(!a.institution) - Number(!b.institution),
  );
  const shown = ordered.filter((w) =>
    q.trim()
      ? normal([w.company, w.institution, w.product].join(" ")).includes(normal(q))
      : filter === "전체" || (filter === "진행" ? w.active : w.long),
  );
  const groups = new Map<string, Work[]>();
  for (const w of shown) {
    const key = view === "업체" ? w.contractKey : w.institution || "기관 미등록";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(w);
  }
  // 행 번호는 삭제 후 재사용될 수 있다. 다른 계약으로 초안을 옮기지 않는다.
  const current =
    sel &&
    all.find(
      (w) => w.key === sel.key && w.row === sel.row && w.cp.계약일 === sel.cp.계약일 && w.cp.업체명 === sel.cp.업체명,
    );
  const here = current || sel;
  const byKey = new Map(all.map((w) => [w.key, w]));
  const next = sel?.queue.map((k) => byKey.get(k)).find((w) => w && w.key !== sel?.key && w.active);
  const go = (w: Work, keep = false) => {
    if (!keep) pos.current = window.scrollY;
    onEditing(true);
    backId.current = w.key;
    setTurned(keep);
    const keys = keep && sel ? sel.queue : shown.map((x) => x.key),
      idx = keys.indexOf(w.key);
    setInitial("");
    setSelection({ ...w, queue: [...keys.slice(idx + 1), ...keys.slice(0, idx)] });
    setSaved(null);
    window.scrollTo(0, 0);
  };
  function back() {
    onEditing(false);
    setSelection(null);
    setSaved(null);
    setInitial("");
  }
  useLayoutEffect(() => {
    if (!sel && backId.current) {
      window.scrollTo(0, pos.current);
      document.getElementById("record-" + backId.current)?.focus({ preventScroll: true });
    }
  }, [sel]);
  if (here)
    return (
      <div className="mr">
        <div className="mrnav">
          <button onClick={() => guard(back)}>
            <ChevronLeft />
            목록
          </button>
          <button disabled={!current} onClick={() => guard(() => full(here))}>
            업체 상세 <ArrowUpRight />
          </button>
        </div>
        <article key={here.key} className="identity" data-record-open={turned ? "next" : "list"}>
          <h1>{here.company}</h1>
          <div>
            {here.institution || "기관 미등록"}
            {here.product ? " · " + here.product : ""}
            <span>진행 {here.slot}</span>
          </div>
        </article>
        {!current && <p role="alert">계약 정보가 바뀌었어요. 목록에서 업체를 다시 확인해 주세요.</p>}
        {saved ? (
          <div className="result" role="status">
            <div className="success" data-record-saved={first ? "first" : "repeat"}>
              {first && <span aria-hidden className="motion-drops">
                {Array.from({ length: 14 }, (_, i) => <i key={i} style={{ rotate: i * 360 / 14 + "deg" }} />)}
              </span>}
              <Check size={25} strokeWidth={3} />
            </div>
            <h2 tabIndex={-1} ref={(e) => e?.focus({ preventScroll: true })}>
              {saved.title}
            </h2>
            <dl>
              {saved.lines
                .filter(([k, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
            </dl>
            {saved.stage && <p className="stage">모든 진행이 끝나 장기관리로 옮겼어요.</p>}
            <div className="postlinks">
              <button
                className="link"
                onClick={() => {
                  setInitial(saved.mode);
                  setRefresh(refresh + 1);
                  setSaved(null);
                }}
              >
                이 기록 다시 보기
              </button>
              {saved.offerPay && (
                <button
                  className="link"
                  onClick={() => {
                    setInitial("수납");
                    setRefresh(refresh + 1);
                    setSaved(null);
                  }}
                >
                  <Plus />
                  수납 기록
                </button>
              )}
            </div>
            <section className="next">
              {next ? (
                <>
                  <small>다음 기록</small>
                  <button className="nextrow" onClick={() => go(next, true)}>
                    <div>
                      <b>{next.company}</b>
                      <span>{[next.institution, next.product].filter(Boolean).join(" · ") || "진행 등록"}</span>
                    </div>
                    <ArrowRight />
                  </button>
                </>
              ) : (
                <button className="prime" onClick={back}>
                  목록으로 돌아가기
                </button>
              )}
            </section>
          </div>
        ) : (
          <Editor
            key={here.key + "-" + refresh}
            w={here}
            available={!!current}
            initial={initial}
            save={save}
            complete={(r) => {
              setFirst(firstOnPhone("record"));
              setSaved(r);
              window.scrollTo(0, 0);
            }}
          />
        )}
      </div>
    );
  return (
    <div className="mr mrlist">
      <div className="finder">
        <Search />
        <input
          autoComplete="off"
          aria-label="업체·기관·상품 검색"
          type="search"
          placeholder="업체·기관·상품 검색"
          value={q}
          onChange={(e) => setQuery(e.target.value)}
        />
        {q && (
          <button aria-label="검색 초기화" onClick={() => setQuery("")}>
            <X />
          </button>
        )}
        <button className="alltool" onClick={() => full(null)}>
          전체 기능
          <ArrowUpRight />
        </button>
      </div>
      <div className="switches">
        <div className="seg">
          {["업체", "진행기관"].map((v) => (
            <button key={v} aria-pressed={v === view} onClick={() => setView(v)}>
              {v}
            </button>
          ))}
        </div>
        <button className="stats" aria-expanded={summaryOpen} onClick={() => setSummaryOpen(!summaryOpen)}>
          <ChartNoAxesCombined />
          성과 요약
          <ChevronDown />
        </button>
      </div>
      {summaryOpen && <div className="statsbox">{summary}</div>}
      <div className="listmeta">
        <strong>
          {loading ? "읽는 중…" : (view === "업체" ? "업체 " : "기관 ") + groups.size + "곳 · " + shown.length + "건"}
        </strong>
        {!q.trim() ? (
          <label>
            <select aria-label="목록 범위" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="진행">진행 중만</option>
              <option>전체</option>
              <option>장기관리</option>
            </select>
            <ChevronDown />
          </label>
        ) : (
          <span>전체에서 검색</span>
        )}
      </div>
      {Array.from(groups.entries()).map(([k, g]) => (
        <article className="company" key={k} aria-labelledby={"group-" + g[0]!.key}>
          <h2 className={view === "업체" ? "company-heading" : "institution-heading"} id={"group-" + g[0]!.key}>
            {view === "업체" ? <Building2 aria-hidden="true" /> : <Landmark aria-hidden="true" />}
            <span>{view === "업체" ? g[0]!.company || "업체명 미등록" : k}</span>
            <small>{g.length}건</small>
          </h2>
          {g.map((w) => (
            <button key={w.key} className="work" id={"record-" + w.key} onClick={() => go(w)}>
              <div>
                {view === "업체" ? (
                  <b>
                    {w.institution || "진행 등록"}
                    {w.product ? " · " + w.product : ""}
                  </b>
                ) : (
                  <>
                    <b className="company-in-row">
                      <Building2 aria-hidden="true" />
                      <span>{w.company || "업체명 미등록"}</span>
                    </b>
                    {w.product && <span className="row-product">{w.product}</span>}
                  </>
                )}
                <span className="note">
                  {w.done ? (
                    (w.s.수납일 ? md(w.s.수납일) : "날짜 미입력") + " · 수납 " + won(w.s.수납액)
                  ) : w.todo ? (
                    <>
                      <Clock3 />
                      {w.todo.제목}
                    </>
                  ) : (
                    w.s.현황 || "진행 내용 입력"
                  )}
                </span>
              </div>
              <aside>
                {w.muted ? (
                  <em>해지</em>
                ) : w.done ? (
                  <em className="ok">수납완료</em>
                ) : w.activityKind === "todo" ? (
                  <em className={w.activityDate < iso() ? "late" : ""}>
                    {w.activityDate === iso() ? "오늘" : w.activityLabel}
                  </em>
                ) : (
                  <em>{w.s.진행률 || "시작"}</em>
                )}
                <ChevronRight />
              </aside>
            </button>
          ))}
        </article>
      ))}
      {!shown.length && !loading && (
        <div className="empty">
          <Search />
          <h2>{q ? "일치하는 기록이 없어요" : "표시할 진행건이 없어요"}</h2>
          <button
            className="link"
            onClick={() => {
              setQuery("");
              setFilter("전체");
            }}
          >
            전체 목록 보기
          </button>
        </div>
      )}
      <button className="register" onClick={() => full(null)}>
        <BriefcaseBusiness />
        업체 추가 및 관리 <ChevronRight />
      </button>
    </div>
  );
}

export function useRecordView() {
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(false),
    [full, showFull] = useState(false);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setPhone(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return { phone, full, showFull, editing, setEditing };
}
export const countCompanyWorks = (entries: CompanyWorkItem[]) =>
  entries.reduce((sum, item) => sum + (item.hasProgress ? item.works.length : 1), 0);
export const pair = (places: number, works: number) =>
  places.toLocaleString("ko-KR") + "곳 · " + works.toLocaleString("ko-KR") + "건";
