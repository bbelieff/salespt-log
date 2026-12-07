/** 컨택관리 미팅 슬롯 리스트 (page.tsx 분할). 저장된 미팅 + 미등록 신규 슬롯을 순서대로 렌더. */
import type { Meeting } from "@/types";
import { useGuardedRouter } from "@/components/DirtyGuard";
import MeetingSlotItem, { type NewSlot } from "./MeetingSlotItem";
import { missingSlotFields } from "../_lib/slot-validation";

export type SlotEntry =
  | { kind: "saved"; meeting: Meeting }
  | { kind: "new"; slot: NewSlot };

interface Props {
  slots: SlotEntry[];
  reservationDate: string;
  onPatchSaved: (id: string, partial: Partial<Omit<Meeting, "id">>, date: string) => Promise<unknown>;
  onRemoveSaved: (meeting: Meeting) => void;
  onChangeNew: (tempId: string, next: NewSlot) => void;
  onRemoveNew: (tempId: string) => void;
  /** Per-draft semantic register (stable tempId, single-flight, idempotent retry). */
  onRegisterNew: (tempId: string) => void;
  registeringIds: Set<string>;
  registerErrors: Record<string, string>;
  /** 「잘못 적었어요」 날짜·채널 옮기기 — 신규 카드가 있을 때만 노출. */
  onMove: (() => void) | null;
  /** DB 목록이 있는 기수 — 미팅은 DB 목록 DB정보에서만 잡고 여기선 잡힌 미팅만 보인다(2026-12-06 3STEP). */
  fromDbSheet?: boolean;
}

export default function MeetingSlotList({
  slots,
  reservationDate,
  onPatchSaved,
  onRemoveSaved,
  onChangeNew,
  onRemoveNew,
  onRegisterNew,
  registeringIds,
  registerErrors,
  onMove,
  fromDbSheet = false,
}: Props) {
  const router = useGuardedRouter();
  const newCount = slots.filter((e) => e.kind === "new").length;
  return (
    <div className="mb-3">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-sm font-semibold text-slate-700">
          {fromDbSheet ? "미팅예약" : "미팅예약하기"}
          {slots.length > 0 ? ` · ${slots.length}건` : ""}
        </span>
        <span className="flex items-center gap-2">
          {onMove && newCount > 0 && (
            <button type="button" onClick={onMove}
              className="min-h-11 rounded-lg px-2 text-xs font-semibold text-slate-500 underline underline-offset-2">
              잘못 적었어요
            </button>
          )}
          {!fromDbSheet && <span className="text-xs text-slate-400">컨택성공 1건 = 미팅예약 1건</span>}
        </span>
      </div>

      {slots.length === 0 && fromDbSheet ? (
        <div className="rounded-xl border-2 border-dashed border-slate-200 bg-white px-4 py-5 text-center">
          <div className="text-sm text-slate-500">DB 목록에서 미팅예약을 잡으면 여기 보여요</div>
          <button type="button" onClick={() => router.push("/db-sheet")}
            className="mt-1 min-h-11 rounded-lg px-3 text-sm font-semibold text-blue-700 underline underline-offset-2">
            DB 목록 열기
          </button>
        </div>
      ) : slots.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-slate-200 bg-white px-4 py-6 text-center">
          <div className="text-sm text-slate-400">
            미팅예약을 입력하면
            <br />
            미팅예약 카드가 자동 생성됩니다
          </div>
        </div>
      ) : (
        slots.map((entry, i) =>
          entry.kind === "saved" ? (
            <MeetingSlotItem
              key={entry.meeting.id}
              mode="saved"
              index={i}
              meeting={entry.meeting}
              reservationDate={reservationDate}
              onPatch={(id, p, d) => onPatchSaved(id, p, d)}
              onRemove={() => onRemoveSaved(entry.meeting)}
            />
          ) : (
            // 새로 생긴(아직 등록 전) 미팅 카드는 빨간 테두리로 눈에 띄게(belie 2026-10-09 분할 화면).
            <div key={entry.slot.tempId} tabIndex={-1} data-first-steps="new-meeting" className="scroll-mt-80 rounded-xl ring-2 ring-red-300 ring-offset-2"
              data-incomplete-slot={missingSlotFields(entry.slot).length > 0 ? "true" : undefined}
              aria-label={`미팅 #${i + 1} 입력`}>
            {missingSlotFields(entry.slot).length > 0 && <p className="mb-1 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <b>미팅 #{i + 1} · 필수 입력 누락</b>: {missingSlotFields(entry.slot).join(" · ")}
            </p>}
            <MeetingSlotItem
              mode="new"
              index={i}
              slot={entry.slot}
              reservationDate={reservationDate}
              onChange={(next) => onChangeNew(entry.slot.tempId, next)}
              onRemove={() => onRemoveNew(entry.slot.tempId)}
              onRegister={onRegisterNew}
              registering={registeringIds.has(entry.slot.tempId)}
              registerError={registerErrors[entry.slot.tempId] ?? ""}
            />
            </div>
          ),
        )
      )}
    </div>
  );
}
