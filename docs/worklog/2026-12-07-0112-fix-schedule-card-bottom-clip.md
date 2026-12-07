## 2026-12-07 01:12 · 일정·계약 주간 보드 미팅 카드 아랫줄 잘림

- 브랜치 `fix/schedule-card-bottom-clip`. 요청: belie 「일정카드 하나에 … 아래줄이 짤리게 나오는데 안짤리도록」.
- 원인: PC 주간 보드 한 시간 칸이 화면 높이를 15로 나눈 값이라 낮은 화면(노트북·배율 125%)·메모 펼침에서 26~29px → 두 줄 블록(39.2px 필요)의 아랫줄이 0~2px.
- 변경: `WeekGrid` 한 시간 최소 40px, 모자라면 시간 칸만 세로 굴림(요일 머리 고정) · 격자 오른쪽 여백 8px·스크롤바 8px 로 열 맞춤 · `week-board.css` `.wb-hours`·`.wb-mt-tm{flex:none}`. 합성 화면 `tests/browser/schedule-live` 추가.
- 담당 파일: `app/(app)/schedule/_components/board/WeekGrid.tsx`·`week-board.css`, `tests/browser/schedule-live/*`, components.md(WeekBoard), plan.
- 자율결정: 최소 높이 42px(여백 그대로) 대신 40px + 아랫줄 줄지 않게 — 1080p 데스크톱(창 높이 약 890px 이상)은 굴림이 생기지 않게.
- 검증: 1536×730·1366×650·1280×800·1920×940·메모 펼침 실측(아랫줄 14.2px, 열 어긋남 0px), 폰 375 목록 변화 없음. [plan](../plans/completed/schedule-card-bottom-clip.md)
- 되돌리기: squash revert 1번.
