"use client";
/**
 * DB생산 매입DB 「공급처별 비용」 판(2026-12-06 3STEP) — 공급처마다 구매비와 DB 목록의 미팅·계약을 한 줄로 잇는다.
 * 계산은 ../_lib/supplier-cost.ts(부가세 제외·전체 기간). PC = 표, 폰 = 공급처 줄.
 * 읽는 순서 = 쓴 돈 → 얻은 것(DB → 미팅 → 계약, 단계마다 넘어간 비율) → 1건에 든 돈(DB당 → 미팅당 → 계약당).
 * 1건에 든 돈은 깊은 결과일수록 크고 진하게 — 계약당이 진짜 비용이다(belie 2026-12-06 「결과치의 의미별 뎁스가 디자인으로」).
 * 비교할 만큼 쌓인 공급처 중 가장 적게 든 곳만 파란 바탕·「최저」로 짚는다(DB 목록 「공급처별 성과」와 같은 표본 기준).
 */
import { ChevronRight } from "lucide-react";
import { formatCount, formatWon } from "@/lib/format/money";
import type { DbSheetLead } from "@/types/db-sheet";
import { summarizeSupplierCost, type SupplierCostData, type SupplierCostRow } from "../_lib/supplier-cost";

type UnitKey = "perDb" | "perMeeting" | "perContract";
/** 깊이 = 글자 크기·굵기·진하기를 한 단계씩. 머리 글자도 같은 계단. */
const UNITS: { key: UnitKey; label: string; head: string; value: string }[] = [
  { key: "perDb", label: "DB당", head: "font-medium text-slate-500", value: "text-xs font-medium text-slate-500" },
  { key: "perMeeting", label: "미팅당", head: "font-semibold text-slate-600", value: "text-sm font-semibold text-slate-700" },
  { key: "perContract", label: "계약당", head: "font-bold text-slate-900", value: "text-base font-bold text-slate-900" },
];
const NUM = "whitespace-nowrap px-2 py-2.5 text-right align-baseline";
/** 묶음(쓴 돈 · 얻은 것 · 1건에 든 돈) 경계 세로 선. */
const EDGE = "border-l border-slate-200";

function Dash() {
  return (
    <span className="text-slate-400">
      <span aria-hidden="true">—</span>
      <span className="sr-only">없음</span>
    </span>
  );
}

function Won({ value }: { value: number | null }) {
  return value === null ? <Dash /> : <>{formatWon(value)}</>;
}

