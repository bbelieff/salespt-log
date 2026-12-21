/**
 * OrgViewOnlyBanner — 조직 관리자가 「기록 보기」로 연 탭 맨 위 띠(3단계, ADR-0046).
 * 그 탭은 보기 전용이다: 서버가 저장을 거절하고(관리자 본인 기록으로 새지 않게), 이 띠가 누구 기록인지 늘 보여 준다.
 * ‹ › = 앞·뒤 사람(내 담당 먼저 가나다), 「사람 바꾸기」 = 이름 찾아 고르기. 바꾸면 보던 화면 그대로 다시 읽는다.
 * 「닫기」 = 대리 보기를 끄고 탭을 닫는다. 탭이 안 닫히는 브라우저는 조직 관리 화면으로 돌아간다.
 */
"use client";

import { useMemo, useState } from "react";
import AppDialog, { AppDialogClose } from "@/components/ui/AppDialog";
import { switchOrgView, useOrgViewPeople } from "@/query/org-dashboard-hooks";

const NAV =
  "grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-amber-300 bg-white text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:border-amber-200 disabled:text-amber-300 disabled:hover:bg-white";
const BTN =
  "min-h-11 shrink-0 rounded-lg border border-amber-300 bg-white px-3 text-sm font-bold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50";

const icon = (d: string) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

interface Pickable {
  key: string;
  name: string;
  department: string;
  mine: boolean;
}

function PickDialog({
  people,
  currentKey,
  busy,
  onPick,
  onClose,
}: {
  people: Pickable[];
  currentKey: string;
  busy: boolean;
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? people.filter((p) => p.name.toLowerCase().includes(t) || p.department.toLowerCase().includes(t)) : people;
  }, [people, q]);
  return (
    <AppDialog onClose={onClose} labelledBy="org-view-pick-title" size="sm" dismissOnBackdrop className="bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="org-view-pick-title" className="text-lg font-bold text-slate-900">
          누구 기록을 볼까요
        </h2>
        <AppDialogClose aria-label="닫기" className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100">
          {icon("M6 6l12 12M18 6L6 18")}
        </AppDialogClose>
      </div>
      <label className="mt-3 flex h-11 items-center gap-2 rounded-lg border border-slate-400 px-3 focus-within:ring-2 focus-within:ring-blue-400">
        <span className="sr-only">이름 찾기</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="이름 찾기"
          autoComplete="off"
          data-autofocus
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500"
        />
      </label>
      <ul aria-label="조직원" className="mt-2 max-h-80 overflow-y-auto">
        {list.length === 0 && <li className="px-2 py-3 text-sm text-slate-600">찾는 사람이 없어요.</li>}
        {list.map((p) => {
          const cur = p.key === currentKey;
          return (
            <li key={p.key}>
              <button
                type="button"
                disabled={busy || cur}
                aria-current={cur || undefined}
                onClick={() => onPick(p.key)}
                className={`flex min-h-12 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${cur ? "bg-amber-50" : ""}`}
              >
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm font-bold text-slate-900">{p.name}</b>
                  <span className="block truncate text-xs text-slate-600">{[p.department || "부서 없음", p.mine ? "내 담당" : ""].filter(Boolean).join(" · ")}</span>
                </span>
                {cur && <span className="shrink-0 text-xs font-bold text-amber-800">보는 중</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </AppDialog>
  );
}

export default function OrgViewOnlyBanner({ name }: { name: string }) {
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = useOrgViewPeople();
  const people = q.data?.people ?? [];
  const idx = people.findIndex((p) => p.key === q.data?.currentKey);
  const prev = idx > 0 ? people[idx - 1] : undefined;
  const next = idx >= 0 && idx < people.length - 1 ? people[idx + 1] : undefined;

  async function go(key: string) {
    setBusy(true);
    setError(null);
    try {
      await switchOrgView(key);
    } catch (e) {
      setError(e instanceof Error ? e.message : "사람을 바꾸지 못했어요.");
      setBusy(false);
    }
  }

  async function close() {
    setBusy(true);
    try {
      await fetch("/api/org/view", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: null }),
      });
    } finally {
      window.close();
      window.location.assign("/org");
    }
  }

  return (
    <div role="status" className="sticky top-0 z-40 border-b border-amber-200 bg-amber-50 px-4 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="w-full min-w-0 break-words text-sm text-amber-900 2xl:w-auto 2xl:flex-1">
          <b className="font-black">{name}</b> 님 기록 · 보기 전용
        </p>
        <div className="flex flex-1 items-center justify-end gap-2 2xl:flex-none">
          {people.length > 1 && (
            <>
              <button type="button" aria-label={prev ? `이전 사람 ${prev.name}` : "이전 사람"} disabled={busy || !prev} onClick={() => prev && go(prev.key)} className={NAV}>
                {icon("M15 18l-6-6 6-6")}
              </button>
              {idx >= 0 && (
                <span className="min-w-12 text-center text-sm font-bold tabular-nums text-amber-900">
                  {idx + 1} / {people.length}
                </span>
              )}
              <button type="button" aria-label={next ? `다음 사람 ${next.name}` : "다음 사람"} disabled={busy || !next} onClick={() => next && go(next.key)} className={NAV}>
                {icon("M9 18l6-6-6-6")}
              </button>
              <button type="button" disabled={busy} onClick={() => setPicking(true)} className={`${BTN} mr-auto 2xl:mr-0`}>
                사람 바꾸기
              </button>
            </>
          )}
          <button type="button" disabled={busy} onClick={close} className={BTN}>
            닫기
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
      {picking && (
        <PickDialog
          people={people}
          currentKey={q.data?.currentKey ?? ""}
          busy={busy}
          onPick={(key) => {
            setPicking(false);
            void go(key);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}
