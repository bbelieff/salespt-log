import { useMemo, useState, useRef, useLayoutEffect } from "react";
import { useDirtyEntry, useGuardedNav } from "@/components/DirtyGuard";
import { firstOnPhone } from "@/components/ui/motion-once";
import { type Props } from "../MobileRecord";
import { useCompanyBook } from "./useCompanyBook";
import { directory, tBy, activeOf, makeDraft, nextSlotOf, type Draft, type Entry, type Task, type Owner, type Case } from "./model";
import { useRecordSave } from "./useRecordSave";
import type { Batch, Request } from "./changes";
import { Trace } from "./RecordHistory";
import { type Pane } from "./CompanyPanel";

type Summary = { batch: Batch; request: Request; cacheKey: string; title: string; inline: boolean; first: boolean };
export type Input = Props & { taskError: boolean; retryTasks: () => void };
export type WorkspaceState = ReturnType<typeof useWorkspace>;
export function useWorkspace(props: Input & { legacy: () => void }) {
  const [active, setActive] = useState<Record<string, string>>({});
  const companies = useMemo(() => directory(props.companies, props.todos, active), [props.companies, props.todos, active]);
  const data = [...companies.values()].flatMap((co) => co.entries);
  const [cid, setCid] = useState(""),
    [screen, setScreen] = useState("list"),
    [target, setTid] = useState("");
  const [modal, setModal] = useState(""),
    [receipt, setReceipt] = useState<Summary | null>(null);
  const [filter, setFilter] = useState(""),
    [view, setView] = useState("all");
  const body = useRef<HTMLDivElement>(null),
    remember = useRef(0);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [pane, setPane] = useState<Pane>("record"),
    [previous, setPrevious] = useState("");
  const lastCases = useRef(new Map<string, string>()),
    recordScroll = useRef(new Map<string, number>());
  const [drafts, setDrafts] = useState<Record<string, Request>>({});
  const sync = useRecordSave(props.save);
  const { lock, setErr } = sync;
  const err = sync.failure ? "" : sync.err;
  const guard = useGuardedNav();
  const match = data.find((c) => c.id === cid);
  const work = match ?? data[0]!;
  const selectedCompany = companies.get(work.companyId)!;
  const owner = selectedCompany;
  const book = useCompanyBook(screen === "home" && pane === "info" && match ? owner : undefined, companies);
  const busy = sync.busy || book.saving;
  const opened = work.tasks.filter((t) => !t.done);
  const current = activeOf(work);
  const tid = screen === "home" ? current?.id || "" : target;
  const item = tBy(work, tid);
  const isAdd = screen === "new",
    isAttach = screen === "attach",
    isMemo = screen === "memo",
    move = screen === "move";
  const isCompose = isAdd || isAttach || isMemo || move;
  const lastDone = tBy(work, [...work.logs].reverse().find((l) => l.kind === "done")?.task);
  const nextSlot = screen === "case" ? nextSlotOf(owner) : work.slot;
  const key = screen === "case" ? "case/" + owner.id : work.id + "/" + screen + "/" + tid;
  const d = drafts[key]?.draft || makeDraft(work, move, item);
  // Intermediate text never shares a draft or a navigation-save action with completion.
  const noteKey = work.id + "/interim/" + tid;
  const note = drafts[noteKey]?.draft || makeDraft(work, false, item);
  const choosing = () => {
    if (!busy) setModal("companies");
  };
  const hideChooser = () => setModal("");
  const remembered = (co: Owner) =>
    co.entries.find((c) => c.id === (co.id === work.companyId ? cid : lastCases.current.get(co.id))) || co.entries[0]!;
  const hasDraft = (c: Case) => Object.keys(drafts).some((k) => k.startsWith(c.id + "/"));
  function update(patch: Partial<Draft>, interim = false) {
    if (busy) return;
    setErr("");
    if (receipt?.inline) setReceipt(null);
    const draft = { ...(interim ? note : d), ...patch };
    const id = interim ? noteKey : key;
    setDrafts((prev) => {
      const next = { ...prev };
      if (JSON.stringify(draft) === JSON.stringify(makeDraft(work, move, item))) delete next[id];
      else next[id] = { work, owner, slot: nextSlot, task: item, screen, draft, interim };
      return next;
    });
  }
  function go(place: string, id = "") {
    if (busy) return;
    props.onEditing(place !== "list");
    setReceipt(null);
    setScreen(place);
    setTid(id);
    setErr("");
    setModal("");
  }
  function home() {
    go("home");
  }
  function rememberPosition() {
    if (screen !== "home" || !body.current) return;
    if (pane === "record") recordScroll.current.set(key, body.current.scrollTop);
    else book.position.current.set(work.companyId + book.section, body.current.scrollTop);
  }
  function switchPane(value: Pane) {
    if (busy || value === pane) return;
    rememberPosition();
    setPane(value);
  }
  function setCase(id: string, nextPane: Pane = "record") {
    if (busy) return;
    if (id === cid && screen === "home") {
      setModal("");
      switchPane(nextPane);
      return;
    }
    rememberPosition();
    const dest = data.find((c) => c.id === id)?.companyId;
    if (screen === "list") setPrevious("");
    else if (dest !== work.companyId) setPrevious(work.companyId);
    setPane(nextPane);
    setCid(id);
    home();
  }
  function selectFromDesk(id: string) {
    remember.current = body.current?.scrollTop || 0;
    setCase(id);
  }
  function addCase(id: string) {
    remember.current = body.current?.scrollTop || 0;
    setCid(companies.get(id)!.entries[0]!.id);
    setPane("record");
    go("case");
  }
  function startTask(t: Task) {
    if (t.done) {
      detail(t.id);
      return;
    }
    setActive((prev) => ({ ...prev, [cid]: t.id }));
    home();
  }
  function detail(id: string) {
    setView("chain");
    go("history", id);
  }
  function memos() {
    setView("all");
    go("history");
  }
  function journal() {
    setView("group");
    go("history");
  }
  function attach(t: Task) {
    go("attach", t.id);
  }
  function clear(id = key) {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }
  function enterFull(single: boolean) {
    if (!busy) {
      setModal("");
      guard(() => props.full(single ? work.original : null));
    }
  }
  useLayoutEffect(() => {
    if (!body.current) return;
    const main = body.current,
      dock = main.querySelector<HTMLElement>(".companyDock");
    if (screen === "home") lastCases.current.set(work.companyId, cid);
    const top =
      screen === "list"
        ? remember.current
        : screen !== "home"
          ? 0
          : pane === "record"
            ? recordScroll.current.get(key) || 0
            : book.position.current.get(work.companyId + book.section) || 0;
    main.scrollTop = top;
    if (screen !== "list") main.focus({ preventScroll: true });
    if (!dock || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const compact =
        Array.from(dock.children).reduce((sum, el) => sum + el.getBoundingClientRect().height, 0) > main.clientHeight * 0.39;
      dock.classList.toggle("compact", compact);
      main.style.scrollPaddingTop = (compact ? dock.firstElementChild! : dock).getBoundingClientRect().height + 5 + "px";
    });
    for (const child of dock.children) observer.observe(child);
    observer.observe(main);
    return () => observer.disconnect();
  }, [screen, cid, tid, pane, key, book.position, book.section, work.companyId]);

  function save(interim = false) {
    if (busy || sync.failure) return;
    const cacheKey = interim ? noteKey : key;
    const request: Request = { work, owner, slot: nextSlot, task: item, screen, draft: interim ? note : d, interim };
    void sync.start(request, (batch) => {
      clear(cacheKey);
      setModal("");
      setErr("");
      recordScroll.current.delete(key);
      if (screen === "case") {
        setFilter("");
        remember.current = 0;
        setFolded({});
        setCid(owner.id + "/" + nextSlot);
        setScreen("home");
        setTid("");
        return;
      }
      if (batch.next) setActive((prev) => ({ ...prev, [cid]: batch.next! }));
      const inline = screen === "home" || isAdd || isAttach || move;
      setScreen(inline ? "home" : "receipt");
      setTid("");
      if (body.current) body.current.scrollTop = 0;
      setReceipt({ batch, request, title: batch.title, inline, cacheKey, first: firstOnPhone("record") });
    });
  }
  function undo() {
    if (!receipt || busy) return;
    const { batch, request, cacheKey } = receipt;
    void sync.start(
      request,
      () => {
        setActive((prev) => ({ ...prev, [cid]: request.task?.id || "" }));
        setDrafts((prev) => ({ ...prev, [cacheKey]: request }));
        setReceipt(null);
        setScreen(request.screen);
        if (request.interim) setModal("note");
        setTid(request.task?.id || "");
      },
      batch,
    );
  }
  function abandon() {
    const job = sync.failure;
    if (!job || busy || !window.confirm("이 작업의 재시도를 중단하고 미확인 초안을 지울까요? 이미 저장된 내용은 남습니다.")) return;
    for (const [id, req] of Object.entries(drafts)) {
      if (req.draft === job.request.draft) clear(id);
    }
    sync.dismiss();
    props.retryTasks();
    go("list");
  }
  const dirty = Object.keys(drafts).length > 0 || !!sync.failure;
  useDirtyEntry(
    "phone-work",
    dirty,
    async () => {
      if (sync.failure || lock.current) throw Error("저장 상태를 먼저 확인해 주세요.");
      for (const [id, req] of Object.entries(drafts)) {
        if (!(await sync.start(req, () => clear(id)))) throw Error("작성 중인 진행건을 확인해 주세요.");
      }
    },
    () => {
      if (!lock.current) setDrafts({});
    },
    "진행 기록",
  );
  const group = new Set<string>();
  if (item) {
    let cur: Task | undefined = item;
    while (cur && !group.has(cur.id)) {
      group.add(cur.id);
      cur = tBy(work, cur.parent);
    }
    const queue = [item.id];
    while (queue.length) {
      const root = queue.pop()!;
      for (const t of work.tasks)
        if (t.parent === root && !group.has(t.id)) {
          group.add(t.id);
          queue.push(t.id);
        }
    }
  }
  const traceLogs = work.logs.filter((l) => view !== "chain" || group.has(l.task));
  const tr = (log: Entry, props: { attach: ((task: Task) => void) | null }) => (
    <Trace key={log.id} log={log} work={work} select={startTask} focus={detail} {...props} />
  );
  const log = work.logs.find((l) => l.id === receipt?.batch.log);
  const blocked = work.original.muted || props.taskError || props.loading;
  const cta = isAdd ? "할 일 추가" : isMemo ? "기록 저장" : isAttach ? "다음 할 일 연결" : "변경한 일정 저장";
  const label = move
    ? "일정 변경"
    : screen === "new"
      ? "새 할 일"
      : isMemo
        ? "별도 기록"
        : isAttach
          ? "다음 할 일 연결"
          : screen === "case"
            ? "진행건 추가"
            : "진행률과 수납";
  return {
    props,
    companies,
    cid,
    screen,
    modal,
    setModal,
    receipt,
    filter,
    setFilter,
    view,
    setView,
    body,
    remember,
    folded,
    setFolded,
    pane,
    previous,
    drafts,
    sync,
    err,
    guard,
    match,
    work,
    selectedCompany,
    owner,
    book,
    busy,
    opened,
    tid,
    item,
    isAttach,
    isMemo,
    move,
    isCompose,
    lastDone,
    nextSlot,
    draftKey: key,
    d,
    note,
    abandon,
    choosing,
    hideChooser,
    remembered,
    hasDraft,
    update,
    go,
    home,
    switchPane,
    setCase,
    selectFromDesk,
    addCase,
    startTask,
    detail,
    memos,
    journal,
    attach,
    clear,
    enterFull,
    save,
    undo,
    traceLogs,
    tr,
    log,
    blocked,
    cta,
    label,
    setErr,
  };
}
