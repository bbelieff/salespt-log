/**
 * 「챙길 사람」·「사람별」 구역(ADR-0046 현황 탭). 사람을 누르면 그 사람 기록을 보기 전용 새 탭으로 연다(onOpen).
 * 사람별 = PC 표(열 머리 눌러 정렬, 맨 아래 합계) · 폰 카드(정렬은 고르기 상자). 연결 전 사람은 0으로 두고 누를 수 없다.
 */
"use client";

import { useMemo, useState } from "react";
import { formatCount, formatMoneyCompact } from "@/lib/format/money";
import type { OrgDashPerson } from "@/types";
import {
  careDetailText,
  careList,
  careReasonText,
  lastRecordLabel,
  pct,
  SORT_LABEL,
  sortPeople,
  sumFunnel,
  sumRevenue,
  thisWeekCount,
  type OrgDashSortKey,
} from "@/util/org-dashboard";
import { Avatar, canOpen, Chevron, FOCUS, PersonTags, Section } from "./parts";

type Open = (p: OrgDashPerson) => void;

const CARE_PREVIEW = 6;

export function OrgDashCare({ people, today, onOpen }: { people: OrgDashPerson[]; today: string; onOpen: Open }) {
  const [all, setAll] = useState(false);
  const items = useMemo(() => careList(people, today), [people, today]);
  const shown = all ? items : items.slice(0, CARE_PREVIEW);
  return (
    <Section
      id="org-dash-care"
      title={
        <>
          챙길 사람 <span className={`tabular-nums ${items.length ? "text-red-700" : "text-slate-500"}`}>{items.length}</span>
        </>
      }
    >
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">지금은 없어요.</p>
      ) : (
        <ul className="mt-3 grid gap-2 pc:grid-cols-2 wide:grid-cols-3">
          {shown.map(({ person: p, reasons }) => {
            const first = reasons[0]!;
            const bad = first.kind !== "openMeetings";
            return (
              <li key={p.key} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpen(p)}
                  className={`flex w-full items-center gap-2 rounded-xl border border-slate-200 p-3 text-left hover:border-blue-700 ${FOCUS}`}
                >
                  <Avatar name={p.name} bad={bad} />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm font-bold text-slate-900">{p.name}</b>
                    <span className={`block text-xs font-bold ${bad ? "text-red-700" : "text-slate-900"}`}>{careReasonText(first)}</span>
                    <span className="block truncate text-xs tabular-nums text-slate-600">{careDetailText({ person: p, reasons })}</span>
                  </span>
                  <Chevron className="h-5 w-5 shrink-0 text-slate-500" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > CARE_PREVIEW && (
        <button type="button" onClick={() => setAll((v) => !v)} className={`mt-2 min-h-11 rounded-lg px-2 text-xs font-bold text-blue-700 hover:bg-blue-50 ${FOCUS}`}>
          {all ? "접기" : `${items.length - CARE_PREVIEW}명 더 보기`}
        </button>
      )}
    </Section>
  );
}

const COLS: { key: OrgDashSortKey; label: string }[] = [
  { key: "db", label: "DB" },
  { key: "done", label: "미팅 완료" },
  { key: "contract", label: "계약" },
  { key: "rate", label: "계약률" },
  { key: "revenue", label: "매출" },
  { key: "week", label: "이번 주 미팅" },
  { key: "last", label: "마지막 기록" },
];

const rateText = (n: number, d: number) => {
  const r = pct(n, d);
  return r === null ? "—" : `${r}%`;
};

function RevenueBar({ value, max, bar = "min-w-0 flex-1" }: { value: number; max: number; bar?: string }) {
  const w = max > 0 && value > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <span className={`h-2 overflow-hidden rounded bg-green-100 ${bar}`}>
        <span className="block h-full rounded bg-green-700" style={{ width: `${w}%` }} />
      </span>
      <b className="min-w-14 whitespace-nowrap text-right font-bold tabular-nums text-slate-900">{formatMoneyCompact(value)}</b>
    </div>
  );
}

function NameCell({ p, meKey, onOpen }: { p: OrgDashPerson; meKey: string; onOpen: Open }) {
  const sub = [p.department || "부서 없음", p.isManager ? "관리자" : "", p.connected ? "" : "연결 전"].filter(Boolean).join(" · ");
  return (
    <>
      {canOpen(p) ? (
        <button type="button" onClick={() => onOpen(p)} className={`break-words rounded text-left text-sm font-bold text-slate-900 hover:text-blue-700 hover:underline ${FOCUS}`}>
          {p.name}
        </button>
      ) : (
        <span className="break-words text-sm font-bold text-slate-600">{p.name}</span>
      )}
      <PersonTags p={p} meKey={meKey} />
      <span className="block text-xs text-slate-600">{sub}</span>
    </>
  );
}

export function OrgDashPeopleSection({
  people,
  meKey,
  today,
  scopeLabel,
  onOpen,
}: {
  people: OrgDashPerson[];
  meKey: string;
  today: string;
  scopeLabel: string;
  onOpen: Open;
}) {
  const [sort, setSort] = useState<{ key: OrgDashSortKey; desc: boolean }>({ key: "revenue", desc: true });
  const rows = useMemo(() => sortPeople(people, sort.key, sort.desc, today), [people, sort, today]);
  const total = sumFunnel(people);
  const revenue = sumRevenue(people);
  const maxRev = Math.max(0, ...people.map((p) => p.revenue));
  const week = people.reduce((s, p) => s + thisWeekCount(p), 0);
  const toggle = (key: OrgDashSortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "name" }));
  const phoneSort = `${sort.key}:${sort.desc ? "d" : "a"}`;

  return (
    <Section
      id="org-dash-people"
      title="사람별"
      flush
      aside={
        <label className="flex items-center gap-1 pc:hidden">
          <span className="sr-only">정렬</span>
          <select
            value={phoneSort}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(":");
              setSort({ key: key as OrgDashSortKey, desc: dir === "d" });
            }}
            className={`min-h-11 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-blue-700 ${FOCUS}`}
          >
            {(["revenue", "contract", "done", "db", "week", "last"] as const).map((k) => (
              <option key={k} value={`${k}:d`}>
                {SORT_LABEL[k]} {k === "last" ? "최근 순" : "많은 순"}
              </option>
            ))}
            <option value="name:a">이름 순</option>
          </select>
        </label>
      }
    >
      {/* PC 표 */}
      <div className="mt-3 hidden overflow-x-auto pc:block">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" aria-sort={sort.key === "name" ? (sort.desc ? "descending" : "ascending") : undefined} className="border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-xs font-medium text-slate-600">
                <button type="button" onClick={() => toggle("name")} className={`inline-flex min-h-8 items-center gap-1 rounded ${FOCUS}`}>
                  이름
                </button>
              </th>
              {COLS.map((c) => {
                const on = sort.key === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={on ? (sort.desc ? "descending" : "ascending") : undefined}
                    className={`whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-right text-xs ${on ? "font-bold" : "font-medium"} ${c.key === "revenue" ? "text-green-700" : "text-slate-600"}`}
                  >
                    <button type="button" onClick={() => toggle(c.key)} className={`inline-flex min-h-8 items-center gap-1 rounded ${FOCUS}`}>
                      {c.label}
                      {on && <Chevron dir={sort.desc ? "down" : "up"} className="h-3.5 w-3.5" />}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((p) => {
              const last = lastRecordLabel(p, today);
              const wk = thisWeekCount(p);
              return (
                <tr key={p.key}>
                  <th scope="row" className="min-w-36 break-words border-b border-slate-200 px-3 py-3 text-left font-normal">
                    <NameCell p={p} meKey={meKey} onOpen={onOpen} />
                  </th>
                  <td className="whitespace-nowrap border-b border-slate-200 px-3 py-3 text-right">{formatCount(p.funnel.db)}</td>
                  <td className="whitespace-nowrap border-b border-slate-200 px-3 py-3 text-right">{formatCount(p.funnel.done)}</td>
                  <td className="whitespace-nowrap border-b border-slate-200 px-3 py-3 text-right">{formatCount(p.funnel.contract)}</td>
                  <td className="whitespace-nowrap border-b border-slate-200 px-3 py-3 text-right">{rateText(p.funnel.contract, p.funnel.done)}</td>
                  <td className="whitespace-nowrap border-b border-slate-200 px-3 py-3 text-right">
                    <RevenueBar value={p.revenue} max={maxRev} bar="w-14 flex-none" />
                  </td>
                  <td className={`whitespace-nowrap border-b border-slate-200 px-3 py-3 text-right ${p.connected && wk === 0 ? "font-bold text-red-700" : ""}`}>{formatCount(wk)}</td>
                  <td className={`whitespace-nowrap border-b border-slate-200 px-3 py-3 text-right ${last.bad ? "font-bold text-red-700" : p.connected ? "" : "text-slate-500"}`}>{last.text}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="tabular-nums">
            <tr className="bg-slate-50 font-bold">
              <th scope="row" className="px-3 py-3 text-left">
                {scopeLabel} {formatCount(people.length)}명
              </th>
              <td className="px-3 py-3 text-right">{formatCount(total.db)}</td>
              <td className="px-3 py-3 text-right">{formatCount(total.done)}</td>
              <td className="px-3 py-3 text-right">{formatCount(total.contract)}</td>
              <td className="px-3 py-3 text-right">{rateText(total.contract, total.done)}</td>
              <td className="px-3 py-3 text-right text-green-700">{formatMoneyCompact(revenue)}</td>
              <td className="px-3 py-3 text-right">{formatCount(week)}</td>
              <td className="px-3 py-3" />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* 폰 카드 */}
      <ul className="mt-3 flex flex-col gap-2 pc:hidden">
        {rows.map((p) => {
          const last = lastRecordLabel(p, today);
          const body = (
            <>
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-bold text-slate-900">
                    {p.name}
                    <PersonTags p={p} meKey={meKey} />
                  </span>
                  <span className={`block text-xs ${last.bad ? "font-bold text-red-700" : "text-slate-600"}`}>
                    {[p.department || "부서 없음", p.isManager ? "관리자" : "", p.connected ? `마지막 기록 ${last.text}` : "연결 전"].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {canOpen(p) && <Chevron className="h-5 w-5 shrink-0 text-slate-500" />}
              </span>
              <span className="mt-2 grid grid-cols-4 gap-1 border-t border-slate-200 pt-2 tabular-nums">
                {(
                  [
                    ["DB", p.funnel.db],
                    ["컨택", p.funnel.contact],
                    ["미팅 완료", p.funnel.done],
                    ["계약", p.funnel.contract],
                  ] as const
                ).map(([k, v]) => (
                  <span key={k} className="flex flex-col">
                    <span className="text-px-11 text-slate-600">{k}</span>
                    <b className="text-base font-bold text-slate-900">{formatCount(v)}</b>
                  </span>
                ))}
              </span>
              <span className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                매출
                <span className="min-w-0 flex-1">
                  <RevenueBar value={p.revenue} max={maxRev} />
                </span>
              </span>
            </>
          );
          return (
            <li key={p.key}>
              {canOpen(p) ? (
                <button type="button" onClick={() => onOpen(p)} className={`block w-full rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-blue-700 ${FOCUS}`}>
                  {body}
                </button>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mb-2 mt-2 rounded-xl bg-blue-50 px-4 py-3 text-xs font-bold tabular-nums text-slate-900 pc:hidden">
        {scopeLabel} {formatCount(people.length)}명 · 미팅 {formatCount(total.done)} · 계약 {formatCount(total.contract)} ·{" "}
        <span className="text-green-700">{formatMoneyCompact(revenue)}</span>
      </p>
    </Section>
  );
}
