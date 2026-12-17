/**
 * /badges — 배지 수집(belie 승인 목업 2026-10-24). 로고 메뉴 「배지 수집」에서 들어온다.
 * 모은 개수 + 다음 배지 하나 + 그룹별 배지판. 배지를 누르면 크게 보기.
 * 다른 사람에게 보이지 않고, 얻은 배지는 기록에서 다시 계산한다(순위·비교·회수 없음).
 */
"use client";

import Link from "next/link";
import type { Route } from "next";
import { useCallback, useEffect, useMemo, useState } from "react";
import TopHeader from "@/components/TopHeader";
import PageContainer from "@/components/PageContainer";
import BadgeMedal from "@/components/badges/BadgeMedal";
import BadgeDetailSheet, { badgeDateLabel } from "@/components/badges/BadgeDetailSheet";
import { markSeen, newBadgeIds, readSeen } from "@/components/badges/badge-seen";
import { badgeRows, pickNext, type BadgeRow } from "@/components/badges/badge-next";
import { BADGE_GROUPS, type BadgeGroup } from "@/lib/analytics/badge-catalog";
import { isOrgCohortLabel } from "@/types";
import { useBadges } from "@/query/badge-hooks";
import { useMe } from "@/query/me-hook";
import { todayKST } from "@/util/week";

type Row = BadgeRow;

function TileStatus({ row }: { row: Row }) {
  const { def, state } = row;
  if (state.earned) return <span className="text-px-11 font-semibold text-emerald-700">{state.earnedOn ? `${badgeDateLabel(state.earnedOn)} 획득` : "획득"}</span>;
  if (!def.ready && def.group !== "secret") return <span className="text-px-11 text-slate-400">준비 중</span>;
  const p = state.progress;
  if (!p) return <span className="text-px-11 text-slate-400">잠김</span>;
  return <>
    <span className="badge-meter mt-0.5 w-3/4" aria-hidden="true"><i style={{ width: `${Math.round((p.cur / p.max) * 100)}%` }} /></span>
    <span className="text-px-11 tabular-nums text-slate-400">{p.cur} / {p.max}{p.unit}</span>
  </>;
}

