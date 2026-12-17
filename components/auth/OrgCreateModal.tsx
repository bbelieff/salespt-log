/**
 * OrgCreateModal — 마스터 관리자 전용 「새 조직 만들기」(상시형 조직, ADR-0044).
 *
 * 조직 이름 + 명단(한 줄에 「이름 부서」) → POST /api/admin/create-org-members.
 * 시트는 만들지 않는다. 운영폴더 › 조직 › 부서 › 이름 › 01 피드백업체 폴더와 DB 명단 사전등록 행만.
 * 같은 조직 이름으로 다시 실행하면 조직원 추가(이미 있는 이름은 건너뜀).
 */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AppDialog, { AppDialogClose } from "@/components/ui/AppDialog";
import { ORG_NAME_MAX, normalizeOrgName, orgNameProblem } from "@/types";
import { apiErrorMessage } from "@/lib/util/api-error-message";

interface OrgReport {
  orgName: string;
  orgFolderUrl: string;
  createdFolders: string[];
  created: { name: string; department: string }[];
  skipped: { name: string; reason: string }[];
  failed: { name: string; reason: string }[];
}

/** 조직원에게 보낼 연결 안내 — 로그인 → 「조직」 → 조직 이름 + 본인 이름. */
export function orgConnectGuide(orgName: string): string {
  return (
    `경영일지(salesptlog.online)에 구글 계정으로 로그인한 뒤, 「조직」을 누르고 ` +
    `조직 이름 「${normalizeOrgName(orgName)}」과 본인 이름을 넣어 주세요.`
  );
}

export default function OrgCreateModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [membersText, setMembersText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<OrgReport | null>(null);
  const [copied, setCopied] = useState(false);

  const nameProblem = orgName.trim() ? orgNameProblem(orgName) : null;
  const reset = () => {
    setOrgName("");
    setMembersText("");
    setError(null);
    setReport(null);
    setCopied(false);
  };
  const closeModal = () => {
    setOpen(false);
    reset();
  };
  const dirty = !report && !!(orgName.trim() || membersText.trim());

  async function run() {
    if (!orgName.trim() || nameProblem || !membersText.trim()) {
      setError(nameProblem ?? (!orgName.trim() ? "조직 이름을 적어 주세요." : "명단에 한 사람 이상 적어 주세요."));
      return;
    }
    setBusy(true);
    setError(null);
    setReport(null);
    setCopied(false);
    try {
      const res = await fetch("/api/admin/create-org-members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgName, members: membersText }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.message === "string" ? data.message : apiErrorMessage(data, res.status));
        return;
      }
      setReport(data as OrgReport);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "네트워크 오류");
    } finally {
      setBusy(false);
    }
  }

  async function copyGuide() {
    try {
      await navigator.clipboard.writeText(orgConnectGuide(report?.orgName ?? orgName));
      setCopied(true);
    } catch {
      setError("복사하지 못했어요. 안내 문구를 직접 골라 복사해 주세요.");
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
      >
        ＋ 새 조직 만들기
      </button>
    );
  }

  return (
    <AppDialog title="새 조직 만들기" size="lg" dirty={dirty} onClose={closeModal} className="rounded-2xl bg-white p-6 shadow-xl">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-black text-slate-900">새 조직 만들기</h3>
        <AppDialogClose aria-label="닫기" className="rounded-full px-2 py-1 text-sm font-bold text-slate-400 hover:bg-slate-100">
          ✕
        </AppDialogClose>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="org-name" className="mb-1 block text-xs font-bold text-slate-700">
            조직 이름
          </label>
          <input
            id="org-name"
            name="orgName"
            autoComplete="off"
            spellCheck={false}
            value={orgName}
            maxLength={ORG_NAME_MAX}
            onChange={(e) => setOrgName(e.target.value)}
            placeholder="예: 한빛영업"
            aria-invalid={!!nameProblem}
            aria-describedby="org-name-hint"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <p id="org-name-hint" className={`mt-1 text-xs ${nameProblem ? "text-red-700" : "text-slate-500"}`}>
            {nameProblem ?? "이미 있는 조직 이름이면 그 조직에 사람을 더해요."}
          </p>
        </div>

        <div>
          <label htmlFor="org-members" className="mb-1 block text-xs font-bold text-slate-700">
            명단 (한 줄에 한 사람: 이름 부서)
          </label>
          <textarea
            id="org-members"
            name="members"
            autoComplete="off"
            spellCheck={false}
            value={membersText}
            onChange={(e) => setMembersText(e.target.value)}
            rows={6}
            placeholder={"김하늘 영업1부\n박서준 영업1부\n이도윤 영업2부"}
            aria-describedby="org-members-hint"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
          />
          <p id="org-members-hint" className="mt-1 text-xs text-slate-500">
            부서는 비워도 돼요.
          </p>
        </div>

        {error && (
          <div role="alert" className="whitespace-pre-line rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {report && (
          <div aria-live="polite" className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
            <div className="font-bold text-slate-900">
              결과 — 등록 {report.created.length} · 건너뜀 {report.skipped.length} · 실패 {report.failed.length}
            </div>
            <div className="text-slate-700">
              📁 저장 위치:{" "}
              <a href={report.orgFolderUrl} target="_blank" rel="noreferrer" className="font-bold text-blue-700 underline">
                조직 폴더 열기
              </a>
              {report.createdFolders.length > 0 && <> · 새로 만든 폴더: {report.createdFolders.join(", ")}</>}
            </div>
            {report.created.length > 0 && (
              <div className="text-green-700">
                ✅ 등록: {report.created.map((c) => (c.department ? `${c.name}(${c.department})` : c.name)).join(", ")}
              </div>
            )}
            {report.skipped.length > 0 && (
              <ul className="space-y-0.5 text-slate-500">
                {report.skipped.map((s, i) => (
                  <li key={i}>⏭ {s.name}: {s.reason}</li>
                ))}
              </ul>
            )}
            {report.failed.length > 0 && (
              <ul className="space-y-0.5 text-red-700">
                {report.failed.map((f, i) => (
                  <li key={i}>❌ {f.name}: {f.reason}</li>
                ))}
              </ul>
            )}
            <div className="rounded-lg bg-slate-50 p-2 text-slate-700">
              <p>{orgConnectGuide(report.orgName)}</p>
              <button
                type="button"
                onClick={copyGuide}
                className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100"
              >
                {copied ? "복사했어요" : "연결 안내 문구 복사"}
              </button>
            </div>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={run}
            className="flex-1 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {busy ? "만드는 중…" : "만들기"}
          </button>
          <AppDialogClose className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50">
            닫기
          </AppDialogClose>
        </div>
      </div>
    </AppDialog>
  );
}
