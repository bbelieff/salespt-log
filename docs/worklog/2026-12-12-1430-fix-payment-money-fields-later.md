# 2026-12-12 14:30 — 승인·수납 칸은 돈이 나온 뒤에

- 목표: 실무/수납 카드의 승인금액·수수료를 돈이 나오기 전엔 숨긴다. [plan](../plans/completed/payment-money-fields-later.md).
- 담당 파일: `app/(app)/payment/_components/PaymentSlotForm.tsx` · `ContractSlots.tsx` · `ContractListTable.tsx` · `tests/components/payment-three-step.test.ts` · `tests/components/payment-contract-list-table.test.ts` · `docs/design/components.md`.
- 추가: 진행건별 「진행 N 초기화」(확인창 1번, 할 일 기록은 남김). `SlotDeleteConfirmModal.tsx` 도 담당.
- 자율결정: 보이는 조건 = 진행률 100% 또는 돈 값 있음, 그 전엔 「＋ 승인·수납 적기」 버튼.
- 검증: payment·todo 시험 28파일 통과, 합성 목업 확인(60% 진행건 버튼만, 0원 업체 수수료 숨김). check.sh·CI·배포 결과는 PR 본문.
- 위험·복구: 서버·데이터 쓰기 없음. squash revert 1번.
