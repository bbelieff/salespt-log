---
slug: call-confirm-booked-datepop
status: completed
created: 2026-12-14
worktree: .claude/worktrees/determined-davinci-5bf7d5
---

# 통화 정리 확인 — 미팅 잡은 업체 저장 · DB 추가 유입일 달력 잘림

## Intent (왜)
12기 수강생 제보(2026-12-14) 두 건.
1. 미팅을 잡은 뒤 녹음을 올려 「통화 정리 확인」에서 [저장하기]를 누르면 「예약된 업체정보와 일정은 STEP 2 일정·계약에서 수정해 주세요」로 저장이 막혔다. 미팅이 잡히면 DB 줄의 업체정보·일정은 미팅이 정본(DbSheetLinkedMeetingReadOnly)인데, 확정 저장이 그 칸을 바꾸고 새 미팅까지 만들려 했다.
2. 태블릿 DB 추가 창에서 유입일 달력이 「일·월」 두 줄만 보이고 잘렸다. 공통 정보 칸의 `.ai-common-fields>label>:not(span):not(small){width:100%}` 가 칸 안에 그려지는 fixed 달력까지 화면 너비(1468px)로 늘렸다.

## Acceptance Criteria (수용 기준)
- [x] 미팅이 연결된 업체: DB 줄의 업체정보·일정은 그대로, 고른 업체정보는 그 미팅에 넣고(DB정보 MeetingCompanyInfo 와 같은 PATCH), 새 미팅을 만들지 않고 컨택만 기록
- [x] 화면: 새 미팅 카드 대신 잡힌 미팅(날짜·시간·장소)과 「일정·계약에서 고쳐 주세요」, 컨택결과에 미팅예약 허용(기본값)
- [x] 삭제한 미팅이 연결된 경우: 업체정보를 넣으려 하면 이유를 알려 주고, 업체정보 없이 저장은 된다
- [x] 달력 너비 288px 고정(inline) + DB 추가 공통 칸 규칙에서 `.date-pop` 제외
- [x] tests/service/call-confirm.test.ts(+3) · tests/components/date-input-picker.test.ts(+1)
- [x] 합성 화면 확인: tests/browser/call-summary-front `?s=datepop`(1468px, 옛 규칙이면 1468px → 고친 뒤 288px) · `?s=confirm-booked`(PC·모바일)
- [x] `bash scripts/check.sh` 통과

## Context (참고)
- lib/service/call-confirm.ts · lib/repo/db/db-sheet.ts(save 의 linkedKeys 검사, meeting 액션은 이미 연결이면 그대로 반환)
- app/(app)/db-sheet/_components/CallConfirmScreen.tsx · components/ui/DateInputCustom.tsx · app/(app)/db-sheet/_components/adaptive-import.css
