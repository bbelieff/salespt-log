---
status: verified
owner: belie
last_review: 2026-04-27
---

## 트레이너 등급·권한 저장 계약 (#958)

- `TrainerGradeSchema`, `TrainerAccountKey`, `TrainerGrantsSchema`, `TrainerAccessValue`, `TrainerAccessCommand`: strict Zod 서버/저장 경계. command는 exact 정규화 이메일, grade, 전체 grants, version만 허용. 이름·status·audit actor를 브라우저에서 받지 않는다.
- `TrainerAccessSetting`, `TrainerAccessQualification`, `TrainerAccessPerson`: 저장값/서버 자격 계약/관리자 조회 projection. #956의 `trainer_qualifications(email,name,status)`를 현재 서버 DB 연결로 읽으며 자격 생성·변경이나 registry fallback은 없다. 설정 부재는 null grade/전부 false/version 0, unknown/corrupt 저장값은 503.
- `0007_trainer_access.sql`: 신규 `trainer_access_settings`(email FK→자격, grade, grants JSONB, version, updated_by/at), `trainer_access_audit`(email+version별 저장 snapshot, changed_by/at). 유효 grade·전체 boolean 구조·write requires read·등급 상한 CHECK, 브라우저 역할 ACL 회수 및 RLS. 기존표/role 변경·seed 없음. #956 0006 적용 후 부모 직렬 운영 게이트에서 실행해야 하며 현재 실DB 적용 NOT_RUN.
- 저장은 service의 실제 session admin 검증 → 자격 행 SHARE lock → active/exact key 확인 → 기존 version 비교 → SQL CAS → 같은 트랜잭션 감사 snapshot. 병행 수정은 409, 잘못된 입력 400, 자격·권한 없음 403, DB/auth 의존 실패 503. grade 변경 여부와 관계없이 검증된 상한 내 요청 grants를 보존한다.
- 신규 repo는 `lib/repo/db/client`의 기존 pool만 사용한다. 조회·저장 API: GET/PUT `/api/admin/trainer-access`, no-store, PUT은 Origin/JSON/Fetch-Site 검사. 자세한 실행/인계 계약은 [QA](../qa/trainer-access-settings/README.md).

## 트레이너 순수 권한 계약 및 중앙 adapter (#958)

2026-09-15 권한 편집 대상: `trainer_qualifications`가 기존 `users` 트레이너 행보다 우선한다. 자격 행이 없는 기존 active/pending 트레이너는 읽기 후보에 포함하며, 서비스가 active·T 부서·비관리자만 반환/저장한다. 조회는 쓰지 않으며 기존 등록자의 명시 저장에서만 동일 트랜잭션으로 자격을 가져온다. 관리부서·비활성 계정의 저장 grants는 삭제하지 않는다. UI 등급 선택은 기존 체크를 등급 상한 내에서만 유지하며 새 권한을 자동 부여하지 않는다.

정의: `lib/types/trainer-access.ts`, 판정: `lib/util/trainer-access-policy.ts`.
`service/trainer-student-access.ts`가 `repo/db/trainer-student-access.ts`의 raw DB snapshot을 검증하여 순수 판정에 전달한다. active qualification과 valid 저장 등급/grants가 모두 필요하다. registry/cohort의 catch→[] 또는 default-active는 권한 근거로 쓰지 않는다. unknown/duplicate metadata, malformed raw status, reserved, 이메일별 다중 trainee 행은 fail-closed. 숫자/참가자/시즌 metadata를 모두 확인하고 archived 우선을 지킨다. 새 스키마나 운영 데이터 변경은 없다.

`identity.ts`의 `canImpersonate`는 read, `getWritableUserEmail`은 write를 별도 검사한다. 쿠키 없는 self 및 admin/self는 기존 별도 경계다. 거부된 명시/기존 target은 `ManagedAccessDenied`(status403/code managed_access_denied)를 던지며 self로 바꾸지 않는다. 호출 API는 `withManagedAccess`로 안전한 no-store 403을 반환한다. 주간목표의 다중 수강 선택은 이메일 대표행이나 active-user cookie로 보충하지 않고, 아래 `TrainerStudentTarget`/`targetRef`를 다시 검증한다.

- `TrainerGrade`: senior / regular / apprentice. `TrainerStudentCategory`: active / arena / archived.
- `TrainerAccessOperation`: read / write. `TrainerCategoryGrant`: 명시 read/write boolean 쌍.
- `TrainerStudentTarget`: 중앙 ACL이 검사하는 단일 수강 등록 키(email×spreadsheetId×cohort×courseStart). 이메일만 주어진 다중 등록은 거부하며, browser는 opaque `targetRef`를 전송할 뿐 서버가 매 요청 fresh registry 행과 ACL에 대조한다.
- `TrainerGrants`: 세 category 모두 필수. 누락/null/배열/여분 키/boolean 아닌 값 및 write=true/read=false를 거절한다. 불완전한 grants를 기본값으로 수리하지 않는다.
- `NormalizedTrainerActor`: 호출자가 인증된 trainer 자격 행을 특정한 뒤 전달하는 grade/status/grants. active만 허용. unknown grade는 전부 거부. 기본 grants는 senior 모두 RW, regular/apprentice active만 RW. 명시 grants는 이 상한 안에서 제한한다.
- `NormalizedTrainerStudent`: 호출자가 특정 trainee 행의 rowStatus/cohortStatus/cohortType/cohortMetadataTrusted/isArenaLabel/isReserved를 정규화한다. 보관보다 pending/reserved 제외 우선, 그 다음 archived row/cohort 우선, 그 다음 arena type/label, 마지막 확인된 active cohort. 필수 flag 누락/unknown은 제외한다.
- cohortMetadataTrusted=true는 읽기 성공과 필요한 기수/시즌 보관 정보가 신뢰 가능하게 해석되었음을 뜻한다. `cohorts.ts`의 catch→[] 결과나 default-active만으로 true를 만들지 않는다. 정상 empty와 실패가 구분되지 않는 현재 경로는 통합 전 보완 필요. 누락 metadata를 active로 허용하지 않는다.
- 숫자/아레나 parser 근거는 `service/cohort-token.ts`의 parseCohortToken/arenaCohortLabelParts. 참가자/시즌 키와 registry cohort/cohortLabel 불일치를 호출자가 해결하며 util은 parser를 복제하거나 repo/service를 import하지 않는다.
- 이름/이메일 기반 권한 및 개인 seed 없음. 관리자와 본인 정규/아레나 CRM은 호출자가 별도 처리한다. 이 정책의 false를 본인 CRM 차단으로 사용하지 않는다.
- 전체 입력은 정규화된 plain object의 정확한 필드만 받으며 공개 함수는 런타임 unknown도 거부한다. 상세 [활성 계획](../plans/active/trainer-access-policy.md) / [QA](../qa/trainer-access-policy/README.md).

## 주간 목표 (#947)

정본은 별도 Postgres 테이블이다. 시트 보고값/실제값/수식에는 쓰지 않는다.

- `WeeklyGoalValues`: production/inflow/contacts/meetings/contracts 다섯 nullable nonnegative integer. null ≠ 0.
- `WeeklyGoalInput`: goals, task(최대10000자), revision. strict 입력; 내부필드 주입 거절.
- `WeeklyGoalPrivateInput`: specialNotes, priorOutcome, revision. 별도 trainer/admin 권한 API.
- `WeeklyGoalKey`: studentId(서버 해석 spreadsheetId)×cohort×courseStart×weekStart. 같은 수강의 로그인 별칭은 같은 행/revision을 공유한다. 저장 시 명시 student와 수강정보 echo를 확인하며 client sheetId는 받지 않는다.
- `WeeklyGoalRecord`, `WeeklyGoalPrivateRecord`: 별도 public/private 테이블, 양쪽 독립 revision/updatedAt.
- `GoalWeek`, `WeeklyGoalView`: 현재/지난 금~목 주간의 저장값과 기존 기록 기반 실적. 학생 payload에 내부기록 없음. `graduated?`(2026-11-25): 오늘이 총회일(없으면 수료일) 뒤인지 — 화면이 PT과제·복사·회의록을 감추는 근거. 저장값은 바꾸지 않는다.
- `GoalStudent`, `GoalOverviewRow`: 담당/본인 수강 목록 및 공용 목표 집계. `GoalStudent.targetRef`는 단일 수강 등록의 opaque 전달값이며, 개별 실패는 error로 명시. 복수 본인 등록은 명시 선택 전 조회·저장을 하지 않는다.
- migration `0005_weekly_goals.sql`: 가산 테이블, 자연 복합키와 CHECK, RLS 활성, public 권한 없음. 운영 적용은 별도 증거 필요.
- 상세 집계·권한·기간 계약: [weekly-goals.md](./weekly-goals.md).

> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 세일즈PT 영업일지의 백엔드 데이터 모델과 Google Sheets 1:1 매핑 설명
> - **누가 읽나요**: 개발자
> - **어떤 기능·작업과 연결?**: 백엔드 API 구현, Google Sheets 연동, 프론트엔드 데이터 흐름
> - **읽고 나면 알 수 있는 것**:
>   - Google Sheets와 TypeScript 모델의 정확한 매핑 (실제 시트 탭 이름 그대로)
>   - 각 탭별 데이터 입출력 권한과 흐름
>   - 미팅 상태 5가지 enum과 의미
>   - MVP 범위와 후속 로드맵 (02·03 탭)
> - **관련 문서**: [sheet-structure.md](./sheet-structure.md), [tokens.md](./tokens.md), [components.md](./components.md)

# 백엔드 데이터 모델 — 경영일지 시트 1:1 매핑

## 업체 계정 보관함 (2026-10-08, DB 전용·암호화)

수강생이 고객 대신 관리하는 아이디·비밀번호·계좌·주민번호 전체를 업체별로 보관한다. **시트 미러에 보내지 않는다.**

- `VaultItem`: kind(`login`·`bank`·`rrn`·`other`), label, id, secret, note. `VaultItems` 최대 50개.
- `VaultPin`: 숫자 4~8자리. 시트(수강생)마다 하나, 해시(scrypt)만 저장.
- `VaultTarget`: meetingId 또는 계약일+업체명. 서버가 `m:<미팅 id>`(계약은 그 계약의 미팅) 또는 영업기록 없는 업체만 `c:<계약일>|<업체명>` 키로 바꾼다.
- `VaultView`: hasPin, unlocked, unlockedUntil, count, items(열렸을 때만).
- 테이블 `company_vault`(spreadsheet_id, company_key, sealed=AES-256-GCM 암호문, item_count) · `vault_pins`(spreadsheet_id, pin_hash, failed_count, locked_until). 런타임 `create table if not exists`.
- 열림: PIN 한 번 → 그 수강생의 모든 업체 보관함 10분(쓸 때마다 연장). 서명된 httpOnly 쿠키 `salespt_vault`. 5번 틀리면 5분 잠금. 관리자는 PIN 초기화만(내용 유지).
- 키는 `AUTH_SECRET` HKDF 파생(salt `salespt-company-vault.v1`) — AUTH_SECRET 교체 시 기존 보관 내용 열 수 없음.

## 컨택 대본 (2026-11-05, DB 전용)

업체정보 팝업 「대본」에서 읽고 고치는 통화 대본과 통화 뒤 보내는 문자 양식. **시트 미러에 보내지 않는다.**

- `ContactScript`: script(최대 20,000자), sms(최대 5,000자). `ContactScriptView` = 그 위에 custom(고친 적 있으면 true).
- 테이블 `contact_scripts`(email 소문자 PK, script, sms, updated_at) — 마이그레이션 `0015_contact_scripts.sql`. 줄이 없으면 기본 대본(`lib/config/contact-script.ts` 의 `DEFAULT_CONTACT_SCRIPT`·`DEFAULT_CONTACT_SMS`).
- API `/api/contact-script` GET·PUT·DELETE(기본으로) — 대상은 늘 세션 이메일. 트레이너가 수강생 화면을 볼 때도 자기 대본이다.

### 첫걸음(새 수강생 온보딩) 기억 — `lib/types/first-steps.ts` (2026-11-11)
- `FIRST_STEP_KEYS`(purchase·lead·contact·meeting·result·payment·review) · `FIRST_STEP_TOUR_KEYS`(purchase·db-add·contact·meeting·result·payment).
- `FirstStepsMemorySchema`: hidden · never[] · finished[] · reviewSeen · started(대시보드 첫 판정 여부 — 그때 DB 가 있던 수강생은 hidden, 2026-11-12). `FirstStepsState` = { memory, done[] }. `FirstStepsProgressMap` = { byEmail: 이메일→끝낸 단계 수, total }.
- 테이블 `first_steps`(email 소문자 PK, memory jsonb, done text[], updated_at) — 마이그레이션 `0021_first_steps.sql`(운영 적용은 별도 승인). 표가 없으면 화면은 브라우저 localStorage 로 동작.
- API `/api/first-steps` GET·PUT(세션 이메일) · `/api/admin/first-steps` GET(관리 화면, 수강생별 진행 수). 판정 규칙은 `lib/util/first-steps.ts`(실제 기록 기준).

### 일정 보드 메모·주간 이슈 — `lib/types/schedule-notes.ts` (2026-11-11)
- `ScheduleIssue` = { id, text(1~300자), urgent, done } · `ScheduleIssues` 최대 50개 · `ScheduleMemoText` 최대 2000자.
- `ScheduleNotesView` = { memos: 날짜→메모, issues } · `ScheduleNotePut` = `{kind:"memo", date, text}` | `{kind:"issues", weekStart, issues}`(통째 저장).
- 테이블 `schedule_notes`(email 소문자 + note_key PK, body jsonb, updated_at) — note_key `memo:YYYY-MM-DD` · `issues:<수강 주 금요일>` · `contract_presets`(아래). 마이그레이션 `0022_schedule_notes.sql`(운영 적용은 db-migrate 워크플로). 표가 없으면 API 503 → 화면은 메모·이슈 칸만 잠그고 나머지는 그대로.
- API `/api/schedule-notes` GET(?from=첫날&issuesWeek=금요일[&days=1~42, 기본 7 — 캘린더 한 달 보드는 달력 줄 수×7]) · PUT — 대상은 보고 있는 수강생(트레이너 대리 보기 포함), 쓰기는 쓰기 권한 계정만(실무투두와 같은 검사).

### 계약 칸의 자주 쓰는 단추와 첫 할 일 — `lib/types/contract-presets.ts` (2027-01-02, DB 전용)
- `MIN_FEE`(1만 원) · `MAX_FEE` · `PRESET_SLOTS`(3) · `FIRST_TODO_PRESET_MAX`(12자) · `ContractPresetFees`(원, 같은 값은 하나, 작은 순) · `ContractPresetFirsts`(할 일 글자) · `DEFAULT_CONTRACT_PRESETS`(고친 적 없을 때).
- `ContractPresets` = { fees, firsts } — 저장하는 모양.
- `ContractPresetsPut` = { fees?, firsts? } — 보낸 쪽만 바꾼다(한 문장으로 합쳐 저장해, 두 기기에서 따로 고쳐도 서로 지우지 않는다). `ContractPresetsView` = { fees, firsts, editable(쓸 수 있는 내 기록인가), firstTodo(첫 할 일을 저장할 수 있는 기수인가) }.
- 저장 위치는 위 `schedule_notes` 의 note_key `contract_presets`. 새 표와 새 마이그레이션이 없다.
- API `/api/contract-presets` GET·PUT — 보고 있는 수강생 기준, 담당 트레이너가 볼 때는 읽기만(PUT 403).
- `FirstTodoInput` = { 제목(60자), 예정일자 } → `PUT /api/meeting/:id/first-todo`. 계약이 된 미팅에 실무투두 한 줄을 만든다(type `기타`, 진행건 1). 할 일 id 를 미팅 id 에서 계산하므로(`lib/util/first-todo-id.ts`) 다시 보내도 둘이 되지 않는다. 안 끝낸 줄이 있으면 덮지 않고, 지웠거나 끝낸 뒤면 새 줄을 만든다. 계약을 예약으로 되돌리면 안 끝낸 첫 할 일도 지운다.
- **0원 계약**: 수임비 0은 「0원 계약」이라는 값이다(매출 0, 계약 1건). 고르지 않은 것과 다르며, 화면은 「0원」으로 보여 준다.

