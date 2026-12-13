# 2026-12-13 10:30 — 구글 캘린더 연결이 풀리면 화면이 알려 준다 (gcal 개선 1c)

- 목표·변경: [plan](../plans/active/gcal-upgrade-2026-12.md) §1c. 선행: #1526(1a)·#1527(1b) 위에 쌓음.
- 담당 파일: `lib/service/gcal-health.ts`(새) · `gcal-sync.ts` · `gcal-import.ts` · `gcal-connect.ts` · `lib/repo/gcal-token.ts`(설정 brokenAt) · `app/api/gcal/import/route.ts` · `lib/query/gcal-import-hooks.ts` · `components/gcal/GcalBrokenNotice.tsx`(새) · 캘린더·일정 page · 목업 fx-schedule(중복 라우트 정리 + broken 스위치) · 시험 2개.
- 검증: 시험·목업 화면, check.sh·CI·배포는 PR 본문.
- 위험·복구: 설정 JSON 에 선택 필드 하나 추가(옛 저장본 호환). squash revert 1번.
