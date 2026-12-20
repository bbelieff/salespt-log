/**
 * Layer: repo — 앱 산출물 Drive 업로드 (TXT + 공지 이미지).
 *
 * ① 업체정보 TXT (consultation-log §3-3, ADR-0016): `업체정보_{업체명}.txt` 를
 *    대상 폴더에 **업체당 1본 덮어쓰기**(항상 최신).
 * ② 공지 이미지 (announcement-popup §4): 공지 이미지 폴더에 업로드 +
 *    anyoneWithLink reader → 팝업 MD 에서 핫링크 렌더.
 * ③ 업체 폴더(ADR-0047): 업체정보 TXT 1본 덮어쓰기 + 서류 원본 추가 업로드.
 * 쓰기 자격 = belie OAuth(driveCreatorClient, ADR-0015) — SA 는 파일 생성 불가.
 *
 * files.update 는 이 파일에서만 허용(구조 가드, ADR-0016) — 용도는 앱이 만든
 * text/plain TXT 1본 교체뿐. 시트(스프레드시트) 파일에는 절대 사용하지 않는다.
 */
import { Readable } from "node:stream";
import { noticeImageFolderId } from "@/config";
import { driveCreatorClient } from "./drive-client";

/**
 * 공지 이미지 업로드 (announcement-popup §4) — 공지 이미지 폴더(config 기본값,
 * env NOTICE_IMAGE_FOLDER_ID 오버라이드)에 생성 + anyoneWithLink reader 권한
 * → MD `![](url)` 로 바로 렌더 가능한 URL 반환.
 */
export async function uploadNoticeImage(
  fileName: string,
  mimeType: string,
  data: Buffer,
): Promise<{ fileId: string; url: string }> {
  const drive = driveCreatorClient();
  const res = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [noticeImageFolderId()],
      mimeType,
    },
    media: { mimeType, body: Readable.from(data) },
    fields: "id",
    supportsAllDrives: true,
  });
  const fileId = res.data.id;
  if (!fileId) throw new Error("[drive-txt] 공지 이미지 생성 결과 id 없음");
  await drive.permissions.create({
    fileId,
    requestBody: { type: "anyone", role: "reader" },
    supportsAllDrives: true,
  });
  // lh3 직링크 — uc?export=view 는 redirect 경유로 <img> 임베드가 간헐 실패
  // (e2e 실측 naturalWidth=0). lh3/d/{id} 가 정식 임베드 호스트.
  return { fileId, url: `https://lh3.googleusercontent.com/d/${fileId}` };
}

/** 폴더 안 같은 이름 TXT 를 찾아 덮어쓰고, 없으면 만든다(업체정보_업체명.txt, ADR-0047). 반환=fileId. */
export async function upsertTextFile(folderId: string, name: string, content: string): Promise<string> {
  const drive = driveCreatorClient();
  const safe = name.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const found = await drive.files.list({
    q: `name = '${safe}' and '${folderId}' in parents and mimeType = 'text/plain' and trashed = false`,
    fields: "files(id, name)",
    pageSize: 5,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  const media = { mimeType: "text/plain", body: Readable.from(Buffer.from(content, "utf8")) };
  const existing = (found.data.files ?? []).find((f) => f.name === name && typeof f.id === "string");
  if (existing?.id) {
    await drive.files.update({ fileId: existing.id, media, supportsAllDrives: true, fields: "id" });
    return existing.id;
  }
  const res = await drive.files.create({
    requestBody: { name, parents: [folderId], mimeType: "text/plain" },
    media,
    fields: "id",
    supportsAllDrives: true,
  });
  if (!res.data.id) throw new Error("[drive-txt] TXT 생성 결과 id 없음");
  return res.data.id;
}

/** 고객사 서류 원본을 폴더에 새 파일로 올린다 — 같은 이름이어도 덮어쓰지 않는다(ADR-0047). 링크 공유 없음. */
export async function uploadFileToFolder(folderId: string, name: string, mimeType: string, data: Buffer): Promise<string> {
  const res = await driveCreatorClient().files.create({
    requestBody: { name, parents: [folderId] },
    media: { mimeType, body: Readable.from(data) },
    fields: "id",
    supportsAllDrives: true,
  });
  if (!res.data.id) throw new Error("[drive-txt] 서류 업로드 결과 id 없음");
  return res.data.id;
}
