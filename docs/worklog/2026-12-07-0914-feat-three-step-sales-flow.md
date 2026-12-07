# 2026-12-07 09:14 — 영업 3단계(3STEP 목업) 운영반영

- 목표: belie 「운영반영까지 해줘」 — 3STEP 목업 1~5차 + 자잘한 개선 전체. [plan](../plans/completed/three-step-sales-flow.md) · [ADR-0040](../decisions/0040-three-step-sales-flow.md).
- 담당 파일: 메뉴(`components/TabBar.tsx`·`desktop/*`·`DbManagementTabs.tsx`), DB관리(`app/(app)/db*`), 일정·계약(`app/(app)/schedule/*`), 실무/수납(`app/(app)/payment/*`), 대시보드(`components/dashboard/*`), `lib/repo/db/db-sheet.ts`(applyDeltas 한 줄), 시험·문서. 선행: #1508·#1509·#1510 병합 뒤 master 합침.
- 자율결정: ① 목업의 「미팅 잡힌 DB 유형 바꾸기」는 서버 명령이 없어 운영에서 빼고 잠금 유지(별도 작업). ② 콜·지·기·소 DB 목록 유입이 생산도 옮기게 서버 보강 — 목업과 같은 셈, 유입 = 생산(ADR-0029) 유지. ③ 옛 4단계 기대값 시험은 새 번호·새 문구로 맞췄고 검사 강도는 유지.
- 검증: check.sh, production build, PGlite 콜·지·기·소 생산 시험. 배포 결과는 PR 본문.
- CI typecheck 힙 초과(2GB) → 목업 하네스 `tests/browser/three-step-live` 를 tsconfig exclude(가짜 데이터가 타입 인스턴스 +33만). 뺀 뒤 master 와 같은 수준.
- 500줄 상한: contact 화면의 일별 기록 주소 판단을 `_lib/use-daily-record-gate.ts` 로, payment 화면 검색 칸 props 중복을 한 벌로.
- 위험·복구: 화면 변경이 넓다 — 문제 시 squash revert 1번. 서버 변경은 콜·지·기·소 DB 목록 기여분의 생산 칸만(이미 저장된 날짜는 그 날짜 기여가 바뀔 때만 맞춰진다). 마이그레이션 없음.
- 미완료: 미팅 잡힌 DB 유형 바꾸기 서버 명령 · 일별 기록 탭 빼는 날 결정.
