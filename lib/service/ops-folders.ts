/**
 * Layer: service — 기수 만들기 때 운영폴더 아래 폴더를 앱이 만든다(ADR-0043).
 *
 *   경영일지 운영폴더 › 조직 폴더 › 기수 폴더 › 이름 폴더 › 01 피드백업체
 *
 * 모두 「찾고 없으면 만들기」라 같은 기수를 여러 번 만들어도 폴더가 겹치지 않는다.
 * 이미 있는 폴더는 건드리지 않는다(이름 바꾸기·옮기기·지우기 없음).
 */
import { createFolder, createOpsRootFolder } from "@/repo/drive-client";
import { findChildFolder, findOpsRootFolder } from "@/repo/drive-ops-folders";
import {
  FEEDBACK_SUBFOLDER_NAME,
  OPS_ORG_FOLDER_MAX,
  OPS_ROOT_FOLDER_NAME,
} from "@/config/ops-folders";

export interface OpsCohortFolders {
  opsRootId: string;
  orgFolderId: string;
  cohortFolderId: string;
  /** 이번에 새로 만든 폴더 경로들(화면 보고용) — 예: ["경영일지 운영폴더", "세일즈PT", "세일즈PT › 15기"]. */
  created: string[];
}

/** 조직 폴더 이름 정리 — 앞뒤·연속 공백, 제어 문자를 걷고 길이를 자른다. 못 쓰면 "". */
export function normalizeOrgFolderName(raw: unknown): string {
  return Array.from(String(raw ?? ""))
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, OPS_ORG_FOLDER_MAX)
    .trim();
}

async function ensureChild(name: string, parentId: string, created: string[], label: string): Promise<string> {
  const found = await findChildFolder(name, parentId);
  if (found) return found;
  const id = await createFolder(name, parentId);
  created.push(label);
  return id;
}

/** 운영폴더 › 조직 폴더 › 기수 폴더를 준비하고 각 id 를 돌려준다. */
export async function ensureCohortRootInOps(orgFolderName: string, cohortFolderName: string): Promise<OpsCohortFolders> {
  const created: string[] = [];
  let opsRootId = await findOpsRootFolder();
  if (!opsRootId) {
    opsRootId = await createOpsRootFolder();
    created.push(OPS_ROOT_FOLDER_NAME);
  }
  const orgFolderId = await ensureChild(orgFolderName, opsRootId, created, orgFolderName);
  const cohortFolderId = await ensureChild(cohortFolderName, orgFolderId, created, `${orgFolderName} › ${cohortFolderName}`);
  return { opsRootId, orgFolderId, cohortFolderId, created };
}

/**
 * 기수 폴더 안에 이름 폴더와 그 안의 「01 피드백업체」를 준비한다. 반환 = 이름 폴더 id(시트를 넣을 곳).
 * 업체 폴더 자동 연결은 「시트가 든 폴더 안의 01 로 시작하는 폴더」를 찾으므로 이 구조면 바로 연결된다.
 */
export async function ensureMemberFolder(name: string, cohortRootId: string): Promise<string> {
  const ignored: string[] = [];
  const nameFolderId = await ensureChild(name, cohortRootId, ignored, name);
  await ensureChild(FEEDBACK_SUBFOLDER_NAME, nameFolderId, ignored, FEEDBACK_SUBFOLDER_NAME);
  return nameFolderId;
}
