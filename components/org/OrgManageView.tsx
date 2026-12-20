/**
 * OrgManageView — 조직 관리 화면 본문(새 조직 도입 3단계, ADR-0046).
 *
 * 조직 관리자(captain_of = 조직 라벨)와 마스터 관리자가 쓴다. 관리만 하는 관리자는 맨 위에 따로, 나머지는 부서별로 묶는다.
 * 사람을 누르면 관리 창(부서 이동·담당 관리자·연결 링크·보관)이 열린다. 기록은 「기록 보기」(보기 전용 새 탭)로만 본다.
 * 아직 연결 안 한 사람은 「연결 링크」 — 사람마다 한 번 쓰는 링크를 만들어 복사한다.
 * 데이터는 /api/org — 서버가 보는 사람의 조직만 돌려준다.
 */
"use client";

import { useMemo, useState, type ReactNode } from "react";
import { orgDepartments, orgInviteGuide, type OrgManageView as View, type OrgMemberView, type OrgPeriodPick } from "@/types";
import { openOrgMemberView, useOrgAction, useOrgManage } from "@/query/org-manage-hooks";
import OrgMemberDialog from "./OrgMemberDialog";
import OrgPeriodSelect from "./OrgPeriodSelect";
import { OrgAddDialog, OrgRenameDeptDialog } from "./OrgDeptDialogs";

type Open = { kind: "member"; key: string } | { kind: "add" } | { kind: "rename" } | null;

const STATS: { key: keyof OrgMemberView["stats"]; label: string; tone: string }[] = [
  { key: "미팅예정", label: "예정", tone: "text-amber-700" },
  { key: "미팅완료", label: "완료", tone: "text-indigo-700" },
  { key: "계약", label: "계약", tone: "text-green-700" },
];