## 비용 원장 (2026-07-23, DB 전용)

### Expense ledger exports

| 타입 | 종류 | 계약 |
|---|---|---|
| `ExpenseId` | z.string().uuid / alias | 비용 원장 엔터티의 UUID 식별자. |
| `ExpenseName` | z.string().trim().min(1).max(100) / alias | 비용 품목명. |
| `CategoryName` | z.string().trim().min(1).max(40) / alias | 사용자 정의 카테고리명. |
| `AmountWon` | z.number().int().min(1) / alias | 부가세 제외 양의 원화 정수 금액. |
| `IsoDate` | YYYY-MM-DD string / alias | 비용 발생 시작일·종료일의 ISO 날짜. |
| `IsoMonth` | YYYY-MM string / alias | 월별 조회와 반복 비용 발생월의 ISO 월. |
| `ExpenseQuery` | z.object / alias | `view: month|all|category`와 월 또는 카테고리 ID를 검증하는 조회 요청 계약. |
| `ExpenseCategory` | z.object / alias | 사용자별 `id`, `name`, `archivedAt`, 생성·수정 시각. 카테고리명은 수정 가능하며 보관된 항목은 새 입력 선택지에서 제외한다. |
| `SystemExpenseCategoryId` | z.enum / alias | DB 매입·생산·현수막 가상 카테고리 ID. 불변이며 영속 카테고리 수명주기 변경 대상이 아니다. |
| `ExpenseReclassificationRef` | strict z.object / alias | 미분류 재분류에 쓰는 `entry`·`recurringRule`·`recurringOccurrence` 타입별 UUID 참조. |
| `ReclassifyUnclassifiedBody` | strict z.object / alias | UUID 작업 ID, 활성 대상 카테고리, 중복 없는 타입별 참조 1~500개의 요청 계약. |
| `ExpenseCategoryUsage` | interface | 활성 일반 카테고리 하나의 실제 항목·반복 규칙·발생분·명시적 덮어쓰기·전체 사용 건수. |
| `DeleteExpenseCategoryResult` | interface | 고정 미분류 대상과 이동된 항목·규칙·발생분 건수를 포함하는 최종 삭제 결과. |
| `ReclassifyUnclassifiedResult` | interface | 작업·원본·대상 ID와 이동 건수를 포함하는 멱등 재분류 결과. |
| `ExpenseEntry` | z.object / alias | 일회성 비용: `categoryId`, `categoryName`, `itemName`, 양의 정수 `amountWon`, 포함 기간 `periodStart`~`periodEnd`. |
| `RecurringRule` | z.object / alias | 매월 반복 비용: 카테고리·품목·금액·`anchorDay`·시작/종료일·상태·대체 규칙 ID. 29~31일은 해당 월 마지막 날로 처리한다. |
| `RecognizedExpense` | interface | 조회 기간에 인식된 일회성 또는 반복 비용. 원본 항목은 유지하고 일할 인식 금액만 `amountWon`으로 전달하며, 반복 발생은 부모 규칙 ID와 명시적 덮어쓰기 여부를 함께 제공한다. |
| `ExpenseLedgerView` | interface | `month` / `all` / `category` 조회 응답: 카테고리, 인식 항목, 카테고리 합계, `additionalCostTotal`. |
| `PatchRecurringRuleBody` | discriminated union / alias | `scope: occurrence`은 한 발생월만, `scope: future`는 유효 월 이후의 새 규칙에 수정값을 적용한다. |

금액은 모두 부가세 제외 원화 정수이며, 기간 비용은 시작일과 종료일을 포함해 일할 인식한다. 비용 원장은 기존 03 DB관리의 매입DB·직접생산·현수막 채널 비용과 별도이며, 대시보드는 `DB 비용 합계 + 추가 비용`만 합산한다.

`expense_categories`, `expense_entries`, `expense_recurring_rules`, `expense_recurring_occurrences`, `expense_recurring_skips`, `expense_recurring_pauses`는 기존 시트 탭과 별개의 Postgres 관계형 원장이다. 모든 행은 서버가 인증 대상에서 해석한 `spreadsheet_id`로 소유 범위를 제한한다. 자동 DB관리 비용·기존 시트 수식·채널별 퍼널 비용은 이 원장에서 수정하지 않는다.

- 일회성 비용은 `period_start`~`period_end` 양끝 포함 일할 인식한다. 정수 나머지는 앞선 날짜부터 배정한다.
- 반복비용은 월 단위이며 `anchor_day=29..31`은 해당 월 마지막 날에 발생한다. `(rule_id, occurrence_month)` 고유 제약이 재조회·동시 요청의 중복 발생을 막는다.
- pause 구간은 별도 행으로 남는다. 중지일부터 재개일 전의 발생은 materializer가 생성하지 않으며, 기존 발생 행은 소급 변경하지 않는다.
- 카테고리 이름 변경은 같은 ID를 유지해 과거 표시·집계를 통일하고, 보관은 새 입력만 막는다. 감사 이력은 `expense_category_audits`에 남는다.

> **이 문서가 권위 SSOT**: 영업관리 컬럼 매핑(B=요일, C=날짜, D=채널, E~H=4지표)에서 다른 문서와 충돌 시 **이 문서가 정답**. sheet-structure.md는 이 문서에 맞춰 작성된다.

## 실제 Google Sheets 탭 구조

> ⚠️ **실제 시트 탭 이름 그대로 사용** (공백·번호·괄호 포함). API 호출 시에도 이 이름 그대로 써야 한다.

| 실제 탭 이름 | MVP 사용? | 역할 |
|---|---|---|
| `대시보드(자동작성)` | ✅ 읽기 전용 | 모든 지표의 최종 집계, 웹은 읽기만 |
| `01 영업관리` | ✅ 메인 | 8주 × 28행 블록 구조. 4지표 직접입력 + 미팅/수납 수식 집계 + 실적관리(수납) 통합 |
| `04 업체관리(앱자동작성용)` | ✅ 메인 | 1행=1미팅, 19컬럼. 웹 미팅 쓰기의 모든 대상 |
| `02 계약관리` | 🚫 MVP 미사용 | 계약 사후 서류 체크리스트. **후속**에서 영업관리와 연동 예정 |
| `03 DB관리` | 🚫 MVP 미사용 | 채널별 raw 매입/생산 log. **후속**에서 채널별 입력 UI + 시트 연동 예정 |

> 💡 앱의 5탭(컨택관리/일정·계약/캘린더/수납/DB관리) 중 일부는 시트의 02·03 탭과 짝을 이루지만, **MVP에서는 시트 연동 없이 UI만 존재**. 후속 로드맵에서 연동.

## 시트 컬럼 매핑 (`01 영업관리` 탭) ⭐

> ⚠️ **A 컬럼 없음**: `01 영업관리` 탭은 **B열부터 시작**.

매주 블록 구조: 하루 = 4행(채널별), 컬럼은 다음과 같이 그룹화됨:

| 컬럼 | 헤더 | 그룹 | 비고 |
|---|---|---|---|
| B | 요일 | (날짜) | 자동 |
| C | 날짜 | (날짜) | 자동 |
| D | 채널 | (날짜) | 매입DB / 직접생산 / 현수막 / 콜·지·기·소 |
| E | 생산건 수 | **컨택관리** | 채널별 (직접 입력) |
| F | 유입건 수 | **컨택관리** | 채널별 (직접 입력) |
| G | 컨택진행 수 | **컨택관리** | 채널별 (직접 입력) |
| H | **미팅 예약건 수** ⭐ (구 "컨택성공 수") | **컨택관리** | 채널별 (직접 입력). 시트 디스커버리 2026-05-08: 헤더가 "미팅 예약건 수"로 변경됨. UI/코드 짧은 라벨은 `미팅예약` 별칭 사용 가능 |
| I | 미팅예약 기록 | **컨택관리** | 수식 자동, 예약일 기준, 콤마 구분 |
| J | 오늘 미팅 일정 | **일정·계약관리** | 수식 자동, 미팅날짜 기준, 콤마 구분 |
| K | 오늘 미팅 수 | **일정·계약관리** | 수식 자동, COUNTIFS |
| L | 미팅 완료 수 | **일정·계약관리** | 수식 자동, 상태 IN ["계약","완료"] |
| M | 미팅사유 | **일정·계약관리** | ⭐ 수식 자동 (`04 업체관리(앱자동작성용)!M`에서 TEXTJOIN) |
| N | 계약건 수 | **일정·계약관리** | 수식 자동, 상태="계약" |
| O | 수임비 금액 | **일정·계약관리** | 수식 자동, 상태="계약" SUMIFS |
| P | 계약비고 | **일정·계약관리** | 수식 자동, "업체명, 수임비, 계약조건" 누적 |
| Q | 승인건 수 | **실적관리(수납)** | ⭐ 일별 직접 입력 (별도 수납관리 탭 없음) |
| R | 수납건 수 | **실적관리(수납)** | ⭐ 일별 직접 입력 |
| S | 수납금액 | **실적관리(수납)** | ⭐ 일별 직접 입력 (만원 단위) |
| T | 비고(기관, 접수내용) | **실적관리(수납)** | ⭐ 일별 직접 입력 |

> ⭐ **수납 데이터(Q~T)는 영업관리에 통합** (2026-04-27 결정). 별도 "수납관리" 탭은 존재하지 않으며, 1입금=1행 모델은 폐기. 일별 합계만 영업관리 매주 블록에 직접 기록.

## 상단 요약 (1-6행) — 자동 계산

- **E~F열 1-6행**: 생산/유입/컨택/미팅예약/미팅완료/계약 총합 (`=SUM(...)`)
- **G~H열 1-6행 [영업효율관리]**: 컨택>일정/일정>미팅/미팅>계약/컨택>계약 성공률
- **H~L열 2-6행 [DB효율관리]**: 채널별 생산수/유입수/효율%
- **M~N열 2-6행 [성과관리]**: 수임비/승인수수료/매출 총합
- **N1**: "시작일" 라벨 텍스트 (참조 X)
- **O1**: 수강시작일 (1주차 시작, 금) — `startDateCell` (사용자 시트 2026-05-09 변경)
- **N2**: "종강총회" 라벨 텍스트 (참조 X)
- **O2**: 수료일 = 종강총회일 — `graduationDateCell`. 7기+ `=O1+50`, 6기 legacy `=O1+57` (ADR-0005). 코드는 O2 직접값만 읽음.
- **N6**: 총매출 합계 — 대시보드 D21이 이 셀을 참조 (`='01 영업관리'!N6`)

## 6단계 영업퍼널 ⭐ (대시보드 SSOT)

> **변경**: 5단계 → 6단계로 재구성 (claude.ai prototype 핸드오프 2026-05-07).
> **본격 영업 퍼널 시작점**: 유입부터. 생산은 채널 운영 효율 영역이라 영업 효율과 분리.

| # | 단계 | 의미 | 데이터 출처 |
|---|---|---|---|
| 1 | 생산 | 채널별 DB 생산활동량 | `01 영업관리!E` 채널별 합계 |
| 2 | **유입** *(신규)* | 유효 DB 등록 | `01 영업관리!F` 채널별 합계 |
| 3 | 컨택진행 | 통화 시도 수 | `01 영업관리!G` 채널별 합계 |
| 4 | **미팅예약** *(구 컨택성공 / 시트 헤더 "미팅 예약건 수")* | 모든 미팅 약속 (상태 무관) | `01 영업관리!H` 채널별 합계 |
| 5 | **미팅완료** | 실제 진행된 미팅 (계약+완료) | **`01 영업관리!L`** 또는 `04 업체관리!J` 상태 IN ("계약","완료") COUNTIFS |
| 6 | 계약 | 계약 체결 | `04 업체관리!K = TRUE` 또는 `J = "계약"` COUNTIFS |

**단계별 정의** (사용자 결정 2026-05-08):
- **미팅예약** = 예약 + 계약 + 완료 + 변경 + 취소 (= 모든 미팅 약속, 04 업체관리 row 생성 시점)
- **미팅완료** = **계약 + 완료** (= 실제 진행된 미팅, 취소·변경 제외)
  - **시트 출처**: `01 영업관리!L` (시트 자동 수식 — 상태 IN ["계약","완료"]). matrix.미팅완료 = L값 그대로.

**전체 전환율 인사이트**:
- **기준**: 유입 → 계약 (생산 제외)
- 공식: `계약 ÷ 유입`

## 생산성 지표 5개 ⭐ (대시보드 SSOT — 사용자 결정 2026-05-08)

| # | 지표 | 공식 | 의미 |
|---|---|---|---|
| 1 | **DB 퀄리티** | `컨택진행 ÷ 유입` | 들어온 DB가 부재/거절 없이 컨택된 비율 (DB 질) |
| 2 | **컨택성공률** | `미팅예약 ÷ 컨택진행` | 컨택 → 미팅예약 전환 |
| 3 | **미팅실행률** | `미팅완료 ÷ 미팅예약` | 예약된 미팅이 실제 진행된 비율 (취소·변경 회피율) |
| 4 | **미팅숙련도** | `계약 ÷ 미팅완료` | 진행된 미팅 중 계약 비율 (미팅완료 = 영업관리!L) |
| 5 | **영업생산성** | `계약 ÷ 컨택진행` | **종합 지표** — 통화부터 계약까지 |

**시트 H 컬럼 통일 가이드** (별도 작업):
- 대시보드(자동작성)!H25:H29 라벨/수식 5지표 user spec 정정
- 가이드: `docs/handoff/sheet-update/productivity-2026-05-08.md`

## 사용자 프로필 + D-day (TopHeader SSOT) ⭐

> **단일 SSOT**: 모든 (app) 탭 상단 `TopHeader`에 표시되는 4 그룹의 데이터 출처.
> 디자인 규격은 [components.md](../design/components.md) §8 TopHeader, 색·z-index는 [tokens.md](../design/tokens.md) 참조.

### 인증 흐름 (현재 → MVP 출시)

```
[현재 — auth stub]   STUB_USER_EMAIL env  → email
[MVP — NextAuth]     Google OAuth session → session.user.email
                                            ↓ (둘 다 동일하게 사용)
                     마스터 레지스트리 users 탭 (lib/repo/users.ts)
                     email → { cohort, name, spreadsheetId, role }
                                            ↓
                     개인 시트 01 영업관리!B3, C3, N1 (실제 표시값 SSOT)
```

> ⚠️ **NextAuth session에서 직접 가져오는 것은 `email` 한 개만**. cohort/name은 절대
> Google session에서 안 옴 (Google 계정 이름 ≠ 수강생 본명·기수). 항상 시트 B3/C3가 우선.
> 마스터 레지스트리의 cohort/name은 시트 fetch 실패 시 fallback일 뿐.

### 마스터 레지스트리 구조

- **위치**: 별도 시트, `SHEETS_REGISTRY_ID` env로 지정
- **탭**: `users` (env `SHEETS_REGISTRY_TAB`로 override 가능)
- **컬럼** (A~E):
  | 컬럼 | 필드 | 예 |
  |---|---|---|
  | A | email | `belief@example.com` |
  | B | cohort | `7기` (또는 `7`) |
  | C | name | `김믿음` |
  | D | spreadsheetId | Google Sheets URL의 ID |
  | E | role | `trainee` / `trainer` / `admin` (default `trainee`) |

### 출처 매핑

