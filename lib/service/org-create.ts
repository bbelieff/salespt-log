/**
 * Layer: service — 상시형 조직 만들기(ADR-0044, 새 조직 도입 2단계).
 *
 * 조직 = 라벨 「이름(조직)」. 조직원 = DB 명단의 **시트 없는 사전등록 행**(ADR-0038 의 `local:` 번호) —
 * 경영일지 시트를 만들지 않는다(belie 결정 ③). 본인이 로그인해 (조직 이름, 이름)으로 연결하면
 * users-sheetless.ts 가 그 행에 이메일을 채운다.
 *
 * 드라이브: 경영일지 운영폴더 › 조직 › (부서) › 이름 › 01 피드백업체 를 찾거나 만들고,
 * 01 피드백업체를 그 사람의 업체 폴더로 바로 연결한다(feedbackFolderId).
 *
 * 수강 기간이 없다. 다만 주(week) 계산이 시작일 기준이라, 등록한 주의 **월요일**을 내부 기준일로 둔다
 * (주 묶음 = 월~일 달력 주). 종강일은 비운다. 화면의 주차·수료 문구는 2단계-2 에서 조직용으로 바꾼다.
 *
 * 쓰는 곳: DB 명단 행(동기, 실패=그 사람만 실패) + 드라이브 폴더. 시트·기수 명단 탭은 쓰지 않는다.
 */
import { randomUUID } from "node:crypto";
import { cachedRegistryRows, invalidateRegistry } from "@/repo/users";
import { upsertUserRow } from "@/repo/db/registry";
import { registryDbReadEnabled } from "@/repo/db/registry-read";
import { nameMatches } from "@/repo/name-match";
import { newSheetlessTenantKey } from "@/util/tenant-key";
import { addDays, fmtISO, parseISO } from "@/util/week";
import { OPS_ROOT_FOLDER_NAME } from "@/config/ops-folders";
import { normalizeOrgName, orgCohortLabel } from "@/types";
import { ensureChild, ensureMemberFolders, ensureOrgFolderInOps } from "./ops-folders";

export const ORG_MEMBER_NAME_MAX = 20;
export const ORG_DEPARTMENT_MAX = 20;
export const ORG_MEMBERS_MAX = 50;

export interface OrgMemberInput {
  name: string;
  /** 부서 — 비우면 조직 폴더 바로 아래에 이름 폴더. */
  department: string;
}

export interface OrgCreateResult {
  label: string;
  orgName: string;
  orgFolderUrl: string;
  /** 이번에 새로 만든 폴더(화면 보고용). */
  createdFolders: string[];
  created: OrgMemberInput[];
  skipped: { name: string; reason: string }[];
  failed: { name: string; reason: string }[];
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * 명단 글 → 사람 목록. 한 줄에 한 사람: 「이름 부서」, 「이름, 부서」, 「이름<탭>부서」, 「이름」.
 * 쉼표·탭이 있으면 그 앞이 이름, 없으면 첫 칸이 이름이고 나머지가 부서(「영업 1부」처럼 띄어 써도 된다).
 */
export function parseOrgMembers(text: string): { members: OrgMemberInput[]; problems: string[] } {
  const members: OrgMemberInput[] = [];
  const problems: string[] = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const sep = line.search(/[,\t]/);
    const [name, department] =
      sep >= 0
        ? [clean(line.slice(0, sep)), clean(line.slice(sep + 1))]
        : [clean(line.split(/\s+/)[0] ?? ""), clean(line.split(/\s+/).slice(1).join(" "))];
    if (name.length < 2 || name.length > ORG_MEMBER_NAME_MAX) {
      problems.push(`「${line}」 — 이름은 2~${ORG_MEMBER_NAME_MAX}글자로 적어 주세요.`);
      continue;
    }
    if (department.length > ORG_DEPARTMENT_MAX) {
      problems.push(`「${line}」 — 부서 이름은 ${ORG_DEPARTMENT_MAX}글자까지 쓸 수 있어요.`);
      continue;
    }
    members.push({ name, department });
  }
  if (members.length > ORG_MEMBERS_MAX) problems.push(`한 번에 ${ORG_MEMBERS_MAX}명까지 넣을 수 있어요.`);
  return { members, problems };
}

/** 조직을 만들 수 없는 설정이면 이유(화면 표시용), 되면 null. */
export function orgCreateBlocker(): string | null {
  return registryDbReadEnabled() ? null : "명단을 DB 에서 읽는 설정이 꺼져 있어 조직을 만들 수 없어요.";
}

/** 내부 기준일 — 오늘이 든 주의 월요일(KST 날짜 문자열 기준). */
export function orgAnchorISO(todayISO: string): string {
  const d = parseISO(todayISO);
  const back = (d.getDay() + 6) % 7; // 월=0 … 일=6
  return fmtISO(addDays(d, -back));
}

export async function createOrgMembers(p: {
  orgName: string;
  members: OrgMemberInput[];
  todayISO: string;
}): Promise<OrgCreateResult> {
  const orgName = normalizeOrgName(p.orgName);
  const label = orgCohortLabel(orgName);
  const anchor = orgAnchorISO(p.todayISO);

  // 드라이브를 먼저 — 운영폴더·조직 폴더를 못 만들면 명단도 만들지 않는다(호출부가 오류로 보고).
  const createdFolders: string[] = [];
  const { orgFolderId } = await ensureOrgFolderInOps(orgName, createdFolders);

  const out: OrgCreateResult = {
    label,
    orgName,
    orgFolderUrl: `https://drive.google.com/drive/folders/${orgFolderId}`,
    createdFolders,
    created: [],
    skipped: [],
    failed: [],
  };

  const rows = await cachedRegistryRows({ fresh: true });
  const norm = (c: string) => c.replace(/기\s*$/, "").trim();
  const inRoster = (name: string) =>
    rows.some((r) => norm(String(r[1] ?? "")) === label && nameMatches(String(r[2] ?? ""), name));
  const seen = new Set<string>();
  const deptFolders = new Map<string, string>();

  for (const m of p.members) {
    if (seen.has(m.name)) { out.skipped.push({ name: m.name, reason: "명단에 두 번 적혀 있어요." }); continue; }
    seen.add(m.name);
    if (inRoster(m.name)) { out.skipped.push({ name: m.name, reason: "이미 이 조직 명단에 있어요." }); continue; }
    try {
      let parentId = orgFolderId;
      if (m.department) {
        parentId = deptFolders.get(m.department)
          ?? await ensureChild(m.department, orgFolderId, createdFolders, `${orgName} › ${m.department}`);
        deptFolders.set(m.department, parentId);
      }
      const { feedbackFolderId } = await ensureMemberFolders(m.name, parentId);
      const path = [OPS_ROOT_FOLDER_NAME, orgName, m.department, m.name].filter(Boolean).join(" › ");
      await upsertUserRow({
        email: "", cohort: label, name: m.name, spreadsheetId: newSheetlessTenantKey(randomUUID()),
        role: "trainee", status: "active", assignedTrainer: "", team: m.department,
        cohortLabel: label, nameLabel: m.name, courseStartISO: anchor, graduationISO: "", sortOrder: 0,
        driveParentPath: path, feedbackFolderId, driveLinkStatus: "ok", memo: "",
        captainOf: "", gcalToken: "", gcalSettings: "",
      });
      out.created.push(m);
    } catch (e) {
      out.failed.push({ name: m.name, reason: e instanceof Error ? e.message : "저장 실패" });
    }
  }
  if (out.created.length > 0) invalidateRegistry();
  return out;
}
