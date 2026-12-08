---
slug: dashboard-shortcuts
status: completed
created: 2026-12-08
worktree: .claude/worktrees/determined-davinci-5bf7d5
---

# 대시보드 폰 바로가기 4칸 + DB 목록 마지막 화면 기억

## Intent (왜)
belie 2026-12-08 터치 수 시험: 폰은 캘린더·DB 목록·실무/수납이 ☰ → 항목 2번, 첫 화면엔 입구가 안 보임(사용자 활성도가 수동적). 목업 A(진행 띠 밑 4칸) 「권장대로」 승인. 함께 DB 목록이 「다시 열면 마지막 화면」 기억 목록에서 빠져 있던 것을 넣는다.

## Acceptance Criteria (수용 기준)
- [x] 폰(<1024px) 대시보드 진행 띠 바로 밑에 DB관리·일정·계약·실무/수납·캘린더 4칸, 한 번 누르면 그 화면
- [x] 단계 주소·이름·아이콘은 `NAV_STEPS` 단일 원천
- [x] PC(≥1024px)에서는 숨김
- [x] `/db-sheet` 가 수강생 마지막 화면 기억 목록에 들어감
- [x] 320·375px 실제 화면 확인, `bash scripts/check.sh`, production build, PR·CI

## Context (참고)
- 목업: claude.ai 아티팩트 「대시보드 바로가기 목업」(B안 「STEP 칸 밑 화면 열기」는 A와 겹쳐 제외)
- `components/dashboard/DashboardShortcuts.tsx` · `app/(app)/dashboard/page.tsx` · `lib/util/role-view.ts`

## Steps
1. 컴포넌트 + 대시보드 배치 + 시험
2. role-view 목록에 /db-sheet
3. 문서(components·worklog), PR → CI → 병합 → 배포 확인
