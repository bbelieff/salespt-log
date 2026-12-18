/**
 * OrgMemberDialog — 조직원 한 사람 관리 창(3단계, ADR-0046): 부서 이동 · 담당 관리자 · 연결 링크 ·
 * 관리자 지정(마스터 관리자만, 「영업도 함」/「관리만」) · 보관(퇴사)과 되돌리기.
 * 보관은 접속만 막고 기록은 남긴다. 조직원 기록 자체는 고치지 않는다.
 */
"use client";

import { useState } from "react";
import AppDialog, { AppDialogClose } from "@/components/ui/AppDialog";
import { orgDepartments, type OrgAction, type OrgManageView, type OrgMemberView } from "@/types";
import { useOrgAction } from "@/query/org-manage-hooks";
import { OrgDeptPicker } from "./OrgDeptDialogs";
import { copyOrgInvite } from "./OrgManageView";

const field = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm";
const save = "min-h-11 shrink-0 rounded-lg bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50";
const quiet = "min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const section = "border-t border-slate-100 pt-4";

export default function OrgMemberDialog({
  org,
  view,
  member,
  onClose,
  onDone,
}: {
  org: string;
  view: OrgManageView;
  member: OrgMemberView;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const act = useOrgAction(org);
  const [dept, setDept] = useState(member.department);
  const [managerKey, setManagerKey] = useState(member.managerKey);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const managers = view.members.filter((m) => m.isManager && !m.archived && m.key !== member.key);
  const isMe = member.key === view.meKey;
  // 관리자의 연결 링크·보관은 마스터 관리자만(관리자 권한을 넘기거나 빼는 일이라서).
  const masterOnly = member.isManager && !view.canSetManager;

  async function run(action: OrgAction, msg: string, close = true) {
    try {
      const r = await act.mutateAsync(action);
      onDone(r.warning ?? msg);
      if (close) onClose();
    } catch {
      /* act.error 가 아래에 보인다 */
    }
  }

  async function invite() {
    try {
      const r = await act.mutateAsync({ action: "invite", key: member.key });
      if (r.inviteUrl) onDone(await copyOrgInvite(r.inviteUrl, r.orgName, member.name));
      onClose();
    } catch {
      /* act.error */
    }
  }

  const status = member.archived ? " · 보관" : member.connected ? "" : " · 연결 기다림";
  const role = member.isManager ? (member.manageOnly ? " · 관리만" : " · 관리자") : "";

  return (
    <AppDialog title={`${member.name} 관리`} size="sm" onClose={onClose} className="rounded-2xl bg-white p-5 shadow-xl">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-base font-black text-slate-900">{member.name}</h3>
          <p className="text-xs text-slate-500">
            {member.department || "부서 없음"}
            {role}
            {status}
          </p>
        </div>
        <AppDialogClose aria-label="닫기" className="min-h-11 min-w-11 rounded-full text-sm font-bold text-slate-400 hover:bg-slate-100">
          ✕
        </AppDialogClose>
      </div>

      {member.archived ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-700">접속이 막혀 있어요. 기록은 남아 있어요.</p>
          <button
            type="button"
            disabled={act.isPending}
            onClick={() => run({ action: "restore", key: member.key }, `${member.name} 님을 되돌렸어요.`)}
            className={`${save} w-full`}
          >
            {act.isPending ? "되돌리는 중…" : "되돌리기"}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <OrgDeptPicker id="org-move-dept" label="부서 이동" departments={orgDepartments(view.members)} value={dept} onChange={setDept} />
            </div>
            <button
              type="button"
              disabled={act.isPending || dept.trim() === member.department}
              onClick={() => run({ action: "move", key: member.key, department: dept.trim() }, `${member.name} 님 부서를 옮겼어요: ${dept.trim() || "부서 없음"}`)}
              className={save}
            >
              옮기기
            </button>
          </div>

          {!member.manageOnly && (
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="org-manager" className="mb-1 block text-xs font-bold text-slate-700">
                  담당 관리자
                </label>
                <select id="org-manager" value={managerKey} onChange={(e) => setManagerKey(e.target.value)} className={field}>
                  <option value="">없음</option>
                  {managers.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={act.isPending || managerKey === member.managerKey}
                onClick={() => run({ action: "assign", key: member.key, managerKey }, `${member.name} 님 담당을 바꿨어요.`)}
                className={save}
              >
                저장
              </button>
            </div>
          )}

          {!isMe && !masterOnly && (
            <div className={section}>
              <button type="button" disabled={act.isPending} onClick={invite} className={`${quiet} w-full`}>
                {member.connected ? "다른 구글 계정으로 바꾸기" : "연결 링크 만들기"}
              </button>
              <p className="mt-1 text-xs text-slate-500">
                {member.connected
                  ? "새 링크를 쓴 구글 계정으로 연결이 바뀌어요."
                  : "링크는 한 번만 쓸 수 있고, 새로 만들면 앞 링크는 못 써요."}
              </p>
            </div>
          )}

          {view.canSetManager && (
            <div className={`${section} space-y-2`}>
              {member.isManager ? (
                <>
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() =>
                      run(
                        { action: "setManager", key: member.key, on: true, manageOnly: !member.manageOnly },
                        `${member.name} 님을 ${member.manageOnly ? "영업도 하는 관리자" : "관리만 하는 관리자"}로 바꿨어요.`,
                      )
                    }
                    className={`${quiet} w-full`}
                  >
                    {member.manageOnly ? "영업도 하는 관리자로 바꾸기" : "관리만 하는 관리자로 바꾸기"}
                  </button>
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() => run({ action: "setManager", key: member.key, on: false }, `${member.name} 님 관리자를 해제했어요.`)}
                    className={`${quiet} w-full`}
                  >
                    관리자 해제
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() => run({ action: "setManager", key: member.key, on: true, manageOnly: false }, `${member.name} 님을 관리자로 지정했어요.`)}
                    className={quiet}
                  >
                    관리자 (영업도 함)
                  </button>
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={() => run({ action: "setManager", key: member.key, on: true, manageOnly: true }, `${member.name} 님을 관리만 하는 관리자로 지정했어요.`)}
                    className={quiet}
                  >
                    관리만
                  </button>
                </div>
              )}
            </div>
          )}

          {!isMe && !masterOnly && (
            <div className={section}>
              {confirmArchive ? (
                <div role="alertdialog" aria-label="보관 확인" className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
                  <p className="text-sm text-red-800">
                    보관하면 {member.name} 님은 접속할 수 없어요. 기록은 남고, 언제든 되돌릴 수 있어요.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={act.isPending}
                      onClick={() => run({ action: "archive", key: member.key }, `${member.name} 님을 보관했어요.`)}
                      className="min-h-11 flex-1 rounded-lg bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50"
                    >
                      {act.isPending ? "보관 중…" : "보관"}
                    </button>
                    <button type="button" onClick={() => setConfirmArchive(false)} className={quiet}>
                      취소
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmArchive(true)}
                  className="min-h-11 w-full rounded-lg px-4 text-sm font-bold text-red-700 hover:bg-red-50"
                >
                  보관(퇴사)
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {act.error && (
        <p role="alert" className="mt-3 break-words text-xs text-red-700">
          {act.error.message}
        </p>
      )}
    </AppDialog>
  );
}
