# 2026-12-13 14:00 — 구글 캘린더 저절로 맞춰지기 (gcal 개선 3)

- 목표·변경: [plan](../plans/active/gcal-upgrade-2026-12.md) §3 — 15분마다 자동 가져오기 + 구글에서 옮긴 앱 일정의 날짜·시각·길이를 앱에 반영(나중에 고친 쪽 우선).
- 담당 파일: `lib/service/gcal-pullback-plan.ts`(새) · `lib/service/gcal-import.ts` · `lib/repo/db/gcal-tokens.ts`(연결자 목록) · `app/api/internal/push/dispatch/route.ts` · 시험 3개 · 문서(google-calendar-sync·web-push-notifications·plan).
- 선행: feat/gcal-end-time(2b) 병합.
- 검증: 시험·check.sh·CI·배포는 PR 본문. 실제 구글 계정 확인 안 함.
- 위험·복구: 끄기 = `GCAL_AUTO_IMPORT=0`(재시작). 코드 되돌림 = squash revert 1번. 구글에서 지운 일정은 앱 기록을 지우지 않는다.
