---
slug: standing-org
status: active
created: 2026-12-17
worktree: .claude/worktrees/gyeongnyeong-ilji-dc-c5a230 (feat/new-org-standing-mode)
---

# 상시형 조직 · 새 조직 만들기 · 경영일지 로고 · 조직 관리자 (새 조직 도입 2·3단계)

> 기획(belie 「2단계 시작해」 2026-12-17): https://claude.ai/artifact/X2P9tz2Uude3EQ4X9LJkwD
> 결정: [ADR-0044](../../decisions/0044-standing-org.md) · [ADR-0045](../../decisions/0045-org-member-recent-window.md) · [ADR-0046](../../decisions/0046-org-manager.md)

## Intent (왜)
학원이 아닌 영업조직을 기수 없이 받는다. 관리자가 조직 이름과 명단만 넣으면 앱 명단과 드라이브 폴더가 생기고, 조직 사람은 「조직 + 이름」으로 연결해 경영일지 로고 화면을 쓴다. 세피 수강생·트레이너 화면은 그대로다.

## Acceptance Criteria (수용 기준) — 2단계-1 (이 PR)
- [x] 「이름(조직)」 라벨 판별·브랜드·카테고리·클레임·DB 정본 (tests/types/org-cohort)
- [x] 새 조직 만들기: DB 명단 사전등록(부서=team, `local:` 번호, 기준일=그 주 월요일 → 2단계-2 에서 금요일), 운영폴더 › 조직 › 부서 › 이름 › 01 피드백업체, 이미 있는 이름·중복 건너뜀, 시트 쓰기 0 (tests/service/org-create.pglite)
- [x] 마스터 관리자만 — 401/403/400/502 (tests/api/create-org-members)
- [x] 조직 + 이름으로 연결하면 사전등록 행에 이메일이 채워진다, 다른 조직 이름으로는 안 된다 (org-create.pglite)
- [x] 세피 트레이너는 수석이어도 조직 사람을 열 수 없다 (tests/auth/trainer-student-access)
- [x] 트레이너 화면·관리부서 수강생관리·기수관리에 조직이 안 보인다(마스터 관리자만)
- [x] 로고: 머리줄·사이드탭(펼침·접힘)·로딩 팝업은 조직 사람이면 경영일지, 로그인·연결 화면은 `PRE_LOGIN_BRAND`(첫 조직 전까지 세일즈PT — belie 2026-12-17)
- [x] 조직 사람 머리줄 「한빛영업 김하늘님」(기수·대표님 없음)
- [x] `bash scripts/check.sh` · production build 통과
- [x] 실제 화면 확인(PC·375px, 합성 데이터): 새 조직 만들기 창, 연결 화면 「조직」, 조직 사람/세피 사람 로고
- [ ] 운영 확인: 배포 후 belie 가 첫 조직을 만들어 드라이브 폴더·연결을 확인(운영 데이터라 개발 세션이 대신 만들지 않음)
- [ ] 첫 조직을 받을 때 `PRE_LOGIN_BRAND` 를 `"gyeongyeong"` 으로(한 줄 PR) — 로그인·연결 화면 경영일지 통일

## 2단계-2 (worktree 같은 곳, 브랜치 feat/org-member-calendar-view)
결정 [ADR-0045](../decisions/0045-org-member-recent-window.md): 조직 사람의 8주 통계는 등록한 주가 아니라 **최근 8주**(금~목 8주, 이번 주 포함) — 졸업생 「지난 8주간 추이」와 같은 창. 돈(매출·비용)은 이미 기간 칩(이번 달 등).
- [x] 서버: 대시보드 퍼널·채널·추이·해지 차감, 관리자 수강생 카드 퍼널, 시트 없는 bundle 통계가 「최근 8주」 (`statsAnchorISO`·`recentTrendPeriod`)
- [x] 수료일 없는 조직원도 내 정보가 등록한 주를 시작일로 돌려준다(전에는 bundle 오류로 시작일까지 비었음)
- [x] 대시보드 제목·「성과」 옆 글 「최근 8주」
- [x] 조직 사람 화면의 주차·수료·D-day 문구 제거 — 대시보드 진행 줄(오늘 날짜·배지만)·카드 「최근 8주」, 컨택·일정 머리 날짜 범위·「이번 주 합계」, PC 주간 보드·달력 「수강 N주」 없음, 주간 목표 PT과제·주차 번호 없음, 배지 졸업생 묶음·실무 이월 없음
- [x] 내부 기준일 월요일 → 금요일(금~목 화면 주와 맞춤, 컨택 주 합계 어긋남 해결)
- [x] 동료가 보이는 수강생 화면 점검 — 순위·동기 목록 없음(순위표는 관리자만). 대신 찾은 구멍: 숫자 든 조직 이름이 세일즈PT 기수 트레이닝일지로 읽힘 → 조직은 트레이닝일지 없음
- [x] 세일즈PT 전용 노출 차단 — 공지(팝업·지난 공지), 업무도구 트레이닝일지·카페, 트레이너 신청, 메뉴 바닥 「© SalesPT」
- [x] 시험: 조직원 화면 함수 시트 호출 0 + 최근 8주만 셈(tests/service/sheetless-screens.pglite), 창 계산(dashboard-recent-trend), 트레이닝일지·공지·도구·트레이너 신청 격리, 기준일 금요일(org-create.pglite)

