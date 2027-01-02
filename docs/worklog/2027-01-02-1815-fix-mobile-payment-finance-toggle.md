# fix/mobile-payment-finance-toggle

- 목표: 실무/수납 모바일에서 매출 숫자와 「백만」이 겹치지 않고, 전환 상자 높이가 같다.
- 변경: `app/(app)/payment/_mobile/mobile-fields.css`·`mobile-work.css`, `docs/design/tokens.md`, 가상 데이터(`tests/browser/payment-live/server.mjs`).
- 계획: [payment-mobile-toggle-height](../plans/completed/payment-mobile-toggle-height.md)
- 검증: PR 본문에 기록.
- 복구: 커밋 revert.
