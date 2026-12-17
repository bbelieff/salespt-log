/**
 * DB관리 탭 (PR 09 db-management).
 * 정본: docs/design/prototypes/db-management.html v11 (픽셀 매칭 React 포팅).
 *
 * 시트: 03 DB관리 — 4채널 raw log (매입DB / 직접생산 / 현수막 / 콜·지·기·소).
 * 메인 목표: 채널별 총비용·평균단가 한눈에. 합계는 시트 수식이 자동 계산.
 *
 * SSOT: docs/domains/sheet-structure.md §5
 */
"use client";
import AppToast from "@/components/ui/AppToast";
import DisclosureChevron from '@/components/ui/DisclosureChevron';
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDirtyEntry, useGuardedNav, useGuardedRouter } from "@/components/DirtyGuard";
import { isDbSheetUnsupported, useDbSheetLeads } from "@/query/db-sheet-hooks";
import {
  useAppendDB,
  useDBOverview,
  usePatchDB,
  useRemoveDB,
} from "@/query/db-hooks";
import {
  CHANNELS,
  KEY_TO_BACKEND,
  summarizeCost,
  type ChannelKey,
} from "../_lib/channels";
import { useAddRowAutosave } from "../_lib/use-add-autosave";
import { CostSummary, LeadSummary } from "./SummaryCard";
import RowList from "./RowList";
import RowForm from "./RowForm";
import ConfirmModal from "./ConfirmModal";
import SupplierCostPanel from "./SupplierCostPanel";
import { SupplierOptions } from "../../db-sheet/_components/SupplierInput";
import { eunNeun, iGa } from "@/util/josa";

type BackendRow = { row: number } & Record<string, unknown>;

const BADGE_CLS: Record<ChannelKey, string> = {
  purchase: "badge-purchase",
  direct: "badge-direct",
  banner: "badge-banner",
  referral: "badge-referral",
};

const CHANNEL_ROWS_KEY: Record<ChannelKey, string> = {
  purchase: "purchases",
  direct: "productions",
  banner: "banners",
  referral: "leads",
};

// 2026-06-03 [교차탭1]: 채널별 날짜 입력 필드 키 (컨택탭에 날짜를 들고 넘기기 위함).
const CHANNEL_DATE_FIELD: Record<ChannelKey, string> = {
  purchase: "구매일",
  direct: "종료일",
  banner: "날짜",
  referral: "접수일",
};

interface ConfirmTarget {
  rowNum: number;
  label: string;
}

