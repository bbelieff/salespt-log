/**
 * 캘린더 탭 상단 "구글 캘린더 연동" 카드 (gcal-1, google-calendar-sync §4).
 * 문구는 §4-1 확정판 그대로 — 금지 용어(동기화·토큰·만료·OAuth·캘린더 ID) 화면 노출 금지.
 * 미연결 / 연결됨 / 실패(연결이 풀렸어요) 3상태. 이벤트 전파는 gcal-2.
 */
"use client";

import DisclosureChevron from '@/components/ui/DisclosureChevron';
import { useCallback, useEffect, useState } from "react";

interface Cal { id: string; summary: string; primary: boolean }
interface Settings { calendarId: string; meetingReminder?: boolean; canCreateCalendar?: boolean; appCalendarId?: string }
interface CardState { connected: boolean; settings: Settings; calendars: Cal[]; account: string; error: boolean; impersonated: boolean }

/** 임퍼스네이션 안내(§4-1 톤) — 연결·해제·변경 버튼 대신 표시. */
const SELF_ONLY_MSG = "본인 로그인에서만 연결할 수 있어요";

/**
 * 복귀 사유(`?gcal=`) → 안내 문구. 콜백 라우트의 GcalFailKind 와 짝.
 * 원칙(§4-1 톤): 금지 용어(동기화·토큰·만료·OAuth) 노출 금지 + **다음에 뭘 하면 되는지**를 준다.
 * 이전엔 모든 실패가 "연결에 실패했어요. 다시 시도해 주세요" 하나로 뭉쳐, 다시 눌러도
 * 같은 이유로 실패하는 사용자가 원인을 알 수 없었다(2026-07-28 진단).
 */
const GCAL_TOAST: Record<string, string> = {
  connected: "구글 캘린더에 연결됐어요. 기존 일정은 [다시 올리기]를 누르면 올라가요",
  denied: "연결을 취소했어요",
  selfonly: SELF_ONLY_MSG,
  // state 쿠키 없음/불일치 — 창을 오래 열어뒀거나 다른 브라우저·시크릿창에서 돌아온 경우.
  expired: "시간이 지나 연결이 끊겼어요. [연결하기]를 다시 눌러 주세요",
  // registry 행이 없어 저장할 곳이 없음 — 승인 전 계정.
  unregistered: "아직 등록이 끝나지 않은 계정이에요. 관리자 승인 후 연결할 수 있어요",
  // refresh_token 미수신 — 구글 화면에서 권한을 끝까지 허용하지 않음.
  noconsent: "구글 화면에서 [허용]까지 눌러야 연결돼요. 다시 시도해 주세요",
};
const GCAL_TOAST_FALLBACK = "연결에 실패했어요. 다시 시도해도 안 되면 관리자에게 알려 주세요";

