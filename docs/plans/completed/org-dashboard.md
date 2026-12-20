---
slug: org-dashboard
status: completed
created: 2026-12-20
worktree: .claude/worktrees/gyeongnyeong-ilji-dc-c5a230 (feat/org-dashboard)
---

# 조직 관리자 대시보드 — 「현황」 탭 · 사람 기록 이전/다음 · 화면 순서

> 승인 목업(belie 「이대로 운영반영해줘」 2026-12-20): https://claude.ai/artifact/H5gvC58ooo9u6cxYV5JChZ (조직 · PC 현황 / 폰 현황 / 사람 기록 보기 / 화면 순서)
> 결정: [ADR-0046](../../decisions/0046-org-manager.md)(조직 관리자 범위·보기 전용) 안의 화면 추가 — 새 정책 없음.

## Intent (왜)
조직 관리자가 조직원들의 성과·영업 현황을 한눈에 보고, 가장 자주 하는 일인 「사람으로 들어가기」를 한 번에 한다. 기존 조직 관리 화면은 「사람 관리」 탭으로 그대로 둔다.

## Acceptance Criteria (수용 기준)
- [x] `/org`·`/admin/org` 맨 위 「현황」·「사람 관리」. 기본 현황. 기간(분기 ‹ ›·직접 설정)은 두 탭이 같이 쓴다.
- [x] 보는 범위 칩: 조직 전체 · 내 담당(담당이 있을 때) · 부서별 · 부서 없음 — 모든 구역 숫자가 고른 범위로 바뀐다.
- [x] 조직 성과: DB 유입 → 컨택 → 미팅 예정 → 미팅 완료 → 계약, 배경 퍼널 위 숫자와 앞 단계 대비 %. 매출(수임비+수납−반환) 칸과 1인당. 계약·매출은 초록.
- [x] 챙길 사람: 7일 넘게 기록 없음 · 지난 30일 미팅 결과 안 적음 · 지난 30일 기한 지난 할 일. 누르면 그 사람 기록(보기 전용 새 탭).
- [x] 사람별 표(PC)·카드(폰): DB·미팅 완료·계약·계약률·매출 막대·이번 주 미팅·마지막 기록, 열 눌러 정렬(기본 매출 많은 순), 합계 줄.
- [x] 이번 주 미팅(금~목) 날마다 건수·사람, 주별 추이(미팅 완료·계약, 이번 주 강조), 채널별(DB·계약·전환율), 부서별(인원·미팅 완료·계약·매출·1인당).
- [x] PC 왼쪽 사람 목록(이름 찾기, 내 담당 먼저), 폰 맨 위 사람 줄 — 누르면 그 사람 기록.
- [x] 화면 순서: 구역 켜기/끄기·위아래 옮기기(PC 끌기)·처음 순서로·저장/취소, 이 기기에 저장.
- [x] 사람 기록 보기 띠: 이전/다음 사람, 「사람 바꾸기」(찾기·내 담당 먼저), 몇 번째인지, 닫기 — 보던 화면 그대로 사람만 바뀐다.
- [x] 관리만 하는 관리자·보관한 사람은 숫자에서 빠진다. 연결 안 한 사람은 누를 수 없다(사람 관리 탭에서 링크).
- [x] 세피 수강생·트레이너 화면·경로 변화 없음(조직 관리자 화면과 보기 띠만).
- [x] 시험: 집계 서비스(pglite — 기간·이월 제외·매출·마지막 기록·챙길 사람), 범위 집계 순수 함수, API 권한(다른 조직 403 — 서비스가 forbidden 을 던지고 `/api/org` 와 같은 `orgErrorResponse` 가 403 으로 바꾼다), 화면 순서 저장.
- [x] `bash scripts/check.sh` · production build · 실제 화면(PC·375px·합성 데이터·긴 이름·0명 범위).

## 목업과 다른 점(데이터가 없어서)
- 목업의 「수납 N일 지남」: 수납 예정일을 적는 칸이 앱에 없다 → 「할 일 N건 기한 지남」(실무 할 일의 예정일)로 바꾼다.
- 사람 기록 보기 본문은 그 사람의 실제 앱 화면(대시보드 등)이다 — 띠만 목업대로.

## 데이터 정의
- 숫자는 조직 관리 화면과 같은 기간·규칙: 미팅 예정=영업 기록 미팅예약 합, 미팅 완료·계약=미팅 카드(이월 제외, 미팅날짜). DB 유입=유입 합, 컨택=컨택진행 합(개인 대시보드 퍼널과 같은 칸).
- 매출 = `periodRevenue`(ADR-0034, 기간). 마지막 기록 = 그 사람 기록 행이 마지막으로 바뀐 날(KST).
- 범위별 합계는 화면에서 사람 숫자를 더한다(서버는 사람별 값만).

## 파일
- types `lib/types/org-dashboard.ts` · repo `lib/repo/db/org-dashboard.ts` · service `lib/service/org-dashboard.ts` · API `app/api/org/dashboard/route.ts` · hook `lib/query/org-dashboard-hooks.ts` · 순수 집계 `lib/util/org-dashboard.ts`
- 화면 `components/org/OrgHome.tsx` · `components/org/dashboard/*` · `OrgViewOnlyBanner`(이전/다음)
- 문서 data-model · components · preview · worklog

## Log
- 2026-12-20 구현: types·repo(contracts·todos 한 번 읽기, 마지막 저장 시각 group by)·service(`loadOrgDashboard`·`loadOrgViewPeople`, 사람별 숫자는 순수 함수 `orgDashNumbers`)·GET /api/org/dashboard·GET /api/org/view·hook·순수 집계(lib/util — import 0, 주차식은 `@/util/week` 만)·화면(OrgHome 탭, dashboard 7구역, 사람 목록·칩, 화면 순서 창, 보기 띠 앞·뒤·사람 바꾸기).
- 시험: tests/util/org-dashboard(10 — 범위 칩·합계·챙길 사람·마지막 기록 글·정렬·순서 저장) · tests/service/org-dashboard.pglite(7 — 범위·forbidden·포함 인원·기간/이번 주·사람 숫자(이월 제외·매출·주별·이번 주·결과 안 적은 미팅·기한 지난 할 일)·지난 기간·보기 띠 목록·날짜 경계). 구조 검사(lib/util 순수성·주차식 단일 소스) 통과.
- 실제 화면(합성 서버 tests/browser/org-manage-server.mjs `?view=home`·`home&empty=1`·`banner` — 긴 이름 13자·12억·음수 매출·연결 전·부서 없음·빈 조직): PC 1280·1024, 폰 375. 고친 것: 사람별 표가 PC 카드 밖으로 넘쳐 이번 주·마지막 기록 열이 잘리던 것 → 표 최소폭 강제 제거·이름 줄바꿈·매출 막대 고정폭(1024 에서도 666/666), 보기 띠가 폰에서 이름을 세 줄로 쪼개던 것 → 글 한 줄 + 단추 한 줄, 화면 순서 끌기가 지나가는 칸마다 순서를 바꾸던 것 → 놓을 때만.
