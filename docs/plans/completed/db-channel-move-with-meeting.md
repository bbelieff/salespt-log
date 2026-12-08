---
slug: db-channel-move-with-meeting
status: completed
created: 2026-12-07
worktree: .claude/worktrees/adoring-elgamal-f3fa2d
---

# 미팅이 잡힌 DB 의 유형 바꾸기 — 서버 명령

## Intent (왜)
3STEP 목업 「chmove」(미팅 잡힌 DB 도 유형 바꾸기, belie 승인 2026-12-06)는 서버 명령이 없어 운영(#1511)에서 잠금으로 남았다([ADR-0040](../../decisions/0040-three-step-sales-flow.md)). belie 2026-12-07 「이 작업을 여기에서 진행해 주세요」 — 빠진 서버 명령을 채우고 화면 잠금을 푼다.

## Acceptance Criteria (수용 기준)
- [x] `channel` 명령 하나로 DB 한 줄 유형 · 이어진 미팅(변경 계보 전체, 지운 행 제외) · 일별 숫자(유입·컨택·생산=유입 채널의 생산 · 미팅예약 다시 세기)를 한 거래로 옮긴다
- [x] 시트·캘린더는 비동기 미러 규칙 유지 — 옮긴 일별 칸·미팅마다 미러 잡
- [x] 옛 리비전 거절, 같은 유형은 변화 없음, 다른 업체 미팅은 그대로(PGlite 시험)
- [x] DB정보 유형 칸: 미팅이 잡힌 DB 는 「미팅도 함께 옮겨요 · A → B」 [바꾸기 | 취소], 실패하면 이유(목업과 같은 흐름)
- [x] 여러 줄 바꾸기는 미팅이 잡힌 줄을 DB정보로 안내
- [x] `bash scripts/check.sh`, production build, PR·CI

## Context (참고)
- [ADR-0040](../../decisions/0040-three-step-sales-flow.md) · [ADR-0029](../../decisions/0029-lead-inflow-equals-production.md) · 미팅예약은 카드 수(ADR-0010, `lib/service/daily-move.ts` 머리말)
- 서버: `lib/repo/db/db-sheet.ts` `changeDbSheetChannel` · `lib/service/db-sheet.ts` `channel` 명령 · 화면: `DbDetail.tsx` `onChannel` · `db-sheet-store.ts` `changeChannel`

## Steps
1. repo 명령 + PGlite 시험(합성 데이터)
2. service 명령·미러 + 시험
3. 화면 잠금 풀기(목업 흐름) + 화면 시험, 목업 하네스 mock 에 같은 명령
4. 문서(components·data-model·worklog), PR → CI → 병합 → 배포 확인

## Log
- 2026-12-07: 미팅 계보는 지운 행(`_cleared`)을 빼고 옮긴다 — 지운 행에 미러 표시를 걸면 시트 정리 잡이 다시 돈다.
- 2026-12-07: 일반 `save` 의 「미팅 연결 DB 유형 변경 거절」은 그대로 둔다 — 유형은 `channel` 명령으로만.
