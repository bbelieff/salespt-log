> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 「오늘 챙길 일」 통화 버튼을 폰에서만 보이게(2026-12-04 belie).
> - **누가 읽나요**: 개발자
> - **어떤 기능·작업과 연결?**: FollowUpRow `.tz-call` · dashboard-task-zone.css
> - **읽고 나면 알 수 있는 것**: 왜 PC 에서 숨겼는지, 되돌리는 법
> - **관련 문서**: docs/plans/completed/dashboard-mobile-scroll.md

# 통화 버튼 폰 전용

- 이유: PC 는 tel: 로 전화를 걸 수 없다 — 누를 수 없는 버튼은 자리만 차지한다.
- 처리: PC(1024px 이상)에서 `.tz-call` 숨김, 「열기/결과 입력」 칸은 원래 다섯째 칸으로. 폰은 그대로.
- 검증: 단위·구조 테스트, check.sh. 되돌리기: squash revert 1번.
