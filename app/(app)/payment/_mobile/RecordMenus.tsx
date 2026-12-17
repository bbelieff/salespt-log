import {
  CalendarDays,
  Check,
  ChevronRight,
  Plus,
  History,
  SquarePen,
  SlidersHorizontal,
  Layers3,
  Pencil,
  ArrowUpRight,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Landmark,
} from "lucide-react";
import { CaseLabel, Popup } from "./RecordParts";
import { SwitchCompany } from "./CompanyPanel";
import type { WorkspaceState } from "./useWorkspace";

export function RecordMenus({ ui }: { ui: WorkspaceState }) {
  const {
    props,
    companies,
    cid,
    modal,
    setModal,
    pane,
    previous,
    sync,
    err,
    guard,
    work,
    selectedCompany,
    owner,
    book,
    busy,
    opened,
    tid,
    item,
    note,
    abandon,
    hideChooser,
    remembered,
    hasDraft,
    update,
    go,
    home,
    setCase,
    startTask,
    journal,
    clear,
    enterFull,
    save,
    blocked,
    setErr,
  } = ui;
  return (
    <>
      {modal === "companies" && (
        <SwitchCompany
          book={book}
          companies={companies}
          previous={previous}
          owner={selectedCompany}
          remembered={remembered}
          hasDraft={hasDraft}
          select={(id) => setCase(id, pane)}
          onClose={hideChooser}
        />
      )}
      {modal === "actions" && (
        <Popup title={work.company} onClose={() => setModal("")}>
          <div className="actionMenu">
            {item && !item.ambiguous && !blocked && (
              <button onClick={() => setModal("note")}>
                <Pencil />
                중간 기록
              </button>
            )}
            {item && !item.ambiguous && !blocked && (
              <button onClick={() => go("move", tid)}>
                <CalendarDays />
                일정 변경
              </button>
            )}
            <button onClick={journal}>
              <History />
              기록 내역
            </button>
            <button onClick={() => go("memo")}>
              <SquarePen />
              별도 기록
            </button>
            <button disabled={blocked} onClick={() => go("status")}>
              <SlidersHorizontal />
              진행률·수납 <small>{work.pct}%</small>
            </button>
            <button onClick={() => setModal("extras")}>
              <Layers3 />
              다른 할 일{opened.length > 1 ? " " + (opened.length - 1) + "개" : ""}
              <ChevronRight />
            </button>
            <button onClick={() => enterFull(true)}>
              <ArrowUpRight />
              업체 상세
            </button>
          </div>
        </Popup>
      )}
      {modal === "note" && !sync.failure && (
        <Popup
          title="중간 기록"
          onClose={() => {
            setErr("");
            setModal("");
          }}
        >
          <p>지금 할 일은 그대로 유지됩니다.</p>
          <textarea
            id="noteText"
            aria-label="진행 중인 내용"
            rows={3}
            maxLength={300}
            placeholder="어디까지 진행했나요?"
            value={note.text}
            disabled={busy}
            onChange={(e) => update({ text: e.target.value }, true)}
          />
          {err && <p role="alert">{err}</p>}
          <button className="prime" disabled={busy} onClick={() => save(true)}>
            중간 기록 저장
          </button>
        </Popup>
      )}
      {modal === "extras" && (
        <Popup title="다른 할 일" onClose={() => setModal("")}>
          {opened
            .filter((t) => t.id !== tid)
            .map((t) => (
              <button className="switchCase" key={t.id} onClick={() => startTask(t)}>
                {t.title}
                <ChevronRight />
              </button>
            ))}
          <button className="more" onClick={() => go("new")}>
            <Plus />
            별개의 할 일 추가
          </button>
        </Popup>
      )}
      {modal === "switch" && (
        <Popup title={work.company} onClose={() => setModal("")}>
          {selectedCompany.entries.map((c) => (
            <button
              key={c.id}
              className="switchCase"
              aria-pressed={c.id === cid}
              aria-label={"진행 " + c.slot + " " + c.bank + " " + c.product}
              onClick={() => setCase(c.id)}
            >
              <CaseLabel work={c} />
              {c.id === cid && <Check />}
            </button>
          ))}
        </Popup>
      )}
      {modal === "discard" && (
        <Popup onClose={() => setModal("")} title="작성 중인 내용을 지울까요?">
          <p>이 화면에서 작성한 초안만 지웁니다. 저장한 기록과 다른 할 일은 유지됩니다.</p>
          <button
            className="prime"
            onClick={() => {
              clear();
              home();
            }}
          >
            초안 지우기
          </button>
        </Popup>
      )}
      {modal === "setup" && (
        <Popup title="실무 메뉴" onClose={hideChooser}>
          <div className="actionMenu">
            <button onClick={() => enterFull(false)}>
              <BriefcaseBusiness />
              업체 추가 및 관리
            </button>
            <button
              onClick={() => {
                setModal("");
                guard(props.legacy);
              }}
            >
              <Landmark />
              기관별 보기·간편 기록
            </button>
            <button onClick={() => setModal("summary")}>
              <ChartNoAxesCombined />
              업무 현황
            </button>
          </div>
        </Popup>
      )}
      {modal === "summary" && (
        <Popup title="업무 현황" onClose={hideChooser}>
          {props.summary}
        </Popup>
      )}
      {sync.failure && sync.minimized && (
        <aside className="base" aria-label="미확인 저장">
          <div className="row spread">
            <strong>저장 확인이 필요해요</strong>
            <button type="button" className="inline" disabled={busy} onClick={abandon}>재시도 중단</button>
          </div>
          <p role="status">{sync.failure.request.owner.name} · 진행 {sync.failure.request.slot}</p>
          <button type="button" className="prime" disabled={busy} onClick={sync.retry}>{busy?"확인 중…":"다시 시도"}</button>
        </aside>
      )}
      {sync.failure && !sync.minimized && (
        <Popup
          title={sync.failure.reverse ? "저장 취소 확인" : "저장 확인"}
          onClose={() => {
            if (!busy) sync.minimize();
          }}
        >
          <p role="alert">{sync.err || "저장된 항목을 확인하고 있어요."}</p>
          <button type="button" className="prime" disabled={busy} onClick={sync.retry}>
            {busy ? "처리 중…" : "다시 시도"}
          </button>
        </Popup>
      )}
    </>
  );
}
