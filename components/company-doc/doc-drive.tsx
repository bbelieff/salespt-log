/**
 * 문서로 자동입력 — 「드라이브 업체 폴더에도 저장」(ADR-0047). 체크칸(기본 꺼짐, 이 기기 기억)·파일별 업로드·줄 상태.
 * 실패한 원본만 「다시」를 위해 들고 있다(성공하면 버린다).
 */
"use client";

import { useRef, useState } from "react";

export type DriveState = "saving" | "saved" | "failed";
const DRIVE_PREF = "company-doc-to-drive";

export function useDocDrive(companyName: string | undefined, setState: (id: number, state: DriveState) => void) {
  const [toDrive, setToDriveState] = useState(() => {
    try { return !!companyName && localStorage.getItem(DRIVE_PREF) === "1"; } catch { return false; }
  });
  const held = useRef(new Map<number, File>());
  const save = (id: number, file: File) => {
    if (!companyName) return;
    held.current.set(id, file);
    setState(id, "saving");
    const form = new FormData();
    form.append("업체명", companyName);
    form.append("file", file);
    void fetch("/api/company-drive/file", { method: "POST", body: form })
      .then((res) => res.ok)
      .catch(() => false)
      .then((ok) => {
        if (ok) held.current.delete(id);
        setState(id, ok ? "saved" : "failed");
      });
  };
  const setToDrive = (on: boolean) => {
    setToDriveState(on);
    try { localStorage.setItem(DRIVE_PREF, on ? "1" : "0"); } catch { /* 기억 못 해도 동작 */ }
  };
  return {
    toDrive,
    setToDrive,
    /** 새로 고른 파일들 — 체크칸이 켜져 있을 때만 올린다. */
    saveNew: (rows: { id: number; file?: File }[]) => {
      if (toDrive && companyName) for (const r of rows) if (r.file) save(r.id, r.file);
    },
    retry: (id: number) => {
      const file = held.current.get(id);
      if (file) save(id, file);
    },
  };
}

export function DocDriveToggle({ companyName, checked, onChange }: { companyName: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="mt-3 flex items-start gap-2 text-xs text-slate-700">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-slate-900" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        읽은 서류를 드라이브 업체 폴더에도 저장
        <span className="block text-px-11 text-slate-500">{companyName} 폴더 · 폴더가 없으면 만들어요</span>
      </span>
    </label>
  );
}

export function DocDriveStatus({ state, onRetry }: { state?: DriveState; onRetry: () => void }) {
  if (state === "saving") return <span className="text-slate-500">드라이브 저장중..</span>;
  if (state === "saved") return <span className="text-emerald-700">드라이브 저장됨</span>;
  if (state !== "failed") return null;
  return (
    <span className="text-red-600">
      드라이브 저장 실패 ·{" "}
      <button type="button" className="underline" onClick={onRetry}>다시</button>
    </span>
  );
}
