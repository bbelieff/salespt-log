> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 폰 대시보드 「오늘 챙길 일」의 단계·종류·이유 전환 버튼 높이를 낮춘다.
> - **누가 읽나요**: 개발자
> - **어떤 기능·작업과 연결?**: components/dashboard/dashboard-task-zone.css
> - **읽고 나면 알 수 있는 것**: 무엇을 왜 바꿨는지
> - **관련 문서**: docs/plans/completed/dashboard-mobile-scroll.md

# 폰 보기 전환 버튼 낮추기

- 요청(belie 2026-12-04, 캡처): 단계·종류·이유 전환 버튼 자체가 너무 높다(#1504 는 아래 칸만 낮췄음).
- 변경: 폰 `.tz-view` min-height 36px → 28px, 세로 여백 3 → 2px. PC 무변경.
- 검증: check.sh. 되돌리기: squash revert.
