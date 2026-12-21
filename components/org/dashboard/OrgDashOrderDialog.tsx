/**
 * 「내 화면 순서」 창(ADR-0046 현황 탭) — 구역마다 보이기 스위치, 한 칸 위·아래, PC 는 끌어 놓기도.
 * 저장하면 이 기기(localStorage)에만 남는다. 「처음 순서로」는 창 안에서만 되돌리고 저장을 눌러야 바뀐다.
 */
"use client";

import { useState } from "react";
import AppDialog, { AppDialogClose } from "@/components/ui/AppDialog";
import {
  defaultSectionPrefs,
  dropSection,
  moveSection,
  ORG_DASH_SECTIONS,
  type OrgDashSectionId,
  type OrgDashSectionPrefs,
} from "@/util/org-dashboard";
import { Chevron, FOCUS } from "./parts";

const LABEL = Object.fromEntries(ORG_DASH_SECTIONS.map((s) => [s.id, s.label])) as Record<OrgDashSectionId, string>;
const MOVE = `grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent ${FOCUS}`;

export default function OrgDashOrderDialog({
  prefs,
  onSave,
  onClose,
}: {
  prefs: OrgDashSectionPrefs;
  onSave: (p: OrgDashSectionPrefs) => void;
  onClose: () => void;
}) {
  const [order, setOrder] = useState(prefs.order);
  const [hidden, setHidden] = useState(prefs.hidden);
  const [drag, setDrag] = useState<OrgDashSectionId | null>(null);
  const [over, setOver] = useState<OrgDashSectionId | null>(null);
  const dirty = order.join() !== prefs.order.join() || [...hidden].sort().join() !== [...prefs.hidden].sort().join();
  const toggle = (id: OrgDashSectionId) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]));

  return (
    <AppDialog onClose={onClose} labelledBy="org-dash-order-title" dirty={dirty} size="md" className="bg-white p-4 pb-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="org-dash-order-title" className="ml-1 text-lg font-bold text-slate-900">
          내 화면 순서
        </h2>
        <AppDialogClose aria-label="닫기" className={MOVE}>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </AppDialogClose>
      </div>
      <ol className="mt-3 flex flex-col gap-1.5">
        {order.map((id, i) => {
          const off = hidden.includes(id);
          const moving = drag === id;
          return (
            <li
              key={id}
              draggable
              onDragStart={(e) => {
                setDrag(id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (drag && drag !== id) {
                  e.preventDefault();
                  setOver(id);
                }
              }}
              onDragLeave={() => setOver((o) => (o === id ? null : o))}
              onDragEnd={() => {
                setDrag(null);
                setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (drag && drag !== id) setOrder((o) => dropSection(o, drag, id));
                setDrag(null);
                setOver(null);
              }}
              className={`flex min-h-14 items-center gap-2 rounded-xl border py-1 pl-1 pr-2 ${moving ? "border-blue-700 bg-blue-50 opacity-60" : over === id ? "border-blue-700 bg-white" : off ? "border-slate-200 bg-slate-50" : "border-slate-200 bg-white"}`}
            >
              <span aria-hidden="true" className={`hidden h-11 w-8 shrink-0 cursor-grab place-items-center pc:grid ${moving ? "text-blue-700" : "text-slate-400"}`}>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                  {[6, 12, 18].flatMap((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.5} />))}
                </svg>
              </span>
              <span className={`min-w-0 flex-1 pl-2 text-sm font-bold pc:pl-0 ${off ? "text-slate-500" : "text-slate-900"}`}>
                {LABEL[id]}
                {off && <span className="ml-1.5 text-xs font-medium">숨김</span>}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={!off}
                aria-label={`${LABEL[id]} 보이기`}
                onClick={() => toggle(id)}
                className={`relative h-7 w-11 shrink-0 rounded-full transition-colors duration-150 motion-reduce:transition-none ${off ? "bg-slate-300" : "bg-blue-700"} ${FOCUS}`}
              >
                <span aria-hidden="true" className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform duration-150 motion-reduce:transition-none ${off ? "left-1" : "left-1 translate-x-4"}`} />
              </button>
              <button type="button" aria-label={`${LABEL[id]} 위로`} disabled={i === 0} onClick={() => setOrder((o) => moveSection(o, id, -1))} className={MOVE}>
                <Chevron dir="up" />
              </button>
              <button type="button" aria-label={`${LABEL[id]} 아래로`} disabled={i === order.length - 1} onClick={() => setOrder((o) => moveSection(o, id, 1))} className={MOVE}>
                <Chevron dir="down" />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            const d = defaultSectionPrefs();
            setOrder(d.order);
            setHidden(d.hidden);
          }}
          className={`min-h-11 rounded-lg px-2 text-xs font-bold text-blue-700 hover:bg-blue-50 ${FOCUS}`}
        >
          처음 순서로
        </button>
        <div className="flex gap-2">
          <AppDialogClose className={`min-h-11 rounded-lg border border-slate-400 bg-white px-4 text-sm font-bold text-slate-900 hover:bg-slate-50 ${FOCUS}`}>취소</AppDialogClose>
          <button
            type="button"
            onClick={() => onSave({ order, hidden })}
            className={`min-h-11 rounded-lg bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800 ${FOCUS}`}
          >
            저장
          </button>
        </div>
      </div>
    </AppDialog>
  );
}
