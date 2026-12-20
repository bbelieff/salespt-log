# perf/meeting-and-slot-save — 미팅·진행건 저장 체감 속도

- 목표: 저장 버튼 뒤 화면이 서버 다시 읽기를 기다리지 않게. 계획: docs/plans/completed/meeting-and-slot-save-speed.md
- 담당 파일: lib/query/{meeting-cache,contact-hooks,contract-payment-hooks}.ts, app/(app)/payment/page.tsx, lib/repo/meetings.ts, tests/query/meeting-cache.test.ts
- 검증: 관련 vitest 495개(1개 부하 flake, 단독 6/6 통과), tsc 통과, check.sh(커밋 훅).
- 위험/복구: 낙관 갱신이 틀려도 onSuccess 무효화로 서버값이 덮는다. 실패 시 스냅샷 복원. 되돌리기 = 이 PR revert.
