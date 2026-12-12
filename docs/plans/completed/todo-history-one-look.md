> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 실무 진행건 기록 — 할 일·한 일 날짜순 한 줄, 끝난 기록 한 모양, 진행률 100% 진행건은 「진행 정체」에서 빠짐.
> - **누가 읽나요**: 개발자
> - **관련 문서**: [components TodoSection·TodoRow](../../design/components.md)

# 할 일·한 일 순서·모양 + 100% 진행건 정체 제외

- 요청(belie 2026-12-12): ① 할 일과 한 일이 시간순으로 쌓이게(종류끼리 뭉치지 않게) ② 한 일과 할 일이 남는 모양이 일관성 없음 ③ 상태바 100% 진행카드는 D-day 로 오늘 할 일에 뜨지 않게.
- 변경
  - TodoSection: 보이는 목록을 `byWhen`(예정일자 → 예정시각 → 생성시각 → id)으로 정렬. 서버 정렬(생성 순)은 그대로.
  - TodoRow: 「끝난 기록」 = 완료 Todo + History. 같은 파란 체크 자리·회색 글자(취소선 없음)·「+ 결과」·결과 줄·「+ 다음」. History 노란 「한 일」 배지 → 풀 수 없는 체크 표시(aria-label 「한 일」).
  - dashboard-follow-ups `buildStalledWork`: 진행률 100% 진행건은 「다음 할 일 없음·N일 정체」 줄을 만들지 않음.
- 일부러 안 바꾼 것: `isSlotClosed`(업체 장기관리 자동 이동·푸시 공용)는 그대로 — 100% 를 닫힘으로 보면 업체가 실무/수납 기본 목록에서 사라질 수 있다. 100% 진행건에 직접 만든 미완료 할 일은 계속 오늘 챙길 일에 뜬다.
- 검증: tests/components/todo-section-order.test.ts(순서·모양·100%) + 기존 todo-result-note 기대 갱신(History 도 「+ 결과」) + check.sh, 합성 목업 화면 확인. 되돌리기: squash revert.
