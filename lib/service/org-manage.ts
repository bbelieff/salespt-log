/**
 * Layer: service — 조직 관리 화면(새 조직 도입 3단계, ADR-0046).
 *
 * 범위: 마스터 관리자는 고른 조직(`?org=`), 조직 관리자는 **자기 행의 captain_of 조직만** — 다른 조직은 주소를
 * 바꿔도 forbidden. 조직 관리자가 못 하는 것: 관리자 지정·해제, 관리자 보관·연결 링크, 자기 보관.
 * 기록 고치기는 여기에 없다(「기록 보기」는 보기 전용, lib/auth/org-view.ts).
 *
 * 숫자 = 고른 기간(기본 이번 분기 12주, 직접 설정 가능)의 미팅예정·미팅완료·계약 — 세일즈PT 8주 통계와 같은 규칙.
 * 드라이브 폴더 옮기기·이름 바꾸기가 실패해도 명단은 바뀐다(경고로 알린다). 변경 기록 실패는 동작을 막지 않는다.
 */
import { createHash, randomBytes } from "node:crypto";
import { appBaseUrl } from "@/config";
import { OPS_ROOT_FOLDER_NAME } from "@/config/ops-folders";
import { orgPeriodWindow } from "@/config/cohort-dates";
import { invalidateRegistry } from "@/repo/users";
import { readProfileStatsRowsFromDbBatch } from "@/repo/db/profile-stats";
import {
  clearOrgAssignments,
  findOpenOrgInvite,
  findOrgManagerByEmail,
  insertOrgChange,
  listOrgChanges,
  listOrgMemberRows,
  replaceOrgInvite,
  updateOrgMember,
  consumeOrgInvite,
  type OrgMemberRow,
} from "@/repo/db/org-manage";
import { findChildFolder } from "@/repo/drive-ops-folders";
import { moveFolder, parentFolderOf, renameFolder } from "@/repo/drive-ops-move";
import {
  OrgAction,
  isOrgCohortLabel,
  orgNameFromLabel,
  type OrgActionResult,
  type OrgManageView,
  type OrgMemberView,
  type OrgPeriodPick,
} from "@/types";
import { todayKST } from "@/util/week";
import { createOrgMembers, orgAnchorISO, orgCreateBlocker, parseOrgMembers } from "./org-create";
import { ensureChild, ensureOrgFolderInOps } from "./ops-folders";
import { traineeFunnelStatsInRange } from "./profile-stats-db";

export interface OrgViewer {
  email: string;
  isAdmin: boolean;
}

export class OrgManageError extends Error {
  constructor(readonly code: "forbidden" | "not_found" | "bad_request" | "unavailable", message: string) {
    super(message);
    this.name = "OrgManageError";
  }
}

/** 보는 사람이 다룰 수 있는 조직 — 현황 탭(org-dashboard)도 같은 판정을 쓴다. */
export interface OrgScope {
  label: string;
  isAdmin: boolean;
  actor: string;
  meKey: string;
}

const DRIVE_WARNING = "명단은 바꿨어요. 드라이브 폴더는 옮기지 못했어요 — 운영폴더에서 직접 옮겨 주세요.";
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function resolveOrgScope(viewer: OrgViewer, requested: string | undefined): Promise<OrgScope> {
  const want = (requested ?? "").trim();
  if (viewer.isAdmin) {
    if (!isOrgCohortLabel(want)) throw new OrgManageError("bad_request", "조직을 골라 주세요.");
    return { label: want, isAdmin: true, actor: "마스터", meKey: "" };
  }
  const mgr = await findOrgManagerByEmail(viewer.email);
  if (!mgr) throw new OrgManageError("forbidden", "조직 관리자만 볼 수 있어요.");
  if (want && want !== mgr.label) throw new OrgManageError("forbidden", "다른 조직은 볼 수 없어요.");
  return { label: mgr.label, isAdmin: false, actor: mgr.name, meKey: mgr.memberKey };
}

