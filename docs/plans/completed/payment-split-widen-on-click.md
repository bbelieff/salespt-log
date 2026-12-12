> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: PC 실무/수납 상세 두 칸 — 누른 입력칸이 있는 칸을 자동으로 넓힌다.
> - **누가 읽나요**: 개발자
> - **관련 문서**: [components DetailSplitToggle](../../design/components.md)

# 상세 두 칸 — 누른 칸 자동 넓히기

- 요청(belie 2026-12-13): 「PC 실무탭 2뎁스에서 클릭된 필드가 있는 열의 너비가 자동으로 늘어날 수 있게 (확장버튼눌리게)」.
- 변경: ContractRow 두 칸(업체정보·진행)에 pointerdown(capture) — 누른 곳이 입력칸(input·textarea·select·label·contenteditable)이면 `onWidenColumn(col)`. page 는 `widenForColumn` 으로 그 칸이 좁을 때만 확장 버튼과 똑같이(목록 최소 너비 + 비율 62/38).
- 자율결정: 마우스/터치 누르기만(프로그램 포커스·Tab 은 안 바꿈 — 할 일 자동 포커스 때 갑자기 바뀌지 않게). 이미 넓은 칸이면 그대로.
- 검증: payment-detail-split-toggle(넓힐 비율·입력칸 판정) + check.sh, 합성 목업 1600px: 진행 칸 글상자 → 38:62, 업체정보 버튼 → 그대로, 업체정보 입력칸 → 62:38. 되돌리기: squash revert.
