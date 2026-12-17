/**
 * Layer: repo — 경영일지 운영폴더(ADR-0043) 찾기. 만들기는 drive-client.ts
 * (`createOpsRootFolder`·`createFolder`) — 드라이브 파일 생성은 그 파일 전용(ADR-0011/0016 구조 검사).
 *
 * 찾기도 관리자 OAuth(driveCreatorClient, ADR-0015)로 한다. 방금 만든 폴더를 서비스계정 공유가
 * 닿기 전에도 찾을 수 있어야 하고, 운영폴더 표식(appProperties)은 같은 OAuth 앱만 읽는다.
 */
import { driveCreatorClient } from "./drive-client";
import { OPS_ROOT_MARKER } from "@/config/ops-folders";

const FOLDER_MIME = "application/vnd.google-apps.folder";

/** 드라이브 검색식 문자열 이스케이프 — 역슬래시와 작은따옴표. */
export function escapeDriveQuery(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/** 표식이 붙은 운영폴더 id. 없으면 null. 여러 개면 가장 먼저 만든 것. */
export async function findOpsRootFolder(): Promise<string | null> {
  const res = await driveCreatorClient().files.list({
    q:
      `appProperties has { key='${OPS_ROOT_MARKER.key}' and value='${OPS_ROOT_MARKER.value}' } ` +
      `and mimeType = '${FOLDER_MIME}' and trashed = false`,
    fields: "files(id)",
    orderBy: "createdTime",
    pageSize: 5,
  });
  return res.data.files?.find((f) => typeof f.id === "string")?.id ?? null;
}

/** 부모 폴더 바로 아래에서 이름이 정확히 같은 폴더 id. 없으면 null. */
export async function findChildFolder(name: string, parentId: string): Promise<string | null> {
  const res = await driveCreatorClient().files.list({
    q:
      `name = '${escapeDriveQuery(name)}' and mimeType = '${FOLDER_MIME}' ` +
      `and '${escapeDriveQuery(parentId)}' in parents and trashed = false`,
    fields: "files(id, name)",
    orderBy: "createdTime",
    pageSize: 5,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  return res.data.files?.find((f) => typeof f.id === "string" && f.name === name)?.id ?? null;
}
