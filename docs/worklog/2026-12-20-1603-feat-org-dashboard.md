## 2026-12-20 · feat/org-dashboard — 조직 관리자 대시보드(「현황」 탭)

- 요청: belie 「관리자 대시보드 마저 진행해보자 이거 이대로 운영반영해줘」 — 승인 목업 https://claude.ai/artifact/H5gvC58ooo9u6cxYV5JChZ 그대로 구현·병합·배포. 교육기관용 대시보드는 이 PR 뒤에 자리를 정한다.
- 변경: `/org`·`/admin/org` 맨 위 「현황」·「사람 관리」 탭(기간 공유). 현황 = 보는 범위 칩 · 조직 성과(배경 퍼널 + 매출) · 챙길 사람 · 사람별 표/카드 · 이번 주 미팅 · 주별 추이 · 채널별 · 부서별 · PC 사람 목록/폰 사람 칩 · 화면 순서(이 기기 저장). 보기 전용 띠에 앞·뒤 사람·「사람 바꾸기」. 새 표·migration 없음.
- 담당 파일: lib/types/org-dashboard.ts · lib/repo/db/org-dashboard.ts · lib/service/org-dashboard.ts(+ org-manage.ts 범위·기간 함수 export) · lib/util/org-dashboard.ts · lib/query/org-dashboard-hooks.ts · app/api/org/dashboard/route.ts · app/api/org/view/route.ts(GET) · components/org/OrgHome.tsx · components/org/dashboard/* · OrgManageView(탭·기간 props) · OrgViewOnlyBanner · app/(app)/org/page.tsx · app/admin/org/page.tsx · tests/util/org-dashboard · tests/service/org-dashboard.pglite · tests/browser/org-manage-{server,fixture} · data-model · components · preview.
- 검증: 새 시험 17건(순수 10 · pglite 7) + org-manage 18 + structural 전부 통과, tsc 0. 실제 화면(합성 서버, PC 1280·1024 · 폰 375 · 긴 이름·12억·음수 매출·연결 전·빈 조직)에서 표 넘침·보기 띠 줄바꿈·끌어 놓기 순서를 고침.
- 세피 수강생·트레이너: 바뀌는 화면·경로 없음(조직 관리자 화면과 보기 띠만). Changelog·새소식 없음.
- 앞 PR #1551 운영 반영 기록: [standing-org](../plans/active/standing-org.md) 3단계(배포 run 50635809313, 0024 적용 run 50636881157·확인 50636948611).
- 복구: revert(새 표 없음 — 데이터 영향 없음). [plan](../plans/completed/org-dashboard.md)