| 표시 요소 | 시트 좌표 | 형식 변환 |
|---|---|---|
| **기수** (`cohort`) | `01 영업관리!B3` | 숫자만(`"7"`)이면 `"7기"`로 보정 / 이미 `"7기"`면 유지 |
| **이름** (`name`) | `01 영업관리!C3` | 그대로 |
| **수강시작일** (`courseStartISO`) | `01 영업관리!N1` | YYYY-MM-DD ISO. **1주차 시작일 = 금요일** |
| **수료일** = **종강총회일** | `01 영업관리!N2` 또는 동적 계산 | YYYY-MM-DD ISO. **`= N1 + 57일` (수료일 = 종강총회 같은 날)** |
| **D-day target** (`graduationISO`) | — (계산값) | **`courseStartISO + 57일`** = 종강총회일 (= 수료일) |
| **현재 주차** (`currentWeek`) | — (계산값) | `Math.floor((today − N1) / 7) + 1`. 각 주차는 **금~목 7일** |

> **email → spreadsheetId** 매핑은 별도 마스터 레지스트리 시트(`SHEETS_REGISTRY_ID`)의 `users` 탭 (email/cohort/name/spreadsheetId/role).
> 마스터의 cohort/name은 fallback. 실제 표시는 항상 개인 시트의 B3/C3가 우선.

### MeProfile 타입

```typescript
// lib/service/me.ts
export interface MeProfile {
  email: string;
  cohort: string;          // "6기"  ← 01 영업관리!B3 (formatCohort 정규화)
  name: string;            // "김믿음" ← 01 영업관리!C3
  courseStartISO: string;  // "2026-05-15" ← 01 영업관리!O1 (1주차 시작, 금)
  graduationISO: string;   // 7기+: O1 + 50d = 종강총회일(= 수료일). 6기 legacy: O1+57. ADR-0005
  nextStep?: boolean;      // 미팅 결과와 함께 다음 할 일을 저장할 수 있나 — DB 를 쓰는 기수만. 없으면 미팅 창은 전 모양
}
```

> **종강총회 offset (ADR-0005)**: 7기+ 는 `O1 + 50` (O1 = 1주차 강의시작일 금요일,
> 종강총회 = 8주차 시작 다음날 토). 6기 이하 legacy 는 `O1 + 57` (O1 이 ~1주 앞서
> 세팅된 옛 방식). 코드(`me.ts`, `sales.ts:readGraduation`)는 시트 O2 직접값만
> 신뢰하고 offset 을 강제하지 않음. `GRADUATION_OFFSET_DAYS = 50` 은 fixture 전용.

### 표시 문자열 규칙 (TopHeader 그룹 ②)

```
formatDisplay(cohort, name) = "{cohort} {name} 대표님"
  cohort 비어있고 name 있음  → "{name} 대표님"
  cohort 있고 name 비어있음  → "{cohort}"
  둘 다 비어있음             → "—"
```

예: `"7기 김믿음 대표님"` (정상) / `"김믿음 대표님"` (cohort 비어있음) / `"—"` (둘 다 없음, 로딩/에러)

상시형 조직(ADR-0044, cohort = `"{조직 이름}(조직)"`)은 기수·대표님 없이 `"{조직 이름} {name}님"` (예: `"한빛영업 김하늘님"`).

### 상시형 조직 라벨 — `lib/types/org-cohort.ts` (ADR-0044, 2026-12-17)

- 조직 = 명단 cohort 칸 라벨 `"{조직 이름}(조직)"` (`ORG_LABEL_SUFFIX`). 기수 type 은 `cohort` 그대로, 라벨 모양으로 판별(`isOrgCohortLabel`, 끝의 「기」 하나는 무시). 조직 이름 2~20자(`ORG_NAME_MIN`·`ORG_NAME_MAX`, `orgNameProblem`), `normalizeOrgName`·`orgCohortLabel`·`orgNameFromLabel`.
- `Brand = "salespt" | "gyeongyeong"`, `brandForCohort(cohort)` — 조직이면 경영일지, 아니면 세일즈PT. 로고 파일·대체 글은 `lib/config/brand.ts` `BRAND_ASSETS`, 로그인 전 화면은 `PRE_LOGIN_BRAND`.
- 조직원 명단 행: ADR-0038 시트 없는 사전등록 행(`local:` 번호). **`team` = 부서**, `courseStartISO` = 등록한 금~목 주의 금요일(내부 기준일, ADR-0045 — 처음엔 월요일이었다. 나중에 더한 사람은 늦다 — 분기는 조직 행들의 가장 이른 값부터, ADR-0046), `graduationISO` = 빈칸, `feedbackFolderId` = `운영폴더 › 조직 › (부서) › 이름 › 01 피드백업체`, `driveLinkStatus` = ok, `driveParentPath` = 그 경로 글. cohorts 레지스트리 행은 만들지 않는다.
- `cohortCategory` 에 「조직」 추가(`COHORT_CATEGORY_ORDER` = 수강생·아레나·조직·테스트). `isDbReadPilot` 이 조직 라벨을 받는다. `isClaimableCohort` 는 3단계부터 조직 라벨을 받지 않는다(이름으로 연결 금지, ADR-0046).

### 조직 관리 — `lib/types/org-manage.ts` · migration 0024 (ADR-0046, 2026-12-17)

- **역할을 명단 칸으로**: 조직 관리자 = 자기 행 `captain_of` = 조직 라벨(아레나 회장과 같은 방식), 관리만 하는 관리자 = `users.org_manage_only = true`(0024, 기본 false — 조직 관리자일 때만 뜻이 있다), 담당 관리자 = `assigned_trainer` 에 관리자의 명단 행 번호(`local:…`), 부서 = `team`, 보관(퇴사) = `status = "archived"`(접속만 막고 기록은 남긴다 — 판별은 `isPausedOrgMember`(`lib/types/org-cohort.ts`) 하나: 화면·API·AI 연결·알림·자동 가져오기가 함께 쉰다. 숫자 기수의 `archived` 는 수료라 계속 쓴다, ADR-0031). 사람은 이메일이 아니라 명단 행 번호(`key` = `spreadsheet_id`)로 가리킨다 — 계정을 바꿔도 같은 사람.
- **`org_member_changes`**(0024): `id uuid`(앱이 만듦) · `org_label` · `actor`(바꾼 사람 이름, 마스터는 「마스터」) · `text`(한 줄, 200자까지) · `at`. 화면 「최근 변경」 20개. 이름 외 개인정보는 넣지 않는다.
- **`org_invites`**(0024): `token_hash`(SHA-256 hex, 링크 원문은 저장 안 함) · `org_label` · `member_key` · `created_by` · `created_at` · `used_at` · `used_by`. 한 사람에 열린 링크는 하나 — 새로 만들면 앞 링크 행을 지운다. 쓰면 `used_at` 이 차고 그 사람 행의 `email` 이 링크를 쓴 계정이 된다(이미 다른 행에 쓰인 계정·마스터 계정은 거절). 링크 모양 `{앱 주소}/join#oi_` + 32자.
- 두 표 모두 anon·authenticated·public 권한 회수 + RLS(0021·0023 과 같은 방식) — 서버만 읽고 쓴다.
- 화면 모양(이메일·드라이브 ID 는 내보내지 않는다):
  - `OrgMemberStats` — 고른 기간의 `미팅예정`·`미팅완료`·`계약`.
  - `OrgMemberView` — `key`·`name`·`department`·`connected`(링크로 계정을 이었나)·`isManager`·`manageOnly`·`managerKey`·`archived`·`stats`.
  - `OrgChangeView` — `at`·`actor`·`text`.
  - `OrgManageView` — `orgName`·`label`·`canSetManager`(마스터만 참)·`meKey`·`orgStartISO`(조직 행들의 가장 이른 기준일)·`periodFrom`·`periodTo`·`quarterNo`(직접 설정 0)·`currentQuarterNo`·`members`·`changes`. `OrgActionResult` = 이것 + `inviteUrl?`(한 번만 보임)·`warning?`(드라이브를 못 옮겼을 때).
  - `OrgAction`(zod, POST /api/org) — `add`{name, department} · `move`{key, department} · `assign`{key, managerKey} · `archive`/`restore`{key} · `renameDept`{from, to} · `setManager`{key, on, manageOnly}(마스터만) · `invite`{key}.
  - `OrgPeriodPick` = `{quarter}`(0 = 이번 분기) | `{from, to}`(1년까지) — 주소는 `q` 또는 `from`·`to`(`orgPeriodPickFromParams`·`orgPeriodPickParams`). 같은 규칙을 조직원 대시보드(`/api/dashboard?q=…`, `DashboardView.weeklyTrendPeriod.kind = "org"` + `quarterNo`·`currentQuarterNo`·`orgStartISO`)도 쓴다. 분기 계산 = `lib/config/cohort-dates.ts` `orgPeriodWindow`·`orgQuarterRange`·`periodWeekCount`, 조직의 통계 창 주 수 `courseWeeksForCohort(조직) = 12`.

### 조직 관리자 대시보드 — `lib/types/org-dashboard.ts` (ADR-0046, 2026-12-20)

조직 관리 「현황」 탭(GET /api/org/dashboard, 기간 = `OrgPeriodPick` 주소 규칙). 새 표·migration 없음 — 명단(`users`) + `sheet_rows`(contracts·todos 탭, 마지막 저장 시각) + DB 목록 통화 날짜(`db_sheet_contacts.contact_date`·`db_sheet_leads.data.absences`, 마지막 기록용) + 조직원 통계(`readProfileStatsRowsFromDbBatch`)를 한 번에 읽어 계산만 한다.

- `OrgDashFunnel` — `db`(DB 유입 합) · `contact`(컨택 진행 합) · `planned`·`done`·`contract`(미팅 예정·완료·계약 — `traineeFunnelStatsInRange`, 구분 「이월」 제외, 미팅날짜 기준).
- `OrgDashPerson` — `key`·`name`·`department`·`managerKey`·`isManager`·`connected` · `funnel` · `revenue`(`periodRevenue` = 수임비 + 수납 − 반환, ADR-0034) · `channels`(채널 4색별 `{db, contract}` — DB 는 영업 행 채널, 계약은 상태 「계약」 미팅의 채널) · `weeks`(기간 주마다 `{done, contract}`, 길이 = `periodWeekCount`) · `thisWeek`(이번 주 금~목 7칸, 예약·완료·계약 미팅 수) · `lastISO`(마지막 기록의 한국 날짜 — 아무 탭이든 마지막 저장과 DB 목록에 적은 통화 날짜 중 늦은 쪽, 없으면 빈칸. 미래로 적은 통화는 그 업체가 마지막으로 바뀐 날로. `readOrgLastRecordAt`) · `openMeetings`(지난 30일~어제, 아직 「예약」인 미팅 날짜) · `overdueTodos`(지난 30일~어제가 예정일인 안 끝난 할 일 — 기록종류 todo, 「일반」 제외).
- `OrgDashboardView` — `orgName`·`label`·`meKey`·`orgStartISO`·`periodFrom`·`periodTo`·`quarterNo`·`currentQuarterNo` · `todayISO`·`weekFrom`·`weekTo`(오늘이 든 금~목) · `currentWeekNo`(기간 안이면 오늘의 주차, 지난 기간 0) · `counts{players, connected, manageOnly, archived}` · `people`. 숫자에 드는 사람 = 보관 아님 + 관리만 하는 관리자 아님. 연결 전인 사람은 0으로 나온다.
- `OrgViewPeople`(GET /api/org/view) — 보기 전용 띠의 앞·뒤 사람: `currentKey` + `people[{key, name, department, mine, lastISO}]`(연결함·보관 아님·관리만 아님·자기 자신 제외, 내 담당 먼저 가나다).
- 계산 순수 함수 = `lib/util/org-dashboard.ts`(보는 범위 칩·합계·챙길 사람·정렬·화면 순서 저장). 화면 순서는 서버에 저장하지 않는다 — 이 기기 `localStorage` `org-dash-order:v1` = `{order, hidden}`.

### D-day 계산 규칙 (DDayBadge)

**기준일 = 종강총회일 (= 수료일, 같은 날)**

| 옵션 | offset | 의미 | MVP 채택? |
|---|---|---|---|
| 수강시작일 (N1) | +0d | 1주차 시작 (금요일) | — |
| 7주차 끝 | +49d | 7주차 평가 (금요일) | ❌ |
| **종강총회일 = 수료일 (D-day target)** | **+57d** | **종강총회 = 수료 (8주차 끝 + 2일, 토요일)** | ✅ **채택** |
| 편집 종료일 | +69d | 8주 + 2주 마감 유예 | ❌ |

**채택 결정**: `graduationISO = courseStartISO + 57d`. 사용자(수강생)가 가장 의식하는 단일 마일스톤은
**종강총회**. 수료일 N2도 같은 날 (시트가 `=N1+57` 수식으로 자동 계산하거나 직접 입력).

**예시 (6기) — 검증됨**:
```
N1 (수강시작·1주차 시작) = 2026-04-10 (금)
+ 57일                   = 2026-06-06 (토) ← 종강총회 = 수료일 (같은 날, graduationISO)

분해 검증: 4월 잔여 20d + 5월 31d + 6월 6d = 57일 ✓
```

**라벨 없음**: 텍스트는 `D-N`만 노출. `"종강 D-N"` / `"수료 D-N"` 같은 prefix 라벨 **사용 안 함**
(공간 협소 + 라벨 분리해도 같은 날이라 불필요).

