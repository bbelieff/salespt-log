import * as Sentry from "@sentry/nextjs";
import { findUserByEmail } from "@/repo/users";
import { readAllMeetings } from "@/repo/meetings";
import { readMeetingsFromDb } from "@/repo/db/read-daily";

import { followedUp } from "@/util/meeting-next";
import { isValidISODate } from "@/util/week";
import { usesDbStorage } from "./daily-source";
import type { Meeting } from "@/types";

/** partial = DB 를 못 읽어 시트로 대신했다 — 시트에는 다음 할 일 칸이 없어 그 줄이 빠진다. */
export interface FollowUpMeetings { meetings: Meeting[]; partial: boolean }

/**
 * 결과를 안 적은 예약(오래돼도 뺀 적 없다) + 결과를 적을 때 고른 날이 된 완료·취소. 이어 잡은 미팅이 있으면 그 미팅이 챙긴다.
 * Read-only, authenticated tenant only.
 */
export async function loadFollowUpView(email: string, today: string, sheetOverride?: string): Promise<FollowUpMeetings> {
  const user = await findUserByEmail(email, { fresh: true });
  if (!user?.spreadsheetId || (sheetOverride && sheetOverride !== user.spreadsheetId)) throw new Error("[no-sheet] Invalid student sheet");
  let meetings: Meeting[] | undefined;
  const db = usesDbStorage(user);
  if (db) {
    try { meetings = await readMeetingsFromDb(user.spreadsheetId); }
    catch (error) { Sentry.captureException(error, { tags: { where: "loadFollowUpMeetings-db-read" } }); }
  }
  const partial = db && !meetings;
  meetings ??= await readAllMeetings(user.spreadsheetId);
  const closed = followedUp(meetings);
  const due = (date: string | undefined) => !!date && isValidISODate(date) && date <= today;
  return { partial, meetings: meetings.filter(m => m.상태 === "예약" ? due(m.미팅날짜) : (m.상태 === "완료" || m.상태 === "취소") && due(m.다음날짜) && !closed.has(m.id)) };
}

/** 알림이 쓰는 목록. */
export const loadFollowUpMeetings = async (email: string, today: string, sheetOverride?: string): Promise<Meeting[]> =>
  (await loadFollowUpView(email, today, sheetOverride)).meetings;
