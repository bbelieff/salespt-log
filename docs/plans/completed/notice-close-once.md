---
slug: notice-close-once
status: completed
created: 2026-12-08
worktree: .claude/worktrees/determined-davinci-5bf7d5
---

# 공지 팝업 — 한 번 닫으면 다시 안 뜨게

## Intent (왜)
belie 2026-12-08 「공지도 이제 잘 안 보는 것 같으니 업데이트 소식 있는 경우를 제외하고는 한 번 닫으면 또 접속 시 안 뜨게 해줘」. 지금은 「하루 1회」·「매 접속」 공지가 계속 다시 뜨고, 배경·Esc 로 닫은 공지도 다음 접속에 다시 뜬다(2026-11-10 [notice-popup-backdrop-no-seen](notice-popup-backdrop-no-seen.md) 이 배경 닫기를 기록에서 뺐다).

## Acceptance Criteria (수용 기준)
- [x] 공지는 ✕·[확인]·배경·Esc 어느 쪽으로 닫든 다음 접속에 자동으로 다시 안 뜬다 — 빈도(display_mode) 무관
- [x] 안 본 업데이트가 있으면 팝업이 뜬다. 업데이트는 ✕·[확인]만 본 것으로 친다(배경·Esc 로 닫으면 다시 뜬다)
- [x] 새 공지(아직 안 닫은 id)는 한 번 뜬다
- [x] 예전 「하루 1회」 기록(`noticeSeen:{id}:{날짜}`)이 있는 공지는 닫은 것으로 본다 — 배포 뒤 한 번 더 뜨지 않게
- [x] 관리자 팝업관리의 「빈도」 칸을 뺀다(효과 없는 선택지). 시트 열·저장값은 보존
- [x] 헤더 「새소식」 수동 열람은 그대로
- [x] `bash scripts/check.sh`, production build, PR·CI

## Context (참고)
- `components/announcements/AnnouncementsGate.tsx` · `NoticePopup.tsx` · `app/admin/popup/_components/NoticeManager.tsx`
- [announcement-popup](announcement-popup.md) §3 · sheet-structure §6.3 G열 · data-model `NoticeDisplayMode`

## Steps
1. 게이트 자동 조건·닫기 기록 변경 + 시험
2. 관리자 빈도 칸 제거
3. 문서(components·sheet-structure·data-model·worklog), PR → CI → 병합 → 배포 확인

## Log
- 2026-12-08: 팝업 내용(공지 목록)은 그대로 — 업데이트 때문에 뜬 팝업에도 켜진 공지가 함께 보인다. 지난 공지를 내리려면 관리자에서 끈다.
