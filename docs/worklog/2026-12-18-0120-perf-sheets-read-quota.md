# perf/sheets-read-quota — 요청마다 시트 읽기 줄이기

- 목표: 시트 읽기 한도 초과로 저장이 느리거나 실패하는 것을 줄인다(belie 2026-12-17). plan: docs/plans/active/sheets-read-quota.md
- 담당 파일: lib/service/presence-throttle.ts(새) · lib/service/db.ts · lib/service/contract-payment.ts · lib/service/profile-bundle-cache.ts · tests.
- 변경: DB 관리·계약 목록 시트 존재확인을 10분에 한 번 · DB 기수 프로필 bundle 을 DB 로.
- 검증: 관련 단위 62건 + check.sh(커밋 훅). 배포 뒤 운영 로그에서 api/db:GET sheets_calls·Quota exceeded 수 비교 예정.
- 2차: lib/service/sales-write.ts(수강 시작일 30분 기억) · lib/service/training-log.ts(노션 블록 병렬).
- 위험·복구: 시트에만 있는 행(옛 미러 실패)이 최대 10분 늦게 보일 수 있다. 되돌리기 = 이 PR revert.
