---
slug: three-step-sales-flow
status: completed
created: 2026-12-06
worktree: .claude/worktrees/adoring-elgamal-f3fa2d
---

# 영업 3단계 + 3STEP 목업 운영반영

## Intent (왜)
DB생산이 따로 한 단계라 건너뛰기 쉬웠고, 콜·지·기·소 접수를 DB생산과 DB 목록에 두 번 적어야 했다(belie 2026-12-06).
목업(합성 화면 `tests/browser/three-step-live`)으로 5차까지 고친 「영업 3단계」와 자잘한 개선을 운영에 올린다(belie 2026-12-07 「운영반영까지 해줘」).

## Acceptance Criteria (수용 기준)
- [x] 메뉴·배지·대시보드 할 일 = STEP 1 DB관리 · STEP 2 일정·계약 · STEP 3 실무/수납 ([ADR-0040](../../decisions/0040-three-step-sales-flow.md))
- [x] DB관리 탭 = DB생산 · DB 목록 · (혼용 기간) 일별 기록, 빈 공급처 배지, 「＋ DB 추가」 옆 「DB생산」
- [x] 콜·지·기·소는 DB 목록에서만 등록, 그 유입이 생산도 옮긴다(`applyDeltas`, PGlite 시험)
- [x] 목업에만 있던 서버 명령(`action:"channel"`, 미팅 잡힌 DB 유형 바꾸기)은 운영 화면에서 빼고 잠금 유지
- [x] `bash scripts/check.sh` 통과, production build
- [x] 운영 배포 뒤 health 200 · 새 버전 확인

## Context (참고)
- 관련 ADR: [ADR-0037](../../decisions/0037-step2-db-management.md) → [ADR-0040](../../decisions/0040-three-step-sales-flow.md), [ADR-0029](../../decisions/0029-lead-inflow-equals-production.md)
- 목업 항목 목록: `tests/browser/three-step-live/items.js`(실행: `node tests/browser/three-step-live/pack.mjs --only after`)

## Steps
1. 목업 1~5차 + 자잘한 개선(belie 승인 2026-12-06~07)
2. 운영 서버와 목업 차이 점검 — 서버에 없는 명령 1건(유형 바꾸기) 제외, 콜·지·기·소 생산 집계 서버 보강
3. 옛 4단계 기대값 시험을 새 동작으로 맞춤(약화 없이), SSOT(components.md)·ADR 동기화
4. PR → CI → 병합 → 배포 확인

## Log
- 2026-12-07: 목업 「chmove」(미팅 잡힌 DB 유형 바꾸기)는 서버 명령이 없어 운영에서 제외 — 별도 작업.
- 2026-12-07: 일별 기록 탭은 1~2주 혼용 뒤 `DAILY_RECORD_TAB_OPEN=false` 로 뺀다(저장 출처 이벤트로 판단).
- 2026-12-07: CI typecheck 가 힙 2GB 에서 멈춤 — 목업 하네스의 큰 가짜 데이터(`mock/fx-*.ts`)가 타입 인스턴스 +33만(0.91M → 1.24M). 하네스는 esbuild 로만 묶는 목업 도구라 `tsconfig.json` exclude 에 넣었다(뺀 뒤 0.915M — master 0.908M 과 같은 수준). 앱·시험 코드는 그대로 검사.
