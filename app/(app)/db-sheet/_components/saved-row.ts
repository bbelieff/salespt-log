/** DB 목록 저장 엔진(db-sheet-store)이 화면 줄과 서버 줄을 견주고 얹는 규칙과 안내 글(2026-12-27). 상태 없음. */
import { DbSheetLeadInput, type DbSheetAbsence, type DbSheetLead } from "@/types/db-sheet";
import { formatMobilePhone } from "@/util/db-sheet-identity";
import type { SaveFailure } from "./SaveFailNotice";

export const DEFAULT_RECORDING = { inflow: true, activities: true };
/** 견줄 글자로 — 묶음 안의 칸 순서는 DB 를 다녀오면 바뀌고, 빈 칸은 없는 칸과 같다(옛 줄에는 나중에 생긴 칸이 없다). */
const text = (value: unknown) => JSON.stringify(value, (_, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== "").sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** 서버에 저장되는 모양 — 전화번호는 다듬고, 옛 줄에 없던 칸은 서버가 채운다. */
export function stored(row: unknown): string {
  const lead = DbSheetLeadInput.parse(row);
  return text({ ...lead, phone: formatMobilePhone(lead.phone), asReceived: lead.asReceived ?? false, asNote: lead.asNote ?? "", recording: lead.recording ?? DEFAULT_RECORDING });
}
export const hasAbsence = (row: DbSheetLead, { date, hour }: DbSheetAbsence) => (row.absences ?? []).some((a) => a.date === date && a.hour === hour);
/** 건 시각 알림이 이 줄에 남긴 부재 — 답만 못 받은 앞의 선택(before)이 들어가 있으면 그것, 아니면 알림에 보이던 시각(from). 전부터 그날 있던 시각(kept)은 알림의 것이 아니다. */
export function noticeAbsence(row: DbSheetLead, { date, kept }: { date: string; kept: readonly number[] }, before: readonly number[], from: number | null): DbSheetAbsence | null {
  const hour = [...before.filter((h) => hasAbsence(row, { date, hour: h })), from].find((h): h is number => h !== null && !kept.includes(h));
  return hour === undefined ? null : { date, hour };
}
/** 건 시각을 바꾸지 못했다는 안내 줄 — 「부재 기록」 칸은 컨택결과가 부재일 때만 DB정보에 보인다. */
export const missedHour = (row?: DbSheetLead) => (row ? { notice: `${row.company || "이름 없는 업체"} 건 시각을 바꾸지 못했어요.${row.result === "부재" ? " DB정보의 「부재 기록」에서 고쳐 주세요." : ""}` } : {});
/** 화면에 보일 실패 — 업체마다 하나(칸 저장이 안 됐으면 그것이 원인). */
export function perCompany(failures: ReadonlyMap<string, SaveFailure>): SaveFailure[] {
  const shown = new Map<string, SaveFailure>();
  for (const [key, { id, message, retry, reload }] of failures) if (!shown.has(id) || key === `${id}:save`) shown.set(id, { id, message, retry, reload });
  return [...shown.values()];
}
/**
 * 답을 못 받은 내 요청이 들어간 것인가 — 한 버전만 올랐고 그 모습이 새로 됐으면 그렇다. 전부터 그 모습이었으면 다른 칸도 그대로여야 한다(다른 화면이 고친 것일 수 있다).
 * 다음 연락일은 빼고 견준다 — 같은 결과를 다시 적어도 서버가 새로 잡는다.
 */
export const isMine = (known: DbSheetLead, latest: DbSheetLead, landed: (row: DbSheetLead) => boolean) => latest.revision === known.revision + 1 && landed(latest) && (!landed(known) || stored({ ...latest, next: known.next }) === stored(known));
/** 미팅이 잡히면 미팅의 값이 되는 칸들. */
const meetingCells = ({ channel, contact: c }: DbSheetLead) => [channel, c.companyName, c.meetingDate, c.time, c.place, c.reservationNote, c.ci].map(text);
/** 미팅이 막 잡혀 화면에서 빠지는 글이 있나 — 마지막으로 저장한 뒤에 고쳤고 미팅의 값과도 다른 칸. */
export function dropsEdits(row: DbSheetLead, known: DbSheetLead, saved: DbSheetLead): boolean {
  if (!saved.meetingId) return false;
  const before = meetingCells(known), after = meetingCells(saved);
  return meetingCells(row).some((cell, i) => cell !== before[i] && cell !== after[i]);
}
/**
 * 저장되지 않은 글이 있는 화면 줄에 서버 줄을 얹는다 — 글은 남기고 서버가 정하는 칸만 바꾼다. keepNext = 새로 잡은 다음 연락일도 아직 저장 전.
 * 미팅이 이어졌거나 막 풀렸으면 미팅예약 칸은 서버 것이다(옛 값으로 저장하면 거절된다). 기록일도 서버가 정한다. 그 뒤에도 적는 상담메모만 화면 값.
 */
export function overlay(row: DbSheetLead, saved: DbSheetLead, keepNext: boolean): DbSheetLead {
  return {
    ...row, ...(saved.meetingId ? { channel: saved.channel } : {}), contact: { ...(saved.meetingId || row.meetingId ? saved.contact : row.contact), note: row.contact.note, date: saved.contact.date }, next: keepNext ? row.next : saved.next, revision: saved.revision, result: saved.result, first: saved.first, firstManual: saved.firstManual, hasQualifiedContact: saved.hasQualifiedContact, manualStage: saved.manualStage, absences: saved.absences, linkedExisting: saved.linkedExisting, stage: saved.stage, meetingId: saved.meetingId, effectiveMeetingId: saved.effectiveMeetingId, funnel: saved.funnel, followUp: saved.followUp, recording: saved.recording, inflowStatus: saved.inflowStatus,
  };
}
