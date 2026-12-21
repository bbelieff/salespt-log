// 조직 관리(ADR-0046) 화면 확인용 합성 서버 — 실제 컴포넌트·CSS·글꼴, 합성 /api/org(메모리, 지어낸 이름).
// production build 뒤에 `node tests/browser/org-manage-server.mjs` (PORT 로 포트 지정).
import { context } from "esbuild";
import { mkdtempSync, readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const dir = mkdtempSync(join(tmpdir(), "org-manage-"));
const css = spawnSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-i", "app/globals.css", "-o", join(dir, "style.css")], { encoding: "utf8" });
assert.equal(css.status, 0, css.stderr);
const bundle = await context({
  entryPoints: ["tests/browser/org-manage-fixture.tsx"], bundle: true, outfile: join(dir, "app.js"),
  platform: "browser", jsx: "automatic", logLevel: "warning",
  define: { "process.env": "{}", "process.env.NODE_ENV": '"development"' },
  plugins: [{ name: "fixture-next", setup(b) {
    b.onResolve({ filter: /^next\/(navigation|link)$/ }, (args) => ({ path: args.path, namespace: "fixture" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({ loader: "js", resolveDir: process.cwd(), contents: args.path.endsWith("navigation")
      ? "export const useRouter=()=>({push:p=>window.__fixtureNavigate(p),replace:p=>window.__fixtureNavigate(p),back:()=>history.back(),refresh:()=>{},prefetch:()=>{}});"
        + "export const usePathname=()=>location.pathname; export const useSearchParams=()=>new URLSearchParams(location.search); export const redirect=p=>window.__fixtureNavigate(p);"
      : 'import React from "react"; export default function Link({href,children,prefetch,replace,scroll,...rest}){return React.createElement("a",{...rest,href:String(href)},children)}' }));
  } }],
});
await bundle.rebuild();

const builtCss = readdirSync(".next/static/css").filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(".next/static/css", f), "utf8")).join("\n");
const faces = (builtCss.match(/@font-face\{[^}]+\}/g) ?? []).filter((s) => s.includes("Noto")).join("\n");
const family = faces.match(/font-family:([^;]+);/)?.[1];
assert.ok(family, "Build first for production font assets");
const fontCss = faces.replaceAll("../media/", "/media/").replaceAll("/_next/static/media/", "/media/") + ":root{--font-noto-sans-kr:" + family + "}";
const media = new Map(readdirSync(".next/static/media").map((f) => ["/media/" + f, join(".next/static/media", f)]));
const html = '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>조직 관리 확인</title><link rel="stylesheet" href="/font.css"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/app.css"><body class="min-h-dvh bg-slate-50 font-sans text-slate-900 antialiased"><div id="root"></div><script src="/app.js"></script></body></html>';

