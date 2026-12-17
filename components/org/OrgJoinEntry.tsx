/**
 * OrgJoinEntry — /join 화면의 동작(ADR-0046). 연결 링크 글자는 주소 # 뒤에만 오고(서버·구글 로그인 기록에 안 남는다)
 * 이 탭의 sessionStorage 에만 잠깐 둔다 — 구글 로그인으로 다녀와도 이어서 연결할 수 있게.
 * 연결이 끝나거나 링크가 못 쓰는 것으로 밝혀지면 지운다. 화면 모양은 OrgJoinCard.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import OrgJoinCard, { type OrgJoinState } from "./OrgJoinCard";

const STORAGE_KEY = "gy_org_invite";
const TOKEN_RE = /^oi_[A-Za-z0-9_-]{32}$/;

function takeToken(): string | null {
  const fromLink = window.location.hash.replace(/^#/, "").trim();
  if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
  try {
    if (TOKEN_RE.test(fromLink)) {
      sessionStorage.setItem(STORAGE_KEY, fromLink);
      return fromLink;
    }
    const kept = sessionStorage.getItem(STORAGE_KEY) ?? "";
    return TOKEN_RE.test(kept) ? kept : null;
  } catch {
    return TOKEN_RE.test(fromLink) ? fromLink : null;
  }
}

function forget() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* 저장소가 막힌 브라우저 */
  }
}

async function post(token: string, mode: "peek" | "connect") {
  const res = await fetch("/api/org/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token, mode }),
  });
  return { status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

const reasonOf = (v: unknown): "invalid" | "taken" | "archived" => (v === "taken" || v === "archived" ? v : "invalid");

export default function OrgJoinEntry() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [state, setState] = useState<OrgJoinState | null>(null);
  const [busy, setBusy] = useState(false);

  const peek = useCallback(async (t: string) => {
    const { status, data } = await post(t, "peek").catch(() => ({ status: 0, data: {} as Record<string, unknown> }));
    if (status === 200 && data.ok) {
      setState({ kind: "invite", orgName: String(data.orgName ?? ""), name: String(data.name ?? ""), email: typeof data.email === "string" ? data.email : null });
      return;
    }
    if (status === 410) forget();
    setState({ kind: "error", reason: reasonOf(data.error) });
  }, []);

  useEffect(() => {
    const t = takeToken();
    setToken(t);
    if (t) void peek(t);
    else setState({ kind: "error", reason: "invalid" });
  }, [peek]);

  async function connect() {
    if (!token) return;
    setBusy(true);
    try {
      const { status, data } = await post(token, "connect");
      if (status === 200 && data.ok) {
        forget();
        window.location.assign(typeof data.next === "string" && data.next.startsWith("/") ? data.next : "/");
        return;
      }
      if (status === 401) return void (await peek(token));
      if (status === 410) forget();
      setState({ kind: "error", reason: reasonOf(data.error) });
    } catch {
      setState({ kind: "error", reason: "invalid" });
    } finally {
      setBusy(false);
    }
  }

  if (!state) return <p role="status" className="text-sm text-slate-500">링크 확인 중…</p>;
  return (
    <OrgJoinCard
      state={state}
      busy={busy}
      onConnect={connect}
      onSwitchAccount={() => void signOut({ callbackUrl: "/join" })}
    />
  );
}
