/**
 * Layer: repo — 조직 관리(ADR-0046)의 드라이브 폴더 옮기기·이름 바꾸기. files.update 는 원래 drive-txt.ts 전용인데
 * (ADR-0011/0016), 부서 이동·부서 이름 바꾸기 때 운영폴더 안의 **폴더**만 이 파일에서 고친다.
 * 고치기 전에 매번 폴더인지 확인한다 — 시트·문서 파일은 옮기지도 이름을 바꾸지도 않는다. 지우기는 없다.
 * 관리자 OAuth(driveCreatorClient, ADR-0015) — 운영폴더를 만든 계정.
 */
import { driveCreatorClient } from "./drive-client";

const FOLDER_MIME = "application/vnd.google-apps.folder";

async function folderParents(id: string): Promise<string[]> {
  const res = await driveCreatorClient().files.get({ fileId: id, fields: "mimeType, parents", supportsAllDrives: true });
  if (res.data.mimeType !== FOLDER_MIME) throw new Error("[drive-ops-move] 폴더가 아니라 고치지 않아요.");
  return res.data.parents ?? [];
}

/** 이 폴더(또는 파일)의 부모 폴더 id — 「01 피드백업체」 → 이름 폴더를 찾을 때. */
export async function parentFolderOf(id: string): Promise<string | null> {
  return (await folderParents(id))[0] ?? null;
}

/** 폴더를 새 부모 폴더로 옮긴다. 이미 거기 있으면 그대로. */
export async function moveFolder(id: string, newParentId: string): Promise<void> {
  const parents = await folderParents(id);
  if (parents.length === 1 && parents[0] === newParentId) return;
  await driveCreatorClient().files.update({
    fileId: id,
    addParents: newParentId,
    removeParents: parents.join(","),
    supportsAllDrives: true,
    fields: "id",
  });
}

/** 폴더 이름만 바꾼다. */
export async function renameFolder(id: string, name: string): Promise<void> {
  await folderParents(id);
  await driveCreatorClient().files.update({ fileId: id, requestBody: { name }, supportsAllDrives: true, fields: "id" });
}
