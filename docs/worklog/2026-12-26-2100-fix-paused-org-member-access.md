## 2026-12-26 · fix/paused-org-member-access — 보관한 조직원은 화면·저장·AI 연결이 함께 멈추고, 관리자에게 주간 목표가 열리고, AI 동의 글을 실제대로

- 요청: belie 「고장 6가지부터」(2026-12-26). 그중 조직·AI 연결의 2·5·6번. 병합·배포는 belie 확인 뒤.
- 원인: ① 보관한 조직원을 막는 검사가 화면 두 곳(`/`, `(app)` 셸)에만 있어 저장·엑셀 내려받기·주간 목표·AI 연결·알림·자동 가져오기가 그대로 됐다. ② 주간 목표 권한 검사가 조직 관리자를 몰라 「기록 보기」에서 403. ③ AI 동의 글이 12-15(바로 저장)·12-16(지우기 도구) 뒤로 틀린 말이었다.
- 변경: `getSessionEmail()` 한 곳에서 멈춘 사람을 로그아웃 상태로 본다(판별 `isPausedOrgMember` = 조직 라벨 + archived. 수료생은 그대로). 구글 계정 그대로는 `getSignedInEmail()` — 안내 화면·조직 연결 링크·강의 등록만. AI 연결은 끊지 않고 403, 알림·사서함·캘린더·시트 가져오기는 건너뜀. 주간 목표는 관리자에게 읽기만 열고 보기 전용 띠를 단다. 동의 글 5곳.
- 담당 파일: lib/auth/identity.ts · lib/service/paused-member.ts(새) · mcp-oauth · push · gcal-import · db-sheet-feed · weekly-goals · lib/types/org-cohort.ts · app/page.tsx · (app)·trainer layout · api/{mcp,claim,org} · components/{mcp,weekly-goals}. `isArchivedOrgMember`(repo)는 쓰는 곳이 없어져 지움.
- 검증: 새 시험 `tests/auth/paused-org-member.test.ts` + 기존 시험에 막기·건너뛰기·보기 권한 추가. 운영 방식으로 빌드한 앱을 합성 자료로 눌러 봄 — 보관한 사람은 화면 주소 9곳이 모두 안내 화면, 조회·저장·엑셀 내려받기 401. 일하는 조직원·수료생·재원생은 그대로 열리고 저장됨. 관리자 「기록 보기」에서 주간 목표가 열리고, 고치면 이유와 함께 거절되며 적은 값은 화면에 남고 저장된 것은 0건. 동의 화면 320·375·390·430·PC 가로 넘침 0. 로컬 `check.sh` 는 `NODE_OPTIONS=--no-experimental-webstorage` 로 돌림(Node 26). CI 결과는 PR 본문.
- 검토(다른 검토자, 12-27): 막아야 할 것 1건 — 조직에서 보관됐지만 트레이너로도 일하는 사람이 「내 기록」으로 바꾸면 멈춘 기록이 열리고 고쳐졌다(`resolveOwnArenaIdentity` 는 보관 여부를 보지 않고, 시험은 그 함수를 흉내 내 놓침). 본인 기록을 여는 네 곳(`resolveStudentViewContext`·`getActiveUserEmail`·`canImpersonate`·`assertGoalStudentAccess`)에서 막고, 시험은 명단 줄만 가짜로 두고 진짜 함수로 돌림. 「API 는 401」은 「모두 거절(대부분 401)」로 바로잡음.
- 세피 수강생·수료생·트레이너: 바뀌는 화면 없음. Changelog·새소식 없음(조직·AI 연결은 일반 공개 전).
- 복구: revert(막기·보기 규칙과 글자만 바뀜 — 데이터 영향 없음). [plan](../plans/completed/paused-org-member-access.md)
