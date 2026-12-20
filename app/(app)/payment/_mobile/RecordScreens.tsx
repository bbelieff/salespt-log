import DateField from "@/components/ui/DateInputCustom";
import Money from "@/components/ui/MoneyInput";
import { CheckCircle2, ChevronRight, ArrowRight, History, SquarePen, Undo2, Coins } from "lucide-react";
import { iso } from "./model";
import { Sign, Origin, PlanFields, Header, Blank } from "./RecordParts";
import { Threads } from "./RecordHistory";
import type { WorkspaceState } from "./useWorkspace";

export function RecordScreens({ ui }: { ui: WorkspaceState }) {
  const {
    screen,
    setModal,
    receipt,
    view,
    setView,
    drafts,
    work,
    owner,
    busy,
    item,
    isAttach,
    isMemo,
    move,
    isCompose,
    nextSlot,
    draftKey,
    d,
    update,
    go,
    home,
    startTask,
    detail,
    journal,
    attach,
    undo,
    traceLogs,
    tr,
    log,
    label,
  } = ui;
  return (
    <>
      {isCompose && (
        <>
          <Header caption="진행건" back={home} />
          <Origin work={work} />
          <div className="surface edit">
            <h1>{label}</h1>
            {isAttach && item && <p className="prior">{item.title}에서 이어짐</p>}
            <fieldset disabled={busy}>
              {isMemo ? (
                <>
                  <label htmlFor="resultText">진행건 메모</label>
                  <textarea
                    id="resultText"
                    name="resultText"
                    rows={5}
                    maxLength={300}
                    value={d.text}
                    onChange={(e) => update({ text: e.target.value })}
                  />
                </>
              ) : (
                <PlanFields value={d} change={update} attached={isAttach} />
              )}
              {move && (
                <>
                  <label htmlFor="reason">변경 사유 (선택)</label>
                  <textarea
                    id="reason"
                    value={d.reason}
                    rows={2}
                    maxLength={300}
                    onChange={(e) => update({ reason: e.target.value })}
                  />
                </>
              )}
            </fieldset>
            {drafts[draftKey] && (
              <button className="discard" disabled={busy} onClick={() => setModal("discard")}>
                작성 내용 지우기
              </button>
            )}
          </div>
        </>
      )}
      {screen === "case" && (
        <>
          <Header back={() => go("list")} caption="진행건 목록" />
          <div className="where">
            <strong>{owner.name}</strong>
          </div>
          <div className="surface edit">
            <h1 className="newCaseTitle">
              <Sign num={nextSlot} />
              진행건 추가
            </h1>
            <label htmlFor="bank">진행기관</label>
            <input
              id="bank"
              value={d.bank}
              placeholder="예) 중진공"
              maxLength={45}
              onChange={(e) => update({ bank: e.target.value })}
            />
            <label htmlFor="product">진행상품</label>
            <input
              id="product"
              maxLength={90}
              value={d.product}
              placeholder="예) 혁신성장자금"
              onChange={(e) => update({ product: e.target.value })}
            />
          </div>
        </>
      )}
      {screen === "status" && (
        <>
          <Header back={home} caption="진행건" />
          <Origin work={work} />
          <div className="surface edit stage">
            <h1>진행률</h1>
            <p className="hint">이 진행건의 진행률만 변경됩니다.</p>
            <fieldset disabled={busy}>
              <div className="steps">
                {[0, 20, 40, 60, 80, 100].map((n) => (
                  <button aria-pressed={d.pct === n} key={n} onClick={() => update({ pct: n, pay: n === 100 && d.pay })}>
                    {n}%
                  </button>
                ))}
              </div>
              {d.pct === 100 ? (
                <>
                  <button className="more" aria-expanded={d.pay} onClick={() => update({ pay: !d.pay })}>
                    <Coins />
                    {d.pay ? "수납 입력 취소" : work.amount ? "수납 내역 수정" : "수납 기록 추가"}
                  </button>
                  {d.pay && (
                    <div className="payment">
                      <label htmlFor="approved">승인금액 (선택)</label>
                      <Money id="approved" value={d.approved} placeholder="원" onChange={(approved) => update({ approved })} />
                      <label htmlFor="amount">수납액</label>
                      <Money id="amount" value={d.amount} placeholder="원" onChange={(amount) => update({ amount })} />
                      <label htmlFor="paid">수납일</label>
                      <DateField id="paid" max={iso()} value={d.paid} ariaLabel="수납일" onChange={(paid) => update({ paid })} />
                    </div>
                  )}
                </>
              ) : (
                <p className="hint">진행률이 100%가 되면 수납을 기록할 수 있어요.</p>
              )}
            </fieldset>
          </div>
        </>
      )}
      {screen === "history" && (
        <>
          <Header
            back={home}
            caption="진행건"
            right={
              view === "chain" ? (
                <button onClick={journal}>전체 기록</button>
              ) : (
                <button onClick={() => go("memo")}>
                  <SquarePen />
                  별도 기록
                </button>
              )
            }
          />
          <Origin work={work} />
          <div className="surface journal">
            <h1>{view === "chain" ? "연결 내역" : "기록 내역"}</h1>
            {item && (
              <section className="sourceInfo">
                <div>{item.done ? "완료한 할 일" : "남은 할 일"}</div>
                <b>{item.title}</b>
                <button className="inline" onClick={() => (item.done ? attach(item) : startTask(item))}>
                  {item.done ? "다음 할 일 연결" : "이어서 기록"}
                  <ArrowRight />
                </button>
              </section>
            )}
            {view !== "chain" && (
              <div className="modes" role="group" aria-label="보기 방식">
                <button aria-pressed={view === "group"} onClick={() => setView("group")}>
                  할 일별
                </button>
                <button aria-pressed={view === "all"} onClick={() => setView("all")}>
                  시간순
                </button>
              </div>
            )}
            {view === "group" ? (
              <Threads work={work} focus={detail} select={startTask} />
            ) : !traceLogs.length ? (
              <Blank>
                {view === "chain" ? "아직 이 할 일에 연결된 기록이 없어요." : "기록을 남기면 여기에 시간순으로 쌓여요."}
              </Blank>
            ) : (
              <div className="entries">
                {[...traceLogs].reverse().map((l) => tr(l, { attach: item?.id === l.task ? null : attach }))}
              </div>
            )}
          </div>
        </>
      )}
      {screen === "receipt" && receipt && (
        <>
          <Header
            back={home}
            caption="진행건"
            right={
              <button onClick={journal}>
                <History />
                기록 내역
              </button>
            }
          />
          <div className="surface saved">
            <div className="row">
              <CheckCircle2 />
              <h1 role="status">{receipt.title}</h1>
            </div>
            <Origin work={work} />
            {log ? tr(log, { attach: null }) : <p>{receipt.request.draft.text || "저장한 내용을 기록 내역에서 확인하세요."}</p>}
            <div className="row spread savedBtns">
              <button className="light" disabled={busy} onClick={undo}>
                <Undo2 />
                저장 취소
              </button>
              {receipt.request.task?.id && (
                <button className="inline" onClick={() => detail(receipt.request.task!.id)}>
                  연결 내역
                  <ChevronRight />
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
