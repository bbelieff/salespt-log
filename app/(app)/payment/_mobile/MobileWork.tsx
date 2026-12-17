"use client";
import { useState } from "react";
import TopHeader from "@/components/TopHeader";
import { ArrowRight } from "lucide-react";
import { useGuardedNav } from "@/components/DirtyGuard";
import MobileRecord from "../MobileRecord";
import { InfoActions } from "./CompanyFields";
import { tone } from "./model";
import { CompanyList, Base } from "./RecordParts";
import { CompanyNav } from "./CompanyPanel";
import { useWorkspace, type Input } from "./useWorkspace";
import { RecordHome } from "./RecordHome";
import { RecordScreens } from "./RecordScreens";
import { RecordMenus } from "./RecordMenus";

import "./mobile-work.css";
import "./mobile-fields.css";
export default function MobileWork(props: Input) {
  const [legacy, showLegacy] = useState(false);
  const guard = useGuardedNav();
  if (legacy)
    return (
      <>
        <TopHeader pageEmoji="💰" pageTitle="실무/수납" />
        <button
          className="rawback"
          onClick={() =>
            guard(() => {
              props.onEditing(false);
              showLegacy(false);
            })
          }
        >
          ← 진행 기록으로 돌아가기
        </button>
        <MobileRecord {...props} />
      </>
    );
  if (!props.companies.length)
    return (
      <div role="status">
        업체 목록을 다시 확인해 주세요.<button onClick={() => props.onEditing(false)}>목록</button>
      </div>
    );
  return <Workspace {...props} legacy={() => showLegacy(true)} />;
}

function Workspace(props: Input & { legacy: () => void }) {
  const ui = useWorkspace(props);
  const {
    companies,
    cid,
    screen,
    modal,
    setModal,
    filter,
    setFilter,
    body,
    remember,
    folded,
    setFolded,
    pane,
    sync,
    err,
    match,
    work,
    book,
    busy,
    item,
    isCompose,
    nextSlot,
    d,
    go,
    home,
    switchPane,
    selectFromDesk,
    addCase,
    save,
    blocked,
    cta,
  } = ui;
  if (screen !== "list" && !match)
    return (
      <div className="p-4" role="alert">
        업체 또는 진행건이 변경됐어요. <button onClick={() => go("list")}>목록으로 돌아가기</button>
      </div>
    );
  const nav = <CompanyNav editing={!!book.pending[work.companyId]} pane={pane} switchPane={switchPane} busy={busy} />;
  return (
    <div className="paymentStage" data-mobile-work="2.13" data-view={screen}>
      {
        <TopHeader
          pageEmoji="💰"
          pageTitle="실무/수납"
          pageNavigation={
            screen === "home" ? (
              <>
                <span className="paymentLabel flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-700">
                  <span aria-hidden="true" className="text-base leading-none">
                    💰
                  </span>
                  실무/수납
                </span>
                {nav}
              </>
            ) : undefined
          }
        />
      }
      <div className="paymentSpace">
        <div className="phoneApp" data-s={tone(nextSlot)}>
          <section className={"screen at-" + screen} aria-busy={busy} inert={busy || !!sync.failure}>
            <div className="recordBody" ref={body} tabIndex={-1} key={screen + cid}>
              <RecordHome ui={ui} />
              {screen === "list" && (
                <CompanyList
                  companies={companies}
                  filter={filter}
                  setFilter={setFilter}
                  select={selectFromDesk}
                  folded={folded}
                  setFolded={setFolded}
                  remember={remember}
                  settings={() => setModal("setup")}
                  add={addCase}
                />
              )}
              <RecordScreens ui={ui} />
            </div>
            {screen === "home" && pane === "info" && <InfoActions book={book} id={work.companyId} />}
            {screen === "home" && pane === "record" && !blocked && item && !item.ambiguous && (
              <Base onClick={() => save()} err={modal === "note" || sync.failure ? "" : err} busy={busy}>
                {d.nextTitle?.trim() ? "완료하고 다음 할 일로" : "완료하고 저장"}
              </Base>
            )}
            {isCompose && (
              <Base onClick={() => save()} busy={busy} err={err}>
                {cta}
              </Base>
            )}
            {screen === "case" && (
              <Base onClick={() => save()} busy={busy} err={err}>
                진행건 추가
              </Base>
            )}
            {screen === "status" && (
              <Base onClick={() => save()} busy={busy} disabled={!d.pay && d.pct === work.pct} err={err}>
                {d.pay ? "진행률과 수납 저장" : "진행률 저장"}
              </Base>
            )}
            {screen === "receipt" && (
              <Base onClick={home} busy={busy} err={err}>
                진행건으로 돌아가기
                <ArrowRight />
              </Base>
            )}
          </section>
          <RecordMenus ui={ui} />
        </div>
      </div>
    </div>
  );
}
