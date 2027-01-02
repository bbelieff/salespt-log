"use client";
/**
 * AI 비서(mcp-connector PR-2 · 사용법 2026-12-16). 연결 카드·끊기 · 이렇게 말해 보세요(예시 문장·바로가기 메뉴) · 새 연결은 주소 복사 + 앱별 순서.
 * 끊기 = 그 연결의 접근·갱신 토큰을 모두 폐기(ADR-0041).
 */
import { useState } from "react";
import { Copy, Check, Unplug } from "lucide-react";
import { AppTile, STEP_TONE } from "./AppTile";
import "./mcp.css";

export interface McpConnection {
  id: string;
  clientName: string;
  clientHost: string;
  connectedAt: string; // YYYY-MM-DD
  lastUsedAt: string | null; // YYYY-MM-DD HH:MM
  /** 최근 7일 단계별 기록 수 [STEP1, STEP2, STEP3]. */
  writes7d: [number, number, number];
}

export interface McpConnectionsProps {
  serverUrl: string;
  connections: McpConnection[];
  /** 기능 스위치가 꺼진 사람 — 연결 안내 대신 준비 중. */
  enabled: boolean;
  onDisconnect: (id: string) => Promise<void>;
}

const GUIDES: { app: string; host: string; steps: string[] }[] = [
  { app: "Claude", host: "claude.ai", steps: ["claude.ai 설정 › 커넥터", "「커스텀 커넥터 추가」에 주소 붙여 넣기", "경영일지 구글 계정으로 연결 허용"] },
  { app: "ChatGPT", host: "chatgpt.com", steps: ["설정 › 앱 › 고급 설정 › 개발자 모드 켜기", "「앱 만들기」에 주소 붙여 넣기", "경영일지 구글 계정으로 연결 허용"] },
];

