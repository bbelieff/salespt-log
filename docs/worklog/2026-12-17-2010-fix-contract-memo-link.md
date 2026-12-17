# fix/contract-memo-link — 일정·계약 ↔ 실무/수납 계약 메모 연동

- 목표: 스텝2(일정·계약) 「메모」와 스텝3(실무/수납) 「계약 메모」를 한 메모로(belie 2026-12-17).
- 담당 파일: lib/service/contract-memo-sync.ts(새) · lib/service/contract-payment.ts · lib/service/contract-payment-add.ts · lib/service/index.ts · app/api/contract-payment/route.ts · lib/query/contract-payment-hooks.ts · app/(app)/schedule/_lib/useMeetingPatch.ts · tests · docs.
- 변경: 새 계약에 미팅 메모 싣기, 양방향 맞추기, 목록에 미팅 메모 싣기(빈 계약 메모 자리). plan: docs/plans/active/contract-memo-link.md
- 검증: 단위 tests/service/contract-memo-sync.test.ts 7건 · tests/api·contract·schedule 묶음 통과 · check.sh(커밋 훅).
- 위험·복구: 운영 데이터 일괄 수정 없음(예전 계약은 화면에서 미팅 메모를 보여 줄 뿐, 고칠 때 저장). 되돌리기 = 이 PR revert.
