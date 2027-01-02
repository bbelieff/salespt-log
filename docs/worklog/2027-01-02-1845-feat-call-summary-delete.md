# feat/call-summary-delete

- 목표: 잘못 올린 녹음의 정리 내용을 사용자가 지운다.
- 변경: db-sheet 통화 화면(CallUi·CallConfirmScreen·call-client·call.css), `lib/repo/db/call-records.ts`, 시험, 문서.
- 계획: [call-summary-delete](../plans/completed/call-summary-delete.md)
- 검증: PR 본문에 기록.
- 복구: 커밋 revert(지운 내용은 복구 불가).
