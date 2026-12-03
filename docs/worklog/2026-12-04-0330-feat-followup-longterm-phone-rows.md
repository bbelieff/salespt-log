# 2026-12-04 03:30 — 줄마다 업체 장기관리 · 폰 줄 두 줄

- 목표: belie 「장기관리 처리 버튼(일괄은 말고)」·「모바일 3줄 부담, 겹치는 정보 많음」.
- 담당 파일: `components/dashboard/FollowUpRow.tsx`, `dashboard-task-zone.css`, `app/(app)/dashboard/_lib/useFollowUpStalledWork.tsx`·`useFollowUpTodo.tsx`, 관련 테스트, components.md, plan.
- 판단: 폰 셋째 줄의 이유는 할 일 문구와 같은 말(「다음 할 일 정하기 / 다음 할 일 비어 있음」), 밀린 정도는 D+ 배지와 겹침 → 이유 줄 삭제, 다른 데 없는 기관·시각·장소만 둘째 줄 회색 꼬리로.
- 앞 작업: #1501(할 일 줄 입력) 위에 쌓음.
- 검증: PR 본문에 기록. 되돌리기: squash revert 1번.
