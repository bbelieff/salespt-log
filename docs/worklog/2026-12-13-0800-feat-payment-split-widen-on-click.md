# 2026-12-13 08:00 — PC 실무 상세: 누른 칸 자동 넓히기

- 목표·변경: [plan](../plans/completed/payment-split-widen-on-click.md).
- 담당 파일: `app/(app)/payment/_components/DetailSplitToggle.tsx` · `ContractRow.tsx` · `app/(app)/payment/page.tsx` · `tests/components/payment-detail-split-toggle.test.ts` · `docs/design/components.md`.
- 검증: 시험·목업 확인, check.sh·CI·배포는 PR 본문.
- 위험·복구: 화면만. squash revert 1번.
