## 2026-12-06 22:35 · 폰 조작 높이 기준 낮춤 — 실무/수납 진행건·날짜·시간·달력

- 브랜치 `fix/mobile-compact-controls` (base origin/master 5d53ecb8).
- 요청: belie 「토글 높이를 줄어든 버전으로 기준을 바꾸고 다 줄여줘. 실무수납 진행건 버튼들 높이가 다 크다. 날짜·시간·캘린더 버튼도 모바일이기에는 크다.」
- 결정: 폰·태블릿(1024px 미만) 보이는 높이 = 토글·칩 28px(`h-7`) + 누름 영역 세로 44px(`hit-44-y`), 입력 줄(글·날짜·시간·고르기 칸과 같은 줄 버튼, 점선 추가 버튼) 32px(`h-8`). 창 아래 꽉 찬 저장 버튼·상단 도구·아이콘만 있는 버튼은 44px 유지. PC 는 `pc:` 로 옛 높이 그대로.
- 변경: `app/(app)/payment/_components/` TodoSection·TodoRow·TodoFormModal·PaymentSlotForm·PaymentListModeTabs·ContractSlots·ContractRow·StandaloneCompanyAdd, `app/globals.css` 달력(폰: 날짜 32px, 이전/다음·오늘·지우기·닫기 28px + 누름 44px), `docs/design/tokens.md` 「터치 타겟」 기준, `components.md`, `preview.html` 예시.
- 검증: 합성 화면(tests/browser/payment-live) 375px 실측 — 토글 28, 입력·날짜·시간 칸·추가·자세히 32, 진행 추가·계약해지·삭제 32, 달력 32/28, 「자세히」 창 토글 28·칸 32·저장 44. 1280px 는 바뀌기 전과 같은 높이. 375px 에서 버튼·입력 101개(303지점)·달력 버튼 46개 모두 옆 칸 누름 영역에 가로채이지 않음. vitest 관련 30파일 272개 통과, production build(SKIP_BUILD_CHECKS=1) 성공, check.sh 결과는 PR 에 기록.
- 미완료: 실무/수납 밖 다른 화면은 아직 옛 높이 — 손볼 때 새 기준으로 맞춘다(tokens.md 에 명시).
- 되돌리기: squash revert 1번(데이터·설정 변경 없음).
- [plan](../plans/completed/mobile-compact-controls.md)
