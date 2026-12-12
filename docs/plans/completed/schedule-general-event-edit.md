> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 주간 캘린더 일반 일정 고치기·지우기 + 겹친 카드 마우스 올리면 펼치기.
> - **누가 읽나요**: 개발자
> - **관련 문서**: [components WeekBoard](../../design/components.md)

# 일반 일정 고치기·지우기 · 겹친 카드 펼치기

- 요청(belie 2026-12-13): 「일반일정을 만드는건 되는데 수정삭제가 안됨」, 「일정카드가 시간상 겹치는 상황에서 각 카드 호버링을 하면 옆으로 확장되어 풀내용이 보이도록」.
- 원인: 주간 격자의 일반 일정 카드가 누를 수 없는 div(종일 줄·폰 목록도 일반은 비활성). 열리는 창도 실무 투두용(완료·결과)뿐.
- 변경
  - WeekGrid: 일반 일정 카드·종일 줄 → 누르면 열림. 폰 MobileDayExtra 도.
  - WeekBoard·useMobileExtras: `isGeneralEvent` 면 EventViewPopover(월간 캘린더와 같은 창), 아니면 TodoPopover.
  - EventViewPopover: 「이 일정 고치기」(제목·날짜·시각/종일·메모, usePatchTodo — 서버가 구글 캘린더 동기화도 그대로). 구글에서 가져온 일정은 고치기 없음.
  - 겹친 카드(lanes>1) `.wb-lane`: hover/focus-visible 때 칸 전체 너비·높이 자동·줄바꿈·위로. 마우스 기기만, 140ms ease-out, reduced-motion 즉시.
- 검증: tests/components/schedule-general-event-edit.test.ts(카드 누르기·wb-lane, PATCH, DELETE 확인, gcal 고치기 없음) + check.sh, 합성 목업 1600px 펼침·고치기 창 확인.