/** 앞 단계에서 넘어간 비율 — 앞 단계가 0 이면 없음. */
function rate(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

function Rate({ value, of }: { value: number | null; of: string }) {
  if (value === null) return null;
  return (
    <span className="block text-xs font-normal text-slate-500">
      <span className="sr-only">{of}의 </span>
      {value}%
    </span>
  );
}

/** 이름 밑 한 줄 — 구매 건수, 또는 둘 중 한쪽이 비었다는 사실. */
function subline(row: SupplierCostRow): string {
  if (!row.key || row.key === "total") return "";
  if (!row.hasPurchase) return "구매 기록 없음";
  const bought = `구매 ${formatCount(row.purchased)}건`;
  return row.dbs === 0 ? `${bought} · DB 목록에 없어요` : bought;
}

function BestChip() {
  return <span className="shrink-0 rounded bg-slate-800 px-1.5 py-px text-px-10 font-bold text-white">최저</span>;
}

function Name({ row, best }: { row: SupplierCostRow; best: boolean }) {
  const sub = subline(row);
  return (
    <>
      <span className="flex items-center gap-1.5">
        <span className="break-keep break-words font-semibold text-slate-800">{row.label}</span>
        {best && <BestChip />}
      </span>
      {sub && <span className={`block text-xs font-normal ${row.hasPurchase ? "text-slate-500" : "text-amber-700"}`}>{sub}</span>}
    </>
  );
}

function unitClass(unit: (typeof UNITS)[number], strong: boolean): string {
  return strong ? unit.value.replace(/text-slate-\d+/, "text-blue-700") : unit.value;
}

/** 묶음 머리 — 가운데 글자 + 묶음 폭만큼 밑줄(표의 묶음 머리 관례). */
function Spanner({ children, span = 1, edge = false }: { children: string; span?: number; edge?: boolean }) {
  return (
    <th scope="colgroup" colSpan={span} className={`${edge ? EDGE : ""} px-2 pt-1 font-semibold`}>
      <span className="block border-b border-slate-300 pb-1 text-center">{children}</span>
    </th>
  );
}

function DesktopTable({ data }: { data: SupplierCostData }) {
  const { rows, total, best, bestBy } = data;
  return (
    <table className="mt-2 hidden w-full text-sm tabular-nums pc:table">
      <caption className="sr-only">공급처별 비용 — 부가세 제외, 전체 기간. 미팅·계약 밑 비율은 앞 단계에서 넘어간 비율</caption>
      <thead>
        <tr className="text-xs text-slate-600">
          <td />
          <Spanner>쓴 돈</Spanner>
          <Spanner span={3} edge>얻은 것</Spanner>
          <Spanner span={3} edge>1건에 든 돈</Spanner>
        </tr>
        <tr className="border-b border-slate-200 text-xs text-slate-500">
          <th scope="col" className="py-2 pr-2 text-left font-medium">공급처</th>
          <th scope="col" className="px-2 py-2 text-right font-medium">구매비</th>
          <th scope="col" className={`${EDGE} px-2 py-2 text-right font-medium`}>DB</th>
          <th scope="col" className="px-2 py-2 text-right font-medium">미팅</th>
          <th scope="col" className="px-2 py-2 text-right font-medium">계약</th>
          {UNITS.map((u, i) => (
            <th key={u.key} scope="col" className={`${i === 0 ? EDGE : ""} px-2 py-2 text-right ${u.head}`}>{u.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key || "blank"} className={`border-b border-slate-100 ${best === row.key ? "bg-blue-50" : ""}`}>
            <th scope="row" className="py-2.5 pr-2 text-left align-baseline font-normal">
              <Name row={row} best={best === row.key} />
            </th>
            <td className={`${NUM} font-semibold text-slate-800`}>{row.hasPurchase ? formatWon(row.cost) : <Dash />}</td>
            <td className={`${NUM} ${EDGE} text-slate-700`}>{formatCount(row.dbs)}</td>
            <td className={`${NUM} text-slate-700`}>{formatCount(row.meetings)}<Rate value={rate(row.meetings, row.dbs)} of="DB" /></td>
            <td className={`${NUM} text-slate-700`}>{formatCount(row.contracts)}<Rate value={rate(row.contracts, row.meetings)} of="미팅" /></td>
            {UNITS.map((u, i) => (
              <td key={u.key} className={`${NUM} ${i === 0 ? EDGE : ""} ${unitClass(u, best === row.key && bestBy === u.key)}`}>
                {row.key ? <Won value={row[u.key]} /> : <Dash />}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t-2 border-slate-200 text-slate-900">
          <th scope="row" className="py-2.5 pr-2 text-left align-baseline font-bold">합계</th>
          <td className={`${NUM} font-bold`}>{formatWon(total.cost)}</td>
          <td className={`${NUM} ${EDGE} font-bold`}>{formatCount(total.dbs)}</td>
          <td className={`${NUM} font-bold`}>{formatCount(total.meetings)}<Rate value={rate(total.meetings, total.dbs)} of="DB" /></td>
          <td className={`${NUM} font-bold`}>{formatCount(total.contracts)}<Rate value={rate(total.contracts, total.meetings)} of="미팅" /></td>
          {UNITS.map((u, i) => (
            <td key={u.key} className={`${NUM} ${i === 0 ? EDGE : ""} ${u.value}`}><Won value={total[u.key]} /></td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

/** 폰 한 줄 깔때기 — DB 23 › 미팅 3 · 13% › 계약 1 · 33%. */
function Funnel({ row }: { row: SupplierCostRow }) {
  const step = (label: string, count: number, pct: number | null) => (
    <span className="whitespace-nowrap">
      {label} <b className="font-semibold text-slate-700">{formatCount(count)}</b>
      {pct !== null && <span className="text-slate-500"> · {pct}%</span>}
    </span>
  );
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-slate-500 tabular-nums">
      {step("DB", row.dbs, null)}
      <ChevronRight aria-hidden="true" className="h-3 w-3 text-slate-400" strokeWidth={2.25} />
      {step("미팅", row.meetings, rate(row.meetings, row.dbs))}
      <ChevronRight aria-hidden="true" className="h-3 w-3 text-slate-400" strokeWidth={2.25} />
      {step("계약", row.contracts, rate(row.contracts, row.meetings))}
    </span>
  );
}

function PhoneRow({ row, best, bestBy, isTotal = false }: { row: SupplierCostRow; best: boolean; bestBy: SupplierCostData["bestBy"]; isTotal?: boolean }) {
  return (
    <li className={`list-row py-3 ${best ? "-mx-2 rounded-lg bg-blue-50 px-2" : ""} ${isTotal ? "border-t-2 border-slate-200" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-sm">
          {isTotal ? <span className="font-bold text-slate-900">합계</span> : <Name row={row} best={best} />}
          <Funnel row={row} />
        </div>
        <div className="shrink-0 text-right">
          <span className="block text-xs text-slate-500">구매비</span>
          <span className="text-sm font-bold text-slate-900 tabular-nums">{row.hasPurchase ? formatWon(row.cost) : <Dash />}</span>
        </div>
      </div>
      {row.key && (
        <dl className="stat-split mt-2 grid grid-cols-[1fr_1fr_1.25fr] items-end gap-3">
          {UNITS.map((u) => (
            <div key={u.key} className="min-w-0">
              <dt className={`text-xs ${u.head}`}>{u.label}</dt>
              <dd className={`truncate tabular-nums ${unitClass(u, best && bestBy === u.key)}`}>
                <Won value={row[u.key]} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

export default function SupplierCostPanel({ purchases, leads }: { purchases: Array<Record<string, unknown>>; leads: readonly DbSheetLead[] }) {
  const data = summarizeSupplierCost(purchases, leads);
  if (data.rows.length === 0) return null;
  const { rows, total, best, bestBy, headline, leftOut } = data;
  return (
    <section aria-labelledby="supplier-cost-title" className="surface-panel mt-4" data-testid="supplier-cost">
      <h3 id="supplier-cost-title" className="section-head justify-between">
        <span>공급처별 비용</span>
        <span className="text-xs font-medium text-slate-500">부가세 제외 · 전체 기간</span>
      </h3>
      {headline && (
        <p className="mt-3 break-keep text-sm text-slate-700">
          {headline.before}
          <b className="font-bold text-slate-900">‘{headline.name}’</b>
          {headline.after}
        </p>
      )}
      <DesktopTable data={data} />
      <ul className="mt-1 pc:hidden">
        {rows.map((row) => (
          <PhoneRow key={row.key || "blank"} row={row} best={best === row.key} bestBy={bestBy} />
        ))}
        <PhoneRow row={total} best={false} bestBy={null} isTotal />
      </ul>
      {leftOut.length > 0 && (
        <p className="mt-2 break-keep text-xs text-slate-500">
          합계의 1건에 든 돈에서 뺀 곳 {leftOut.map((name) => `‘${name}’`).join(", ")} — 구매비와 DB 중 한쪽만 있어요
        </p>
      )}
    </section>
  );
}
