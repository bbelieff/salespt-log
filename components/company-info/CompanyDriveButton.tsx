/**
 * CompanyDriveButton — 업체정보 머리줄 「폴더생성」(ADR-0047).
 * 누르면 내 「01 피드백업체」 안 업체명 폴더를 찾거나 만들고 업체정보_업체명.txt 를 최신으로 덮어쓴다.
 * 한 번 만든 뒤(이 기기 기억)는 「폴더 열기」 — 누르면 TXT 를 다시 덮어쓰고 폴더를 새 탭으로 연다.
 * 목업: docs/design/mockups/company-drive-folder.html
 */
"use client";

import { useEffect, useState } from "react";
import { FolderOpen, FolderPlus } from "lucide-react";
import type { CompanyInfo } from "@/types";

export type DriveMsg = { ok: boolean; text: string; link?: string; linkLabel?: string };

const memoKey = (name: string) => `company-drive-folder:${name.trim()}`;

/** 서버 오류 코드 → 화면 문구. */
export function driveErrorText(code: string | undefined): DriveMsg {
  if (code === "not_linked") return { ok: false, text: "드라이브가 연결되지 않았어요", link: "/payment#drive-link", linkLabel: "실무/수납에서 연결" };
  if (code === "drive_denied") return { ok: false, text: "드라이브 폴더에 쓸 권한이 없어요. 관리자에게 알려 주세요" };
  return { ok: false, text: "드라이브에 올리지 못했어요. 잠시 뒤 다시 해 주세요" };
}

export async function postCompanyDrive(companyName: string, info: CompanyInfo): Promise<string> {
  const res = await fetch("/api/company-drive", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ 업체명: companyName, 업체정보: info }),
  });
  const data = (await res.json().catch(() => ({}))) as { folderUrl?: string; code?: string };
  if (!res.ok || !data.folderUrl) throw Object.assign(new Error(data.code ?? "failed"), { code: data.code });
  return data.folderUrl;
}

export default function CompanyDriveButton({ companyName, getInfo, compact, onMessage }: {
  companyName: string;
  getInfo: () => CompanyInfo;
  compact: boolean;
  onMessage: (msg: DriveMsg) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try { setUrl(localStorage.getItem(memoKey(companyName))); } catch { setUrl(null); }
  }, [companyName]);

  const run = async () => {
    if (busy) return;
    // 「폴더 열기」는 응답 뒤 열면 팝업 차단에 걸린다 — 누르는 순간 빈 탭을 먼저 연다.
    const tab = url ? window.open("about:blank", "_blank") : null;
    setBusy(true);
    try {
      const folderUrl = await postCompanyDrive(companyName, getInfo());
      try { localStorage.setItem(memoKey(companyName), folderUrl); } catch { /* 기억 못 해도 동작 */ }
      setUrl(folderUrl);
      if (tab) tab.location.href = folderUrl;
      onMessage({ ok: true, text: `${companyName.trim()} 폴더에 TXT 올렸어요`, link: folderUrl, linkLabel: "폴더 열기" });
    } catch (e) {
      tab?.close();
      onMessage(driveErrorText((e as { code?: string }).code));
    } finally {
      setBusy(false);
    }
  };

  const label = busy ? "올리는 중…" : url ? "폴더 열기" : "폴더생성";
  const Icon = url ? FolderOpen : FolderPlus;
  return (
    <button
      type="button"
      onClick={run}
      disabled={busy}
      data-payment-ci-action="drive"
      data-drive-ready={url ? "" : undefined}
      aria-label={compact ? (url ? "드라이브 업체 폴더 열기" : "드라이브 업체 폴더생성") : undefined}
      title={compact ? (url ? "드라이브 업체 폴더 열기" : "드라이브 업체 폴더생성") : undefined}
      className={`rounded-md border px-2 py-1 text-xs font-medium disabled:opacity-50 ${url ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}
    >
      {compact ? <Icon className="payment-ci-icon" size={18} strokeWidth={1.75} aria-hidden /> : <Icon className="-mt-0.5 mr-1 inline-block" size={13} strokeWidth={2} aria-hidden />}
      <span className={compact ? "payment-ci-action-label" : undefined}>{label}</span>
      {compact && <span className="payment-ci-short" aria-hidden>폴더</span>}
    </button>
  );
}

/** TXT·폴더 결과 한 줄 — 업체정보 본문 맨 위(role=status). 링크가 앱 안 주소면 같은 탭. */
export function ResultLine({ msg }: { msg: DriveMsg }) {
  return (
    <p role="status" className={`text-px-11 ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>
      {msg.ok ? "✓" : "✕"} {msg.text}
      {msg.link && (
        <>
          {" · "}
          <a href={msg.link} target={msg.link.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer" className="underline">
            {msg.linkLabel ?? "파일 열기"}
          </a>
        </>
      )}
    </p>
  );
}
