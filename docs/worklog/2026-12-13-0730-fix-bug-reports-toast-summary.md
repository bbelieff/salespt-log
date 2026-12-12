# 2026-12-13 07:30 — 오류신고 2건: 통화 알림 좀비 팝업 · 성과 요약 배너 가림

- 목표·원인·수정: [plan](../plans/completed/bug-reports-1213-toast-summary.md).
- 담당 파일: `app/(app)/db-sheet/_components/use-calls.ts` · `CallUi.tsx` · `app/(app)/payment/_components/PaymentPerformanceSummary.tsx` · `tests/components/db-sheet-call-toast.test.ts`.
- 검증: 시험·목업 확인, check.sh·CI·배포는 PR 본문. 신고 상태(status) 변경은 하지 않음(운영 데이터 쓰기 없음).
- 위험·복구: 화면만. squash revert 1번.
