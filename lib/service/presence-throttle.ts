/**
 * Layer: service — 「DB 가 놓친 행이 시트에 있나」 확인(presence check)을 시트마다 10분에 한 번으로.
 *
 * 왜(2026-12-17 운영 로그): DB 관리 목록·계약 목록을 열 때마다 시트를 1~4번 읽어 한 주 9천 번이 넘었다.
 * 구글 시트 읽기 한도(서비스 계정 하나에 분당 60번)를 모든 사용자가 나눠 쓰는데, 이 확인이 가장 큰 몫이라
 * 한도가 매일 300~500번 넘쳤고, 그 사이 시트를 만지는 저장이 기다리거나 실패했다.
 * DB 기수는 쓰기가 DB 먼저라 시트에만 있는 행은 옛 미러 실패 때뿐이다 — 10분 안에 다시 볼 까닭이 없다.
 * 빈틈을 찾았으면 기록하지 않아 다음 열기에서 다시 확인한다(시트 보충 경로 그대로). 프로세스 메모리라 배포 때 비워진다.
 */
const PRESENCE_TTL_MS = 10 * 60_000;
const verifiedAt = new Map<string, number>();

/** 이번 열기에서 시트 확인을 해야 하나 — 최근 10분 안에 빈틈 없음을 확인했으면 false. */
export function needsPresenceCheck(key: string, now = Date.now()): boolean {
  const at = verifiedAt.get(key);
  return at === undefined || now - at >= PRESENCE_TTL_MS;
}

/** 시트와 DB 사이 빈틈 없음을 확인했다. */
export function markPresenceVerified(key: string, now = Date.now()): void {
  verifiedAt.set(key, now);
}

/** 테스트 전용. */
export function _resetPresenceThrottle(): void {
  verifiedAt.clear();
}
