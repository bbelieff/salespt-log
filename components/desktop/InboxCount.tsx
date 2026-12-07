"use client";
import Link from "next/link";
import type { Route } from "next";
import { Mail } from "lucide-react";

/** 사서함 안 읽은 수 — 점이 아니라 숫자(2026-12-06 목업). 누르면 사서함. 사이드탭 머리(SideIdentity)도 같은 모양을 쓴다. */
export default function InboxCount({ count, onNavigate }: { count: number; onNavigate?: () => void }) {
  return (
    <Link
      href={"/inbox" as Route}
      onClick={onNavigate}
      aria-label={`안 읽은 하루요약 ${count}건`}
      title="비서 사서함"
      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 text-xs font-bold tabular-nums text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-blue-500"
    >
      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
      {count}
    </Link>
  );
}