// ── 합성 조직(경계값: 긴 부서·긴 이름·큰 숫자·미연결·관리만·보관) ──
const L = "한빛영업(조직)";
const m = (key, name, department, o = {}) => ({ key, name, department, connected: true, isManager: false, manageOnly: false, managerKey: "", archived: false, stats: { 미팅예정: 3, 미팅완료: 2, 계약: 1 }, ...o });
const state = {
  members: [
    m("local:1", "김하늘", "영업1부", { isManager: true, stats: { 미팅예정: 12, 미팅완료: 9, 계약: 4 } }),
    m("local:2", "박서준", "영업1부", { isManager: true, manageOnly: true }),
    m("local:3", "남궁가나다라", "영업본부 수도권 동부2팀", { managerKey: "local:1", stats: { 미팅예정: 1234, 미팅완료: 999, 계약: 120 } }),
    m("local:4", "이도윤", "영업본부 수도권 동부2팀", { connected: false, managerKey: "local:2", stats: { 미팅예정: 0, 미팅완료: 0, 계약: 0 } }),
    m("local:5", "최가온", "영업1부", { managerKey: "local:2" }),
    m("local:6", "정하린", "", { connected: false }),
    m("local:7", "오", "영업1부"),
    m("local:8", "한지우", "영업1부", { archived: true }),
    m("local:9", "황보가나다라마바사아자차", "영업1부", { managerKey: "local:1" }),
  ],
  changes: [
    { at: "2026-12-17T11:20:00Z", actor: "김하늘", text: "남궁가나다라 부서 이동(영업1부 → 영업본부 수도권 동부2팀)" },
    { at: "2026-12-17T09:05:00Z", actor: "마스터", text: "박서준 관리자 지정(관리만)" },
    { at: "2026-12-16T08:00:00Z", actor: "김하늘", text: "한지우 보관" },
  ],
};
const md = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
function viewOf(url, master) {
  const from = url.searchParams.get("from"), to = url.searchParams.get("to"), qn = Number(url.searchParams.get("q") ?? 0);
  const ranges = { 1: ["2026-06-12", "2026-09-03"], 2: ["2026-09-04", "2026-11-26"], 3: ["2026-11-27", "2027-02-18"] };
  const quarterNo = from && to ? 0 : qn >= 1 && qn <= 3 ? qn : 3;
  const [pf, pt] = quarterNo === 0 ? [from, to] : ranges[quarterNo];
  return {
    orgName: "한빛영업", label: L, canSetManager: master, meKey: master ? "" : "local:1",
    orgStartISO: "2026-06-12", periodFrom: pf, periodTo: pt, quarterNo, currentQuarterNo: 3,
    members: state.members, changes: state.changes,
  };
}
// ── 현황 탭(/api/org/dashboard) 합성 숫자 — 큰 숫자·음수 매출(반환)·기록 없음·연결 전·긴 이름 ──
const CH = ["매입DB", "직접생산", "현수막", "콜·지·기·소"];
const NUM = {
  "local:1": { f: [98, 61, 30, 22, 6], rev: 16_400_000, last: "2026-12-17", wk: [2, 0, 1, 0, 0, 0, 1], weeks: [[8, 2], [9, 3], [5, 1]] },
  "local:3": { f: [12_345, 9_876, 1_234, 999, 120], rev: 1_234_567_890, last: "2026-12-05", wk: [0, 0, 0, 0, 0, 0, 0], weeks: [[400, 50], [380, 40], [219, 30]], open: ["2026-12-08", "2026-12-09", "2026-12-15"] },
  "local:5": { f: [84, 52, 20, 16, 5], rev: 12_100_000, last: "2026-12-16", wk: [1, 0, 0, 2, 1, 0, 0], weeks: [[6, 2], [6, 2], [4, 1]], todo: ["2026-12-10", "2026-12-12"] },
  "local:7": { f: [3, 1, 1, 1, 0], rev: -500_000, last: "2026-12-14", wk: [0, 0, 0, 0, 0, 0, 0], weeks: [[1, 0], [0, 0], [0, 0]] },
  "local:9": { f: [40, 20, 8, 6, 2], rev: 2_700_000, last: "", wk: [0, 1, 0, 0, 0, 0, 0], weeks: [[2, 1], [2, 1], [2, 0]] },
};
function dashOf(url, master, referer) {
  const v = viewOf(url, master);
  const empty = new URL(referer || "http://x/").searchParams.get("empty") === "1";
  const live = state.members.filter((x) => !x.archived);
  const players = empty ? [] : live.filter((x) => !x.manageOnly);
  const managers = new Set(live.filter((x) => x.isManager).map((x) => x.key));
  const inNow = v.quarterNo === 0 || v.quarterNo === v.currentQuarterNo;
  const people = players.map((x) => {
    const n = (x.connected && NUM[x.key]) || { f: [0, 0, 0, 0, 0], rev: 0, last: "", wk: [0, 0, 0, 0, 0, 0, 0], weeks: [] };
    const [db, contact, planned, done, contract] = n.f;
    const channels = Object.fromEntries(CH.map((c, i) => [c, { db: Math.round((db * [5, 3, 1, 1][i]) / 10), contract: i === 0 ? Math.ceil(contract / 2) : i === 1 ? Math.floor(contract / 2) : 0 }]));
    return {
      key: x.key, name: x.name, department: x.department, managerKey: managers.has(x.managerKey) ? x.managerKey : "", isManager: x.isManager, connected: x.connected,
      funnel: { db, contact, planned, done, contract }, revenue: n.rev, channels,
      weeks: Array.from({ length: 12 }, (_, i) => (n.weeks[i] ? { done: n.weeks[i][0], contract: n.weeks[i][1] } : { done: 0, contract: 0 })),
      thisWeek: n.wk, lastISO: x.connected ? n.last : "", openMeetings: n.open ?? [], overdueTodos: n.todo ?? [],
    };
  }).sort((a, b) => a.name.localeCompare(b.name, "ko"));
  return {
    orgName: v.orgName, label: L, meKey: v.meKey, orgStartISO: v.orgStartISO, periodFrom: v.periodFrom, periodTo: v.periodTo,
    quarterNo: v.quarterNo, currentQuarterNo: v.currentQuarterNo, todayISO: "2026-12-17", weekFrom: "2026-12-11", weekTo: "2026-12-17",
    currentWeekNo: inNow ? 3 : 0,
    counts: { players: players.length, connected: players.filter((x) => x.connected).length, manageOnly: live.filter((x) => x.manageOnly).length, archived: state.members.length - live.length },
    people,
  };
}
const viewPeople = () => ({
  currentKey: "local:3",
  people: state.members.filter((x) => x.connected && !x.archived && !x.manageOnly && x.key !== "local:1")
    .map((x) => ({ key: x.key, name: x.name, department: x.department, mine: x.managerKey === "local:1", lastISO: NUM[x.key]?.last ?? "" }))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name, "ko")),
});
const INVITE = "https://app.example.test/join#oi_SyntheticFixtureTokenOnly0000000000";
function act(body, master) {
  const who = master ? "마스터" : "김하늘";
  const find = (k) => state.members.find((x) => x.key === k);
  const log = (text) => state.changes.unshift({ at: new Date().toISOString(), actor: who, text });
  let extra = {};
  switch (body.action) {
    case "add": state.members.push(m(`local:${state.members.length + 1}`, body.name, body.department, { connected: false })); log(`${body.name} 추가`); extra = { inviteUrl: INVITE }; break;
    case "move": find(body.key).department = body.department; log(`${find(body.key).name} 부서 이동`); if (body.department === "영업1부") extra = { warning: "명단은 바꿨어요. 드라이브 폴더는 옮기지 못했어요 — 운영폴더에서 직접 옮겨 주세요." }; break;
    case "assign": find(body.key).managerKey = body.managerKey; log(`${find(body.key).name} 담당 관리자`); break;
    case "archive": find(body.key).archived = true; log(`${find(body.key).name} 보관`); break;
    case "restore": find(body.key).archived = false; log(`${find(body.key).name} 되돌림`); break;
    case "renameDept": for (const x of state.members) if (x.department === body.from) x.department = body.to; log(`부서 이름 ${body.from} → ${body.to}`); break;
    case "setManager": Object.assign(find(body.key), { isManager: body.on, manageOnly: body.on && !!body.manageOnly }); log(`${find(body.key).name} 관리자 ${body.on ? "지정" : "해제"}`); break;
    case "invite": log(`${find(body.key).name} 연결 링크 만듦`); extra = { inviteUrl: INVITE }; break;
  }
  return extra;
}

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
  const send = (status, type, body) => { res.writeHead(status, { "Content-Type": type }); res.end(body); };
  if (path === "/font.css") return send(200, "text/css", fontCss);
  if (media.has(path)) return send(200, "font/woff2", readFileSync(media.get(path)));
  if (["/app.js", "/app.css", "/style.css"].includes(path)) {
    const f = join(dir, path.slice(1));
    return send(200, path.endsWith(".js") ? "text/javascript" : "text/css", existsSync(f) ? readFileSync(f) : "");
  }
  const pub = normalize(join("public", path));
  if (pub.startsWith("public") && existsSync(pub) && statSync(pub).isFile()) {
    const type = pub.endsWith(".svg") ? "image/svg+xml" : pub.endsWith(".png") ? "image/png" : "application/octet-stream";
    return send(200, type, readFileSync(pub));
  }
  const master = url.searchParams.get("org") === L;
  if (path === "/api/org" && req.method === "GET") return send(200, "application/json", JSON.stringify(viewOf(url, master)));
  if (path === "/api/org" && req.method === "POST") {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => send(200, "application/json", JSON.stringify({ ...viewOf(url, master), ...act(JSON.parse(raw || "{}"), master) })));
    return;
  }
  if (path === "/api/org/dashboard") return send(200, "application/json", JSON.stringify(dashOf(url, master, req.headers.referer)));
  if (path === "/api/org/view" && req.method === "GET") return send(200, "application/json", JSON.stringify(viewPeople()));
  if (path === "/api/org/view") return send(200, "application/json", '{"ok":true}');
  if (path.startsWith("/api/")) return send(404, "application/json", '{"error":"fixture endpoint missing"}');
  return send(200, "text/html; charset=utf-8", html);
});
server.listen(Number(process.env.PORT ?? 0), "127.0.0.1", () => console.log(`http://127.0.0.1:${server.address().port}/?view=home`));