function CopyUrl({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 pl-3.5">
      <code className="min-w-0 flex-1 truncate font-mono text-sm text-slate-800">{url}</code>
      <button type="button" onClick={() => { void navigator.clipboard?.writeText(url); setDone(true); setTimeout(() => setDone(false), 1500); }}
        className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold shadow-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${done ? "bg-emerald-600 text-white" : "bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-100"}`}>
        {done ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" />}{done ? "복사됨" : "주소 복사"}
      </button>
    </div>
  );
}

function Guide() {
  const [tab, setTab] = useState(0);
  const g = GUIDES[tab]!;
  return (
    <div className="mt-4">
      <div role="tablist" aria-label="연결할 앱" className="inline-flex rounded-xl bg-slate-100 p-1">
        {GUIDES.map((x, i) => (
          <button key={x.app} role="tab" type="button" aria-selected={tab === i} onClick={() => setTab(i)}
            className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${tab === i ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
            <AppTile host={x.host} name={x.app} size="sm" />{x.app}
          </button>
        ))}
      </div>
      <ol role="tabpanel" className="mt-3 space-y-2.5">
        {g.steps.map((t, i) => (
          <li key={t} className="flex items-start gap-3 text-sm text-slate-700">
            <span aria-hidden className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold tabular-nums text-blue-700">{i + 1}</span>
            <span className="pt-0.5">{t}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 이렇게 말해 보세요 — 도구(lib/service/mcp-server.ts)마다 한 문장. 바로가기 = MCP prompts(mcp-prompts.ts). */
const SAYINGS: { title: string; lines: string[] }[] = [
  { title: "물어보기", lines: ["오늘 뭐 해야 돼?", "이번 주 실적 알려줘", "아직 돈 안 들어온 곳 있어?", "한빛상사 전화 전에 정리해줘"] },
  { title: "기록하기", lines: ["한빛상사 부재, 내일 다시 걸게", "한빛상사 금요일 3시 사무실에서 미팅 잡았어", "한빛상사 500만 원에 계약했어", "한빛상사 오늘 300만 원 입금됐어", "한빛상사 어제 서류 접수했어, 진행건에 남겨줘", "(명함 사진 올리고) DB에 넣어줘", "(사업자등록증 올리고) 한빛상사 업체정보 채워줘"] },
  { title: "고치기", lines: ["한빛상사 미팅 다음 주 월요일로 미뤄", "한빛상사 전화번호 010-1234-5678로 고쳐", "방금 넣은 업체 지워 — 한 번 더 물어봐요"] },
  { title: "업무도구", lines: ["한빛상사 미팅 전에 알아봐줘", "내 계약 업체에 맞는 정책자금 있어?", "이번 주 새로 나온 청년 정책자금 보여줘", "지난주 트레이닝 피드백 뭐였지?"] },
];
const SHORTCUTS = ["아침 브리핑", "주간 회고", "전화 전 준비"];

function Usage() {
  return (
    <section aria-labelledby="mcp-usage" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/5">
      <h2 id="mcp-usage" className="font-semibold text-slate-900">이렇게 말해 보세요</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {SAYINGS.map((g) => (
          <div key={g.title}>
            <h3 className="text-xs font-bold text-slate-500">{g.title}</h3>
            <ul className="mt-1.5 space-y-1.5">
              {g.lines.map((l) => <li key={l} className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-sm text-slate-800">{l}</li>)}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-600">
        바로가기 메뉴: Claude 입력창 <b className="font-semibold text-slate-800">+</b> › 경영일지 ›{" "}
        {SHORTCUTS.map((t, i) => <span key={t}>{i > 0 && " · "}<span className="font-semibold text-slate-800">{t}</span></span>)}
      </p>
    </section>
  );
}

function ConnectionCard({ c, onDisconnect }: { c: McpConnection; onDisconnect: (id: string) => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = c.writes7d.reduce((a, b) => a + b, 0);
  const go = async () => {
    setBusy(true); setError(null);
    try { await onDisconnect(c.id); } catch { setError("끊지 못했어요. 잠시 뒤 다시 눌러 주세요."); setBusy(false); }
  };
  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/5">
      <div className="flex items-start gap-3">
        <AppTile host={c.clientHost} name={c.clientName} size="md" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-slate-900">{c.clientName}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />연결됨
            </span>
          </p>
          <p className="mt-0.5 text-sm tabular-nums text-slate-500">{c.clientHost} · {c.connectedAt} 연결</p>
        </div>
        {!asking && (
          <button type="button" onClick={() => setAsking(true)} aria-label={`${c.clientName} 연결 끊기`}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500">
            <Unplug aria-hidden className="h-4 w-4" /><span className="hidden sm:inline">끊기</span>
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-sm">
        <span className="tabular-nums text-slate-600">{c.lastUsedAt ? `마지막 사용 ${c.lastUsedAt}` : "아직 쓰지 않았어요"}</span>
        {total > 0 && (
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-500">7일 기록</span>
            {c.writes7d.map((n, i) => n > 0 && (
              <span key={i} className={`rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${STEP_TONE[(i + 1) as 1 | 2 | 3]}`}>STEP {i + 1} · {n}</span>
            ))}
          </span>
        )}
      </div>

      {asking && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3.5 py-2.5">
          <p className="min-w-0 flex-1 text-sm text-red-800">{c.clientName}에서 더는 기록할 수 없게 돼요.</p>
          <button type="button" onClick={() => setAsking(false)} disabled={busy}
            className="min-h-9 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-white">아니요</button>
          <button type="button" onClick={() => void go()} disabled={busy}
            className="min-h-9 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">{busy ? "끊는 중…" : "연결 끊기"}</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </li>
  );
}

export default function McpConnections({ serverUrl, connections, enabled, onDisconnect }: McpConnectionsProps) {
  if (!enabled) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center break-keep">
        <div className="flex items-center justify-center gap-3 opacity-60" aria-hidden>
          <AppTile host="claude.ai" name="Claude" size="md" /><span className="h-1 w-10 border-t-2 border-dashed border-slate-300" /><AppTile host="self" name="경영일지" size="md" />
        </div>
        <p className="mt-4 font-semibold text-slate-900">곧 열려요</p>
        <p className="mt-1 text-sm text-slate-500">열리면 새소식으로 알려 드려요.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 break-keep pt-3">
      <section aria-labelledby="mcp-list">
        <h2 id="mcp-list" className="mb-2.5 text-sm font-semibold text-slate-900">연결된 앱 <span className="tabular-nums text-slate-400">{connections.length}</span></h2>
        {connections.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-8 text-center">
            <div className="flex items-center justify-center gap-3" aria-hidden>
              <AppTile host="self" name="경영일지" size="md" /><span className="mcp-link h-1 w-10" /><span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 text-lg text-slate-400">+</span>
            </div>
            <p className="mt-4 font-semibold text-slate-900">아직 연결된 앱이 없어요</p>
            <p className="mt-1 text-sm text-slate-500">아래 주소로 Claude나 ChatGPT에 연결하면, 말로 기록할 수 있어요.</p>
          </div>
        ) : (
          <ul className="space-y-3">{connections.map((c) => <ConnectionCard key={c.id} c={c} onDisconnect={onDisconnect} />)}</ul>
        )}
      </section>

      <Usage />

      <section aria-labelledby="mcp-add" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/5">
        <h2 id="mcp-add" className="font-semibold text-slate-900">새 앱 연결</h2>
        <p className="mt-1 text-sm text-slate-500">이 주소를 AI 앱의 커넥터에 붙여 넣으세요.</p>
        <div className="mt-3"><CopyUrl url={serverUrl} /></div>
        <Guide />
      </section>
    </div>
  );
}
