# feat/payment-slot-title-fields — 진행건 카드 칸 순서

- 목표: 목업대로 진행기관·진행상품을 제목줄에, 진행률·현황을 할 일 아래로(belie 2026-12-18 「목업대로 운영반영」). plan: docs/plans/completed/payment-slot-title-fields.md
- 담당 파일: app/(app)/payment/_components/PaymentSlotForm.tsx · tests(payment-three-step, ui-audit-batch-1, payment-input-save 칸 찾는 글자만) · components.md · 목업 html.
- 검증: 관련 시험 233건 · 합성 실무/수납 화면(tests/browser/payment-live) PC 1280 에서 제목줄·순서 확인. 폰은 #1556 모바일 화면이라 해당 없음.
- 정리: 끝난 plan 2개(contract-memo-link · sheets-read-quota) completed 로.
- 복구: revert.