function fmtChange(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 연결 링크를 만들어 안내 글과 함께 복사한다. 복사가 막힌 브라우저면 글을 돌려줘 화면에 띄운다. */
export async function copyOrgInvite(url: string, orgName: string, name: string): Promise<string> {
  const text = orgInviteGuide(orgName, name, url);
  try {
    await navigator.clipboard.writeText(text);
    return `${name} 님 연결 링크를 복사했어요. 본인에게 보내 주세요.`;
  } catch {
    return text;
  }
}

const darkBtn = "min-h-11 shrink-0 rounded-full bg-slate-900 px-3 text-xs font-bold text-white hover:bg-black disabled:opacity-50";
const lightBtn = "min-h-11 shrink-0 rounded-full border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

function MemberRow({
  m,
  view,
  managerName,
  teamSize,
  busy,
  onOpen,
  onRecords,
  onInvite,
}: {
  m: OrgMemberView;
  view: View;
  managerName: string;
  teamSize: number;
  busy: boolean;
  onOpen: () => void;
  onRecords: () => void;
  onInvite: () => void;
}) {
  const me = m.key === view.meKey;
  return (
    <li className="border-b border-slate-100 px-3 py-2.5 last:border-b-0">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 flex-1 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          aria-label={`${m.name} 관리`}
        >
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="break-words text-sm font-black text-slate-900">{m.name}</span>
            {me && <span className="rounded-full bg-blue-700 px-1.5 py-0.5 text-px-10 font-bold text-white">나</span>}
            {m.isManager && (
              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-px-10 font-bold text-blue-800">{m.manageOnly ? "관리만" : "관리자"}</span>
            )}
            {!m.connected && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-px-10 font-bold text-amber-800">연결 기다림</span>}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-px-11 text-slate-500">
            {m.manageOnly ? (
              <>
                <span>{m.department || "부서 없음"}</span>
                <span className="tabular-nums">
                  담당 <b className="font-semibold text-slate-700">{teamSize}명</b>
                </span>
              </>
            ) : (
              <span>
                담당 <b className="font-semibold text-slate-700">{managerName}</b>
              </span>
            )}
            {!m.manageOnly && m.connected && (
              <span className="tabular-nums">
                {STATS.map((s) => (
                  <span key={s.key} className="mr-2">
                    {s.label} <b className={`font-bold ${s.tone}`}>{m.stats[s.key]}</b>
                  </span>
                ))}
              </span>
            )}
          </span>
        </button>
        {!m.connected ? (
          // 관리자의 연결 링크는 마스터 관리자만 만든다.
          (!m.isManager || view.canSetManager) && (
            <button type="button" disabled={busy} onClick={onInvite} className={lightBtn}>
              {busy ? "만드는 중…" : "연결 링크"}
            </button>
          )
        ) : (
          !m.manageOnly &&
          !me && (
            <button type="button" disabled={busy} onClick={onRecords} className={darkBtn}>
              {busy ? "여는 중…" : "기록 보기"}
            </button>
          )
        )}
      </div>
    </li>
  );
}

export default function OrgManageView({
  org = "",
  pick: pickProp,
  onPick,
  tabs,
}: {
  org?: string;
  /** 「현황」 탭과 같은 기간을 쓰도록 위(OrgHome)에서 넘긴다. 없으면 이 화면 혼자 이번 분기부터. */
  pick?: OrgPeriodPick;
  onPick?: (pick: OrgPeriodPick) => void;
  /** 머리줄 오른쪽 「현황 | 사람 관리」 전환(OrgHome). */
  tabs?: ReactNode;
}) {
  const [ownPick, setOwnPick] = useState<OrgPeriodPick>({ quarter: 0 });
  const pick = pickProp ?? ownPick;
  const setPick = onPick ?? setOwnPick;
  const q = useOrgManage(org, pick);
  const act = useOrgAction(org);
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const view = q.data;
  const nameByKey = useMemo(() => new Map((view?.members ?? []).map((m) => [m.key, m.name])), [view]);
  const active = (view?.members ?? []).filter((m) => !m.archived);
  const archived = (view?.members ?? []).filter((m) => m.archived);
  const managersOnly = active.filter((m) => m.manageOnly);
  const players = active.filter((m) => !m.manageOnly);
  const departments = orgDepartments(view?.members ?? []);

  async function busyRun(key: string, work: () => Promise<string | void>) {
    setBusyKey(key);
    setNotice(null);
    try {
      const msg = await work();
      if (msg) setNotice(msg);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "처리하지 못했어요.");
    } finally {
      setBusyKey(null);
    }
  }

  const invite = (m: OrgMemberView) =>
    busyRun(m.key, async () => {
      const r = await act.mutateAsync({ action: "invite", key: m.key });
      return r.inviteUrl ? copyOrgInvite(r.inviteUrl, r.orgName, m.name) : undefined;
    });

  if (q.isPending) {
    return <p className="py-10 text-center text-sm text-slate-500">불러오는 중…</p>;
  }
  if (q.isError || !view) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "조직 명단을 불러오지 못했어요."}
        <button type="button" onClick={() => q.refetch()} className="ml-2 font-bold underline">
          다시 시도
        </button>
      </div>
    );
  }

  const member = open?.kind === "member" ? view.members.find((m) => m.key === open.key) : undefined;
  const connected = players.filter((m) => m.connected).length;
  const row = (m: OrgMemberView) => (
    <MemberRow
      key={m.key}
      m={m}
      view={view}
      managerName={nameByKey.get(m.managerKey) ?? "없음"}
      teamSize={active.filter((x) => x.managerKey === m.key).length}
      busy={busyKey === m.key}
      onOpen={() => setOpen({ kind: "member", key: m.key })}
      onRecords={() => busyRun(m.key, () => openOrgMemberView(org, m.key))}
      onInvite={() => invite(m)}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-black leading-tight text-slate-900">{view.orgName}</h1>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            조직 · {players.length}명 · 연결 {connected}명
            {managersOnly.length > 0 ? ` · 관리만 ${managersOnly.length}명` : ""}
            {archived.length > 0 ? ` · 보관 ${archived.length}명` : ""}
          </p>
        </div>
        {tabs}
      </div>

      {/* 사람 관리 목록은 PC 넓은 화면에서도 읽기 좋은 폭(이전과 같은 2xl)으로. */}
      <div className="flex max-w-2xl flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setOpen({ kind: "add" })}
            className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800"
          >
            ＋ 인원 추가
          </button>
          {departments.some(Boolean) && (
            <button
              type="button"
              onClick={() => setOpen({ kind: "rename" })}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              부서 이름 바꾸기
            </button>
          )}
        </div>

      {notice && (
        <div role="status" className="whitespace-pre-line break-words rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
          {notice}
        </div>
      )}

      {players.length > 0 && <OrgPeriodSelect view={view} onPick={setPick} loading={q.isPlaceholderData} />}

      {managersOnly.length > 0 && (
        <section aria-label="관리만 하는 관리자">
          <h2 className="mb-1.5 text-xs font-bold text-slate-500">
            관리자 <span className="tabular-nums">· {managersOnly.length}명</span>
          </h2>
          <ul className="overflow-hidden rounded-xl border border-blue-100 bg-white">{managersOnly.map(row)}</ul>
        </section>
      )}

      {players.length === 0 && (
        <p className="rounded-xl border border-slate-100 bg-slate-50 p-6 text-center text-sm text-slate-500">조직원이 없어요.</p>
      )}

      {departments.map((dept) => {
        const people = players.filter((m) => m.department === dept);
        return (
          <section key={dept || "-"} aria-label={dept || "부서 없음"}>
            <h2 className="mb-1.5 text-xs font-bold text-slate-500">
              {dept || "부서 없음"} <span className="tabular-nums">· {people.length}명</span>
            </h2>
            <ul className="overflow-hidden rounded-xl border border-slate-200 bg-white">{people.map(row)}</ul>
          </section>
        );
      })}

      {archived.length > 0 && (
        <details className="rounded-xl border border-slate-200 bg-white">
          <summary className="min-h-11 cursor-pointer px-3 py-3 text-xs font-bold text-slate-600">
            보관한 사람 <span className="tabular-nums">{archived.length}명</span>
          </summary>
          <ul className="border-t border-slate-100">
            {archived.map((m) => (
              <li key={m.key} className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 last:border-b-0">
                <button
                  type="button"
                  onClick={() => setOpen({ kind: "member", key: m.key })}
                  className="min-w-0 flex-1 break-words text-left text-sm font-bold text-slate-500"
                >
                  {m.name} <span className="text-px-11 font-normal">{m.department || "부서 없음"}</span>
                </button>
                {m.connected && !m.manageOnly && (
                  <button
                    type="button"
                    disabled={busyKey === m.key}
                    onClick={() => busyRun(m.key, () => openOrgMemberView(org, m.key))}
                    className={lightBtn}
                  >
                    기록 보기
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      <section aria-label="최근 변경">
        <h2 className="mb-1.5 text-xs font-bold text-slate-500">최근 변경</h2>
        {view.changes.length === 0 ? (
          <p className="text-xs text-slate-400">아직 없어요.</p>
        ) : (
          <ul className="space-y-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
            {view.changes.map((c, i) => (
              <li key={i} className="flex gap-2">
                <span className="shrink-0 tabular-nums text-slate-400">{fmtChange(c.at)}</span>
                <span className="min-w-0 break-words">
                  <b className="font-semibold text-slate-800">{c.actor}</b> — {c.text}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      </div>

      {open?.kind === "member" && member && (
        <OrgMemberDialog org={org} view={view} member={member} onClose={() => setOpen(null)} onDone={setNotice} />
      )}
      {open?.kind === "add" && <OrgAddDialog org={org} view={view} onClose={() => setOpen(null)} onDone={setNotice} />}
      {open?.kind === "rename" && <OrgRenameDeptDialog org={org} view={view} onClose={() => setOpen(null)} onDone={setNotice} />}
    </div>
  );
}
