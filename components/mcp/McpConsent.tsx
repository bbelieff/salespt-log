"use client";
/**
 * AI 앱 연결 동의 화면(mcp-connector PR-2). /oauth/authorize 가 구글 로그인 확인 뒤 보여 준다.
 * 허용 = 이 계정의 STEP 1~3 기록을 그 앱이 읽고, 적고, 고치고, 지울 수 있다. 다른 사람 기록은 없다(ADR-0041).
 * 저장은 바로(belie 2026-12-15), 업체 지우기만 한 번 더 묻는다. 도구(lib/service/mcp-server.ts)를 바꾸면 이 글도 함께 고친다.
 */
import { ShieldCheck, Search } from "lucide-react";
import { AppTile, StepBadge } from "./AppTile";
import "./mcp.css";

export interface McpConsentProps {
  /** 등록된 클라이언트 이름(예: Claude, ChatGPT). */
  clientName: string;
  /** 돌아갈 주소의 호스트 — 사용자가 진짜 그 앱인지 확인하는 단서. */
  clientHost: string;
  email: string;
  busy?: "allow" | "deny" | null;
  error?: string | null;
  onAllow: () => void;
  onDeny: () => void;
  /** 다른 구글 계정으로 — 로그아웃 후 이 화면으로 돌아온다. */
  switchAccountHref?: string;
}

const SCOPES: { step: 1 | 2 | 3; title: string; detail: string }[] = [
  { step: 1, title: "DB관리", detail: "DB 추가·고치기·지우기 · 컨택 결과와 메모 · 업체정보" },
  { step: 2, title: "일정·계약", detail: "미팅 예약·변경·결과 · 계약 등록" },
  { step: 3, title: "실무/수납", detail: "실무진행 · 수납 · 할 일 추가·지우기" },
];

export default function McpConsent({ clientName, clientHost, email, busy = null, error = null, onAllow, onDeny, switchAccountHref }: McpConsentProps) {
  return (
    <main className="flex min-h-dvh justify-center bg-gradient-to-b from-slate-50 to-slate-100 px-4 py-8 sm:items-center sm:py-12">
      <div className="w-full max-w-md break-keep">
        <section aria-labelledby="mcp-consent-title" className="rounded-3xl border border-slate-200/80 bg-white px-6 pb-6 pt-8 shadow-xl shadow-slate-900/5 sm:px-8">
          <div className="flex items-center justify-center gap-3" aria-hidden>
            <AppTile host={clientHost} name={clientName} />
            <span className={`mcp-link h-1 w-14 ${busy === "allow" ? "is-busy" : ""}`} />
            <AppTile host="self" name="경영일지" />
          </div>

          <h1 id="mcp-consent-title" className="mt-6 text-center text-xl sm:text-2xl font-bold leading-snug tracking-tight text-slate-900 text-balance">
            {clientName}에서 경영일지를<br />쓸 수 있게 할까요?
          </h1>
          <p className="mt-2 text-center text-sm text-slate-500">{clientHost}</p>

          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5">
            <span aria-hidden className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-700">
              {email.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{email}</span>
            {switchAccountHref && <a href={switchAccountHref} className="shrink-0 text-sm font-semibold text-blue-700 hover:underline underline-offset-4">다른 계정</a>}
          </div>

          <h2 className="mt-6 text-sm font-semibold text-slate-900">말로 시키면 이런 일을 해요</h2>
          <ul className="mt-2.5 divide-y divide-slate-100 rounded-2xl border border-slate-200">
            {SCOPES.map((s) => (
              <li key={s.step} className="flex items-center gap-3 px-3.5 py-3">
                <StepBadge step={s.step} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{s.title}</p>
                  <p className="text-sm text-slate-600">{s.detail}</p>
                </div>
              </li>
            ))}
            <li className="flex items-center gap-3 px-3.5 py-3">
              <span className="inline-flex h-6 w-16 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600"><Search aria-hidden className="h-3.5 w-3.5" /></span>
              <p className="text-sm text-slate-700">업체 기록 · 업체정보(신용점수·매출 등) · 할 일 · 실적 · 트레이닝일지 보기</p>
            </li>
          </ul>

          <p className="mt-4 flex gap-2.5 text-sm leading-relaxed text-slate-600">
            <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>시키면 바로 저장해요. 업체를 지울 때만 한 번 더 물어보고, 지운 것은 휴지통에서 되살릴 수 있어요. 다른 사람의 기록은 볼 수 없어요.</span>
          </p>

          {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <div className="mt-6 grid gap-2">
            <button type="button" onClick={onAllow} disabled={busy !== null}
              className="min-h-12 rounded-xl bg-blue-700 px-5 text-base font-semibold text-white shadow-sm shadow-blue-900/20 transition-colors hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-60">
              {busy === "allow" ? "연결하는 중…" : "연결 허용"}
            </button>
            <button type="button" onClick={onDeny} disabled={busy !== null}
              className="min-h-11 rounded-xl px-5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-60">
              {busy === "deny" ? "돌아가는 중…" : "취소"}
            </button>
          </div>
        </section>
        <p className="mt-4 text-center text-xs text-slate-500">설정 › 연결된 AI 앱에서 언제든 끊을 수 있어요</p>
      </div>
    </main>
  );
}
