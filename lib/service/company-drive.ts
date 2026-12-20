/**
 * Layer: service — 업체 드라이브 폴더(ADR-0047).
 *
 * 수강생 본인 「01 피드백업체」(registry feedbackFolderId) 안에 업체명 폴더를 찾거나 만들고,
 * ① 업체정보_업체명.txt 를 최신으로 덮어쓰고 ② 서류 자동입력 때 고른 고객사 서류 원본을 올린다.
 * 쓰기는 관리자 OAuth(repo). 드라이브가 연결되지 않은 사람은 "not_linked" 로 끝낸다(연결 화면으로 안내).
 */
import type { CompanyInfo } from "@/types";
import { findUserByEmail } from "@/repo/users";
import { findOrCreateFolder } from "@/repo/drive-client";
import { upsertTextFile, uploadFileToFolder } from "@/repo/drive-txt";
import { companyInfoTxtFileName, formatCompanyInfoTxt } from "./company-info-txt";

export class CompanyDriveError extends Error {
  constructor(readonly code: "not_linked" | "invalid_name" | "drive_denied") {
    super(code);
    this.name = "CompanyDriveError";
  }
}

/** 폴더·파일 이름으로 쓸 수 있게 — 앞뒤 공백, 줄바꿈·제어문자, 경로 구분자 제거. */
export function safeDriveName(raw: string): string {
  return raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[\\/]/g, "_").replace(/\s+/g, " ").trim().slice(0, 120);
}

export const companyFolderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;

async function feedbackFolderOf(email: string): Promise<string> {
  const user = await findUserByEmail(email);
  const id = user?.feedbackFolderId?.trim() ?? "";
  if (!id) throw new CompanyDriveError("not_linked");
  return id;
}

/** 드라이브 403/404 는 권한 문제로 묶어 안내한다(관리자 계정이 그 폴더를 쓸 수 없음). */
async function denyAware<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    const status = (e as { code?: number; status?: number })?.code ?? (e as { status?: number })?.status;
    if (status === 403 || status === 404) throw new CompanyDriveError("drive_denied");
    throw e;
  }
}

async function ensureFolder(email: string, 업체명: string): Promise<string> {
  const name = safeDriveName(업체명);
  if (!name) throw new CompanyDriveError("invalid_name");
  const parent = await feedbackFolderOf(email);
  return (await denyAware(() => findOrCreateFolder(name, parent))).id;
}

/** 폴더생성 버튼 — 폴더 보장 + 업체정보 TXT 덮어쓰기. */
export async function saveCompanyInfoToDrive(email: string, 업체명: string, ci: CompanyInfo, now: Date = new Date()) {
  const folderId = await ensureFolder(email, 업체명);
  const stamp = now.toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }).slice(0, 16);
  // Windows 메모장 한글 깨짐 방지 BOM — 다운로드 TXT 와 같은 본문.
  const content = "﻿" + formatCompanyInfoTxt(업체명.trim(), ci, stamp);
  await denyAware(() => upsertTextFile(folderId, safeDriveName(companyInfoTxtFileName(업체명)), content));
  return { folderId, url: companyFolderUrl(folderId) };
}

/** 서류 자동입력의 「드라이브 업체 폴더에도 저장」 — 원본을 새 파일로 추가. */
export async function saveCompanyDocToDrive(email: string, 업체명: string, file: { name: string; type: string; data: Buffer }) {
  const folderId = await ensureFolder(email, 업체명);
  const name = safeDriveName(file.name) || "서류";
  await denyAware(() => uploadFileToFolder(folderId, name, file.type || "application/octet-stream", file.data));
  return { folderId, url: companyFolderUrl(folderId) };
}
