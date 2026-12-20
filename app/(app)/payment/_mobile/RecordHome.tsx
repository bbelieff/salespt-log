import DateField from "@/components/ui/DateInputCustom";
import { CalendarDays, CheckCircle2, ChevronDown, Plus, ArrowUpRight } from "lucide-react";
import { InfoSections } from "./CompanyFields";
import { iso } from "./model";
import { Time, CaseLabel } from "./RecordParts";
import { ReadingContext } from "./RecordHistory";
import { CompanyTitle, CompanyProfile } from "./CompanyPanel";
import type { WorkspaceState } from "./useWorkspace";
import { RoadmapNote, CaseMemo } from "./CaseNotes";

export function RecordHome({ ui }: { ui: WorkspaceState }) {
  const {
    props,
    companies,
    screen,
    modal,
    setModal,
    receipt,
    body,
    pane,
    previous,
    sync,
    err,
    work,
    selectedCompany,
    owner,
    book,
    busy,
    tid,
    item,
    lastDone,
    d,
    choosing,
    remembered,
    hasDraft,
    update,
    go,
    setCase,
    addCase,
    memos,
    journal,
    attach,
    enterFull,
    undo,
  } = ui;
  return (
    <>
      {screen === "home" && (
        <>
          <div className="companyDock">
            <div className="companyScope" data-record-open={previous ? "next" : "list"}>
              <CompanyTitle
                companies={companies}
                owner={selectedCompany}
                busy={busy}
                find={choosing}
                choose={(co) => setCase(remembered(co).id, pane)}
                back={() => go("list")}
                more={pane === "record" ? () => setModal("actions") : null}
              />
            </div>
            {pane === "record" && <RoadmapNote key={owner.id} cp={owner.cp} save={props.save} disabled={busy} />}
            {pane === "info" && <InfoSections book={book} companyId={work.companyId} main={body} />}
          </div>
          {pane === "record" && (
            <div className="currentCase">
              {selectedCompany.entries.length > 1 ? (
                <button
                  className="caseTitle"
                  disabled={busy}
                  onClick={() => setModal("switch")}
                  aria-label="진행건 바꾸기"
                  aria-haspopup="dialog"
                >
                  <CaseLabel work={work} />
                  <ChevronDown />
                </button>
              ) : (
                <CaseLabel work={work} />
              )}
              <div className="progressRead">
                <span>
                  진행률 <b>{work.pct}%</b>
                </span>
                <div className="progressLine" aria-hidden="true">
                  <i style={{ width: work.pct + "%" }} />
                </div>
              </div>
            </div>
          )}
          {pane === "info" ? (
            <CompanyProfile book={book} owner={selectedCompany} work={work} open={setCase} hasDraft={hasDraft} />
          ) : (
            <div className="surface oneStep" id="panel-record" role="tabpanel" aria-labelledby="tab-record">
              {receipt?.inline && (
                <div className="oneNotice">
                  <span role="status">
                    <span className="motion-icon" data-record-saved={receipt.first ? "first" : "repeat"}>
                      {receipt.first && (
                        <span aria-hidden className="motion-drops">
                          {Array.from({ length: 14 }, (_, i) => (
                            <i key={i} style={{ rotate: (i * 360) / 14 + "deg" }} />
                          ))}
                        </span>
                      )}
                      <CheckCircle2 />
                    </span>
                    {receipt.title}
                  </span>
                  <button type="button" disabled={busy} onClick={undo}>
                    저장 취소
                  </button>
                </div>
              )}
              {err && !sync.failure && !modal && !item && <p role="alert">{err}</p>}
              {work.bank && !work.original.muted && (
                <CaseMemo key={work.id} cp={owner.cp} slot={work.slot} save={props.save} disabled={busy} />
              )}
              <ReadingContext work={work} current={item} lastDone={lastDone} journal={journal} memos={memos} busy={busy} />
              {props.loading ? (
                <p role="status">할 일을 불러오는 중…</p>
              ) : props.taskError ? (
                <p role="alert">
                  할 일을 불러오지 못했어요.{" "}
                  <button className="inline" onClick={props.retryTasks}>
                    다시 시도
                  </button>
                </p>
              ) : work.original.muted || item?.ambiguous ? (
                <button className="inline" onClick={() => enterFull(true)}>
                  {item?.ambiguous ? "진행건 연결 확인" : "종료한 계약 보기"}
                  <ArrowUpRight />
                </button>
              ) : !work.bank && !item ? (
                <button className="inline" onClick={() => addCase(owner.id)}>
                  <Plus />
                  진행건 추가
                </button>
              ) : item ? (
                <fieldset disabled={busy}>
                  <div className="currentFocus">
                    <div className="row spread oneTitle">
                      <span>현재 할 일</span>
                      {item.date && (
                        <button className="whenButton" onClick={() => go("move", tid)} aria-label="일정 변경">
                          <Time row={item} />
                        </button>
                      )}
                    </div>
                    <h2 className="nowTitle" key={item.id} data-record-open={receipt?.batch.next === item.id ? "next" : undefined}>
                      {item.title}
                    </h2>
                  </div>
                  <label htmlFor="resultText" className="resultLabel">
                    처리 결과
                  </label>
                  <textarea
                    id="resultText"
                    name="resultText"
                    autoComplete="off"
                    rows={3}
                    maxLength={300}
                    placeholder="어떻게 처리했나요?"
                    value={d.text}
                    onChange={(e) => update({ text: e.target.value })}
                  />
                  <div className="nextStep">
                    <label htmlFor="nextTitle">
                      다음 할 일 <span>(선택)</span>
                    </label>
                    <input
                      name="nextTitle"
                      id="nextTitle"
                      autoComplete="off"
                      maxLength={100}
                      placeholder="이어서 할 일이 있으면 적어 주세요"
                      value={d.nextTitle || ""}
                      onChange={(e) =>
                        update({
                          nextTitle: e.target.value,
                          ...(!e.target.value.trim() ? { scheduled: false, nextDate: "", nextTime: "" } : {}),
                        })
                      }
                    />
                    {d.nextTitle?.trim() && (
                      <>
                        <button
                          type="button"
                          className="inline chooseDay"
                          aria-expanded={!!d.scheduled}
                          onClick={() => update({ scheduled: !d.scheduled })}
                        >
                          <CalendarDays />
                          {d.scheduled ? "일정 빼기" : "일정 지정"}
                        </button>
                        {d.scheduled && (
                          <div className="dates">
                            <DateField
                              ariaLabel="다음 할 일 날짜"
                              id="nextDate"
                              min={iso()}
                              compact
                              value={d.nextDate || ""}
                              onChange={(nextDate) => update({ nextDate })}
                            />
                            <input
                              aria-label="다음 할 일 시각 (선택)"
                              type="time"
                              value={d.nextTime || ""}
                              onChange={(e) => update({ nextTime: e.target.value })}
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </fieldset>
              ) : (
                <div className="idle">
                  <CheckCircle2 />
                  <h2>{lastDone ? "지금은 남은 할 일이 없어요" : "첫 할 일을 등록해 주세요"}</h2>
                  {lastDone ? (
                    <button className="inline" onClick={() => attach(lastDone)}>
                      <Plus />
                      다음 할 일 연결
                    </button>
                  ) : (
                    <button className="inline" onClick={() => go("new")}>
                      <Plus />할 일 추가
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
