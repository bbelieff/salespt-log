## 2026-12-08 09:30 · 일정·계약 겹친 카드 마우스 올림 펼침

- 브랜치 `fix/schedule-overlap-card-hover`. 요청: belie 「시간대가 겹쳐서 반잘린 카드들은 호버링하면 늘어나 정상적인 크기로」.
- 변경: `WeekGrid` 겹친 블록(`.wb-lane`) 뒤에 칸 너비 사본 `.wb-peek`(aria-hidden, 누름 안 받음) — 마우스 올림(정밀 포인터)·키보드 초점에 보임. 미팅·일반 일정·실무 투두 묶음. `week-board.css` 표시 규칙. 합성 화면에 겹친 할 일·실제 채널 값.
- 담당 파일: `app/(app)/schedule/_components/board/WeekGrid.tsx`·`week-board.css`, `tests/browser/schedule-live/server.mjs`, components.md(WeekBoard), preview.html, plan.
- 자율결정: 블록 자체를 넓히지 않고 누름을 받지 않는 사본을 띄움 — 넓힌 블록이 옆 블록을 덮어 옆 블록을 누를 수 없게 되는 것을 피함. 펼침 움직임(애니메이션)은 넣지 않음(하루 수십 번 쓰는 마우스 올림).
- 검증: 합성 화면 1536×730 실제 마우스 — 61px → 127.4px, 옆 블록으로 옮기면 전환, 누르면 보이는 블록 창, 투두 줄 정렬·둘째 줄 창, Tab 초점. [plan](../plans/completed/schedule-overlap-card-hover.md)
- 되돌리기: squash revert 1번.