- **계산**: `graduationISO − today` (브라우저 로컬 자정 기준 정수 일수 차이)
- **표시**:
  - 양수 N: `D-N` (남은 일수, 검정 박스 흰 글자 — 카운트다운 적극 강조)
  - 0: `D-DAY` (브랜드 빨강 #d71617 강조)
  - 음수 N: `D+|N|` (지난 일수, 회색조)
  - 데이터 없음 (loading/error): `D-—` (회색 placeholder)
- **갱신**: 30분 polling (자정 넘어가는 케이스 대응, 정확성 less critical).
- **두자리 박스 분할**: 10의 자리 / 1의 자리. 7주(49일) 가정으로 99일 한도 충분.

### 주차 계산 규칙 ⭐

**1주차는 N1(금요일)부터, 각 주차는 금~목 7일.**

```
currentWeek = Math.floor((today − N1) / 7) + 1
```

**6기 검증 표** (N1 = 2026-04-10 금):

| 주차 | 시작 (금) | 끝 (목) |
|---|---|---|
| 1주차 | 4/10 | 4/16 |
| 2주차 | 4/17 | 4/23 |
| 3주차 | 4/24 | 4/30 |
| 4주차 | 5/1  | 5/7  |
| 5주차 | 5/8  | 5/14 |
| 6주차 | 5/15 | 5/21 |
| 7주차 | 5/22 | 5/28 |
| 8주차 | 5/29 | 6/4  |
| **종강총회 = 수료** | **6/6 (토)** = N1 + 57d (8주차 끝 + 2일) |

**검증 예시** (6기, today=2026-05-04 일요일 기준):
- `(5/4 − 4/10) / 7 = 24/7 = 3.43 → floor = 3 → +1 = 4주차` ✓
- 진행률: `24/57 ≈ 42%` ✓
- D-day: `6/6 − 5/4 = D-33` ✓

> **N1이 항상 금요일이라는 가정**. 다른 요일이면 시작/끝 로직 다시 잡아야 함.
> 시트 디스커버리 시 N1 요일 검증 필수.

### 캐싱

- React Query key: `["me"]`
- staleTime: **1시간** (B3/C3/N1은 거의 안 바뀜)
- `useMe()` 훅 (`lib/query/me-hook.ts`) 한 곳에서만 fetch. TopHeader가 컴포넌트별 fetch 안 함.

## 미팅 상태 enum (5가지) ⭐

미팅의 라이프사이클은 **5가지 상태**로 표현된다. UI 색상은 [tokens.md](./tokens.md), 시트 컬럼 매핑은 [sheet-structure.md](./sheet-structure.md) 참조.

| 상태 | 설명 | 좌측바 색 | 아이콘 | `04 업체관리!M` 작성 |
|---|---|---|---|---|
| `예약` | 액션 미선택 (처리 대기) | amber | 🟡 | — |
| `계약` | 미팅 후 계약 체결 (가장 좋은 결과) | green | 💵 | 안 적음 |
| `완료` | 미팅했으나 계약 X (사유 필수) | orange | 🟠 | `업체명, 이유` |
| `변경` | 일정 변경됨 (이 카드는 무효, 새 카드 생성) | purple | 📅 | `업체명, 새날짜로 변경` |
| `취소` | 취소·노쇼 (사유 필수) | red | 🔴 | `업체명, 이유` |

**중요 규칙**:
- `계약`/`완료`/`변경`/`취소`로 종결된 카드는 **`예약`으로 되돌리기 가능** (revert)
- `변경` 처리 시 기존 카드는 `상태='변경'`이 되고, **새 미팅 카드가 새 날짜에 자동 생성**된다 (업체·장소·예약비고 복사)
- `04 업체관리!K (계약여부)`는 `J열 상태='계약'`과 의미 중복이지만, 기존 수식 호환을 위해 유지 (계약 시 `K=TRUE` 동시 기록)

## 백엔드 데이터 모델 (TypeScript)

> ⚠️ **컬럼 표기 규칙**: 같은 알파벳이 여러 탭에 있어서 모호함을 방지하기 위해 항상 **`탭이름!컬럼` 형식**으로 명시. 예: `04 업체관리!M` (원본), `01 영업관리!M` (자동 집계).

```typescript
// lib/types/daily.ts
type ChannelKey = '매입DB' | '직접생산' | '현수막' | '콜·지·기·소';

// 미팅 상태 5가지
type MeetingStatus = '예약' | '계약' | '완료' | '변경' | '취소';

// 한 채널 한 행 (01 영업관리!E~H)
// 코드(lib/types/index.ts) 식별자: ChannelDailyRow
// 4지표 코드 식별자: MetricKey (production/inflow/contactProgress/contactSuccess)
//   ⚠ 코드의 contactSuccess 명칭은 시트 헤더 "미팅 예약건 수" (구 "컨택성공") 와 매핑.
//      코드 follow-up 별도 PR(refactor/metric-key-rename)에서 contactSuccess → meetingReservation 으로 정리 권장.
type ChannelRow = {
  channel: ChannelKey;
  생산: number;        // 01 영업관리!E
  유입: number;        // 01 영업관리!F
  컨택진행: number;    // 01 영업관리!G
  미팅예약: number;    // 01 영업관리!H (시트 헤더 "미팅 예약건 수")
};

// 일별 실적(수납) — 별도 탭 아님, 영업관리에 통합 (2026-04-27 결정)
type DailyRevenue = {
  승인건수: number;     // 01 영업관리!Q
  수납건수: number;     // 01 영업관리!R
  수납금액: number;     // 01 영업관리!S, 만원 단위
  비고: string;        // 01 영업관리!T (기관, 접수내용)
};

// 미팅 1건 (04 업체관리(앱자동작성용) 탭의 한 행)
type Meeting = {
  id: string;          // UUID                            (04 업체관리!A)
  예약일: string;       // YYYY-MM-DD                       (04 업체관리!B)
  예약시각: string;     // HH:MM                            (04 업체관리!C)
  미팅날짜: string;     // YYYY-MM-DD                       (04 업체관리!D)
  미팅시간: string;     // HH:MM, 15분 단위 강제             (04 업체관리!E)
  channel: ChannelKey; //                                  (04 업체관리!F)
  업체명: string;       //                                  (04 업체관리!G)
  장소: string;        //                                  (04 업체관리!H)
  예약비고: string;     // 미팅 전 준비정보                  (04 업체관리!I)

  // 미팅 후 업데이트
  상태: MeetingStatus;  // 5가지                            (04 업체관리!J)
  계약여부: boolean;    // J="계약"과 동기화                (04 업체관리!K)
  수임비: number;       // 원, 계약 시만(0원 계약 가능)      (04 업체관리!L)
  미팅사유: string;     // ⭐ `업체명, 이유` 형식           (04 업체관리!M)
                        //   01 영업관리!M으로 자동 집계됨
                        //   [완료]/[변경]/[취소] 시만 작성. [계약]은 안 적음.
  계약조건: string;     // ⭐ 계약 시만                     (04 업체관리!P)

  // 시트 수식 생성 (읽기 전용)
  표시상세: string;     // "4/25, 13:00, ○○치킨, 방이동"   (04 업체관리!N)
  표시요약: string;     // "13:00, ○○치킨, 방이동"         (04 업체관리!O)
  계약합성라인: string; // "○○부동산, 300, 6개월 분할"     (04 업체관리!Q, 계약 행만)
};

// 한 날짜의 일별 데이터 (01 영업관리 한 묶음 = 채널별 4개 + 실적 1개)
type DailyEntry = {
  date: string;        // YYYY-MM-DD (PK)
  요일: string;
  channels: ChannelRow[];   // 4개 (영업관리!E~H, 채널별)
  revenue: DailyRevenue;    // 실적관리 (영업관리!Q~T, 일별 1개)
  // 영업관리!I~P는 시트 수식 자동 집계, DailyEntry에는 미포함
  // (별도 SummaryView에서 읽어옴)
};

// API에서 한 날짜 종합 응답
type DailyView = {
  daily: DailyEntry;
  meetings: Meeting[];     // 04 업체관리에서 그 날짜 미팅 가져옴
  summary: {               // 상단 요약 (자동 계산)
    생산총합: number;
    유입총합: number;
    컨택총합: number;
    컨택성공총합: number;
    미팅총합: number;
    계약총합: number;
    수임비총합: number;
    매출총합: number;
    채널효율: { [k in ChannelKey]: { 생산: number; 유입: number; 효율: number } };
    영업효율: {
      컨택일정: number;    // H/F
      일정미팅: number;    // L/H
      미팅계약: number;    // N/L
      컨택계약: number;    // N/H
    };
  };
};
```

## 컨택관리 화면의 셀(Cell) 구조 (참고)

⚠️ 이 구조는 **프론트엔드 in-memory 상태**용이며, 시트 저장 시 위 `Meeting` 타입으로 변환된다.

```typescript
// 컨택관리 화면: 4채널 × 7요일 × 8주 = 셀 단위
// key 패턴: "{주차}_{요일idx}_{채널id}"
type Cell = {
  prod: number;      // → 01 영업관리!E: 생산
  inflow: number;    // → 01 영업관리!F: 유입
  contact: number;   // → 01 영업관리!G: 컨택진행
  success: number;   // → 01 영업관리!H: 컨택성공
  slots: Slot[];     // 미팅예약 카드 (success 수와 자동 동기화)
};

// 검증 규칙: success ≤ contact (위반 시 자동 보정)
// 검증 규칙: slots.length === success (자동 sync)
// 규칙 없음: inflow ≥ contact (전날 유입분을 오늘 컨택 가능)

type Slot = {
  id: string;                // UUID
  saved: boolean;            // [등록] 클릭 여부 (UI only, 시트 미저장)
  meetingDate: string;       // → 04 업체관리!D 미팅날짜
  meetingTime: string;       // → 04 업체관리!E 미팅시간 (15분 단위)
  company: string;           // → 04 업체관리!G 업체명
  location: string;          // → 04 업체관리!H 장소
  reservationNote: string;   // → 04 업체관리!I 예약비고
  status: MeetingStatus;     // → 04 업체관리!J 상태 (기본 '예약')
  contracted: boolean;       // → 04 업체관리!K 계약여부
  fee: number;               // → 04 업체관리!L 수임비
  meetingReason: string;     // → 04 업체관리!M 미팅사유
  // 계약조건(04 업체관리!P)은 일정·계약 화면에서만 입력
};
```

## 탭별 데이터 출처 (MVP)

| 탭 | 직접 쓰기 대상 | 수식 집계 | 역할 |
|---|---|---|---|
| `대시보드(자동작성)` | 없음 | ← 01 영업관리 | ❌ 읽기 전용 |
| `01 영업관리` | E~H (4지표), Q~T (실적) | I~P (자동 집계) | ✅ 메인 입력 + 자동 집계 |
| `04 업체관리(앱자동작성용)` | A~M, P (1미팅=1행) | N, O, Q (표시문자열·합성) | ✅ 미팅 원본 |
| `02 계약관리` | — | — | 🚫 MVP 미사용 (후속) |
| `03 DB관리` | — | — | 🚫 MVP 미사용 (후속) |

## 대시보드 데이터 출처 ⭐ (대시보드 SSOT)

> **읽기 전용**: 대시보드 탭은 모든 셀이 시트 수식 자동 집계.
> 코드 식별자(타입): `DashboardView` / `DashboardKPI` / `DashboardChannelMatrix` / `DashboardWeeklyPoint` / `DashboardCostBreakdown` (`lib/types/index.ts`)

### 확정된 셀 매핑 (wiring 2026-05-08)

웹은 **영업관리 + DB관리 raw 셀 직접 read**. 대시보드 탭은 시각적 요약용 (사용자 보기용).

| 항목 | 시트 출처 | 비고 |
|---|---|---|
| KPI (수임비/수수료/매출/비용/이익/이익률) | 대시보드 `B21:G21` | 영업관리 자체 집계 미러 |
| Funnel 6단계 합계 | `01 영업관리!E1:E6` | 생산/유입/컨택/미팅예약/미팅완료/계약 |
| 5지표 % | `01 영업관리!I2:I6` | 시트 자체 계산 |
| 채널별 6단계 stacking (24셀) | `01 영업관리!R1:U6` | 행=단계, 열=R매입DB/S직접생산/T현수막/U콜지기소 |
| 채널별 (생산/계약) 합계 | `01 영업관리!K3:L6` | 4채널 (참고) |
| 주차별 계약수 (8주) | `01 영업관리!N{38,72,106,140,174,208,242,276}` | stride 34 |
| 주차별 활동량 (8주) | 대시보드 `H33:H40` | C33:H40의 6번째 컬럼 |
| 채널별 비용 (3채널) | `03 DB관리` raw row 서버 합산 | `lib/service/dashboard.ts` 가 `readPurchases.주문금액` / `readProductions.기간예산` / `readBanners.주문금액` 합산. 옛 `F56`/`K56`/`U56` SUM 셀 의존 제거 (2026-05-15 사고). |

### 대시보드 view 코드 매핑

```typescript
// lib/types/index.ts
interface DashboardKPI {
  // 2026-10-19 구조 개선 ③: 서버는 누적수임비만 싣는다(DB 전환 그림자 대조용).
  // 매출·비용·영업이익은 화면이 기간별로 계산(lib/util/finance-period, ADR-0034).
  // 아레나 순위표 매출은 splitContractRevenue().arena(scoreboard) — 여기 없음.
  누적수임비: number;
}

interface DashboardChannelMatrix {
  채널: '매입DB' | '직접생산' | '현수막' | '콜·지·기·소';
  생산: number;
  유입: number;
  컨택진행: number;
  미팅예약: number;       // 시트 헤더 "미팅 예약건 수"
  미팅완료: number;       // 04 업체관리에서 COUNTIFS
  계약: number;
}
// 6필드 — 시트 01 영업관리!R1:U6 (24셀 stacking) 에서 read.

interface DashboardWeeklyPoint {
  주차: number;           // 코스 8/12주 또는 최근 8주 내 순번
  startISO?: string;      // 수료 후 최근 추이의 실제 금요일 시작일
  endISO?: string;        // 목요일 종료일(이번 주는 오늘 KST까지)
  계약수: number;         // 사용자 결정 2026-05-08: 영업이익 → 계약수
  활동량: number;         // 대시보드 H33:H40 (영업관리 가중치 합계)
}

interface DashboardCostBreakdown {
  채널: '매입DB' | '직접생산' | '현수막';   // 콜·지·기·소는 비용 0이라 도넛 제외
  비용: number;                              // 원 (화면이 만원으로 줄여 보인다)
}

// 2026-10-12 #7 — 영업이익 상세 「채널별 남은 돈」. 금액은 싣지 않는다(화면이 기간 함수로 계산).
interface DashboardContractChannel {
  key: string;              // contractChannelKey(@/util/contract-link): AK 있으면 `행|ak:AK`, 없으면 `행|계약일|업체명`
  channel: Channel | null;  // 연결 미팅의 채널. null = manual:·AK 빈 값·못 찾은 미팅
}

interface DashboardView {
  kpi: DashboardKPI;
  channelMatrix: DashboardChannelMatrix[];   // 길이 4 (R1:U6 stacking)
  weeklyTrend: DashboardWeeklyPoint[];       // 코스 8/12주, 수료 후 최근 8주. 조회 실패 시 []
  weeklyTrendPeriod?: { kind: 'recent' | 'org'; startISO: string; endISO: string; status: 'available' | 'unavailable'; quarterNo?: number; currentQuarterNo?: number; orgStartISO?: string }; // org = 상시형 조직의 고른 기간(ADR-0046)
  costBreakdown: DashboardCostBreakdown[];   // 길이 3 (콜·지·기·소 제외)
  콜지기소수임비: number;                    // 0 (UI에서 박스 제거됨)
  contractChannels?: DashboardContractChannel[]; // 계약 행마다 1개. optional — 배포 직후 캐시된 옛 응답엔 없다
}
```

**수료 후 주차 추이** (`dashboard-recent-trend.ts`): 종강총회일 다음 날부터 이번 주를 포함한 최근 8개 금~목 주를 표시한다.
최신 기수의 총회는 `ceremonyISO`, legacy는 저장된 O2/registry graduationISO를 쓴다. 이번 주는 KST 오늘까지 포함하고 미래 기록은 제외한다.
활동량의 생산×1 + 컨택진행×1.5 + 완료 미팅×2, 계약/해지 차감 정의는 기존 함수 그대로다. 코스 KPI·퍼널·비용 기간은 바꾸지 않는다.
DB 정본은 이미 읽은 원시 기록을 재사용한다. 시트 정본은 겹치는 물리 주차(1~MAX_SHEET_WEEK)만 원시 읽기하고, 물리 범위 밖만 DB 기록을 붙인다.
DB 정본 실패 후 시트 강등에서는 stale 미러로 최근 기록을 대체하지 않는다. 최근 조회 실패는 `status: unavailable`로 내보내며, 0건이나 옛 코스 그래프로 위장하지 않는다.

**계약 → 채널 연결 규칙** (`lib/service/contract-channel.ts` — 해지 계약수 차감 `termination-count`와 공용):
1차 AK(`linkedMeetingId`) → `meeting.id`, 2차 `계약일|업체명` → 첫 일치 미팅(미팅 연결 시 계약일 = 미팅날짜),
`manual:`(영업기록 없이 추가) → 미팅 없음. 미팅 상태·이월로 거르지 않는다. DB 경로·시트 경로 모두 이미 읽은
계약·미팅 배열로 만든다(새 DB·시트 읽기 0). 유입 경로(#10)가 생기면 그 값을 먼저 쓰고 미팅 채널은 대체값으로 둔다.

### Phase 2 후속 (선택)

- 누적수임비 KPI: 현재 `B21` (수임비) 사용 중. 추후 별도 누적 셀 필요 시 추가.
- 콜·지·기·소 비용/수임비: 채널 기획상 비용 X. 필요 시 별도 셀 추가 후 wiring.

## TypeScript 식별자 인덱스 ⭐

> `lib/types/*.ts` Zod 스키마 1:1 매핑 (index.ts 는 배럴 재수출 — 정의는 도메인별 파일:
> channel·meeting·db·user·contract·todo·announcement·dashboard). doc-drift.sh가 `lib/types/*.ts`
> 전체에서 이 식별자명을 grep함. 새 타입 추가 시 이 표에 등재 후 코드 수정.

### 코어
| 식별자 | 종류 | 정의 위치 / 의미 |
|---|---|---|
| `Channel` | z.enum | 4채널 enum: `매입DB` / `직접생산` / `현수막` / `콜·지·기·소`. 변경 금지 |
| `MetricKey` | z.enum | 4지표 enum: `production` / `inflow` / `contactProgress` / `meetingReservation` |
| `RankingMetric` | z.enum | 전광판 개인 랭킹 지표: `미팅` / `계약` / `매출` / `앱사용량` / `공유왕` (arena-scoreboard-v2). 미팅·계약=8주 합, 매출=총매출, 앱사용량=5지표 8주 합(활동 프록시), 공유왕=share_scores points |
| `RankingEntry` | interface | 개인 랭킹 1행: `{name, cohort, value, rank}`. value desc·동점 동순위·이름 asc, rank 1부터. 이름 공개(아레나 경쟁) |
| `MeetingState` | z.enum | 5상태 enum: `예약` / `계약` / `완료` / `변경` / `취소` |
| `Meeting` | z.object | 1미팅=1행 (04 업체관리, A~S 미팅 + T~AN·AQ~AS·AU~CC 업체정보 + AO~AP 이월깃발 + AT gcal맵). `업체정보?: CompanyInfo`, `구분`(이월\|빈값=native)·`이월원본행id` (arena-carryover §3) + **`다음할일?`·`다음날짜?`·`다음꼬리?`**(DB payload 전용·시트 컬럼 없음, 2027-01-02 — 완료·취소 뒤 다시 연락할 일, 뜨는 날, 그때 고른 사유. 상태를 바꾸는 저장이 말하지 않으면 비운다: `lib/util/meeting-next.ts`. 이어 잡은 미팅이 있으면 목록에서만 빠지고 값은 남는다. 그 표시는 주·월 응답 `followedUpIds`, 목록은 `FollowUpMeetings{meetings,partial}`) + **`발굴id?`**(DB payload 전용·시트 컬럼 없음, lead-chain §4-5 v2 — 어느 03 발굴에서 왔나. optional 고정=R11) + **`미팅길이?`**(분 15~480, 없으면 60 — DB payload 전용·시트 열 없음, 2026-12-13 gcal 개선 2b. 주간 판 높이·결과 대기·구글 끝 시각, `@/util/schedule-length`) |
| `CompanyInfo` | z.object | 업체정보(04 T~AN + AQ~AS + AU~CJ, 미팅 단위): 65필드 고정(43 + 확장3 15 + 확장4 1 + 확장5 5 + 확장6 1) + `커스텀`(비정형 JSON). 확장 3필드(대표자생년월일·과년도매출Y2·Y3)는 AQ~AS — AO~AP 이월깃발 뒤 append. **확장2 20필드(2026-09-28, 04 AU~BN · 06 AC~AV)**: [업체] `과세유형`·`업태`·`법인등록번호`·`임차보증금`·`임차월세`·`임차면적` / [대표자] `주민등록번호`(**13자리 `NNNNNN-NNNNNNN` — zod transform `normalizeRrn`(최대 13자리, 옛 `NNNNNN-` 유효), ADR-0035로 2026-10-23 「앞자리만」 결정 대체. 문서 자동입력은 여전히 앞 6자리만**) / [재무] `결산연도`·`영업이익`·`당기순이익`·`이자비용`·`자산총계`·`부채총계`·`자본총계`·`반기별매출`·`면세수입금액`·`부채비율`·`이자보상배율`·`당기순이익률`·`매출증가율` — 전부 자유 텍스트 default ""(비율도 직접 입력). DB payload JSONB 라 마이그레이션 없음 — 옛 행은 키 부재 → "" 로 파싱. 기대출 2필드·반기별매출은 셀 내 `\n` 허용. **확장3 15필드(2026-09-28 company-info-restructure, 04 BO~CC · 06 AW~BK)**: [기업정보] `주생산품목` / [대표자] `대표임차보증금`·`대표임차월세`·`대표임차면적`(자택 임차 — 보증금·월세 원 숫자, 면적 ㎡) / [재무] 반기 매출 8칸 `매출Y상`·`매출Y하`·`매출Y1상`·`매출Y1하`·`매출Y2상`·`매출Y2하`·`매출Y3상`·`매출Y3하` + 매출증가율 3칸 `매출증가율Y3Y2`·`매출증가율Y2Y1`·`매출증가율Y1Y`(**편집기가 연도 매출에서 자동 계산해 저장** — `lib/service/company-finance.ts` `deriveCompanyInfo`(편집기 apply 경로: 합계·증가율·비율·기준 연도·주민등록번호 앞자리), "+12.5%"). 모두 자유 텍스트 default "" — 옛 행은 "" 로 파싱. 같은 재구성으로 옛 키 뜻이 바뀜(값 보존): `소유여부`·`대표소유여부` = "자가"/"임차" 선택(옛 자유 글 호환 표시), `사업자구분`+`과세유형` = 한 칸 조합 선택, `업종주생산품목` = 표시 "업종", `반기별매출`·`매출증가율` = 편집기에서 숨김(값 있으면 읽기 전용 메모). **확장4 1필드(2026-09-28 company-finance-won-grid, 04 CD · 06 BL)**: [재무] `매출기준연도`("2026" — 연도별 매출 Y 줄의 연도, 비었으면 화면은 오늘 연도·재무 칸을 처음 고칠 때 편집기가 저장). 같은 작업으로 [재무] 금액 19칸(반기 8·연도 합계 4·영업이익·당기순이익·이자비용·자산총계·부채총계·자본총계·면세수입금액)의 새 값 모양 = **백만원 숫자 글**("250.1"·"1,234"·"-3.2", 소수 한 자리, 음수는 손익 3칸만 — `lib/util/company-money.ts`), 옛 자유 글은 그대로 두고 읽기만(단위 없는 숫자 = 백만원, 단 1,000,000 이상 숫자는 원으로 적은 값 · 괄호 숫자는 손익 칸 음수). 연도 합계는 반기 칸이 있으면 반기 합, `부채비율`·`이자보상배율`·`당기순이익률`은 편집기가 금액에서 계산해 저장(`lib/service/company-finance.ts` `deriveCompanyInfo`). `대표자생년월일`은 편집기에서 숨김(값 유지 — 주민등록번호가 비면 앞자리를 보여 주고 편집 때 함께 저장). 스키마는 여전히 자유 텍스트 default "". **확장5 5필드(2026-10-25 company-grant-fields, 04 CE~CI · 06 BM~BQ)**: [맞춤공고] `지역시도`("울산")·`지역시군구`("남구")·`대분류`("제조업")·`제외업종`(""=자동·"예"·"아니오")·`공고특성`(쉼표 구분 칩 이름 "여성기업,수출(직접)") — 맞춤공고 매칭용 **수동 지정값만** 저장(자동 값은 소재지·업태·특허및인증에서 읽을 때 계산, 저장 안 함). 모두 자유 텍스트 default "" — 옛 행은 "" 로 파싱. 업체정보 TXT 내보내기에는 넣지 않는다(매칭 메타데이터). **확장6 1필드(2026-11-05 company-ksic-save, 04 CJ · 06 BR)**: `표준산업분류`("47711 운송장비용 주유소 운영업") — 수강생이 고른 KSIC 11차 세세분류만 저장, 빈값 = 업태·업종 자동 추천(`lib/util/ksic.ts`, 저장 안 함). TXT 내보내기에 포함(고른 값만). **DB 전용 1필드(2026-11-10 company-info-email-v2, 시트 열 없음)**: [대표자] `이메일` — 자유 텍스트 default ""(모양 검증으로 막지 않음, 편집기 칸만 amber 안내 `lib/util/contact-email.ts`). DB 정본(2026-08-24) 이후 새 칸이라 04·06 시트 열을 늘리지 않는다 — `COMPANY_FIELDS_DB_ONLY`(lib/repo/meetings-rows.ts), 04 미팅 payload(Meeting 객체)·06 업체정보 payload(필드명 평탄화, `companyInfoFromDbPayload`)에만 저장. 시트 미러·열문자 backfill·06 개명 키행·기수 이월(열문자 payload)에는 실리지 않는다(""). 확장보기 연락처 아래·TXT 내보내기·미팅 메모 자동입력에 포함. consultation-log §1-1 (2026-06-11 확정) |
| `ChannelDailyRow` | z.object | (날짜, 채널) 4지표 카운트 행 (영업관리 E~H) |
| `User` | z.object | 마스터 레지스트리 row (A~R). A~M 기존 + N=driveParentPath + O=feedbackFolderId + P=driveLinkStatus(ok/""/error). Q=memo(아레나 회장/입금 — 전광판 입금자 모수 필터) + R=captainOf(아레나 회장 cohort `A1-1`, 빈값=일반). ADR-0007/0014 |

### 계약수납 v2 (02 계약수납관리)
| 식별자 | 종류 | 의미 |
|---|---|---|
| `Progress` | z.enum | 진행률: `""` / `0%` / `20%` / `40%` / `60%` / `80%` / `100%` / `중도중지`(2026-10-23 추가 — 수납 없이 끝난 진행건. 오늘 챙길 일·업무 현황 제외, 시트 미러는 빈 칸. 옛 값 그대로 통과) |
| `HALTED_PROGRESS` | const | `"중도중지"` — 비교용 상수(`isHaltedSlot`) |
| `WAITING_PROGRESS` | const | `"조건 대기"`(2026-10-23) — 조건이 풀리길 기다리는 진행건. 슬롯 `대기사유`(한 줄)·`대기기간`(`단기`=2개월 내, 진행 중·오늘 챙길 일 맨 뒤 / `장기`=3개월 이상, 중도중지처럼 오늘 챙길 일 제외, 없으면 단기). 판정: `isWaitingSlot`·`waitTermOf`·`isShortWaitSlot`·`isLongWaitSlot`(contract-slots) |
| `PaymentSlot` | z.object | 분할 수납 1슬롯. 기존 필드에 `진행상품`을 추가한다. 기존 시트의 고정 열은 그대로 두고 Postgres `sheet_rows.payload` JSONB에 필드명으로 저장한다. 2026-10-23: 선택 필드 `대기사유?: string`·`대기기간?: "단기" \| "장기"`(조건 대기 전용, 옛 기록엔 없음 — 시트 열 없음). |
| `ContractPayment` | z.object | 1계약 row. 기존 필드에 `계약비고`를 추가한다. `진행상품`과 함께 JSONB 확장 필드로 저장해 기존 시트 열과 과거 행을 변경하지 않는다. `플러그이관`은 과거 호환 필드로만 읽고 새 UI·완료 집계에서는 제외한다. 2026-10-23: 선택 필드 `관리상태?: "진행" \| "장기관리"`(업체 상태 직접 지정, 없으면 자동)·`관리상태진행건?: number[]`(직접 장기관리로 보낼 때 진행 중이던 진행건 번호 — 그 밖의 진행건이 진행 중이 되면 저절로 진행). 둘 다 JSONB 확장(`USER_AREA_KEYS`), 시트 열 없음. 판정 정본 = `lib/analytics/long-term.ts`(`companyStage`·`isLongTermContract`·`slotKeepsCompanyActive`). 2026-10-31: 선택 필드 `추가진행?: PaymentSlot[]` — 진행 4번부터(번호 = 4 + 배열 순서, 개수 제한 없음). JSONB 확장(`USER_AREA_KEYS`), 시트 열 없음(시트 백업은 1~3만). 번호로 읽고 쓰기·합계·매출은 `lib/analytics/contract-slots.ts`(`slotsOf`·`slotOf`·`withSlot`·`withoutSlot`·`slotTotals`)와 `periodRevenue` 정본. 시트를 정본으로 읽는 기수는 저장을 막는다(`patchContractPayment`). Todo `slot` 은 1 이상의 정수(4번부터 추가진행). 2026-12-17: `계약비고`(실무/수납 「계약 메모」)와 연결 미팅 `계약조건`(일정·계약 「메모」)은 한 메모 — 어느 쪽을 고쳐도 다른 쪽을 같은 글로 맞춘다(DB 기수만, 정본 `lib/service/contract-memo-sync.ts`). 새 계약은 미팅 메모를 싣고 만든다. 목록 응답(GET /api/contract-payment)은 계약비고가 빈 연결 계약에 읽기 전용 `계약조건` 을 함께 싣는다. 빈 계약 메모 저장은 미팅 메모를 지우지 않는다. |
| `isTerminatedContract` | function | 해지 판정 단일 결정점 — `해지일` 존재 = 해지. 클라·서버 공용 (contract-termination) |
| `TERMINATED_IN_CONTRACT_COUNT` | const | 해지 계약의 건수 포함 여부 (기본 `false` = 제외 + "해지 N건" 별도 표시. belie 미확정 — 정책 변경 시 이 상수만) |

### 실무투두 (05 실무투두 · Scope 2 신설 · ADR-0006)

계약·진행건 번호가 있는 할 일은 캘린더 표시가 꺼져 있고 시각이 비어 있을 때 예정일자를 빈 문자열로 둘 수 있다. 미정인 일은 달력과 기한 집계에 넣지 않는다. 일반 일정과 한 일 기록은 날짜가 필수다. 완료 결과는 300자까지 수정할 수 있다.

| 식별자 | 종류 | 의미 |
|---|---|---|
| `TodoType` | z.enum | 실무투두 종류 4: `기타` / `미팅` / `전화` / `메시지` (캘린더 type 아이콘) |
| `TodoRecordKind` | z.enum | 기록 의미: `todo`(할 일) / `history`(한 일). 기존 행 기본값은 `todo`. |
| `Todo` | z.object | (계약×기관) 실무 기록. `기록종류=todo|history`를 추가한다. 시트 A~N은 기존 본문, O는 gcal 이벤트 ID로 보존하고 P에 기록종류를 저장한다. 기존 P 빈값은 `todo`로 읽는다. `slot`(1 이상 정수|null, Q — 2026-10-31 전에는 1·2·3)은 진행건 번호 — 새 기록은 번호로, null 인 옛 기록은 기관 이름으로 진행건을 추정한다(2026-10-23). `result`(string, R)는 완료한 할 일의 결과 한 줄 — 없거나 null 인 옛 데이터는 빈값으로 읽는다(2026-10-23). `prevId`(string, S)는 「+ 다음」으로 이어 만든 할 일의 원래 기록 id — 빈값 = 연결 없음, 화면 표시 없음(2026-10-23). 캘린더는 04 미팅 + 05 기록을 합쳐 표시한다. `gcalSource?`({eventId, updated}, 2026-11-21 gcal-import)는 구글 캘린더에서 가져온 일반 일정의 원본 표시 — DB 정본에만(시트 열 없음), 있으면 앱이 구글로 다시 올리지 않는다(`gcal-sync.todoToInput`=null). `종료시각?`(HH:MM|"", 2026-12-13 gcal 개선 2b)은 일반 일정이 끝나는 시각 — 빈값·없음·시작보다 이르면 1시간으로 본다. DB 정본에만(시트 열 없음), 구글에서 가져올 때 같은 날 끝 시각도 여기에. |

### 새소식 (레지스트리 updates·notices 탭 · announcement-popup §1)
| 식별자 | 종류 | 의미 |
|---|---|---|
| `UpdateItem` | z.object | 배포 시 자동 수집된 업데이트 1행 (updates A~H). 키 `pr`(번호, 멱등 가드). `titleUser`=수강생용 한 줄(커밋 `Changelog:` 줄), `visible` 기본 feat·fix=TRUE, `anchor`=앱 내 NEW 앵커 키(H, new-feature-highlight §1) |
| `NoticeAudience` | z.enum | 공지 대상 3: `all` / `arena`(cohort 라벨 `A` 접두) / `regular` |
| `NoticeDisplayMode` | z.enum | 노출 빈도 3: `once` / `daily` / `always` — 2026-12-08부터 자동 팝업은 이 값과 무관하게 공지를 한 번 닫으면 다시 안 띄움(값은 보존) |
| `Notice` | z.object | 운영자 공지 1행 (notices A~K). MD 본문(sanitize 후 렌더), 기간 start~end(빈값 무제한), pinned/active |

### DB관리 (03 DB관리)
| 식별자 | 종류 | 의미 |
|---|---|---|
| `DBPurchase` | z.object | 매입DB raw row (B~G, F=부가세여부 boolean. 주문금액=개당단가×개수 계산값) |
| `DBProduction` | z.object | 직접생산 raw row (I~O, 시작일·종료일 분리, N=부가세여부. 개당단가=예산÷개수 계산값, 생산개수 빈=생산중) |
| `DBBanner` | z.object | 현수막 raw row (P~V, U=부가세여부 boolean. 주문금액=개당단가×개수 계산값) |
| `DBLead` | z.object | 콜·지·기·소 raw row (X~AD, 비용 X — 정보만) + **`발굴id?`**(DB payload 전용·시트 컬럼 없음, lead-chain §4-3 v2 — 발굴↔미팅 링크 키. optional 고정, default 금지=R11) |
<!-- DBBannerPost(AF:AI 게시로그) 폐기 — ADR-0025: 현수막 게시=생산은 컨택 영업관리 E 소유. -->

### 대시보드 view (코드 식별자 — `lib/types/dashboard.ts`)
| 식별자 | 종류 | 의미 |
|---|---|---|
| `DashboardKPI` | interface | 4 KPI (영업이익/이익률/총매출/총비용/누적수임비) |
| `DashboardChannelMatrix` | interface | 채널별 funnel matrix (4채널 × N단계). 6단계 확장은 별도 PR |
| `DashboardWeeklyPoint` | interface | 주차별 추이 1점 (주차/영업이익/활동량) |
| `DashboardCostBreakdown` | interface | 채널별 비용 1행 (3채널, 콜·지·기·소 제외) |
| `DashboardView` | interface | 대시보드 1회 read 응답 (KPI + Matrix + Weekly + Cost + `contractChannels?`) |
| `DashboardContractChannel` | interface | 계약 행 → 연결 미팅 채널 `{ key, channel: Channel \| null }` (2026-10-12 #7, 영업이익 상세 채널 표). key = `contractChannelKey` |

## API 엔드포인트 (예정)

```
GET  /api/daily/:date                    → DailyView (01 영업관리 탭 읽기)
POST /api/daily/:date                    → 채널 4지표 + 실적 저장 (01 영업관리!E~H, Q~T)
POST /api/meeting                        → 미팅 1건 추가 (04 업체관리 탭 append)
PATCH /api/meeting/:id                   → 미팅 상태/계약/수임비/사유/계약조건 업데이트
                                           (04 업체관리!J, K, L, M, P)
POST /api/meeting/:id/action             → 4가지 액션 (contract/done/reschedule/cancel)
                                           reschedule는 새 행 자동 생성
GET /api/meetings?date=YYYY-MM-DD&dateType=reservation|meeting → 미팅 조회
GET  /api/dashboard                      → DashboardView (대시보드 탭 1회 batchGet 후 매핑)
GET  /api/summary                        → 상단 요약 (대시보드 사용)
GET  /api/schedule                       → 수강시작일/수료일 + 주차 정보
```

> ⚠️ **변경**: `/api/payment` 엔드포인트 **제거**. 수납은 `/api/daily/:date`의 `revenue` 필드로 통합.

## 프론트 데이터 흐름

```
[웹 컨택관리 / 일정·계약 탭]
        ↓
[04 업체관리(앱자동작성용)] ↔ lib/repo/sheets.ts ↔ lib/service/meeting.ts ↔ /api/meeting ↔ React Query
        ↓ (시트 수식 자동 집계)
[01 영업관리 I~P]                                  ← 채널 4지표(E~H) 직접 쓰기
                                                  ← 실적(Q~T) 직접 쓰기 ⭐
        ↓ (시트 수식)  
[대시보드(자동작성)] ← 읽기 전용
```

### 주요 변경사항
- **웹 쓰기**: `04 업체관리` (미팅) + `01 영업관리` E~H·Q~T (4지표·실적)
- **수식 집계**: 영업관리 I~P 전체 ← 04 업체관리
- **캐시 키**: `['meetings', date]`, `['daily', date]` 분리
- **무결성**: 1미팅=1행으로 개별 편집 가능
- **상태 5개**: 예약/계약/완료/변경/취소
- **수납**: 별도 탭/모델 없음. 영업관리 일별 통합

## 후속 로드맵 (MVP 이후)

### 02 계약관리 탭 연동 (Phase 2)
- 계약 사후 서류 체크리스트 (위임장, 신분증, 인감증명 등)
- 영업관리에서 계약 상태인 미팅을 자동으로 02 계약관리에 행 추가
- 앱 5탭 중 어디에 진입점 둘지 미결정 (일정·계약 탭 내 하위 뷰? 새 탭?)

### 03 DB관리 탭 연동 (Phase 2)
- 채널별 raw 매입/생산 log
- 앱의 DB관리 탭(현재 UI만 있음)이 이 시트와 연동
- 매입 단가/일자, 생산 채널별 단위 등 raw level 추적

> 💡 위 두 기능은 MVP 종료 후 사용자 피드백 + 데이터 축적 패턴 보고 설계.

---

## 변경 이력

| 날짜 | 변경 내용 | 출처 |
|---|---|---|
| 2026-04-21 | 초기 작성 (`상태` enum 3개) | — |
| 2026-04-27 (v1) | 상태 enum 5개로 확장 / M=미팅결과 / P=계약조건 신설 | HTML 분석 |
| 2026-04-27 (v2) | 영업관리!M: 미팅사유 자동 집계 / 표시문자열 콤마 / Q열 합성 | 사용자 룰 정리 |
| 2026-04-27 (v3) | A 컬럼 없음 명시 / 컬럼 표기 `탭!컬럼` 통일 / 자유 메모 MVP 제외 | 클로드코드 검증 1차 |
| **2026-04-27 (v4)** | **수납관리 탭 폐기 → `01 영업관리!Q~T` 통합** (PaymentRow 제거, /api/payment 제거) | 클로드코드 검증 2차 #8 |
| **2026-04-27 (v4)** | **회고노트 탭 모든 언급 제거** (실제 시트에 없음, 시안에도 없음) | 클로드코드 검증 2차 #9 |
| **2026-04-27 (v4)** | **실제 시트 탭 이름 그대로 사용**: `대시보드(자동작성)`, `01 영업관리`, `04 업체관리(앱자동작성용)` | 클로드코드 검증 2차 #10 |
| **2026-04-27 (v4)** | **02·03 탭 명시**: MVP 미사용 + 후속 로드맵 섹션 신설 | 클로드코드 검증 2차 #10 |
| **2026-04-27 (v4)** | `DailyEntry`에 `revenue: DailyRevenue` 필드 추가 (실적 통합) | 클로드코드 검증 2차 #8 |

## 미해결 / 후속 결정 필요 (TODO)

- [ ] `04 업체관리!K` 컬럼은 `J="계약"`과 의미 중복 — 향후 deprecation 검토
- [ ] revertToReserved 시 `04 업체관리!M`의 사유 보존 여부 — 현재는 보존(이력 유지) 가정
- [x] ~~자유 메모(특이사항) 컬럼~~ → **MVP 스코프 제외 결정** (2026-04-27)
- [ ] **02 계약관리** 탭 연동 시 진입점 위치 (앱 어느 탭의 어느 뷰?) — Phase 2
- [ ] **03 DB관리** 탭 연동 시 입력 폼 설계 — Phase 2 (현재 앱 DB관리 탭은 UI만 있음)

## Trainer recruitment (#956)
Trainer qualification is independent of enrollment: `trainer_qualifications` keyed by normalized email, status pending/active/rejected/revoked/cancelled, department T/관리. A projected sheetless trainer row coexists with the original student row; CRM reads/writes select the original student enrollment. Revocation/cancellation tombstones suppress legacy trainer rows.
`trainer_invitations` stores SHA-256 token hashes only, designated recipient, seven-day expiry, issuer and acceptance/revocation audit. All per-recipient mutations share a transaction advisory lock. Acceptance retries are idempotent only while qualification remains active. Pending-only cancellation cannot demote an approved trainer.

### ADR-0032 기간 정책
숫자 10기 이후 과정·누적 통계·차트는 12주다. 수강 종료일과 총회일을 분리한다. 기존 기록과 시트 물리 10주 상한은 보존하며 주간목표와 11~12주 기록은 DB를 사용한다. 상세: docs/decisions/0032-twelve-week-courses.md.

### 일반 입력 자동저장 (2026-09-23)
- 기존 수정은 기존 API와 대상 식별자를 유지한다. 주간목표 공개/내부 기록은 각각 revision을 검사하며 자동 클립보드 복사는 하지 않는다.
- 신규 DB 입력은 `Idempotency-Key` UUID를 같은 초안의 재시도에 재사용한다. `sheet_rows`의 별도 `db_idem` 탭이 요청 지문과 물리 행 예약을 보관한다. 기존 DB 기록 탭/수식/조회 스키마는 유지한다. 미완료 예약 행은 다른 신규 입력이 재사용하지 않는다. 예약 수명 정리는 이번 범위에 포함하지 않는다.
- 단건 비용은 서버가 최초 요청 지문을 `expense_entry_idempotency`에 보관한다. 최초 사용 시 트랜잭션 안에서 테이블 생성, RLS 활성화, PUBLIC/anon/authenticated 권한 회수를 함께 수행한다. 사용자 공개 정책은 없으며 서버 DB 경로만 사용한다. 기존 비용 백필/변경은 없다.
- 신규 할 일의 `operationId`는 동일 범위·동일 내용 재시도를 1행으로 수렴시킨다. 멱등 저장이 불가능한 경로에서는 키를 무시하지 않고 쓰기 전에 실패한다.
- 비용 원장의 `one_time` 응답은 `originalAmountWon`(원본 전액)을 추가로 제공한다. `amountWon`은 선택 범위에서 인식한 비용이므로 수정 원금으로 사용하지 않는다. 구형 응답의 부분 인식 항목은 원본 전액이 없으면 금액 편집을 막는다.
- 메모리 초안은 탭 종료 후 복원을 보장하지 않는다. 공지/업데이트 초안은 계정·편집 슬롯별 sessionStorage에 보존하며 게시 버튼은 유지한다.

## DB관리시트 저장 계약 (2026-10-11)
- `DbSheetDate`: 실제 달력 날짜를 검증하는 ISO 날짜. `DbSheetResult`: 미컨택·부재·단순거절·재통화·컨택진행·상담 후 거절.
- `DbSheetLeadInput`: 원본 DB정보와 유입일·공급처 유형(`Channel` 4종: 매입DB/직접생산/현수막/콜·지·기·소)·공급처 이름. `DbSheetContact`: 상담일·상담메모·확인된 CompanyInfo·미팅 초안. 원본과 확인 정보는 서로 덮어쓰지 않는다.
- `DbSheetLead`: 서버 revision·최초상담일·현재상태·원본 meetingId·조회용 effectiveMeetingId. 조회용 `contractRow`(연결된 살아 있는 계약의 실무/수납 행, 2026-10-25 — 「진행 단계」 바로가기, 저장 안 함). `0008_db_sheet.sql`의 leads/contacts/imports/history는 spreadsheet_id별 격리, 브라우저 역할 권한 회수와 RLS 적용.
- 유입일에 유입 1건, 메타는 직접생산(생산에도 반영). 컨택진행/상담 후 거절은 업체×날짜마다 1건, 부재·단순거절·재통화는 상담 실적에서 제외. 미팅 예약은 같은 트랜잭션에서 상담/미팅/카운트를 기록한다.
- 자동 집계 기여분을 기존 일일 수동 카운트와 분리해 유지한다. revision 충돌은 409. batch UUID와 내용 해시로 재전송 중복을 막고 변경 이력을 보존한다.
- 현재상태는 연결 미팅과 계약/수납 정본에서 조회한다. 실무 슬롯 상태가 다르면 고유 상태를 함께 표시하여 부분 수납을 전체 완료로 오인하지 않게 한다.


### DB관리시트 공급처 집계용 응답 투영 (2026-10-13)
DbSheetFunnelStep = 유입 | 연락 | 상담 | 미팅 | 계약. DbSheetLead.funnel은 서버 응답에서만 계산하는 선택 필드로 저장 payload/이력에서 제거한다. 입력 스키마·DB 테이블 변경 없음.
DB_SHEET_MEETING_STAGE와 DB_SHEET_MEETING_DELETED를 서비스·저장소에서 공유한다. 유효한 연결 계약이 있으면 계약, 해지/숨김 계약뿐이면 미팅, 예약/변경/완료는 미팅, 실적 대상 상담 이력(hasQualifiedContact)이 있으면 상담, 미컨택 이외 결과는 연락, 나머지는 유입이다.
저장 응답도 effectiveMeetingId/meetingLineageIds를 유지해 변경된 미팅에 연결된 계약을 동일하게 투영한다. 공급처 집계는 각 리드의 최고 단계를 누적해 상담·미팅·계약 건수를 센다. 대시보드의 일자별 수동 합산과 별개이다.


### DB관리시트 후속 연락 메타 · 2026-10-13
- DbSheetLead.followUp?: {generation:number, completedGeneration:number|null, lastContactDate:string}는 서버 소유 JSONB 메타다. 클라이언트 임의 값은 받아들이지 않는다.
- 명시적 다음 연락일 예약(scheduleNext)이 새 세대를 만들고 상담 기록 저장이 해당 세대를 완료한다. 상담일 초안 수정은 상담 완료가 아니다. 늦은 메모 자동저장이 소비된 연락일을 복원하지 않는다.
- 첫 연락은 유입 당일, 미팅 결과는 미팅 당일, 진행건 기관/다음 투두 누락은 확인 가능한 계약/활동일부터 처리 대상. 미래 7일 분리·날짜 불명은 밀림(옛 「경과」)으로 추정하지 않는다.
- 미팅 후속 조회는 인증된 StudentViewContext와 기존 데이터 소스 선택/Sheets 대체 읽기를 유지하며 지난 예약에 30일 하한을 두지 않는다. 개인정보는 테스트/로그에 기록하지 않는다.

### DB관리시트 기록 범위·반영 증거 (2026-10-15)
- `DbSheetRecording` = {inflow:boolean, activities:boolean}. 새 등록 기본 모두 true. 유입 제외 또는 전체 제외를 저장한다. 기존 행의 생략 필드는 기존 집계 의미를 보존한다.
- `DbSheetLead.inflowStatus`는 실제 서버 기여 증거의 두 상태 투영: recorded(반영,count1)/excluded(미반영,count0), date/channel. `_recorded.inflow`가 정본이며 `recording.inflow`는 향후 정책이라 OFF만으로 기여 취소를 뜻하지 않는다. 생성 유입+1 및 저장 시 ON 정책의 기여 확정 불변식에 따라 `_recorded`가 없고 정책이 누락/true인 legacy는 ON으로 읽기 투영하고, rev1 이력 부재만으로 제3상태를 만들지 않는다(조회 시 원장수정·백필0). 기여 누락+OFF 정책, 명시 모순·오염은 엄격 조회/변경에서 오류로 거부한다. 목록만 순수 행별 투영의 `DbSheetOperationBlocked`를 격리해 그 행의 stale 값 포함 inflowStatus를 생략하고 UI 명시 오류/write0로 표시하며 정상 행은 유지한다(SQL/권한/전체 읽기·다른 오류는 전파). `_recorded`는 서버 소유 JSONB 증거로 입력 스키마가 받지 않아 사용자가 보낸 원장은 반영하지 않는다.
- 사후 ON은 실제 저장된 상담/미팅 기록에만 적용, 이미 반영한 항목을 재가산하지 않는다. OFF/범위 축소는 이미 반영된 기여를 차감하지 않는다. 날짜/채널 변경·영구삭제는 실제 자동 기여만 이동/제거한다.
- 유입·컨택 수동 숫자는 유지. 예약수는 기존 ADR-0010의 실제 미팅 정본 재계산을 유지하되 DB관리시트에서 기록 제외한 미팅은 세지 않는다. 예약수의 수동 baseline이라는 새 정책은 만들지 않는다.
- 삭제/사후반영 미리보기는 인증 사용자·revision 기준으로 서버 계산. 영구삭제 실행은 다시 검증하며 활성 미팅·계약·복합 계보 연결 건은 차단한다. 배포 시 과거 데이터 일괄 삭제·복원·백필하지 않는다.
- 기존 `sheet_rows`와 `db_sheet_*` JSONB를 사용한다. 단순 삭제 미팅은 `_cleared:false`로 같은 ID 복원 후 예약 재계산·기존 비동기 미러/캘린더 수렴을 호출한다. 계약/계보가 있는 복합 미팅은 부분 복원하지 않는다.

- 예약 반영 증거는 미팅ID별 `meetingIds`로 저장한다. 활동OFF 전 이미 반영한 ID는 보존하고 이후 신규 후속 미팅은 제외한다. 증거 변경은 같은 tenant 잠금 안에서 revision·history도 갱신한다. 삭제한 DB의 미팅은 삭제용 tombstone을 남기고 `_dbSheetLeadDeleted`로 재복원을 차단하여 시트·캘린더 미러가 정리될 근거를 보존한다.

### DB관리시트 최초상담일 · 2026-10-15
- first는 단순거절·재통화·컨택진행·상담 후 거절을 처음 기록할 때 선택한 컨택일로 자동 설정한다. 미컨택·부재는 시작하지 않는다. 이후 과거일 재기록·미팅등록에도 기존 first를 보존한다.
- hasQualifiedContact?:boolean는 서버 소유 JSONB 메타다. db_sheet_contacts.qualified 이력 존재로 결정하며 일반 입력으로 변경할 수 없다. 새 리드는 false, qualified 상담 이후 true를 유지한다.
- STEP 2 컨택진행은 기존처럼 컨택진행·상담 후 거절만 업체/일자별 1건이다. 활동 기록 OFF여도 상담 이력 메타는 유지하되 집계 기여는 추가하지 않는다.
- 공급처 성과의 상담은 hasQualifiedContact로 판정한다. 해당 필드가 없는 기존 버전은 당시 qualified만 기록하던 first를 호환 기준으로 사용한다. 운영 백필·스키마 migration 없음.


### DB관리시트 컨택결과 규칙 (2026-10-23, `lib/types/db-sheet.ts`)
- `dbSheetResultLabel`: 저장값은 그대로, 화면 이름만 바꾼다 — 컨택진행→「미팅예약」, 상담 후 거절→「컨택완료」, AS예정→「AS신청」. 선택지·필터·모바일 카드·대시보드 할 일 문구가 함께 쓴다. 재통화의 이름과 STEP 2 집계 기준은 유지한다.
- DB관리 「계약업체」 칩은 서버가 투영한 `funnel === "계약"`으로 목록만 거른다. 이름·컨택결과·작업상태 문구는 계약 판정에 사용하지 않는다.
- `DbSheetManualStage`(장기관리·진행종료·DB컨택중, 2026-10-23) + `isDbSheetParkedStage`: 사용자가 DB정보에서 직접 정하는 현재상태. 리드 data 의 선택 필드 `manualStage`(옛 행엔 없음 = 자동 계산). `stage` 명령으로만 바뀌고 일반 저장은 보존, 새 컨택결과 기록·미팅 등록은 지운다. 미팅 연결 행은 거부. 장기관리·진행종료는 오늘 챙길 일(첫 연락·다시 연락)에서 빠진다. 상태 필터 칩 「장기관리」는 결과가 아니라 현재상태로 거른다.
- `DbSheetAbsence`({date, hour 8~21}, 2026-10-23) + `DB_SHEET_CALL_HOURS` · `dbSheetAbsenceHint`: 리드 data 선택 필드 `absences`(부재 기록, 날짜·시각 중복 없이 정렬, 최근 60줄). `absence` 명령(`remove` 로 빼기 · `replace` 로 이미 저장한 부재의 시각 고치기 = 그 줄을 빼고 새 줄을 넣는 일을 한 번에, 뺄 줄이 없으면 null, 다음 연락일은 그대로)과 `contact` 명령의 선택 값 `hour` 로만 바뀌고 컨택결과·STEP 2 실적은 그대로.
- 부재의 건 시각(2026-12-26): `contact` 명령의 선택 값 `hour`(정수 0~23). 결과가 「부재」이고 8~21시면 같은 거래 안에서 `absences` 에 그 기록일·시각을 한 번 더한다. 그 밖의 시각·다른 결과는 `hour` 없이 결과만 저장한 것과 같다. 직접 고른 다음 연락일은 바뀌지 않는다. 화면은 `hourKST()`(`lib/util/week.ts`, 한국 시각)를 `dbSheetCallHour`(8~21시가 아니면 null)로 걸러 보내고, 서버는 시각을 대신 채우지 않는다 — 통화 정리·Claude 연결·옛 화면이 보낸 저장은 건 시각을 알 수 없다.
- 미팅 연결(2026-10-23): `link-meeting`(meetingId uuid) / `unlink-meeting` 명령 + 리드 data 선택 필드 `linkedExisting`(=「연결」로 붙인 STEP 2 미팅). 연결은 `meetingId` 만 채우고 미팅 날짜·결과·STEP 2·3 실적은 안 바꾼다(실적은 미팅 기록에서 센다). 이미 다른 DB 에 연결된 미팅·취소/삭제된 미팅·uuid 아닌 옛 id 는 거부/후보 제외. `linkedExisting` 이 아닌 미팅(DB관리시트에서 직접 등록)은 풀 수 없다. `normalizeDbSheetCompany`·`isSimilarDbSheetCompany` 로 후보를 고른다.
  - 2026-12-27: 저장된 결과가 「미컨택」이면 목록은 읽을 때만 `컨택진행`(미팅예약)으로 보인다(2026-10-26). 저장 명령의 답도 같은 투영(`shown`)을 거쳐 새로고침한 목록과 같다. 투영한 결과는 저장하지 않으므로 연결을 풀면 원래 결과로 돌아온다.
- 유형 바꾸기(2026-12-07, ADR-0040 후속): `channel` 명령(id·revision·channel=`Channel`) — 미팅이 잡힌 DB 도. 한 거래(테넌트 잠금)로 DB 한 줄 유형, 이어진 미팅(`previousMeetingId` 계보, 지운 행 제외) `payload.channel`, 이 DB 의 유입·컨택 기여분(생산=유입 채널은 생산 포함)을 옛 유형에서 새 유형으로 옮기고, 옮긴 미팅의 예약일마다 두 유형의 `meetingReservation` 을 카드 수로 다시 센다(ADR-0010). 같은 유형이면 변화 없음. 시트·캘린더는 옮긴 일별 칸·미팅마다 비동기 미러. 일반 `save` 는 여전히 미팅이 연결된 DB 의 유형 변경을 거절한다. migration 없음.
- `dbSheetContactStage` + `DB_SHEET_CONTACT_STAGES`(미컨택·DB컨택중·상담 중·장기관리·진행종료; manualStage 가 있으면 그것): 미팅 없는 행의 현재상태. AS신청→진행종료, 실적 상담 이력→상담 중, 단순거절·재통화→DB컨택중, 그 외 미컨택. 미팅·계약 단계는 그대로. 저장 때 계산하고, 목록 읽기 때도 다시 계산해 예전 행을 고친다(저장값 일괄 수정 없음).
- `autoDbSheetNextContact`: 부재 기록 시 다음 연락일이 비어 있으면 내일(KST)로 잡고 새 예약 세대(generation+1)로 남긴다. 이미 있는 날짜는 바꾸지 않는다.

### DB관리시트 편의 입력 (2026-10-17)
- DbSheetResult에 `AS예정`: qualified 상담집계 제외, 최초상담일 자동생성 제외. 과거 qualified 상담 기여는 보존.
- DbSheetLeadInput의 optional `asReceived`(boolean), `asNote`(최대20,000자): db_sheet_leads JSONB에 저장. 구버전 클라이언트에서 생략하면 기존값 유지.
- DbSheetLead의 서버 소유 `firstManual`: 명시 최초상담일 편집/비우기 뒤 자동 날짜 덮어쓰기 방지. 클라이언트 save input에서는 받지 않음.
  - 2026-10-23 개정: 날짜를 **넣은** 직접 입력만 잠근다. 빈 값(비우기·칸을 눌렀다 떼기)은 `firstManual=false` 로 저장하고, 옛 `firstManual=true·first=""` 도 자동으로 본다(`nextDbSheetFirstContact`).
  - 2026-11-01 `firstCleared`(서버 소유): 날짜가 있던 최초상담일을 직접 비우면 true — 읽기 보정(`backfillDbSheetDates`)이 컨택 기록으로 다시 채우지 않는다. 날짜를 다시 넣으면 지운다. 새 상담 컨택 기록은 여전히 그 날짜로 채운다.
- `first-date` 명령: id/revision/first(날짜 또는 빈값), 실제 상담 이력/집계는 변경하지 않음.
- `inflow-preview`, `inflow`: id/revision/inflow(boolean). 기존 tenant/revision·트랜잭션 잠금 아래 해당 날짜·채널의 실제 DB 기여 수와 `_dbSheetInflow`를 exact 대조하고, 전후 전체/DB 수의 안전 정수·비음수 및 직접생산 합계 일치를 확인한 뒤 해당 한 건만 증감한다. 수동분(전체−DB 기여)·기존 상담/미팅 기여를 보존하며, 양수인데 생산값이 없거나 기여/합계가 모순되면 preview/저장 모두 거부한다(없는 0 baseline은 허용). 이력 부재만으로 정상 legacy를 잠그지 않으며, 연결 복구/고객 백필/집계 조정은 수행하지 않는다. 기존 `recording`은 사후 활동반영 정책을 유지하고 삭제 안전 가드는 별도 보존한다.
- 별도 테이블·migration·백필 없음. 기존 tenant-scoped 트랜잭션/리비전/이력 저장을 사용.

## 웹 푸시 알림 (2026-10-22, `lib/types/push.ts` · migration 0009)
- `PushPreferences`: enabled · morningEnabled/`MorningTime`(07:00~11:00, 15분) · eveningEnabled/`EveningTime`(17:00~21:00, 15분) · weekdays(요일 비트 월=1…일=64, 기본 31=평일) · kinds(`PushContentKind`[] = overdue·today·meeting·initial·recontact·stalled·seed — seed = 0건 아침의 「오늘의 씨앗」, 2026-10-24) · showCompanyNames(기본 true, belie 결정). 기본값 `DEFAULT_PUSH_PREFERENCES`(아침 08:45, 저녁 18:00). 저장 = `push_preferences`(email PK).
- 미리 알림(2026-10-26): `remindersEnabled`(기본 true) · `meetingLeadMinutes`(30·60·120, 기본 60) · `reminderKinds`(`ReminderKind`[] = meeting_before·todo_before·absence_retry). 발송 기록 slot `reminder`, 사람마다 하루 6건. absence_retry 는 같은 시각(오전 10시·오후 3시)에 걸 업체를 한 번으로 묶고(키 `absence_retry:<시각>`), 대시보드에서 다시 연락할 대상이 아닌 업체(장기관리·진행종료·계약·해지·미팅 연결)는 뺀다. 그날 남은 미팅·할 일 알림 자리는 비워 두고 보낸다(2026-12-26).
- `PushSubscriptionInput`: 브라우저 PushSubscription(endpoint https, keys.p256dh/auth) + `PushPlatform`(android·ios_pwa·desktop·other) + browser 라벨. 저장 = `push_subscriptions`(endpoint unique, 404/410 또는 연속 5회 실패 시 disabled_at).
- `PushDevice`: 설정 화면 기기 목록 투영(id·platform·browser·createdAt·lastSuccessAt·endpointTail = endpoint 끝 16자, 이 브라우저 식별용).
- `push_deliveries`: idempotency_key `<email>:<KST 날짜>:<morning|evening|test[:n]>` unique로 한 번만 발송. message_id·item_count·status(pending·sent·skipped_zero·failed)·opened_at(알림 탭 출처 꼬리표)만 저장하고 **문구 원문·업체명은 저장하지 않는다.**
- 사용자 키는 로그인 email(소문자). 관리자 보기 전환(impersonation)과 무관하게 본인 것만 다룬다.

## 비서 사서함 (2026-10-26, `lib/types/push-report.ts` · migration 0013)
- `DailyReport` = slot(`ReportSlot` morning|evening) · localDate · sentAt(HH:MM) · headline · sections(`ReportSection`[] = key(`ReportSectionKey` contact·meeting·work·missed·left·tomorrow) · title · items).
- `ReportItem` = key · label(업체) · detail(할 일/장소) · badge · href + 선택 tag(연락 결과) · time(미팅 HH:MM) · overdueDays.
- `InboxEntry` = id · slot · localDate · sentAt · headline · readAt · counts(구역별 건수) / `InboxReport` = InboxEntry + sections.
- 표 `push_reports`: (email, slot, local_date) unique · sections jsonb · item_count(0 = 만들었지만 보일 것 없음) · read_at. 90일 보관.

## 오류신고 (2026-10-25, `lib/types/bug-report.ts` · 표 `bug_reports` 런타임 생성)
- `BugReportInput` = 문제 종류(`BugReportCategory` = `BUG_REPORT_CATEGORIES` 6개) · 설명(≤2000자) · 그림(JPEG/PNG data URL ≤3MB, 빈 값 허용) · 요청 본문 전체 ≤`BUG_REPORT_BODY_MAX`(3.5MB, 넘으면 API 가 다 읽기 전에 413) · 맥락 `BugReportContext`(화면 주소·제목·화면 크기·브라우저·재생 링크·최근 오류 ≤10·그림 출처 `captureMethod` tab|upload|none·표시 수).
- 표 `public.bug_reports`: id · created_at · email · name · cohort · category · body · image · context(jsonb) · status(`new`|`checking`|`done`, 기본 new). `lib/repo/db/bug-reports.ts` 가 처음 쓸 때 만든다. 운영 DB 에만 저장, 관리자만 열람(2단계 화면).


## 정책자금뉴스 공고 피드 (2026-10-26, `lib/types/policy-news.ts`)

- `PolicyNewsRow`: VPS `xlsx_to_rows` 줄(한국어 칸 이름, 모르는 칸 통과·빠진 칸 빈 글). `PolicyNewsDay`(schema 1 · date · rows) · `PolicyNewsIndex`(schema 1 · dates). 계약 = `docs/domains/policy-news-feed.md`. 저장 없음(읽기 전용, 30분 캐시).

- `DbSheetTrashItem`(2026-10-26, `lib/types/db-sheet.ts`): 휴지통 한 줄 요약(id·업체·대표·전화·유형·공급처·유입일·deletedAt). 보관본 = `sheet_rows`(tab `db_sheet_trash`, row_key = DB id, mirror_pending=false — 시트 미러 아님) payload `{lead, contacts, history, deletedAt}`.

## 맞춤검색엔진 (2026-11-30, `lib/types/research.ts`)

- `ResearchQuery`: 검색 조건 — company · bizNo · sido · sigungu · industry(대분류) · industryText(업종 종목) · item(아이템 = 업체정보 주생산품목, 있으면 업계 동향 뉴스 검색어) · sales · credit · `ResearchEntity`(""·개인·법인) · keywords(최대 8, AND) · profile(DB에서 불러온 업체정보 중 공고 판정용 글 — 주민등록번호는 넣지 않고 출생 연도만). `ResearchRequest` = { `ResearchFetch`(business · companyNews · industryNews · policyNews · costNews · riskNews · opinionNews · regionNews · grants), query }. 주제 칸 키 = `RESEARCH_NEWS_TOPICS`(policyNews·costNews·riskNews·opinionNews, 찾는 말·고르는 말은 `lib/config/research.ts` NEWS_TOPICS).
- 결과(저장 없음): 사업자정보 = 국세청 상태 + `ResearchWorkplace`(국민연금 가입 사업장: 이름·개인/법인·업종·가입자 수·등록일·주소·가입 여부·자료 월) 목록 + `ResearchLink`(사람인·잡코리아 검색 바로가기) — 사업자번호 웹문서(`ResearchWebItem`)는 2026-12-03 뺐다. 뉴스 = `ResearchNewsItem`(제목·출처 도메인·날짜·요약·원문), 모든 뉴스 칸에서 언론사만 다른 같은 사건(제목 두 글자 묶음 겹침 ≥ `NEWS_SAME_STORY`, 또는 `NEWS_NEAR_DAYS` 일 안에서 검색어를 뺀 겹침 ≥ `NEWS_SAME_STORY_NEAR`·같은 숫자)은 하나만, 「이 회사」 밖에서는 제목에 나라·해외·글로벌이 든 기사(`FOREIGN_TITLE`)를 뺀다. 이 회사 = 상호로 찾아 제목에 상호가 든 기사 최근 5건. 업계 동향은 정확도순 후보 100건 중 아이템(없으면 업종)이 제목 → 요약(구절 그대로)에 든 기사만 단계마다 최근 것부터, 10건이 안 되면 업종 말로 넓혀 찾은 기사를 `ResearchNewsFill`(넓힌 검색어 + 기사)로 따로 둔다. 주제 칸(정부 시각·원가 부담·위험 신호·여론·소비자)은 「업종 말 + 찾는 말」 2~3개를 정확도순 100건씩 찾아 제목에 업종 말과 고르는 말이 함께 든 기사 최근 5건, 3건이 안 되면 윗말(금속·금형… → 뿌리산업, 아니면 대분류별 말)로 같은 찾는 말을 다시 찾아 `ResearchNewsFill` 로 채운다. 지역이슈도 같은 방식(2026-12-03) — 「지역 말 + 업종 말」 정확도순 100건에서 제목에 둘 다 든 기사 최근 5건, 3건이 안 되면 「지역 + 윗말·기업·경제」로 찾아 제목에 지역 말과 윗말·지역 경제 말(`REGION_NEWS_HITS`) 하나가 든 기사를 `ResearchNewsFill` 로 채운다(옛 최신순 10건 폐지). 주제 칸과 지역이슈는 최근 1년(`RESEARCH_TOPIC_MAX_DAYS`) 기사만 고른다(2026-12-04). 공고 = `ResearchGrantList`(`ResearchGrantItem` 목록 + 키워드 빼기 전 수) × 지자체·정부·정책자금.
- 분야 하나가 키 없음·입력 없음·오류로 멈춰도 나머지는 돈다(`ResearchMiss`). 계획: `docs/plans/active/research-engine.md`.

## 트레이닝일지 (2026-10-30, `lib/types/training-log.ts`)

- `TrainingLogItem`: 노션 기수 「[○○N기] 트레이닝 일지」 DB 의 내 행 한 줄(id·title·week(제목의 N주차, 없으면 null)·createdTime). `TrainingLogDetail` = Item + `blocks: LogBlock[]`(노션 블록을 화면용으로 줄인 모양, `LogText` 글자 조각 — 굵게·기울임·취소선·밑줄·코드·링크 + 노션 색 `color`/`bg`(`LogColor` 9종)·`mention`. 블록도 `color`/`bg`, 콜아웃 `icon`/`iconUrl`, 제목 토글 `level`, 코드 `lang`, 표 `headRow`/`headCol`, 단 나눔 `columns`→`column`(`ratio`)을 가진다). `TrainingLogList` = `{status, items}` — status `ok`·`not_configured`(NOTION_TOKEN 없음)·`no_cohort`·`no_database`·`unavailable`. 저장 없음(노션 읽기 전용, 서버 5분 캐시). 소유 판정 = 레지스트리 기수·이름(서버), 계획 `docs/plans/completed/training-log-own-only.md`.

## 간편인증 서류 조회 (2026-11-09, `lib/types/simple-auth.ts` · migration 0018)
- `SimpleAuthDocKey` = biz 사업자등록증명 · vat 부가세 과세표준증명 · fs 표준재무제표증명 · tax 국세 납세증명 · localTax 지방세 납세증명(정부24) · ins 4대보험 가입자명부(공동인증서 전용) · income 소득금액증명(간편인증 전용) · closed 폐업사실증명(홈택스, 폐업 사업장만 · 간편인증 토스 제외) · taxinv 전년도 전자세금계산서(홈택스 「전자세금계산서 통합」, 공동인증서 전용 · 매출·매입 3개월씩 8번 · 사업자별 품목 포함 엑셀을 원문 자리(`simple_auth_originals.doc_key='taxinv'`)에 봉인 저장, 거래처 TOP3 요약). 목록·CODEF 경로는 `lib/config/simple-auth.ts`.
- `SimpleAuthMethod` = 간편인증 앱 6개(카카오톡·네이버·PASS·토스·삼성패스·KB모바일) + 공동인증서. `SimpleAuthStatus` = waiting(고객 승인 대기) · scraping(받는 중) · done · expired · canceled · failed(사유 error).
- `SimpleAuthField`: 업체정보 칸 후보 {key(CompanyInfo 키), value(저장 형식, 금액은 백만원), confidence, sourceWon?}. `SimpleAuthDocResult`: 서류 한 종류 {key, ok, reason?, issuedAt?, facts(화면 요약 줄), fields, hasOriginal}.
- `SimpleAuthLink` = linked{dbId, company, why: bizNo·phone·picked·created} · pick{candidates} · none · later. 연결 순서: 사업자번호 → 대표 휴대폰+비슷한 상호 → 비슷한 상호만(pick) → 없으면 새 DB(유입 반영 안 함, supplier 「간편인증」·channel 직접생산).
- `SimpleAuthBusiness`: {bizNo, name, results, link, applied}. `SimpleAuthRequest`: {id, owner, phone, method, docs, status, sentAt(ISO), deadline(ms), resends, progress, error?, businesses}.
- `SimpleAuthAddress`: 지방세용 도로명주소 {road(「세종대로 110」), detail, full}. `SimpleAuthStartSimple`(owner·birth 8자리·phone·telecom·method·docs·rrnBack?·address?·bizNos(재무제표를 사업장별로 받을 사업자번호, 최대 5 · 기본 빈 배열 · `SimpleAuthStartCert` 도 같음)) / `SimpleAuthStartCert`(owner·phone·certPfx 또는 certDer+certKey(base64)·certPassword·docs·address?) → `SimpleAuthStart`. 인증서·비밀번호·주민번호 뒷자리는 요청에만 쓰고 저장하지 않는다.
- `SimpleAuthAction` = confirm · resend · cancel · delete · link{bizNo, to db/new/later} · apply{bizNo, patch}. apply 는 받은 서류에 있는 칸(+매출기준연도)만 연결한 DB 의 `contact.ci` 에 합친다. 미팅에 연결된 DB 는 거절(미팅 화면에서).
- 표 `simple_auth_requests`(spreadsheet_id 테넌트, businesses jsonb, 90일 보관) · `simple_auth_originals`(원문 PDF base64 를 sealVault 로 봉인, 요청 삭제 시 cascade). 4대보험 가입자 성명·주민번호는 저장하지 않고 인원 수만. 흐름 `lib/service/simple-auth.ts`(진행 중 상태는 프로세스 메모리, 재시작으로 끊기면 failed), 파서 `lib/service/simple-auth-parse.ts`, CODEF `lib/repo/codef-client.ts`, API `/api/simple-auth`. 계획 [simple-auth-scraping](../plans/active/simple-auth-scraping.md).

## MCP 커넥터 (2026-12-13, `lib/types/mcp.ts` · migration 0023)
- 수강생이 Claude·ChatGPT 에 말로 시키면 STEP 1~3 에 기록. 경영일지가 OAuth 2.1 인가 서버를 겸한다([ADR-0041](../decisions/0041-mcp-connector-oauth.md)). 계획 [mcp-connector](../plans/active/mcp-connector.md).
- `McpScope` = records:read(내 DB 찾기) · records:write(STEP 1~3 기록) · offline_access(갱신 토큰). `McpClientKind` = cimd(주소형 client_id) · dcr(동적 등록).
- `McpClient`(clientId·kind·name·redirectUris·createdAt) · `McpGrant`(연결 = 한 사람 × 한 앱: id·email·clientId·scopes·lastUsedAt·revokedAt) · `TokenHash`(SHA-256 hex 64자) · `McpToken`(tokenHash·grantId·kind access|refresh·resource·expiresAt·revokedAt, **원문 칸 없음 — strict**). 수명: access 1시간 · refresh 30일 회전 · 코드 10분.
- 도구 입력: `FindCompanyInput` · `AddDbInput`(date·channel·company 필수, allowDuplicate) · `LogContactInput`(leadId·date·result=`DbSheetResult`·absenceHours 8~21·next) · `BookMeetingInput`(leadId?·company·meetingDate·time·place) · `MeetingResultInput` · `AddContractInput`(contractDate·company·fee 원, leadId? = 그 DB 업체의 미팅으로 잇기) · `AddPaymentInput`(contractRow≥3·amount≥1·paidAt) · `AddTodoInput`. 비서 1차(2026-12-15): 조회 `TodayBriefInput`(date 빈값=오늘) · `CompanyDetailInput`(leadId) · `MyStatsInput`(period week·month·custom, from·to) · `ListContractsInput`(unpaidOnly), 고치기 `UpdateCompanyInput`(leadId + 바꿀 칸만) · `DeleteCompanyInput`(leadId, confirmRevision 없으면 지울 내용만) · `RescheduleMeetingInput`(meetingId·meetingDate·time·place·reason) · `RemoveTodoInput`(todoId). 업무도구(2026-12-16, 읽기 전용): `ResearchCompanyInput`(leadId·company·bizNo 중 하나 + parts ⊂ `MCP_RESEARCH_PARTS`) · `GrantMatchesInput`(company 일부) · `PolicyNewsInput`(keyword·limit 1~30) · `TrainingLogInput`(logId 없으면 목록) · `WorkToolsInput`. 진행건·업체정보(2026-12-29)는 아래 줄. `MCP_CONFIRM_TOOLS` = 지우기(`delete_company`)만 — 두 번 부름, `MCP_DIRECT_TOOLS` = 나머지 쓰기 전부 바로 저장(미팅·결과·계약·수납 포함, 2026-12-15 D4 변경), 둘을 합친 enum `McpWriteTool`. `MCP_TOOL_STEP` 도구 → 단계.
- 보낸 칸만 바꾸는 도구 2종은 `partialInput` 으로 만든다 — 빈 글자·null = 안 보냄(지우기는 화면에서만), 모르는 칸·글 속 주민등록번호 모양(`hasIdNumber`, 서버 전용 `lib/util/id-number.ts`)은 거절. 저장한 값은 `changes`(field·label·before·after, 자동 계산은 auto)로 돌려준다.
- 한 계약의 업체정보는 세 곳에 따로 적힐 수 있다 — 실무/수납 카드(06 `company_archive`) · 이어진 미팅의 `업체정보`(DB 목록이 보여 주는 값) · DB 줄의 `contact.ci`. `add_contract` 에 leadId 를 넣어 이을 때 `mergeCompanyInfo`(`lib/service/company-info-merge.ts`: 빈칸은 서로 채우고, 다르면 나중에 적은 값, 메모는 이어 적기, 매출은 해끼리, 결산연도가 다른 재무 숫자는 안 섞음, 딸린 칸은 앞 칸이 다르게 적힌 쪽에서 안 가져옴 — 소재지→지역·대표자이름→생년월일·주민등록번호·사업자구분→과세유형 등 `FOLLOWS`)로 하나로 맞추고, 남지 않은 값은 `replaced`(field·label·kept·dropped)로 돌려준다. `update_company_info` 도 이어진 미팅에 다르게 적혀 있던 값이 바뀌면 `replaced` 를 준다.
  - `SaveProgressInput`(contractRow≥3 · slot? · institution·product·status=현황·progress=`Progress`·reason·memo · done{title·date·time} · allowDuplicate): slot 이 없으면 새 진행건(institution 필수). reason 은 조건 대기 → `대기사유`, 중도중지 → 메모. done = 기록종류 `history` 인 Todo 한 건(지난 날짜·오늘만).
  - `UpdateCompanyInfoInput`(leadId·contractRow 중 하나 + `COMPANY_INFO_FIELDS` 의 칸들 + salesBaseYear · sales[{year·total·firstHalf·secondHalf}], `lib/types/mcp-company-info.ts`): 도구 칸 이름 ↔ `CompanyInfo` 칸 ↔ 화면 라벨 ↔ 받는 모양을 한 표에 둔다. 주민등록번호·대표자생년월일·법인등록번호·커스텀은 표에 없다. `company_detail.companyInfo` 도 같은 칸 이름(적힌 칸만, 자동 계산 포함).
- 표: `mcp_clients` · `mcp_grants`(→ clients cascade) · `mcp_auth_codes`(code_hash hex64·PKCE S256 challenge 43자) · `mcp_tokens`(token_hash hex64) · `mcp_previews`(PR-4 미리보기용 — 2026-12-15 바로 저장으로 바꾼 뒤 안 씀, 표만 남음) · `mcp_writes`(저장 1건 = 1행, 도구·단계만 — 기록 내용 없음). 연결 삭제 시 아래 행 모두 cascade. 브라우저 역할 권한 회수·RLS.
- 설정(`lib/config`): `isMcpConnectorUser`(env `MCP_CONNECTOR_EMAILS`, 미설정 = 아무도 안 됨, `*` = 모두) · `isAllowedMcpRedirect`(claude.ai·ChatGPT 공식 콜백만, localhost 는 개발에서만).

## 통화 정리 (2026-10-31, `lib/types/call.ts` · migration 0014)
- `CallStatus` = dialed(DB관리시트 📞 버튼으로 전화 걸음, 녹음 전) · queued(녹음 올림) · processing(글자 변환+정리) · review(확인 대기) · confirmed(확정 저장) · failed(사유) · discarded(저장 안 하고 닫음).
- `CallSource` = audio(녹음 파일 — 안드로이드 기본 녹음, 아이폰 에이닷·익시오 내보내기) · text(통화 녹음 앱이 만든 글자를 붙여 넣음, 녹음은 외부로 안 나감). dialed 단계에서는 null.
- `CallExtraction`(코드 변환 후 값): summary(≤3줄) · memo(상담메모 초안 ≤2000) · answered(컨택 가이드 1~12번 중 답한 번호, `CallGuideQuestion`) · lead(company·owner — DB 원본 칸 제안) · company(`CallCompanyInfo` = CompanyInfo 에서 `CALL_EXCLUDED_FIELDS` 자택주소지·주민등록번호와 커스텀 JSON 을 뺀 partial, 저장 형식 값) · custom(커스텀.업체 라벨→값) · meeting(`CallMeetingDraft` meetingDate·time(15분 단위 또는 빈값)·place·reservationNote ≤500 | null) · evidence(칸 → 근거 문장). `CALL_SENSITIVE_FIELDS`(신용점수·기대출개인)는 확인 화면에서 「민감」 표시.
- `CallRecord`: id · spreadsheetId · leadId · email · status · source · calledAt(📞 누른 시각 — 상대 날짜 기준) · audioSeconds · transcript · extraction · error · attempts · createdAt · confirmedAt.
- 표 `call_records`: (spreadsheet_id, lead_id) → `db_sheet_leads` on delete cascade(DB 를 지우면 휴지통 보관본 `calls` 에 함께 담겼다가 되돌리면 같은 id 로 돌아온다 — 정리가 덜 끝난 것은 `failed` 로, 녹음 경로는 담지 않음. 휴지통을 비우면 함께 사라진다, 2026-12-26) · audio_path(변환 직후 비움) · raw(AI 원답 jsonb) · extraction jsonb · 대기열 부분 인덱스(queued·processing) · 브라우저 역할 권한 회수·RLS. 확정 전에는 DB정보·미팅·지표에 쓰지 않는다. 계획 [call-summary](../plans/active/call-summary.md).
- 흐름(`lib/service/call-summary.ts`, API `/api/calls`): 📞 → dialed · 녹음/글자 올리기 → queued(녹음은 레포 밖 임시 폴더 `lib/repo/call-audio.ts`) · 작업자(instrumentation) → processing → review·failed · 닫기 → discarded · 확정(`lib/service/call-confirm.ts`, `POST /api/calls/[id]/confirm`) → confirmed: DB관리시트 save → contact → (미팅 초안이 있으면) meeting 명령을 그대로 부른다. 변환 `lib/service/call-extract-map.ts`.