export default function DbChannelWorkspace({ activeCh }: { activeCh: ChannelKey }) {
  const router = useGuardedRouter();
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [listOpen, setListOpen] = useState(true);
  const [pendingRow, setPendingRow] = useState<number | "add" | null>(null);
  const [staticNotice, setStaticNotice] = useState(false);
  const [toast, setToast] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
  // 2026-05-17 [DB-1/DB-2]: 목록 추가 후 「다음에 뭘 해야 하는지」 안내.
  // 2026-09-19: 전 채널로 확대(현수막 제외 해제) + 채널별로 말이 갈린다(handleAdd 주석).
  // 2026-06-03 [교차탭1]: 추가행 날짜도 담아 컨택탭에 채널+날짜를 들고 넘김.
  const [productionHint, setProductionHint] = useState<{
    channel: ChannelKey;
    date?: string;
  } | null>(null);

  // DB생산 [1]: 채널당 최신 행 자동 펼침 추적(채널당 1회).
  const [autoExpandedCh, setAutoExpandedCh] = useState<ChannelKey | null>(null);

  const overview = useDBOverview();
  const append = useAppendDB();
  const patch = usePatchDB();
  const remove = useRemoveDB();

  const showToast = useCallback((msg: string, quiet = false) => {
    setStaticNotice(quiet);
    setToast(msg);
    setTimeout(() => setToast(""), 2400);
  }, []);

  // 화면 안 이동도 미저장 가드 — 채널 전환·행 접기 시 dirty 면 모달.
  const guardedNav = useGuardedNav();
  const rowsByChannel = useMemo(() => {
    const empty: Record<ChannelKey, BackendRow[]> = {
      purchase: [],
      direct: [],
      banner: [],
      referral: [],
    };
    if (!overview.data) return empty;
    const data = overview.data as unknown as Record<string, BackendRow[]>;
    return {
      purchase: data[CHANNEL_ROWS_KEY.purchase] ?? [],
      direct: data[CHANNEL_ROWS_KEY.direct] ?? [],
      banner: data[CHANNEL_ROWS_KEY.banner] ?? [],
      referral: data[CHANNEL_ROWS_KEY.referral] ?? [],
    };
  }, [overview.data]);

  const ch = CHANNELS[activeCh];
  const rows = rowsByChannel[activeCh];

  // DB 목록 — 매입DB 공급처 이름·성과, 콜·지·기·소 등록 자리(2026-12-06 3STEP). 두 채널에서만 읽는다.
  const dbSheet = useDbSheetLeads({ background: true, enabled: activeCh === "purchase" || activeCh === "referral" });
  /** 콜·지·기·소 영업기회는 DB 목록에서만 등록 — 여기선 옛 기록 보기만. DB 목록이 없는 기수(503)는 예전 입력 그대로. */
  const leadsInDbSheet = activeCh === "referral" && !isDbSheetUnsupported(dbSheet.error);
  /** 구매목록 공급처 고르기 후보 — DB 목록 매입DB 공급처 + 지금까지 쓴 이름(같은 이름이라야 공급처별 비용이 이어진다). */
  const supplierNames = useMemo(() => {
    if (activeCh !== "purchase") return [];
    const fromSheet = (dbSheet.data?.leads ?? []).filter((lead) => lead.channel === "매입DB").map((lead) => lead.supplier);
    const fromRows = rows.map((row) => String(row["업체명"] ?? ""));
    return [...new Set([...fromSheet, ...fromRows].map((name) => name.trim()).filter(Boolean))];
  }, [activeCh, dbSheet.data, rows]);

  // 추가 뒤 안내 줄이 쓸 말 — **그 채널 일별 기록 화면에 실제로 있는 것**만 말한다(2026-12-06 모달 → 줄).
  //
  // 채널마다 「목록을 넣은 뒤 학생이 더 할 일」이 다르다. 그런데 예전 안내는 전 채널에
  // "컨택관리에서 **생산**을 기록하라"고 똑같이 말했다. 실측하면 그게 가능한 채널이 없다시피 하다:
  //   · 매입DB  — 컨택 첫 행이 「유입대기 🔒DB자동」 **읽기전용**. 손으로 못 적는다.
  //   · 콜·지·기·소 — 첫 행이 「생산 🔒DB자동」, 유입 행도 잠김(ADR-0029 파생). 역시 못 적는다.
  //   · 직접생산 — 「유입」 스테퍼로 적는다. 「생산」이 아니다(ADR-0024).
  //   · 현수막   — 「게시」 스테퍼로 적는다. 「생산」이 아니다(ADR-0025).
  // 즉 "생산을 기록하라"는 **어느 채널에도 맞지 않는 말**이었다. 학생은 화면에 없는 단어를
  // 찾다 포기하고, 기록이 비면 대시보드도 빈다(대시보드는 주문·재고를 보지 않는다).
  //
  // ※ 활성 채널이 아니라 **안내가 가리키는 채널**로 조회한다(저장 후 채널을 옮길 수 있다).
  const hintKey = productionHint?.channel ?? null;
  /** 그 채널에서 학생이 실제로 손으로 넣어야 하는 지표명. null = 넣을 것 없음(자동). */
  const hintMetricLabel: string | null =
    hintKey === "banner" ? "게시" : hintKey === "direct" ? "유입" : null;
  /** 안내 줄 버튼 — 일별 기록 탭을 뺐다(2026-12-06 목업). 직접생산은 DB 목록에 올리기(그 날짜로 입력 창), 현수막은 「오늘 활동」을 그날로 연다(미저장 가드 거침). */
  const openDailyRecord = () => {
    const hint = productionHint;
    setProductionHint(null);
    if (!hint) return;
    const qs = new URLSearchParams(hintKey === "direct" ? { add: KEY_TO_BACKEND[hint.channel] } : {});
    if (hint.date) qs.set("day", hint.date);
    router.push(`/db-sheet${qs.size ? `?${qs.toString()}` : ""}`);
  };

  // DB생산 [1]: 채널 진입 시 최신 행을 기본 펼침(접어두지 않음). 채널당 1회 —
  // 이후 사용자가 접/펼 자유롭게(데이터 refetch 로 되돌리지 않음).
  useEffect(() => {
    if (!overview.data || addOpen || autoExpandedCh === activeCh) return;
    setExpandedRow(rows.length > 0 ? Number(rows[rows.length - 1]!.row) : null);
    setAutoExpandedCh(activeCh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overview.data, activeCh, autoExpandedCh, rows]);

  // 기존 행 자동저장 전송 — 성공 시 확인 토스트·접기 없음(일상 자동저장은 조용히).
  // RowCard 가 상태·되돌리기·재시도를 소유. 실패는 rethrow → 가드 모달 유지·행 유지.
  const handleSave = async (rowNum: number, data: Record<string, unknown>) => {
    setPendingRow(rowNum);
    try {
      await patch.mutateAsync({
        channel: KEY_TO_BACKEND[activeCh],
        row: rowNum,
        data: data as never,
      });
    } catch (e) {
      // 가드(saveAll)가 실패를 관측하도록 rethrow → fail>0 → 모달 유지·이동 취소·행 유지
      // (안 그러면 '저장하고 이동' 시 저장 실패해도 접혀서 편집이 무음 유실 — §2.5).
      throw e;
    } finally {
      setPendingRow(null);
    }
  };

  // 신규 1건 생성 성공 후처리(생성 자체는 useAddRowAutosave 가 소유).
  const handleAddCreated = useCallback(
    (frozen: Record<string, unknown>) => {
      // 2026-06-03 [교차탭1]: 입력한 날짜를 캡처 (clear 전).
      const addedDate = String(frozen[CHANNEL_DATE_FIELD[activeCh]] ?? "");
      showToast(`${ch.recordsLabel}${iGa(ch.recordsLabel)} 추가되었습니다 ✨`);
      // 2026-05-17 [DB-1/DB-2]: 목록 추가 후 다음 할 일 안내.
      //
      // 2026-09-19 — 여기 있던 `if (activeCh !== "banner")` 를 **없앴다.** 근거였던
      // "현수막은 게시한날=생산이라 별도 입력 불필요" 는 ADR-0023(게시로그를 DB생산 탭에
      // 따로 적으면 syncProduction 이 E 를 채우던 시절) 기준이라 그때는 맞았다. 그러나
      // **ADR-0025(2026-06-23)가 게시로그를 폐기**하고 생산(E)=게시를 **컨택탭 스테퍼 소유**로
      // 옮겼다. 그 뒤로 현수막은 **컨택에서 게시를 적어야만** 지표가 생긴다 — 즉 안내가
      // 가장 필요한 채널인데 유일하게 빠져 있었다. 실제로 「목록을 넣었는데 대시보드에
      // 안 뜬다」 신고가 여기서 나왔다. 안내 문구는 채널별로 갈린다(위 hintMetricLabel).
      setProductionHint({
        channel: activeCh,
        date: /^\d{4}-\d{2}-\d{2}$/.test(addedDate) ? addedDate : undefined,
      });
    },
    [activeCh, ch, showToast],
  );

  const createRow = useCallback(
    (data: Record<string, unknown>, key: string) =>
      append.mutateAsync({
        channel: KEY_TO_BACKEND[activeCh],
        data: data as never,
        idempotencyKey: key,
      }),
    [activeCh, append],
  );

  const {
    addOpen,
    addInitial,
    addDirty,
    addStatus,
    addError,
    addHint,
    openAdd,
    dismissAdd,
    handleAddPayload,
    flushAdd,
    requestCloseAdd,
    closeAddForm,
    saveAddAndSettle,
    discardAddDraft,
  } = useAddRowAutosave({ activeCh, ch, guardedNav, createRow, patchRow: handleSave, onCreated: handleAddCreated });

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    setConfirmTarget(null);
    setPendingRow(target.rowNum);
    try {
      await remove.mutateAsync({
        channel: KEY_TO_BACKEND[activeCh],
        row: target.rowNum,
      });
      setExpandedRow(null);
      showToast("삭제되었습니다 🗑");
    } catch (e) {
      showToast(`삭제 실패: ${(e as Error).message}`, true);
    } finally {
      setPendingRow(null);
    }
  };

  const requestDelete = (row: BackendRow) => {
    const label =
      String(row["업체명"] ?? "") ||
      String(row["소재"] ?? "") ||
      String(row["대표자명"] ?? "") ||
      `시트 row ${row.row}`;
    setConfirmTarget({ rowNum: row.row, label });
  };

  const summary = useMemo(() => {
    if (ch.isCost) return summarizeCost(activeCh, rows);
    return null;
  }, [activeCh, rows, ch.isCost]);

  // 신규행 추가 폼 미저장 가드 — genuinely unsent/invalid 변경만 보호.
  // 이탈 시 저장은 대기 중인 최신 쓰기까지 await 후에도 미완성이면 실패로 보고 → 모달 유지.
  useDirtyEntry(
    `db-add-row-${activeCh}`,
    addOpen && addDirty,
    saveAddAndSettle,
    discardAddDraft,
    `${ch.recordsLabel} 추가`,
  );

  return (
    <SupplierOptions.Provider value={supplierNames}>
      <div className="min-[1440px]:grid min-[1440px]:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] min-[1440px]:items-start min-[1440px]:gap-4">
        <div className="min-w-0">
          {/* 추가 폼 — 채널 고르면 바로 밑(2026-11-10 belie 「채널선택>구매목록추가>구매목록>합계」). */}
        {addOpen && !leadsInDbSheet && (
          <div
            data-first-steps="db-add-form"
            className="mb-3 rounded-xl border border-blue-200 bg-white p-4"
            onBlur={(e) => {
              if (ch.manualSave) return; // 수동 저장 채널 — 「저장」 버튼으로만 추가한다.
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                void flushAdd().catch(() => {});
              }
            }}
            onKeyDown={(e) => {
              if (ch.manualSave) return;
              // 공급처 고르기에서 Enter 로 이름을 골랐으면(defaultPrevented) 추가하지 않는다.
              if (e.key === "Enter" && !e.defaultPrevented && (e.target as HTMLElement)?.tagName === "INPUT") {
                e.preventDefault();
                void flushAdd().catch(() => {});
              }
            }}
          >
            <div className="mb-3 flex items-center gap-2">
              <span className={`badge ${BADGE_CLS[activeCh]}`}>{ch.name}</span>
              <span className="text-sm font-semibold text-slate-700">
                {ch.recordsLabel} 추가
              </span>
            </div>
            <RowForm channel={ch} initial={addInitial} onChange={handleAddPayload} />
            <div className="mt-2 flex items-center justify-between gap-2">
              <p aria-live="polite" className="min-h-4 flex-1 text-xs">
                {addStatus === "pending" && <span className="text-slate-500">기록 중…</span>}
                {addStatus === "error" && (
                  <span className="font-semibold text-red-600">
                    {addError}{" "}
                    <button
                      type="button"
                      onClick={() => void flushAdd().catch(() => {})}
                      className="font-bold text-red-700 hover:underline"
                    >
                      다시 시도
                    </button>
                  </span>
                )}
                {addStatus !== "error" && addStatus !== "pending" && addHint && (
                  <span className="font-medium text-amber-700">{addHint}</span>
                )}
              </p>
              <button
                type="button"
                // 수동 저장 채널은 닫을 때 몰래 추가하지 않는다 — 미저장이면 가드 모달이 묻는다.
                onClick={ch.manualSave ? closeAddForm : requestCloseAdd}
                className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-400 hover:bg-slate-50 hover:text-slate-600"
              >
                닫기
              </button>
              {ch.manualSave && (
                <button
                  type="button"
                  onClick={() => void flushAdd().catch(() => {})}
                  disabled={!addDirty || addStatus === "pending"}
                  className="btn-depth-blue shrink-0 rounded-lg px-4 py-2 text-sm font-bold"
                >
                  {addStatus === "pending" ? "추가 중…" : "저장"}
                </button>
              )}
            </div>
          </div>
        )}
        {/* 콜·지·기·소 — 영업기회는 DB 목록 「＋ DB 추가」에서 등록(ADR-0037 다음 단계). */}
        {leadsInDbSheet && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-dashed border-slate-300 px-3 py-2">
            <p className="min-w-0 break-keep text-sm text-slate-600">
              {ch.recordsLabel}{eunNeun(ch.recordsLabel)} DB 목록에 등록해요
            </p>
            <button
              type="button"
              onClick={() => router.push(`/db-sheet?add=${encodeURIComponent(KEY_TO_BACKEND.referral)}`)}
              className="btn-depth-blue min-h-11 shrink-0 rounded-lg px-4 text-sm font-bold"
            >
              DB 목록에 등록
            </button>
          </div>
        )}
        {/* + 추가 버튼 */}
        {!addOpen && !overview.isLoading && !leadsInDbSheet && (
          <button
            type="button"
            onClick={() =>
              // 추가폼 열기도 펼친 행을 접으므로 미저장 가드로 감싼다(dirty 면 선확인).
              guardedNav(() => {
                openAdd();
                setExpandedRow(null);
              })
            }
            data-first-steps="db-add-row"
            className="mb-3 w-full rounded-lg border border-dashed border-slate-300 py-3 text-sm font-semibold text-blue-700 transition-colors hover:border-blue-400 hover:bg-blue-50"
          >
            + {ch.recordsLabel} 추가
          </button>
        )}
        {/* 추가 뒤 다음 할 일 — 모달 대신 이 자리 한 줄(2026-12-06). 손으로 적는 채널(직접생산=유입·현수막=게시)만.
            매입DB·콜·지·기·소는 DB 목록 등록이 곧 유입이라 할 일이 없다. */}
        {hintMetricLabel && (
          <div role="status" className="mb-3 flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-3 pr-1 text-sm text-slate-700">
            <p className="min-w-0 flex-1 break-keep">
              {hintKey === "direct" ? "모은 DB를 DB 목록에 올리면 대시보드에 바로 보여요" : "게시 수를 DB 목록 「오늘 활동」에 적으면 대시보드에 바로 보여요"}
            </p>
            <button
              type="button"
              onClick={openDailyRecord}
              className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold text-blue-700 underline underline-offset-2 hover:bg-blue-50"
            >
              {hintKey === "direct" ? "DB 목록에 올리기" : "오늘 활동 열기"}
            </button>
            <button
              type="button"
              aria-label="안내 닫기"
              onClick={() => setProductionHint(null)}
              className="hit-44 shrink-0 rounded-lg px-2 text-slate-400 hover:text-slate-600"
            >
              ✕
            </button>
          </div>
        )}
        </div>
        <div className="min-w-0">
          {/* 화면 마감 v2 구역 판(2026-11-11 belie 「섹션 구분은 있어야」): 목록 = 흰 판 하나. 목록을 접어도 채널별 건수를 확인할 수 있다. */}
          {!(leadsInDbSheet && rows.length === 0) && <>
          <div className="surface-panel">
          <h3 className="section-head">
            <button
              type="button"
              aria-expanded={listOpen}
              aria-controls={`db-${activeCh}-records`}
              onClick={() => guardedNav(() => setListOpen((open) => !open))}
              className="flex w-full items-center justify-between rounded-lg px-1 py-2 text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <span className="flex items-center gap-1.5">
                {ch.recordsLabel}
                {leadsInDbSheet && <span className="rounded bg-slate-100 px-1.5 py-px text-px-11 font-bold text-slate-500">보기 전용</span>}
              </span>
              <span className="text-xs font-medium text-slate-500">{rows.length}건 <span aria-hidden="true"><DisclosureChevron open={listOpen} /></span></span>
            </button>
          </h3>
          <div id={`db-${activeCh}-records`} hidden={!listOpen}>
            <RowList
              loading={overview.isLoading}
              error={overview.isError ? overview.error : null}
              rows={rows}
              ch={ch}
              chKey={activeCh}
              expandedRow={expandedRow}
              pendingRow={pendingRow}
              badgeCls={BADGE_CLS[activeCh]}
              onExpand={(rowNum) =>
                // 다른 행으로 전환도 미저장 가드 — 펼친 행이 dirty 면 접히며 유실되므로 선확인.
                guardedNav(() => {
                  dismissAdd();
                  setExpandedRow(rowNum);
                })
              }
              onCollapse={() => guardedNav(() => setExpandedRow(null))}
              onSave={handleSave}
              onDeleteRequest={requestDelete}
              readOnly={leadsInDbSheet}
            />
          </div>
          </div>
          {/* 합계 카드 (선택 채널) — 구매목록 아래. 1440px 이상은 오른쪽 칸(목록 밑). */}
          {!leadsInDbSheet && <div className="surface-panel mb-3 mt-4">{/* 화면 마감 v2: 합계 = 흰 판 하나(색 띠 없이, 채널 색은 배지로만). */}
            {ch.isCost && summary ? (
              <CostSummary
                channel={ch}
                rowCount={rows.length}
                totalCost={summary.totalCost}
                avgUnit={summary.avgUnit}
                totalQty={summary.totalCount}
                unitLabel={summary.unitLabel}
              />
            ) : (
              <LeadSummary count={rows.length} />
            )}
          </div>}
          </>}
        </div>
      </div>
      {/* 공급처별 비용 — 구매목록과 DB 목록을 공급처 이름으로 잇는다. DB 목록이 없는 기수는 숨김. */}
      {activeCh === "purchase" && dbSheet.data && <SupplierCostPanel purchases={rows} leads={dbSheet.data.leads} />}
      {/* 토스트 */}
      {toast && (
        <AppToast staticNotice={staticNotice}>{toast}</AppToast>
      )}

      {/* 삭제 확인 모달 */}
      {confirmTarget && (
        <ConfirmModal
          title={`${ch.recordsLabel} 삭제`}
          message={`'${confirmTarget.label}' 을(를) 삭제할까요?`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setConfirmTarget(null)}
        />
      )}
    </SupplierOptions.Provider>
  );
}
