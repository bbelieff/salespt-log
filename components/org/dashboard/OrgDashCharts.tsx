/**
 * 「이번 주 미팅」·「주별 추이」·「채널별」·「부서별」 구역(ADR-0046 현황 탭). 모두 보는 범위 사람만 더한다.
 * 이번 주 = 금~목(예약·완료·계약, 바꾼·취소한 미팅 제외). 주별 추이 = 기간 시작일부터 7일씩(이월 제외).
 * 채널 4색은 tokens.md 채널 진한값(blue-700·green-700·amber-700·violet-600).
 */
"use client";

import { formatCount, formatMoneyCompact } from "@/lib/format/money";
import { CHANNEL_ORDER, type Channel, type OrgDashPerson } from "@/types";
import { channelRows, deptRows, pct1, sumFunnel, sumRevenue, weekDayRows, weekTotals } from "@/util/org-dashboard";
import { Section } from "./parts";

const CH_DOT: Record<Channel, string> = {
  매입DB: "bg-blue-700",
  직접생산: "bg-green-700",
  현수막: "bg-amber-700",
  "콜·지·기·소": "bg-violet-600",
};
const NAMES_SHOWN = 4;
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

export function OrgDashWeek({ people, weekFrom, weekTo, today }: { people: OrgDashPerson[]; weekFrom: string; weekTo: string; today: string }) {
  const days = weekDayRows(people, weekFrom);
  const total = days.reduce((s, d) => s + d.count, 0);
  const names = (d: (typeof days)[number], sep: string) => {
    const head = d.who.slice(0, NAMES_SHOWN).map((w) => `${w.name} ${w.count}`);
    const rest = d.who.length - NAMES_SHOWN;
    return [...head, ...(rest > 0 ? [`외 ${rest}명`] : [])].join(sep);
  };
  return (
    <Section
      id="org-dash-week"
      title={
        <>
          이번 주 미팅 <span className="tabular-nums">{formatCount(total)}</span>건
        </>
      }
      aside={`${md(weekFrom)} ~ ${md(weekTo)}`}
    >
      <ol className="mt-4 hidden grid-cols-7 gap-2 pc:grid">
        {days.map((d) => {
          const now = d.iso === today;
          return (
            <li key={d.iso} className={`min-h-36 min-w-0 rounded-xl border p-2 ${now ? "border-blue-50 bg-blue-50" : "border-slate-200"}`}>
              <p className={`text-xs ${now ? "font-bold text-blue-700" : "font-medium text-slate-600"}`}>
                {d.label}
                {now ? " · 오늘" : ""}
              </p>
              <p className={`mb-2 mt-1 text-2xl font-bold tabular-nums ${d.count ? "text-slate-900" : "text-slate-500"}`}>{formatCount(d.count)}</p>
              <ul className="text-xs leading-relaxed text-slate-700">
                {d.who.slice(0, NAMES_SHOWN).map((w) => (
                  <li key={w.key} className="truncate tabular-nums">
                    {w.name} {w.count}
                  </li>
                ))}
                {d.who.length > NAMES_SHOWN && <li className="text-slate-500">외 {d.who.length - NAMES_SHOWN}명</li>}
              </ul>
            </li>
          );
        })}
      </ol>
      <ol className="mt-1 pc:hidden">
        {days.map((d) => {
          const now = d.iso === today;
          return (
            <li key={d.iso} className={`flex items-start gap-2 border-b border-slate-100 py-2.5 text-sm last:border-b-0 ${now ? "-mx-2 rounded-lg border-b-0 bg-blue-50 px-2" : ""}`}>
              <span className={`w-20 shrink-0 ${now ? "font-bold text-blue-700" : "text-slate-600"}`}>
                {d.label}
                {now ? " 오늘" : ""}
              </span>
              <b className={`w-7 shrink-0 text-right tabular-nums ${d.count ? "text-slate-900" : "text-slate-500"}`}>{formatCount(d.count)}</b>
              <span className="min-w-0 flex-1 break-words tabular-nums text-slate-700">{names(d, " · ")}</span>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

export function OrgDashTrend({ people, weeks, currentWeekNo }: { people: OrgDashPerson[]; weeks: number; currentWeekNo: number }) {
  const rows = weekTotals(people, weeks);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.done, r.contract)));
  const dense = weeks > 16;
  const labelEvery = dense ? Math.ceil(weeks / 12) : 1;
  const shownUntil = currentWeekNo > 0 ? currentWeekNo : weeks;
  const aria = `주별 미팅 완료와 계약. ${rows
    .slice(0, shownUntil)
    .map((r, i) => `${i + 1}주 ${r.done}건·${r.contract}건${i + 1 === currentWeekNo ? "(이번 주)" : ""}`)
    .join(", ")}`;
  return (
    <Section
      id="org-dash-trend"
      title="주별 추이"
      aside={
        <span className="flex gap-3">
          <span className="inline-flex items-center gap-1">
            <i aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
            미팅 완료
          </span>
          <span className="inline-flex items-center gap-1">
            <i aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-green-700" />
            계약
          </span>
        </span>
      }
    >
      {weeks === 0 ? (
        <p className="mt-2 text-sm text-slate-600">기간에 주가 없어요.</p>
      ) : (
        <div role="img" aria-label={aria} className="mt-4">
          <div className="flex h-40 items-end gap-1 border-b border-slate-400">
            {rows.map((r, i) => {
              const future = i + 1 > shownUntil;
              const now = i + 1 === currentWeekNo;
              return (
                <div key={i} className={`flex h-full min-w-0 flex-1 items-end justify-center gap-px ${now ? "rounded-t-md bg-blue-50" : ""}`}>
                  {!future &&
                    (
                      [
                        [r.done, "bg-blue-500"],
                        [r.contract, "bg-green-700"],
                      ] as const
                    ).map(([v, tone], j) => (
                      <div key={j} className="flex w-5/12 flex-col items-center justify-end">
                        {!dense && <span className="text-px-11 font-bold tabular-nums text-slate-900">{v}</span>}
                        <span className={`block w-full rounded-t-sm ${tone}`} style={{ height: `${v > 0 ? Math.max(2, (v / max) * 128) : 1}px` }} />
                      </div>
                    ))}
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-1 text-center text-xs tabular-nums text-slate-600">
            {rows.map((_, i) => (
              <span key={i} className={`min-w-0 flex-1 ${i + 1 === currentWeekNo ? "font-bold text-blue-700" : ""}`}>
                {(i + 1) % labelEvery === 0 || i === 0 || i + 1 === currentWeekNo ? i + 1 : ""}
              </span>
            ))}
          </div>
          <p className="mt-0.5 text-right text-xs text-slate-600">주차</p>
        </div>
      )}
    </Section>
  );
}

const TH = "border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-600";
const TD = "border-b border-slate-200 px-3 py-3 text-right";
const TF = "bg-slate-50 px-3 py-3 text-right font-bold";

export function OrgDashChannels({ people }: { people: OrgDashPerson[] }) {
  const rows = channelRows(people, CHANNEL_ORDER);
  const db = rows.reduce((s, r) => s + r.db, 0);
  const contract = rows.reduce((s, r) => s + r.contract, 0);
  const rate = (c: number, d: number) => {
    const r = pct1(c, d);
    return r === null ? "—" : `${r.toFixed(1)}%`;
  };
  return (
    <Section id="org-dash-channel" title="채널별" flush>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-72 border-separate border-spacing-0 text-sm tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={`${TH} text-left`}>
                채널
              </th>
              <th scope="col" className={`${TH} text-right`}>
                DB
              </th>
              <th scope="col" className={`${TH} text-right`}>
                계약
              </th>
              <th scope="col" className={`${TH} text-right`}>
                전환율
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.channel}>
                <th scope="row" className="border-b border-slate-200 px-3 py-3 text-left font-medium">
                  <span className="flex items-center gap-2">
                    <i aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${CH_DOT[r.channel]}`} />
                    {r.channel}
                  </span>
                </th>
                <td className={TD}>{formatCount(r.db)}</td>
                <td className={TD}>{formatCount(r.contract)}</td>
                <td className={TD}>{rate(r.contract, r.db)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className={`${TF} text-left`}>
                합계
              </th>
              <td className={TF}>{formatCount(db)}</td>
              <td className={TF}>{formatCount(contract)}</td>
              <td className={TF}>{rate(contract, db)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Section>
  );
}

export function OrgDashDepts({ people, scopeLabel }: { people: OrgDashPerson[]; scopeLabel: string }) {
  const rows = deptRows(people);
  if (!rows.some((r) => r.dept)) return null; // 부서를 안 나눈 조직 — 합계와 같은 한 줄뿐이라 숨긴다.
  const total = sumFunnel(people);
  const revenue = sumRevenue(people);
  const per = (rev: number, n: number) => (n > 0 ? formatMoneyCompact(rev / n) : "0");
  return (
    <Section id="org-dash-dept" title="부서별" flush>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-max border-separate border-spacing-0 text-sm tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={`${TH} text-left`}>
                부서
              </th>
              {["인원", "미팅 완료", "계약", "매출", "1인당 매출"].map((h) => (
                <th key={h} scope="col" className={`${TH} whitespace-nowrap text-right`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.dept || "-"}>
                <th scope="row" className="break-words border-b border-slate-200 px-3 py-3 text-left font-bold">
                  {r.dept || "부서 없음"}
                </th>
                <td className={TD}>{formatCount(r.count)}</td>
                <td className={TD}>{formatCount(r.done)}</td>
                <td className={TD}>{formatCount(r.contract)}</td>
                <td className={TD}>{formatMoneyCompact(r.revenue)}</td>
                <td className={TD}>{per(r.revenue, r.count)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className={`${TF} text-left`}>
                {scopeLabel}
              </th>
              <td className={TF}>{formatCount(people.length)}</td>
              <td className={TF}>{formatCount(total.done)}</td>
              <td className={TF}>{formatCount(total.contract)}</td>
              <td className={`${TF} text-green-700`}>{formatMoneyCompact(revenue)}</td>
              <td className={TF}>{per(revenue, people.length)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Section>
  );
}
