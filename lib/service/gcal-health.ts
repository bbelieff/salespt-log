/**
 * Layer: service — 구글 캘린더 동기화 상태 기록 (gcal 개선 1c, 2026-12-13).
 *
 * 예전엔 실패가 서버 로그(console.warn)에만 남아 아무도 몰랐다. 여기서
 *  · 구글이 토큰을 거절하면(invalid_grant·401) 설정에 brokenAt 을 적어 화면이 「연결이 풀렸어요」를 띄우게 하고,
 *  · 성공하면 그 표식을 지우고,
 *  · 실패는 종류별로 PostHog(gcal_sync_error)에 센다.
 * 쓰기는 상태가 바뀔 때만 한다(성공할 때마다 DB 를 쓰지 않는다).
 */
import { saveGcalSettings, type GcalSettings } from "@/repo/gcal-token";
import { captureServerEvent } from "@/lib/analytics/api-timing";

/** 구글이 토큰을 받지 않는 오류인가 — 재시도해도 소용없고 다시 연결해야 한다. */
export function isGcalAuthError(e: unknown): boolean {
  const code = (e as { code?: number | string })?.code ?? (e as { status?: number })?.status;
  if (code === 401) return true;
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /invalid_grant|unauthorized_client|invalid_token/i.test(msg);
}

/** 실패 기록 — 계수 + (토큰 거절이면) brokenAt 표식. 기록 실패는 삼킨다(동기화 흐름 비차단). */
export async function noteGcalFailure(
  email: string,
  settings: GcalSettings | null,
  e: unknown,
  where: string,
): Promise<void> {
  const auth = isGcalAuthError(e);
  captureServerEvent("gcal_sync_error", { reason: auth ? "auth" : "api", where });
  if (!auth || !email || settings?.brokenAt) return; // 누구 연결인지 모르면(삭제 경로) 계수만
  await saveGcalSettings(email, { brokenAt: new Date().toISOString() }).catch(() => {});
}

/** 성공 기록 — 표식이 있을 때만 지운다. */
export async function noteGcalSuccess(email: string, settings: GcalSettings): Promise<void> {
  if (!settings.brokenAt) return;
  await saveGcalSettings(email, { brokenAt: undefined }).catch(() => {});
}
