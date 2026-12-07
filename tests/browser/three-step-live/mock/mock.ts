/**
 * 목업 전용 fetch 대역 — /api/* 만 가로채 가상 값으로 답한다. 앱 묶음(app.js)보다 먼저 실행된다.
 * 라우트는 fx-*.ts 가 register() 로 붙인다. 못 찾은 요청은 window.__mockMisses 에 남기고 빈 응답.
 * 저장(POST/PATCH/PUT/DELETE)은 브라우저 메모리에서만 바뀐다 — 새로고침하면 처음으로.
 */
export type Req = { method: string; path: string; query: URLSearchParams; body: unknown; parts: string[] };
export type Handler = (req: Req) => unknown | Promise<unknown>;
type Route = { method: string; re: RegExp; h: Handler };

const routes: Route[] = [];
export function register(method: string, pattern: string | RegExp, h: Handler) {
  const re = typeof pattern === "string" ? new RegExp("^" + pattern.replace(/:[a-z]+/gi, "([^/]+)") + "$") : pattern;
  routes.push({ method: method.toUpperCase(), re, h });
}
export const json = (status: number, body: unknown) => ({ __status: status, body });

declare global {
  interface Window {
    __mockMisses: string[];
    __mockLog: string[];
  }
}
window.__mockMisses = [];
window.__mockLog = [];

const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const u = new URL(raw, "http://mock.local");
  if (!u.pathname.startsWith("/api/")) return realFetch(input, init);
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  let body: unknown = undefined;
  const b = init?.body;
  if (typeof b === "string") {
    try {
      body = JSON.parse(b);
    } catch {
      body = b;
    }
  } else if (b instanceof FormData) body = Object.fromEntries(b.entries());
  const key = `${method} ${u.pathname}`;
  window.__mockLog.push(key + u.search);
  for (const r of routes) {
    if (r.method !== method && r.method !== "*") continue;
    const m = u.pathname.match(r.re);
    if (!m) continue;
    let out: unknown;
    try {
      out = await r.h({ method, path: u.pathname, query: u.searchParams, body, parts: m.slice(1).map(decodeURIComponent) });
    } catch (e) {
      console.error("[mock]", key, e);
      return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { "content-type": "application/json" } });
    }
    await new Promise((res) => setTimeout(res, 120));
    if (out && typeof out === "object" && "__status" in (out as object)) {
      const o = out as { __status: number; body: unknown };
      return new Response(JSON.stringify(o.body ?? {}), { status: o.__status, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify(out ?? { ok: true }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (!window.__mockMisses.includes(key)) window.__mockMisses.push(key);
  console.warn("[mock] 없는 라우트", key);
  if (method !== "GET") return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
  return new Response(JSON.stringify({ error: "mock route missing" }), { status: 404, headers: { "content-type": "application/json" } });
};
