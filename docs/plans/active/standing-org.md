---
slug: standing-org
status: active
created: 2026-12-17
worktree: .claude/worktrees/gyeongnyeong-ilji-dc-c5a230 (feat/new-org-standing-mode)
---

# 상시형 조직 · 새 조직 만들기 · 경영일지 로고 (새 조직 도입 2단계)

> 기획(belie 「2단계 시작해」 2026-12-17): https://claude.ai/artifact/X2P9tz2Uude3EQ4X9LJkwD
> 결정: [ADR-0044](../../decisions/0044-standing-org.md)

## Intent (왜)
학원이 아닌 영업조직을 기수 없이 받는다. 관리자가 조직 이름과 명단만 넣으면 앱 명단과 드라이브 폴더가 생기고, 조직 사람은 「조직 + 이름」으로 연결해 경영일지 로고 화면을 쓴다. 세피 수강생·트레이너 화면은 그대로다.

## Acceptance Criteria (수용 기준) — 2단계-1 (이 PR)
- [x] 「이름(조직)」 라벨 판별·브랜드·카테고리·클레임·DB 정본 (tests/types/org-cohort)
- [x] 새 조직 만들기: DB 명단 사전등록(부서=team, `local:` 번호, 기준일=그 주 월요일), 운영폴더 › 조직 › 부서 › 이름 › 01 피드백업체, 이미 있는 이름·중복 건너뜀, 시트 쓰기 0 (tests/service/org-create.pglite)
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

## 2단계-2 (다음 PR)
- 조직 사람 화면의 주차·수료·D-day 문구 제거, 달력 주·월 표기
- 통계 구간을 수강 시작 8주 → 달력 월
- 같은 기수 동료가 보이는 수강생 화면(순위·동기 목록 등)의 조직 격리 점검

## 범위 밖
- 조직 관리자(3단계) — 인원 추가·삭제·부서·담당 지정 권한
- 조직 브랜드 칸(DB) — 기수형 비세피 조직이 생길 때

## Log
- 2026-12-17 belie 「권장대로」: 로그인·연결 화면은 첫 조직 전까지 세일즈PT(`PRE_LOGIN_BRAND = "salespt"`), 새소식 숨김. 화면 확인은 경영일지·세일즈PT 두 값 모두 해 둠.
- 2026-12-17 화면 확인(실제 컴포넌트 + 가짜 응답, 합성 이름): 새 조직 만들기(PC 가운데 창·375px 서랍, 17자 조직 이름·긴 부서·건너뜀·실패 줄), 연결 화면 「조직」(375px, 못 찾음 안내), 조직/세피 사람 머리줄·사이드탭(펼침·접힘)·로딩 팝업, 로그인 화면. 고친 것: 연결 화면 「조직」 모드에 남아 있던 「수강생 성명」·시트 연결 안내 제거, /claim 머리줄 로고를 PRE_LOGIN_BRAND 로 고정(TopHeader `brand`), 로딩 링 강조색을 브랜드별(`--lo-accent`, 조직=파랑), 로그인 바닥 글 「경영일지 · v1.0」, 모달 안내 문구 줄임·빈 칸이면 이유 표시, 입력 칸 spellCheck·name·결과 aria-live(web-design-guidelines).
- 2026-12-17 types·config·service·route·모달·클레임·격리 구현, 테스트 16건 추가(라벨 4·만들기/연결 7·API 4·트레이너 1). 레지스트리(cohorts) 행은 쓰지 않는다 — 시트 동기 호출을 요청 경로에 넣지 않기 위해.