function validISO(iso: string): boolean {
  if (!ISO_RE.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

export function resolveOrgPeriod(orgStart: string, today: string, pick: OrgPeriodPick) {
  const w = orgPeriodWindow(orgStart, today, pick);
  if ("error" in w) throw new OrgManageError("bad_request", w.error);
  return { from: w.startISO, to: w.endISO, quarterNo: w.quarterNo, current: w.currentQuarterNo };
}

/** 조직을 시작한 금요일 = 가장 먼저 등록한 사람의 기준일. */
export function orgStartOf(rows: OrgMemberRow[], today: string): string {
  const starts = rows.map((r) => r.courseStartISO).filter(validISO).sort();
  return starts[0] ?? orgAnchorISO(today);
}

async function buildView(scope: OrgScope, viewer: OrgViewer, pick: OrgPeriodPick, today: string): Promise<OrgManageView> {
  const rows = await listOrgMemberRows(scope.label);
  if (rows.length === 0) throw new OrgManageError("not_found", "없는 조직이에요.");
  const orgStart = orgStartOf(rows, today);
  const period = resolveOrgPeriod(orgStart, today, pick);
  const raw = await readProfileStatsRowsFromDbBatch(rows.map((r) => r.memberKey));
  const managers = new Set(
    rows.filter((r) => r.captainOf === scope.label && r.status !== "archived").map((r) => r.memberKey),
  );
  const members: OrgMemberView[] = rows
    .map((r) => {
      const data = raw.get(r.memberKey) ?? { salesRows: [], meetings: [] };
      const isManager = r.captainOf === scope.label;
      return {
        key: r.memberKey,
        name: r.name,
        department: r.team,
        connected: r.email !== "",
        isManager,
        manageOnly: isManager && r.manageOnly,
        managerKey: managers.has(r.assignedTrainer) ? r.assignedTrainer : "",
        archived: r.status === "archived",
        stats: traineeFunnelStatsInRange(data.salesRows, data.meetings, period.from, period.to),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const meLc = viewer.email.trim().toLowerCase();
  const changes = await listOrgChanges(scope.label).catch((e) => {
    console.warn("[org-manage] 변경 기록 읽기 실패", e instanceof Error ? e.message : e);
    return [];
  });
  return {
    orgName: orgNameFromLabel(scope.label),
    label: scope.label,
    canSetManager: scope.isAdmin,
    meKey: scope.meKey || (rows.find((r) => r.email !== "" && r.email === meLc)?.memberKey ?? ""),
    orgStartISO: orgStart,
    periodFrom: period.from,
    periodTo: period.to,
    quarterNo: period.quarterNo,
    currentQuarterNo: period.current,
    members,
    changes,
  };
}

export async function loadOrgManage(
  viewer: OrgViewer,
  requestedLabel: string | undefined,
  pick: OrgPeriodPick = { quarter: 0 },
  today = todayKST(),
): Promise<OrgManageView> {
  const scope = await resolveOrgScope(viewer, requestedLabel);
  return buildView(scope, viewer, pick, today);
}

const memberPath = (orgName: string, dept: string, name: string) =>
  [OPS_ROOT_FOLDER_NAME, orgName, dept, name].filter(Boolean).join(" › ");

/** 이름 폴더를 새 부서 폴더로 — 그 폴더가 이 조직 폴더 안에 있을 때만 옮긴다. 실패하면 경고 글. */
async function moveMemberFolder(orgName: string, feedbackFolderId: string, dept: string): Promise<string | undefined> {
  if (!feedbackFolderId) return undefined;
  try {
    const { orgFolderId } = await ensureOrgFolderInOps(orgName);
    const nameFolder = await parentFolderOf(feedbackFolderId);
    const parent = nameFolder ? await parentFolderOf(nameFolder) : null;
    const inOrg = !!parent && (parent === orgFolderId || (await parentFolderOf(parent)) === orgFolderId);
    if (!nameFolder || !inOrg) return DRIVE_WARNING;
    const target = dept ? await ensureChild(dept, orgFolderId, [], `${orgName} › ${dept}`) : orgFolderId;
    await moveFolder(nameFolder, target);
    return undefined;
  } catch (e) {
    console.warn("[org-manage] 폴더 옮기기 실패", e instanceof Error ? e.message : e);
    return DRIVE_WARNING;
  }
}

async function renameDeptFolder(orgName: string, from: string, to: string): Promise<string | undefined> {
  try {
    const { orgFolderId } = await ensureOrgFolderInOps(orgName);
    const id = await findChildFolder(from, orgFolderId);
    if (!id) return undefined;
    if (await findChildFolder(to, orgFolderId)) return DRIVE_WARNING; // 같은 이름 폴더가 이미 있으면 겹치지 않게 둔다
    await renameFolder(id, to);
    return undefined;
  } catch (e) {
    console.warn("[org-manage] 부서 폴더 이름 바꾸기 실패", e instanceof Error ? e.message : e);
    return DRIVE_WARNING;
  }
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const INVITE_RE = /^oi_[A-Za-z0-9_-]{32}$/;

async function makeInvite(label: string, memberKey: string, createdBy: string): Promise<string> {
  const token = `oi_${randomBytes(24).toString("base64url")}`;
  await replaceOrgInvite(label, memberKey, sha256(token), createdBy);
  return `${appBaseUrl()}/join#${token}`;
}

/** 조직 관리 동작 하나 — 끝나면 새 화면 값(지금 고른 기간)을 돌려준다. */
export async function applyOrgAction(
  viewer: OrgViewer,
  requestedLabel: string | undefined,
  body: unknown,
  pick: OrgPeriodPick = { quarter: 0 },
  today = todayKST(),
): Promise<OrgActionResult> {
  const parsed = OrgAction.safeParse(body);
  if (!parsed.success) throw new OrgManageError("bad_request", "입력을 다시 확인해 주세요.");
  const a = parsed.data;
  const scope = await resolveOrgScope(viewer, requestedLabel);
  const { label } = scope;
  const orgName = orgNameFromLabel(label);
  const rows = await listOrgMemberRows(label);
  if (rows.length === 0) throw new OrgManageError("not_found", "없는 조직이에요.");
  const find = (key: string) => {
    const m = rows.find((r) => r.memberKey === key);
    if (!m) throw new OrgManageError("not_found", "명단에 없는 사람이에요.");
    return m;
  };
  const isMgr = (m: OrgMemberRow) => m.captainOf === label;
  const masterOnly = (why: string) => {
    if (!scope.isAdmin) throw new OrgManageError("forbidden", why);
  };
  let inviteUrl: string | undefined;
  let warning: string | undefined;
  let log = "";

  switch (a.action) {
    case "add": {
      const blocker = orgCreateBlocker();
      if (blocker) throw new OrgManageError("unavailable", blocker);
      const { members, problems } = parseOrgMembers(`${a.name}\t${a.department}`);
      if (problems.length > 0 || members.length !== 1) throw new OrgManageError("bad_request", problems[0] ?? "이름을 다시 적어 주세요.");
      const res = await createOrgMembers({ orgName, members, todayISO: today }).catch((e) => {
        console.warn("[org-manage] 폴더 준비 실패", e instanceof Error ? e.message : e);
        throw new OrgManageError("unavailable", "운영폴더에 폴더를 만들지 못했어요. 잠시 뒤 다시 해 주세요.");
      });
      const skipped = res.skipped[0] ?? res.failed[0];
      if (skipped) throw new OrgManageError("bad_request", skipped.reason);
      const added = (await listOrgMemberRows(label)).find((r) => !rows.some((o) => o.memberKey === r.memberKey));
      if (added) inviteUrl = await makeInvite(label, added.memberKey, viewer.email);
      log = `${members[0]!.name} 추가${members[0]!.department ? `(${members[0]!.department})` : ""}`;
      break;
    }
    case "move": {
      const m = find(a.key);
      if (m.team === a.department) break;
      await updateOrgMember(label, m.memberKey, { team: a.department, drive_parent_path: memberPath(orgName, a.department, m.name) });
      warning = await moveMemberFolder(orgName, m.feedbackFolderId, a.department);
      log = `${m.name} 부서 이동(${m.team || "부서 없음"} → ${a.department || "부서 없음"})`;
      break;
    }
    case "assign": {
      const m = find(a.key);
      if (isMgr(m) && m.manageOnly) throw new OrgManageError("bad_request", "관리만 하는 관리자는 담당 관리자가 없어요.");
      const mgr = a.managerKey ? rows.find((r) => r.memberKey === a.managerKey && isMgr(r) && r.status !== "archived") : null;
      if (a.managerKey && !mgr) throw new OrgManageError("bad_request", "관리자가 아닌 사람이에요.");
      if (mgr && mgr.memberKey === m.memberKey) throw new OrgManageError("bad_request", "자기 자신은 담당 관리자로 둘 수 없어요.");
      await updateOrgMember(label, m.memberKey, { assigned_trainer: mgr?.memberKey ?? "" });
      log = mgr ? `${m.name} 담당 관리자 → ${mgr.name}` : `${m.name} 담당 관리자 비움`;
      break;
    }
    case "archive": {
      const m = find(a.key);
      if (m.memberKey === scope.meKey) throw new OrgManageError("bad_request", "자기 자신은 보관할 수 없어요.");
      if (isMgr(m)) masterOnly("관리자는 마스터 관리자만 보관할 수 있어요.");
      await updateOrgMember(label, m.memberKey, {
        status: "archived",
        ...(isMgr(m) ? { captain_of: "", org_manage_only: false } : {}),
      });
      if (isMgr(m)) await clearOrgAssignments(label, m.memberKey);
      log = `${m.name} 보관`;
      break;
    }
    case "restore": {
      const m = find(a.key);
      await updateOrgMember(label, m.memberKey, { status: "active" });
      log = `${m.name} 되돌림`;
      break;
    }
    case "renameDept": {
      if (a.from === a.to) break;
      const inDept = rows.filter((r) => r.team === a.from);
      if (inDept.length === 0) throw new OrgManageError("not_found", "없는 부서예요.");
      if (rows.some((r) => r.team === a.to)) throw new OrgManageError("bad_request", "이미 있는 부서 이름이에요.");
      for (const m of inDept) {
        await updateOrgMember(label, m.memberKey, { team: a.to, drive_parent_path: memberPath(orgName, a.to, m.name) });
      }
      warning = await renameDeptFolder(orgName, a.from, a.to);
      log = `부서 이름 ${a.from} → ${a.to}`;
      break;
    }
    case "setManager": {
      masterOnly("관리자 지정은 마스터 관리자만 할 수 있어요.");
      const m = find(a.key);
      if (m.status === "archived") throw new OrgManageError("bad_request", "보관한 사람은 관리자로 지정할 수 없어요.");
      if (a.on) {
        await updateOrgMember(label, m.memberKey, {
          captain_of: label,
          org_manage_only: a.manageOnly,
          ...(a.manageOnly ? { assigned_trainer: "" } : {}),
        });
        log = `${m.name} 관리자 지정${a.manageOnly ? "(관리만)" : ""}`;
      } else {
        await updateOrgMember(label, m.memberKey, { captain_of: "", org_manage_only: false });
        await clearOrgAssignments(label, m.memberKey);
        log = `${m.name} 관리자 해제`;
      }
      break;
    }
    case "invite": {
      const m = find(a.key);
      if (m.memberKey === scope.meKey) throw new OrgManageError("bad_request", "자기 연결 링크는 만들 수 없어요.");
      if (m.status === "archived") throw new OrgManageError("bad_request", "보관한 사람은 연결할 수 없어요.");
      if (isMgr(m)) masterOnly("관리자 연결 링크는 마스터 관리자만 만들 수 있어요.");
      inviteUrl = await makeInvite(label, m.memberKey, viewer.email);
      log = m.email ? `${m.name} 구글 계정 바꾸기 링크 만듦` : `${m.name} 연결 링크 만듦`;
      break;
    }
  }

  invalidateRegistry();
  if (log) {
    await insertOrgChange(label, scope.actor, log).catch((e) =>
      console.warn("[org-manage] 변경 기록 실패", e instanceof Error ? e.message : e),
    );
  }
  return { ...(await buildView(scope, viewer, pick, today)), inviteUrl, warning };
}

/** 「기록 보기」 대상 — 같은 조직의 연결된 조직원(본인 제외, 보관한 사람도 기록은 본다). 대리 조회할 이메일과 이름. */
export async function resolveOrgViewTarget(
  viewer: OrgViewer,
  requestedLabel: string | undefined,
  key: string,
): Promise<{ email: string; name: string }> {
  const scope = await resolveOrgScope(viewer, requestedLabel);
  const m = (await listOrgMemberRows(scope.label)).find((r) => r.memberKey === key);
  if (!m) throw new OrgManageError("not_found", "명단에 없는 사람이에요.");
  if (!m.email) throw new OrgManageError("bad_request", "아직 연결하지 않은 사람이에요.");
  if (m.memberKey === scope.meKey || m.email === viewer.email.trim().toLowerCase()) {
    throw new OrgManageError("bad_request", "자기 기록은 내 화면에서 보면 돼요.");
  }
  return { email: m.email, name: m.name };
}

export type OrgJoinPeek = { ok: true; orgName: string; name: string } | { ok: false; reason: "invalid" | "archived" };

/** 연결 링크 미리 보기 — 어느 조직 누구 자리인지. 쓴 링크·바뀐 링크는 invalid. */
export async function peekOrgInvite(token: string): Promise<OrgJoinPeek> {
  if (!INVITE_RE.test(token)) return { ok: false, reason: "invalid" };
  const inv = await findOpenOrgInvite(sha256(token));
  if (!inv) return { ok: false, reason: "invalid" };
  const m = (await listOrgMemberRows(inv.orgLabel)).find((r) => r.memberKey === inv.memberKey);
  if (!m) return { ok: false, reason: "invalid" };
  if (m.status === "archived") return { ok: false, reason: "archived" };
  return { ok: true, orgName: orgNameFromLabel(inv.orgLabel), name: m.name };
}

/**
 * 연결 링크 쓰기 — 이 구글 계정을 그 사람 행에 잇는다(한 번만). 마스터 관리자 계정·이미 다른 기록에 쓰인 계정은 taken.
 * 같은 사람의 앞선 계정은 이 순간부터 그 기록에 들어가지 못한다(「다른 구글 계정으로 바꾸기」).
 */
export async function connectOrgInvite(
  token: string,
  email: string,
  isAdmin: boolean,
): Promise<"ok" | "invalid" | "archived" | "taken"> {
  const peek = await peekOrgInvite(token);
  if (!peek.ok) return peek.reason;
  if (isAdmin) return "taken";
  const inv = await findOpenOrgInvite(sha256(token));
  if (!inv) return "invalid";
  const r = await consumeOrgInvite(sha256(token), email);
  if (r === "ok") {
    invalidateRegistry();
    await insertOrgChange(inv.orgLabel, peek.name, "구글 계정 연결").catch((e) =>
      console.warn("[org-manage] 변경 기록 실패", e instanceof Error ? e.message : e),
    );
  }
  return r;
}

/** 관리만 하는 조직 관리자인가(로그인한 본인 기준). */
export async function isOrgManageOnly(email: string): Promise<boolean> {
  return (await findOrgManagerByEmail(email))?.manageOnly === true;
}

/** 조직 관리 화면(/org) 입구 — 조직 관리자인가. */
export async function isOrgManager(email: string): Promise<boolean> {
  return (await findOrgManagerByEmail(email)) !== null;
}