## 3단계 — 조직 관리자 (브랜치 feat/org-manager)
요청: belie 「3단계 시작해」 → 목업 v3 승인 「응 권장대로 진행해」(2026-12-17). 결정 [ADR-0046](../../decisions/0046-org-manager.md).
- [x] 조직 관리 화면: 조직 관리자 `/org`, 마스터 `/admin/org?org=…`(기수 관리 조직 줄 「조직 관리 →」), 새 조직 만들기 결과에서 바로 가기
- [x] 사람 추가(DB 행 + 드라이브 폴더 + 연결 링크) · 부서 이동(드라이브 이름 폴더도) · 부서 이름 바꾸기(부서 폴더도) · 담당 관리자 · 보관/되돌림 · 최근 변경(`org_member_changes`)
- [x] 권한: 자기 조직만(주소로 다른 조직 403), 관리자 지정·관리자 보관·관리자 연결 링크는 마스터만, 자기 자신 보관 불가, 조직원 기록은 보기 전용(쓰기 요청 403 `view_only`)
- [x] 숫자 기간 = 분기(조직 시작 금요일부터 12주씩) + 직접 설정, 기본 이번 분기 — 관리 화면과 조직원 대시보드가 같은 규칙(조직 시작 = 조직 행들의 가장 이른 기준일)
- [x] 관리만 하는 관리자: 명단·숫자에서 빠짐, 「관리자」 묶음 「담당 N명」, 첫 화면 `/org`, 사이드탭 「조직 관리」 하나
- [x] 로그인 연결 = 사람마다 한 번 쓰는 링크(`/join`, `org_invites` 해시만) — 연결 화면 「조직」 탭·이름 연결 경로 제거
- [x] 보관한 조직원은 「접속이 멈춘 계정이에요」(기록은 남음)
- [x] 시험: tests/service/org-manage.pglite(18 — 범위·동작·마스터 전용·링크 한 번·계정 바꾸기·보기 전용·이름 연결 닫힘), dashboard-recent-trend(분기·직접 설정·12칸)
- [x] `bash scripts/check.sh` · production build
- [x] 실제 화면 확인(합성 데이터 tests/browser/org-manage-server.mjs, PC 1280·폰 375 — 긴 이름·큰 숫자·부서 없음·관리만·보관·드라이브 경고·인원 추가 링크·연결 화면·대시보드 분기/직접 설정)
- [x] 운영: 병합 → 배포 → DB Migrate(installed, dry-run 확인 후 execute)로 0024 적용 → health·live 확인 — #1551 squash 206efb0e, Deploy to VPS run 50635809313 성공·Typecheck & QA run 50635809372 성공, health 200(검사 모두 참)·/join 200·로그인 안 한 /org 307. DB Migrate(installed, ref master): dry-run run 50636793095 → execute run 50636881157 「0024_org_manage.sql 적용 완료」 → 확인 run 50636948611 「적용할 마이그레이션 없음(26건 최신)」.
- [ ] 남은 결정: 연결된 조직원의 「다른 구글 계정으로 바꾸기」 링크를 마스터만으로 좁힐지(지금은 조직 관리자도 만든다, 기록에 남음)

## 범위 밖
- 폰 아래 탭을 관리만 하는 관리자에게 줄이기(지금은 사이드탭만)
- 조직 브랜드 칸(DB) — 기수형 비세피 조직이 생길 때

## Log
- 2026-12-20 3단계 운영 반영 확인(위 run 번호). 이어서 조직 관리자 대시보드(「현황」 탭)는 [org-dashboard](../completed/org-dashboard.md).
- 2026-12-17 3단계 구현: 0024(관리만 칸·변경 기록·연결 링크 표), 서비스·API(/api/org·/api/org/view·/api/org/join), 보기 전용 쿠키 + 미들웨어 쓰기 차단, 화면(/org·/admin/org·/join), 조직원 대시보드 분기 기간. 구현 중 찾아 고친 것: 「이미 쓰인 계정」 검사가 SELECT 의 rowCount 에 기대던 것 → 행 수로, 나중에 더한 조직원의 분기가 어긋나던 것 → 조직 첫 기준일로, 보관 확인이 모든 사람 화면마다 DB 를 한 번 더 읽던 것 → 조직 행일 때만.
- 2026-12-17 belie 「권장대로」: 로그인·연결 화면은 첫 조직 전까지 세일즈PT(`PRE_LOGIN_BRAND = "salespt"`), 새소식 숨김. 화면 확인은 경영일지·세일즈PT 두 값 모두 해 둠.
- 2026-12-17 화면 확인(실제 컴포넌트 + 가짜 응답, 합성 이름): 새 조직 만들기(PC 가운데 창·375px 서랍, 17자 조직 이름·긴 부서·건너뜀·실패 줄), 연결 화면 「조직」(375px, 못 찾음 안내), 조직/세피 사람 머리줄·사이드탭(펼침·접힘)·로딩 팝업, 로그인 화면. 고친 것: 연결 화면 「조직」 모드에 남아 있던 「수강생 성명」·시트 연결 안내 제거, /claim 머리줄 로고를 PRE_LOGIN_BRAND 로 고정(TopHeader `brand`), 로딩 링 강조색을 브랜드별(`--lo-accent`, 조직=파랑), 로그인 바닥 글 「경영일지 · v1.0」, 모달 안내 문구 줄임·빈 칸이면 이유 표시, 입력 칸 spellCheck·name·결과 aria-live(web-design-guidelines).
- 2026-12-17 types·config·service·route·모달·클레임·격리 구현, 테스트 16건 추가(라벨 4·만들기/연결 7·API 4·트레이너 1). 레지스트리(cohorts) 행은 쓰지 않는다 — 시트 동기 호출을 요청 경로에 넣지 않기 위해.
