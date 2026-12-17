/**
 * 조직 관리 창 — 인원 추가 · 부서 이름 바꾸기, 그리고 두 창과 사람 관리 창이 같이 쓰는 부서 고르기(3단계, ADR-0046).
 * 부서는 따로 만들지 않는다 — 사람의 부서 칸에서 생기고, 아무도 없으면 목록에서 사라진다.
 */
"use client";

import { useState } from "react";
import AppDialog, { AppDialogClose } from "@/components/ui/AppDialog";
import { orgDepartments, orgInviteGuide, type OrgManageView } from "@/types";
import { useOrgAction } from "@/query/org-manage-hooks";

const NEW = "__new__";
export const ORG_DEPT_INPUT_MAX = 20;
const field = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm";
const primary = "min-h-11 flex-1 rounded-lg bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50";
const secondary = "min-h-11 rounded-lg border border-slate-200 px-4 text-sm font-bold text-slate-600 hover:bg-slate-50";

/** 부서 고르기 — 있는 부서 · 부서 없음 · 새 부서(직접 입력). 고른 값은 부서 이름 문자열. */
export function OrgDeptPicker({
  id,
  departments,
  value,
  onChange,
  label = "부서",
}: {
  id: string;
  departments: string[];
  value: string;
  onChange: (dept: string) => void;
  label?: string;
}) {
  const named = departments.filter(Boolean);
  const [typing, setTyping] = useState(value !== "" && !named.includes(value));
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-bold text-slate-700">
        {label}
      </label>
      <select
        id={id}
        value={typing ? NEW : value}
        onChange={(e) => {
          const v = e.target.value;
          setTyping(v === NEW);
          onChange(v === NEW ? "" : v);
        }}
        className={field}
      >
        {named.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
        <option value="">부서 없음</option>
        <option value={NEW}>새 부서…</option>
      </select>
      {typing && (
        <input
          aria-label="새 부서 이름"
          autoComplete="off"
          spellCheck={false}
          maxLength={ORG_DEPT_INPUT_MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="예: 영업3부"
          className={`${field} mt-2`}
        />
      )}
    </div>
  );
}

export function OrgAddDialog({
  org,
  view,
  onClose,
  onDone,
}: {
  org: string;
  view: OrgManageView;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const departments = orgDepartments(view.members);
  const [name, setName] = useState("");
  const [dept, setDept] = useState(departments.find(Boolean) ?? "");
  const [added, setAdded] = useState<{ name: string; url: string } | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const act = useOrgAction(org);

  async function submit() {
    const n = name.trim();
    if (n.length < 2) return;
    try {
      const r = await act.mutateAsync({ action: "add", name: n, department: dept.trim() });
      setAdded({ name: n, url: r.inviteUrl ?? "" });
      onDone(`${n} 님을 등록했어요.`);
    } catch {
      /* 오류는 act.error 로 아래에 보인다 */
    }
  }

  async function copy() {
    if (!added) return;
    try {
      await navigator.clipboard.writeText(orgInviteGuide(view.orgName, added.name, added.url));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <AppDialog title="인원 추가" size="sm" dirty={!added && !!name.trim()} onClose={onClose} className="rounded-2xl bg-white p-5 shadow-xl">
      <h3 className="mb-4 text-base font-black text-slate-900">인원 추가</h3>
      {added ? (
        <div aria-live="polite" className="space-y-3 text-sm">
          <p className="font-bold text-green-700">{added.name} 님을 등록했어요.</p>
          <p className="whitespace-pre-line break-all rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
            {orgInviteGuide(view.orgName, added.name, added.url)}
          </p>
          {copied === false && <p className="text-xs text-amber-800">복사가 막혀 있어요. 위 글을 길게 눌러 복사해 주세요.</p>}
          <div className="flex gap-2">
            <button type="button" onClick={copy} className={primary}>
              {copied ? "복사했어요" : "연결 링크 복사"}
            </button>
            <AppDialogClose className={secondary}>닫기</AppDialogClose>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div>
            <label htmlFor="org-add-name" className="mb-1 block text-xs font-bold text-slate-700">
              이름
            </label>
            <input
              id="org-add-name"
              data-autofocus
              autoComplete="off"
              spellCheck={false}
              maxLength={20}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={field}
            />
          </div>
          <OrgDeptPicker id="org-add-dept" departments={departments} value={dept} onChange={setDept} />
          {act.error && (
            <p role="alert" className="text-xs text-red-700">
              {act.error.message}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={act.isPending || name.trim().length < 2} className={primary}>
              {act.isPending ? "등록 중…" : "등록"}
            </button>
            <AppDialogClose className={secondary}>취소</AppDialogClose>
          </div>
        </form>
      )}
    </AppDialog>
  );
}

export function OrgRenameDeptDialog({
  org,
  view,
  onClose,
  onDone,
}: {
  org: string;
  view: OrgManageView;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const named = orgDepartments(view.members).filter(Boolean);
  const [from, setFrom] = useState(named[0] ?? "");
  const [to, setTo] = useState("");
  const act = useOrgAction(org);
  const clash = to.trim() !== "" && to.trim() !== from && named.includes(to.trim());
  const ready = !!from && to.trim() !== "" && to.trim() !== from && !clash;

  async function submit() {
    if (!ready) return;
    try {
      const r = await act.mutateAsync({ action: "renameDept", from, to: to.trim() });
      onDone(r.warning ?? `부서 이름을 바꿨어요: ${from} → ${to.trim()}`);
      onClose();
    } catch {
      /* act.error */
    }
  }

  return (
    <AppDialog title="부서 이름 바꾸기" size="sm" dirty={!!to.trim()} onClose={onClose} className="rounded-2xl bg-white p-5 shadow-xl">
      <h3 className="mb-4 text-base font-black text-slate-900">부서 이름 바꾸기</h3>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div>
          <label htmlFor="org-rename-from" className="mb-1 block text-xs font-bold text-slate-700">
            바꿀 부서
          </label>
          <select id="org-rename-from" value={from} onChange={(e) => setFrom(e.target.value)} className={field}>
            {named.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="org-rename-to" className="mb-1 block text-xs font-bold text-slate-700">
            새 이름
          </label>
          <input
            id="org-rename-to"
            data-autofocus
            autoComplete="off"
            spellCheck={false}
            maxLength={ORG_DEPT_INPUT_MAX}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-invalid={clash}
            aria-describedby={clash ? "org-rename-hint" : undefined}
            className={field}
          />
          {clash && (
            <p id="org-rename-hint" className="mt-1 text-xs text-red-700">
              이미 있는 부서예요. 사람을 옮기려면 그 사람의 「부서 이동」을 써 주세요.
            </p>
          )}
        </div>
        {act.error && (
          <p role="alert" className="text-xs text-red-700">
            {act.error.message}
          </p>
        )}
        <div className="flex gap-2">
          <button type="submit" disabled={act.isPending || !ready} className={primary}>
            {act.isPending ? "바꾸는 중…" : "바꾸기"}
          </button>
          <AppDialogClose className={secondary}>취소</AppDialogClose>
        </div>
      </form>
    </AppDialog>
  );
}
