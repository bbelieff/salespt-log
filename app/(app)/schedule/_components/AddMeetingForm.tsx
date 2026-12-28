/**
 * AddMeetingForm — 같은 업체에 추가 미팅 잡기 (2026-05-17 [2b]).
 *
 * 사용: 결과가 난 미팅 창(완료/취소/계약)의 「추가 미팅 잡기」 → 창 안 입력칸.
 * 동작 (호출 측): appendMeeting 호출 — 새 uuid, 같은 채널/업체/장소,
 *   미팅날짜·시간만 새 입력. 상태=예약, previousMeetingId 없음 (독립 미팅).
 *
 * 2026-05-19: 날짜 필드 축소 + TimePicker15 + 과거 날짜 차단.
 */
"use client";

import { useState } from "react";
import TimePicker15 from "@/components/ui/TimePicker15";
import DateInputCustom from "@/components/ui/DateInputCustom";
import { useDirtyEntry } from "@/components/DirtyGuard";

interface Props {
  vendor: string;
  defaultDate: string; // YYYY-MM-DD (초기값 = 오늘)
  /** 선택 가능 하한 = 원래 미팅 날짜. 복기 기록 위해 오늘 이전도 허용(단 원래 날짜 이후). */
  minDate: string;
  /** 못 했으면 이유를 돌려준다 — 고른 날짜를 그대로 두고 보여 준다. */
  onConfirm: (newDate: string, newTime: string) => Promise<string | undefined>;
  onCancel: () => void;
  pending: boolean;
}

export default function AddMeetingForm({
  vendor,
  defaultDate,
  minDate,
  onConfirm,
  onCancel,
  pending,
}: Props) {
  const [newDate, setNewDate] = useState(defaultDate);
  const [newTime, setNewTime] = useState("10:00");
  const [warn, setWarn] = useState("");

  const submit = async (): Promise<boolean> => {
    if (!newDate || !newTime) {
      setWarn("새 날짜와 시간을 모두 입력해주세요");
      return false;
    }
    if (newDate < minDate) {
      setWarn("원래 미팅 날짜 이후로 선택해 주세요");
      return false;
    }
    setWarn("");
    const why = await onConfirm(newDate, newTime);
    if (why) setWarn(why);
    return !why;
  };

  // 초안 보존 — 기본값과 다르면 dirty. 저장하고 이동 시 유효하면 확정.
  const dirty = newDate !== defaultDate || newTime !== "10:00";
  useDirtyEntry(
    `add-meeting-${vendor}-${minDate}`,
    dirty,
    async () => {
      if (!(await submit())) throw new Error("추가 미팅을 잡지 못했어요");
    },
    onCancel,
    `추가 미팅 ${vendor}`,
  );

  return (
    <div className="space-y-2.5 border-t border-blue-200 pt-3">
      <div className="flex items-center gap-1 text-xs font-bold text-blue-800">
        ➕ 추가 미팅 — {vendor}
      </div>

      <div className="flex gap-2">
        <div className="shrink-0" style={{ width: 130 }}>
          <label className="mb-1 block text-xs text-slate-600">새 날짜</label>
          <DateInputCustom value={newDate} min={minDate} onChange={setNewDate} ariaLabel="새 날짜" compact />
        </div>
        <div className="min-w-0 flex-1">
          <label className="mb-1 block text-xs text-slate-600">새 시간</label>
          <TimePicker15 value={newTime} onChange={setNewTime} />
        </div>
      </div>

      {warn && (
        <div role="alert" className="break-keep break-words border-l-2 border-red-500 py-0.5 pl-2 text-xs font-medium text-red-700">
          ⚠ {warn}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={pending}
          className="min-h-11 rounded-lg border border-slate-300 bg-white py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 pc:min-h-0"
        >
          그만두기
        </button>
        <button
          type="button"
          onClick={() => void submit()}
          disabled={pending}
          className="btn-depth-blue min-h-11 rounded-lg py-2 text-sm font-bold disabled:cursor-not-allowed pc:min-h-0"
        >
          {pending ? "저장중.." : "➕ 추가 확정"}
        </button>
      </div>
    </div>
  );
}
