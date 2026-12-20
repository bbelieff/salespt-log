import { useState, useRef, useEffect } from "react";
import { CompanyInfo } from "@/types";
import { deriveCompanyInfo } from "@/service/company-finance";
import type { Owner, Directory } from "./model";
import { useDirtyEntry } from "@/components/DirtyGuard";

export const sections = ["대표자", "기업정보", "재무", "공고필터"] as const;
export type Section = (typeof sections)[number] | "기본" | "채운 항목";
export type Book = ReturnType<typeof useCompanyBook>;
export type Info = CompanyInfo;
type Profiles = Record<string, Info>;
const sizeKey = "salespt-font-step:payment-mobile";
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function read(owner: Owner) {
  const { 계약일, 업체명 } = owner.cp;
  const res = await fetch("/api/company-info?" + new URLSearchParams({ 계약일, 업체명 }), { cache: "no-store" });
  if (!res.ok) throw Error("load");
  const data = await res.json();
  if (!Object.hasOwn(data, "업체정보")) throw Error("load");
  return CompanyInfo.parse(data.업체정보 ?? {});
}

export function useCompanyBook(owner: Owner | undefined, directory: Directory) {
  const [saved, setSaved] = useState<Profiles>({}),
    [pending, setPending] = useState<Profiles>({});
  const [section, select] = useState<Section>("채운 항목"),
    lastFull = useRef<Section>("대표자");
  const [fontStep, setStep] = useState(0);
  const [revision, refresh] = useState(0),
    [reload, retry] = useState(0);
  const [failed, setFailed] = useState("");
  const [status, setStatus] = useState<{ id: string; text: string } | null>(null);
  const [saving, setSaving] = useState(false),
    lock = useRef(false);
  const [error, setError] = useState("");
  const position = useRef(new Map<string, number>());
  const current = owner?.id;
  const loaded = current && saved[current];
  useEffect(() => {
    if (!owner || loaded) return;
    let active = true;
    setFailed("");
    read(owner)
      .then((info) => {
        if (active) setSaved((old) => ({ ...old, [owner.id]: info }));
      })
      .catch(() => {
        if (active) setFailed(owner.id);
      });
    return () => {
      active = false;
    };
  }, [owner, loaded, reload]);
  useEffect(() => {
    try {
      const step = localStorage.getItem(sizeKey);
      const previous = Number(localStorage.getItem("salespt-font-step:company-info"));
      const n = step === null ? ([0, 3, 4, 4][previous] ?? 0) : Number(step);
      if (Number.isInteger(n) && n >= 0 && n <= 4) setStep(n);
    } catch {
      /* Device preferences are optional. */
    }
  }, []);
  function changeFont(step: number) {
    if (step < 0 || step > 4) return;
    setStep(step);
    try {
      localStorage.setItem(sizeKey, String(step));
    } catch {
      /* Keep the in-memory step. */
    }
  }
  function setSection(s: Section) {
    if (s !== "기본" && s !== "채운 항목") lastFull.current = s;
    select(s);
  }
  function patch(id: string, values: Partial<Info>) {
    if (lock.current || !saved[id]) return;
    setStatus(null);
    setError("");
    setPending((old) => {
      const next = { ...old },
        prev = old[id] || saved[id]!;
      const changed = deriveCompanyInfo(prev, { ...prev, ...values }, new Date());
      if (same(changed, saved[id])) delete next[id];
      else next[id] = changed;
      return next;
    });
  }
  function drop(id: string) {
    setPending((old) => {
      const next = { ...old };
      delete next[id];
      return next;
    });
    refresh((n) => n + 1);
  }
  async function finish(id: string, commit: boolean) {
    const draft = pending[id];
    if (!draft) return;
    if (lock.current) throw Error("저장 중입니다.");
    setError("");
    if (commit) {
      const target = directory.get(id);
      lock.current = true;
      setSaving(true);
      let message = "저장하지 못했어요. 입력은 유지됩니다. 다시 시도해 주세요.";
      try {
        if (!target) throw Error("target");
        const latest = await read(target);
        if (!same(latest, draft)) {
          if (!same(latest, saved[id])) {
            message = "다른 곳에서 업체 정보가 변경됐어요. 입력을 확인한 뒤 취소하고 다시 열어 주세요.";
            throw Error("changed");
          }
          const { 계약일, 업체명 } = target.cp;
          const response = await fetch("/api/company-info", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 계약일, 업체명, 업체정보: draft }),
          });
          if (!response.ok || !(await response.json()).ok) throw Error("save");
        }
        setSaved((old) => ({ ...old, [id]: draft }));
        window.dispatchEvent(new Event("company-info:saved"));
      } catch {
        setError(message);
        throw Error(message);
      } finally {
        setSaving(false);
        lock.current = false;
      }
    } else {
      setSaved((old) => {
        const next = { ...old };
        delete next[id];
        return next;
      });
    }
    drop(id);
    setStatus({ id, text: commit ? "업체 정보를 저장했어요" : "수정을 취소했어요" });
  }
  useDirtyEntry(
    "work-company-info",
    !!Object.keys(pending).length,
    async () => {
      for (const id of Object.keys(pending)) await finish(id, true);
    },
    () => {
      if (!lock.current) setPending({});
    },
    "업체 정보",
  );
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), 2600);
    return () => clearTimeout(timer);
  }, [status]);
  return {
    saved,
    pending,
    section,
    setSection,
    lastFull,
    fontStep,
    changeFont,
    revision,
    status,
    patch,
    finish,
    position,
    failed,
    retry: () => retry((n) => n + 1),
    saving,
    error,
  };
}
