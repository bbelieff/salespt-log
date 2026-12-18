"use client";
/**
 * 폰 실무/수납 — 로드맵·진행건 메모(2026-12-18 belie 「모바일에도 로드맵·진행건 메모가 나와야지, 할 일 위에」).
 * PC 와 같은 칸(계약 `로드맵메모`, 진행건 `메모`)을 그대로 읽고 쓴다. 고친 뒤 칸을 벗어나면 저장(PC 와 같음).
 * 로드맵은 업체 전체 이야기라 업체 이름 바로 아래, 진행건 메모는 그 진행건의 이전 기록·현재 할 일 위.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ContractPayment } from "@/types";
import { slotOf, withSlot } from "@/lib/analytics/contract-slots";

type Save = (row: ContractPayment, opts: { quiet: boolean }) => Promise<void>;

function NoteField({
  id,
  label,
  value,
  placeholder,
  kind,
  disabled,
  commit,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  kind: "roadmap" | "memo";
  disabled: boolean;
  commit: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState(value);
  const [state, setState] = useState<"" | "saving" | "failed">("");
  const typing = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);
  // 다른 곳에서 바뀐 값은 입력 중이 아닐 때만 받아 온다(쓰던 글자를 덮지 않게).
  useEffect(() => {
    if (!typing.current) setText(value);
  }, [value]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 2 + "px";
  }, [text]);
  async function save() {
    typing.current = false;
    if (text === value) return setState("");
    setState("saving");
    try {
      await commit(text);
      setState("");
    } catch {
      setState("failed");
    }
  }
  return (
    <div className={"caseNote " + kind}>
      <label htmlFor={id}>{label}</label>
      <textarea
        ref={box}
        id={id}
        rows={1}
        maxLength={1000}
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        onFocus={() => (typing.current = true)}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => void save()}
      />
      {state === "saving" && <small role="status">저장중..</small>}
      {state === "failed" && (
        <small role="alert">
          저장하지 못했어요.{" "}
          <button type="button" onClick={() => void save()}>
            다시 저장
          </button>
        </small>
      )}
    </div>
  );
}

export function RoadmapNote({ cp, save, disabled }: { cp: ContractPayment; save: Save; disabled: boolean }) {
  return (
    <NoteField
      id="roadmapNote"
      label="로드맵"
      kind="roadmap"
      value={cp.로드맵메모 ?? ""}
      placeholder="전체 진행 로드맵"
      disabled={disabled}
      commit={(text) => save({ ...cp, 로드맵메모: text }, { quiet: true })}
    />
  );
}

export function CaseMemo({ cp, slot, save, disabled }: { cp: ContractPayment; slot: number; save: Save; disabled: boolean }) {
  const s = slotOf(cp, slot);
  return (
    <NoteField
      id="caseMemo"
      label="진행건 메모"
      kind="memo"
      value={s.메모 ?? ""}
      placeholder="이 기관 진행 메모"
      disabled={disabled}
      commit={(text) => save(withSlot(cp, slot, { ...s, 메모: text }), { quiet: true })}
    />
  );
}