export default function BadgesPage() {
  const me = useMe();
  const q = useBadges();
  const [filter, setFilter] = useState<BadgeGroup | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const closeSheet = useCallback(() => setOpenId(null), []);
  const who = me.data?.email ?? "";
  const today = todayKST();

  // 상시형 조직(ADR-0044)은 수료가 없다 — 졸업생 배지 묶음을 빼고 센다(ADR-0045).
  const standing = isOrgCohortLabel(me.data?.cohort ?? "");
  const rows = useMemo<Row[]>(() => badgeRows(q.data?.badges ?? []).filter(r => !(standing && r.def.group === "alumni")), [q.data, standing]);
  const groups = standing ? BADGE_GROUPS.filter(g => g.id !== "alumni") : BADGE_GROUPS;

  // 이번 방문에 보여 줄 NEW 를 잡아 두고, 바로 「본 것」으로 기억해 헤더 점을 끈다.
  useEffect(() => {
    if (!q.data || !who) return;
    setFresh(new Set(newBadgeIds(q.data.badges, readSeen(who), today)));
    markSeen(who, q.data.badges);
  }, [q.data, who, today]);

  const got = rows.filter(r => r.state.earned);
  const recent = [...got].filter(r => r.state.earnedOn).sort((a, b) => b.state.earnedOn!.localeCompare(a.state.earnedOn!)).slice(0, 3);
  const next = pickNext(rows);
  const open = rows.find(r => r.def.id === openId) ?? null;
  const pct = Math.round((got.length / rows.length) * 100);

  return (
    <>
      <TopHeader pageEmoji="🏅" pageTitle="배지 수집" pageSubtitle={q.data ? `${got.length} / ${rows.length}` : undefined} />
      <section className="px-4 pb-6 pt-3">
        <PageContainer width="wide" className="flex flex-col gap-4">
          {q.isError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              배지를 불러오지 못했어요. <button type="button" className="font-bold underline" onClick={() => void q.refetch()}>다시 시도</button>
            </div>
          )}
          {q.isLoading && <p className="py-10 text-center text-sm text-slate-400">배지를 모으는 중…</p>}
          {q.data && <>
            <div className="grid gap-3 2xl:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-4">
                  <div className="shrink-0">
                    <div className="text-xs font-bold text-slate-500">모은 배지</div>
                    <div className="text-3xl font-black tabular-nums text-slate-900">{got.length} <span className="text-base font-bold text-slate-400">/ {rows.length}</span></div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="badge-meter badge-meter--total" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
                    {recent.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        최근
                        {recent.map(r => (
                          <span key={r.def.id} className="inline-flex items-center gap-1 rounded-full border border-slate-200 py-0.5 pl-0.5 pr-2 font-semibold text-slate-700">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`/badges/${r.def.img}.png`} alt="" className="h-5 w-5" />{r.def.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {next && (
                <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <BadgeMedal img={next.def.img} tier={next.def.tier} locked={false} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black text-amber-700">다음 배지</div>
                    <div className="text-base font-black text-slate-900">{next.def.name}</div>
                    {next.state.progress ? <>
                      <div className="text-sm text-slate-700">{next.state.progress.max - next.state.progress.cur}{next.state.progress.unit} 남았어요 · {next.state.progress.cur} / {next.state.progress.max}{next.state.progress.unit}</div>
                      <div className="badge-meter badge-meter--next mt-1.5" aria-hidden="true"><i style={{ width: `${Math.round((next.state.progress.cur / next.state.progress.max) * 100)}%` }} /></div>
                    </> : <div className="text-sm text-slate-700">{next.def.how}</div>}
                    {next.def.cta && (
                      <Link href={next.def.cta.href as Route} className="mt-2.5 inline-flex min-h-9 items-center rounded-lg bg-slate-900 px-3.5 text-sm font-bold text-white">{next.def.cta.label}</Link>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="그룹">
              {([{ id: "all", name: "전체" }, ...groups] as Array<{ id: BadgeGroup | "all"; name: string }>).map(g => {
                const list = g.id === "all" ? rows : rows.filter(r => r.def.group === g.id);
                const on = filter === g.id;
                return (
                  <button key={g.id} type="button" aria-pressed={on} onClick={() => setFilter(g.id)}
                    className={`min-h-9 shrink-0 rounded-full border px-3 text-sm font-semibold tabular-nums ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700"}`}>
                    {g.name} {list.filter(r => r.state.earned).length}/{list.length}
                  </button>
                );
              })}
            </div>

            {groups.filter(g => filter === "all" || filter === g.id).map(g => {
              const list = rows.filter(r => r.def.group === g.id);
              return (
                <section key={g.id} className="flex flex-col gap-2" aria-labelledby={`badge-group-${g.id}`}>
                  <div>
                    <h2 id={`badge-group-${g.id}`} className="text-sm font-black text-slate-900">{g.name} <span className="text-xs font-bold tabular-nums text-slate-400">{list.filter(r => r.state.earned).length} / {list.length}</span></h2>
                    <p className="text-xs text-slate-500">{g.hint}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 2xl:grid-cols-6">
                    {list.map(r => {
                      const hidden = r.def.group === "secret" && !r.state.earned;
                      return (
                        <button key={r.def.id} type="button" onClick={() => setOpenId(r.def.id)}
                          aria-label={`${hidden ? "숨은 배지" : r.def.name} ${r.state.earned ? "획득" : "잠김"}`}
                          className="relative flex min-w-0 flex-col items-center gap-1 rounded-xl border border-slate-100 bg-white px-1.5 pb-2.5 pt-3 text-center hover:border-slate-300">
                          {fresh.has(r.def.id) && <span className="badge-new">NEW</span>}
                          <BadgeMedal img={r.def.img} tier={r.def.tier} locked={!r.state.earned} hidden={hidden} size="sm" />
                          <span className="break-keep text-xs font-bold leading-tight text-slate-900">{hidden ? "???" : r.def.name}</span>
                          <TileStatus row={r} />
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
            {q.data.partial && <p className="text-center text-px-11 text-slate-400">일부 기록을 아직 못 읽었어요.</p>}
          </>}
        </PageContainer>
      </section>
      {open && <BadgeDetailSheet def={open.def} state={open.state} onClose={closeSheet} />}
    </>
  );
}
