/**
 * POST — the VPS cron's 15-minute tick (plan §5). Only reachable from the server itself:
 * the shared secret must match and every X-Forwarded-For hop must be loopback.
 * `next start` stamps X-Forwarded-For with the socket address even for a local curl
 * (127.0.0.1), while a request through Caddy carries the visitor's address, which Caddy
 * sets itself and does not take from the client (2026-10-22 운영 실측).
 */
import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { NextRequest, NextResponse } from "next/server";
import { dispatchDuePush } from "@/service/push";
import { dispatchDbSheetFeeds } from "@/service/db-sheet-feed";
import { dispatchGcalImports } from "@/service/gcal-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function fromThisServer(req: NextRequest): boolean {
  const hops = (req.headers.get("x-forwarded-for") ?? "").split(",").map(s => s.trim()).filter(Boolean);
  return hops.every(h => LOOPBACK.has(h));
}

function authorized(req: NextRequest): boolean {
  const secret = process.env.PUSH_CRON_SECRET?.trim();
  const given = req.headers.get("x-push-cron") ?? "";
  if (!secret || secret.length < 32 || !fromThisServer(req)) return false;
  const a = Buffer.from(secret), b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  // DB 시트 자동 확인(2026-11-06)도 같은 시계에 붙는다 — 먼저 짧게(25초) 돌고, 남은 연결은 다음 15분에 이어서.
  const feeds = await dispatchDbSheetFeeds().catch((error) => { Sentry.captureException(error, { tags: { where: "db-sheet-feed-dispatch" } }); return null; });
  // 구글 캘린더 자동 가져오기(gcal 개선 3, 2026-12-13) — 화면을 안 열어도 15분마다 맞춘다. 알림 보내기와 나란히
  // 돌린다(cron curl 제한 120초 = DB 시트 25초 + max(알림 90초, 구글 20초)).
  const [push, gcal] = await Promise.all([
    dispatchDuePush(),
    dispatchGcalImports().catch((error) => { Sentry.captureException(error, { tags: { where: "gcal-import-dispatch" } }); return null; }),
  ]);
  return NextResponse.json({ ...push, feeds, gcal }, { headers: { "Cache-Control": "no-store" } });
}
