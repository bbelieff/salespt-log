## 2026-12-26 · fix/org-last-record-calls — 조직 현황 「마지막 기록」이 DB 목록 통화도 센다

- 요청: 소개 영상 글을 코드와 맞춰 보다 발견 — 조직 대표에게 「7일 넘게 기록이 없는 사람은 이름이 뜬다」고 말하려면, 날마다 전화하고 「부재」만 적은 사람이 기록 없음으로 뜨면 안 된다. 병합·배포는 belie 확인 뒤.
- 원인: `readOrgLastRecordAt` 이 `sheet_rows.updated_at` 만 봤다. 부재·재통화·단순거절은 유입·컨택 숫자를 안 바꿔 `sheet_rows` 를 안 건드린다(실제 저장 함수로 재현: 오늘 「부재」만 적은 사람이 12/08 = 13일째 없음).
- 변경: 통화 날짜(`db_sheet_contacts.contact_date` + 「부재 기록」 `data.absences`)까지 보고 늦은 쪽. 업체가 바뀐 시각을 넘지 못하게 묶어 미래 날짜는 그 업체가 마지막으로 바뀐 날로. 0000년은 뺀다(앱의 날짜 검사는 지나가지만 Postgres 에 없는 해라, 한 건이 조직 전체 현황을 막는다). 저절로 들어온 DB·`updated_at`·이력 시각은 기록으로 안 센다. 현황과 기록 보기 띠가 같은 함수라 둘 다 바뀐다.
- 담당 파일: lib/repo/db/org-dashboard.ts · tests/service/org-dashboard.pglite.test.ts · 주석(lib/service·lib/types/org-dashboard.ts) · components · data-model. `lib/repo/db/db-sheet.ts` 는 안 건드림(「부재」 시각 함께 남기기 작업과 겹치지 않게).
- 검증: 새 시험 7건(옛 SQL 로는 6건 실패 → 통과), 틀린 SQL 17가지로 바꾸면 모두 잡힘, 무작위 합성 1,200명 × 시간대 5가지 = 따로 계산한 답과 어긋남 0. 독립 검증 1회 — 고칠 것 1건(0000년)을 시험부터 넣고 고침, 문서 문장 3곳·빠진 시험 3가지 반영. 조회 시간(PGlite, 30명 × 업체 1,000건): 보통 0.02~0.03초, 200일 동안 통화만 적은 극단 0.3~0.6초. production build 는 CI·배포와 같은 설정(`SKIP_BUILD_CHECKS=1`)으로 통과(0000년 한 줄을 넣기 전 코드 — 마지막 코드 결과는 PR 본문). 로컬 `check.sh` 는 `NODE_OPTIONS=--no-experimental-webstorage` 로 돌림(Node 26 의 내장 localStorage 가 jsdom 을 가려 화면 시험 34개 파일이 실패 — CI Node 20 무관). 화면 확인은 안 함(모양·문구 변화 없음).
- 세피 수강생·트레이너: 바뀌는 화면·경로 없음(조직 관리자 화면과 보기 띠의 날짜만). Changelog·새소식 없음.
- 범위 밖: 구글 캘린더에서 저절로 들어온 일정은 지금도 기록으로 센다.
- 따로 볼 것(이 PR 과 무관): 설정 없이 `npm run build` 하면 `app/api/dashboard/route.ts` 의 `GET_handler(req?: Request)` 때문에 타입 단계에서 실패한다(#1551부터). CI·배포 빌드는 이 단계를 건너뛰어 영향 없음.
- 복구: revert(읽기만 바뀜 — 데이터 영향 없음). [plan](../plans/completed/org-last-record-calls.md)
