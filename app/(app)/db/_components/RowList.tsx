/**
 * RowList — 행 리스트 (loading/error/empty/rows).
 */
"use client";

import { iGa } from "@/util/josa";
import { dbRowKey, type ChannelKey, type ChannelMeta } from "../_lib/channels";
import { makeSummary } from "../_lib/row-summary";
import RowCard from "./RowCard";

type BackendRow = { row: number } & Record<string, unknown>;

interface Props {
  loading: boolean;
  error: unknown;
  rows: BackendRow[];
  ch: ChannelMeta;
  chKey: ChannelKey;
  expandedRow: number | null;
  pendingRow: number | "add" | null;
  badgeCls: string;
  onExpand: (rowNum: number) => void;
  onCollapse: () => void;
  onSave: (rowNum: number, data: Record<string, unknown>) => void;
  onDeleteRequest: (row: BackendRow) => void;
  /** 보기 전용 — 펼치기·고치기·지우기 없이 요약 줄만(DB 목록으로 옮긴 콜·지·기·소 옛 영업기회, 2026-12-06). */
  readOnly?: boolean;
}

/** 펼칠 수 없는 요약 줄 — RowCard 접힌 모양과 같은 자리·글자. */
function ReadOnlyRow({ chKey, row, index, badgeCls, isCost }: { chKey: ChannelKey; row: BackendRow; index: number; badgeCls: string; isCost: boolean }) {
  const s = makeSummary(chKey, row);
  return (
    <div className="flex items-center gap-2.5 px-1 py-3">
      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold tracking-wider text-slate-600 num-mono">
        {String(index + 1).padStart(2, "0")}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-slate-900">{s.title}</div>
        <div className="mt-0.5 line-clamp-2 break-keep text-xs text-slate-500">{s.sub}</div>
      </div>
      {s.right && <div className={`shrink-0 num-mono text-sm font-bold tabular-nums ${isCost ? "text-red-600" : "text-slate-900"}`}>{s.right}</div>}
      {s.rightBadge && <span className={`badge ${badgeCls} shrink-0`}>{s.rightBadge}</span>}
    </div>
  );
}

export default function RowList({
  loading,
  error,
  rows,
  ch,
  chKey,
  expandedRow,
  pendingRow,
  badgeCls,
  onExpand,
  onCollapse,
  onSave,
  onDeleteRequest,
  readOnly = false,
}: Props) {
  if (loading) return null; // 전역 오버레이가 처리
  if (error) {
    return (
      <div role="alert" className="border-l-4 border-red-400 bg-red-50 px-3 py-3 text-sm text-red-700">
        불러오지 못했어요. 잠시 후 다시 시도해 주세요.
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="py-6 text-center text-sm text-slate-400">
        아직 {ch.recordsLabel}{iGa(ch.recordsLabel)} 없어요
      </div>
    );
  }
  return (
    // 화면 마감 v2 · 상자 다이어트 2: 목록은 상자 묶음 대신 줄 + 구분선.
    <div className="divide-y divide-slate-100">
      {readOnly ? rows.map((r, i) => (
        <ReadOnlyRow key={dbRowKey(chKey, r.row)} chKey={chKey} row={r} index={i} badgeCls={badgeCls} isCost={ch.isCost} />
      )) : rows.map((r, i) => (
        <RowCard
          key={dbRowKey(chKey, r.row)}
          channelKey={chKey}
          channel={ch}
          index={i}
          row={r}
          expanded={expandedRow === r.row}
          pending={pendingRow === r.row}
          badgeCls={badgeCls}
          onExpand={() => onExpand(r.row)}
          onCollapse={onCollapse}
          onSave={(data) => onSave(r.row, data)}
          onDeleteRequest={() => onDeleteRequest(r)}
        />
      ))}
    </div>
  );
}