/** collapsed = PC 한 달 보드 왼쪽 열 — 접힌 한 줄로 시작하고, 연결이 안 됐거나 풀렸을 때만 펼친다. */
export default function GcalConnectCard({ collapsed = false }: { collapsed?: boolean }) {
  const [state, setState] = useState<CardState | null>(null);
  const [expanded, setExpanded] = useState(!collapsed);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [calName, setCalName] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/gcal", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as CardState;
    setState(data);
    if (collapsed && (!data.connected || data.error)) setExpanded(true);
  }, [collapsed]);

  useEffect(() => { void load(); }, [load]);

  // OAuth 콜백 복귀 처리 (?gcal=connected|denied|selfonly|expired|unregistered|noconsent|error)
  // — 사유별 안내 토스트 후 쿼리 정리.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("gcal");
    if (!p) return;
    setToast(GCAL_TOAST[p] ?? GCAL_TOAST_FALLBACK);
    window.history.replaceState(null, "", window.location.pathname);
    // 실패 안내는 읽는 데 시간이 더 걸린다(무엇을 해야 하는지 담고 있음).
    const t = setTimeout(() => setToast(null), p === "connected" || p === "denied" ? 3500 : 6000);
    return () => clearTimeout(t);
  }, []);

  const patch = async (body: Partial<Settings>) => {
    setBusy(true);
    const res = await fetch("/api/gcal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as { settings?: Settings & { moved?: number } };
      if (data.settings) {
        const { moved, ...settings } = data.settings;
        setState((s) => (s ? { ...s, settings } : s));
        if (moved) {
          setToast(`일정 ${moved}개를 새 캘린더로 옮겼어요`);
          setTimeout(() => setToast(null), 3500);
        }
      }
    } else if (body.calendarId !== undefined) {
      setToast("캘린더를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요");
      setTimeout(() => setToast(null), 3500);
    }
    setBusy(false);
  };

  const disconnect = async () => {
    setBusy(true);
    await fetch("/api/gcal", { method: "DELETE" });
    setBusy(false);
    setToast("이미 등록된 일정은 구글에 남아요");
    await load();
    setTimeout(() => setToast(null), 3500);
  };

  // 전용 캘린더 만들기(ADR-0042) — 만든 뒤 목록을 다시 받아 드롭다운에 새 캘린더가 보이게.
  const createCalendar = async () => {
    const name = calName.trim();
    if (!name) return;
    setBusy(true);
    const res = await fetch("/api/gcal/calendar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    if (res.ok) {
      const d = (await res.json().catch(() => ({}))) as { moved?: number };
      setCalName("");
      await load();
      setToast(d.moved ? `「${name}」 캘린더를 만들고 일정 ${d.moved}개를 옮겼어요` : `「${name}」 캘린더를 만들었어요`);
    } else {
      setToast("캘린더를 만들지 못했어요. 잠시 후 다시 시도해 주세요");
    }
    setBusy(false);
    setTimeout(() => setToast(null), 4000);
  };

  const resync = async () => {
    setBusy(true);
    const res = await fetch("/api/gcal/resync", { method: "POST" });
    setBusy(false);
    if (res.ok) {
      const d = (await res.json().catch(() => ({}))) as { pushed?: number };
      setToast(`일정 ${d.pushed ?? 0}개를 다시 올렸어요`);
    } else {
      setToast(res.status === 409 ? "먼저 구글 캘린더를 연결해 주세요" : "잠시 후 다시 시도해 주세요");
    }
    setTimeout(() => setToast(null), 3500);
  };

  const card = "rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-sm";

  if (state === null) {
    return <div className={`${card} text-neutral-400`}>구글 캘린더 연동 …</div>;
  }

  const status = state.error ? "연결이 풀렸어요" : state.connected ? "연결됨" : "연결 필요";
  const statusClass = state.error
    ? "bg-red-50 text-red-600"
    : state.connected
      ? "bg-green-50 text-green-700"
      : "bg-neutral-100 text-neutral-500";

  return (
    <section className={card} aria-label="구글 캘린더 연동">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls="gcal-connect-controls"
        onClick={() => setExpanded((open) => !open)}
        className="flex w-full min-w-0 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
      >
        <span className="shrink-0 font-semibold text-neutral-900">구글 캘린더 연동</span>
        {state.account && <span className="min-w-0 flex-1 truncate text-xs text-neutral-400" title={state.account}>{state.account}</span>}
        {!state.account && <span className="min-w-0 flex-1" />}
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${statusClass}`}>{status}</span>
        <span className="shrink-0 text-xs text-neutral-400" aria-hidden="true"><DisclosureChevron open={expanded} /></span>
        <span className="sr-only">{expanded ? "접기" : "펼치기"}</span>
      </button>

      <div id="gcal-connect-controls" hidden={!expanded} className="mt-2 border-t border-neutral-100 pt-2">
        {state.error ? (
          state.impersonated ? (
            <p className="text-xs text-neutral-400">{SELF_ONLY_MSG}</p>
          ) : (
            <a href="/api/gcal/auth" className="inline-flex h-8 items-center rounded-lg bg-neutral-900 px-3 text-xs font-medium text-white">다시 연결</a>
          )
        ) : !state.connected ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 text-xs text-neutral-500">예약한 일정이 내 구글 캘린더에 자동으로 등록돼요</p>
              {state.impersonated ? (
                <p className="text-xs text-neutral-400">{SELF_ONLY_MSG}</p>
              ) : (
                <a href="/api/gcal/auth" className="inline-flex h-8 shrink-0 items-center rounded-lg bg-neutral-900 px-3 text-xs font-medium text-white">연결하기</a>
              )}
            </div>
            {!state.impersonated && <p className="mt-1 text-xs text-neutral-400">경고가 떠도 안전해요. [고급] → [이동]을 눌러 주세요.</p>}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex min-w-[180px] flex-[1_1_260px] items-center gap-2">
                <span className="shrink-0 text-neutral-500">캘린더</span>
                <select
                  disabled={busy || state.impersonated}
                  value={state.settings.calendarId}
                  onChange={(e) => patch({ calendarId: e.target.value })}
                  className="min-w-0 flex-1 truncate rounded-lg border border-neutral-200 px-2 py-1.5 disabled:opacity-50"
                >
                  {(state.calendars.length ? state.calendars : [{ id: "primary", summary: "기본 캘린더", primary: true }]).map((c) => (
                    <option key={c.id} value={c.id}>{c.summary}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={busy || state.impersonated}
                onClick={resync}
                className="shrink-0 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs text-neutral-600 disabled:opacity-50"
              >
                다시 올리기
              </button>
              <button type="button" disabled={busy || state.impersonated} onClick={disconnect} className="shrink-0 px-1 text-xs text-neutral-400 underline disabled:opacity-50">연결 해제</button>
            </div>
            <label className="mt-2 flex w-fit items-center gap-2 text-xs text-neutral-600">
              <input
                type="checkbox"
                disabled={busy || state.impersonated}
                checked={state.settings.meetingReminder !== false}
                onChange={(e) => patch({ meetingReminder: e.target.checked })}
                className="h-4 w-4 accent-neutral-900"
              />
              미팅 30분 전 구글 알림
            </label>
            {!state.impersonated && !(state.settings.appCalendarId && state.calendars.some((c) => c.id === state.settings.appCalendarId)) && (
              state.settings.canCreateCalendar ? (
                <form
                  className="mt-2 flex flex-wrap items-center gap-2"
                  onSubmit={(e) => { e.preventDefault(); void createCalendar(); }}
                >
                  <span className="shrink-0 text-xs text-neutral-500">전용 캘린더</span>
                  <input
                    value={calName}
                    onChange={(e) => setCalName(e.target.value)}
                    maxLength={50}
                    placeholder="업체명 (예: 한빛상사)"
                    aria-label="전용 캘린더 이름"
                    className="min-w-0 flex-[1_1_160px] rounded-lg border border-neutral-200 px-2 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy || !calName.trim()}
                    className="shrink-0 rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                  >
                    만들기
                  </button>
                </form>
              ) : (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 text-xs text-neutral-500">영업 일정만 담는 전용 캘린더는 한 번 더 연결하면 만들 수 있어요</p>
                  <a href="/api/gcal/auth" className="inline-flex h-8 shrink-0 items-center rounded-lg border border-neutral-200 px-2.5 text-xs text-neutral-700">다시 연결</a>
                </div>
              )
            )}
            <p className="mt-2 text-xs text-neutral-500">구글 캘린더에 직접 넣은 일정은 캘린더를 열 때 일반 일정으로 들어와요</p>
            {state.impersonated && <p className="mt-2 text-xs text-neutral-400">{SELF_ONLY_MSG}</p>}
          </>
        )}
      </div>
      {toast && <p role="status" className="mt-2 text-xs text-neutral-500">{toast}</p>}
    </section>
  );
}
