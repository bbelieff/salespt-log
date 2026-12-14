---
slug: mcp-connector
status: active
created: 2026-12-13
worktree: .claude/worktrees/sweet-chatelet-ec0a47
---

# 경영일지 MCP 커넥터 — AI에게 말하면 STEP 1~3에 기록

> 목적·읽는 대상: 수강생이 Claude·ChatGPT에 말로 시키면 경영일지 STEP 1~3에 기록되는 원격 MCP 커넥터의 실행 계약. 개발 세션·belie.
> 관련: [ADR-0041](../../decisions/0041-mcp-connector-oauth.md) · [ADR-0040](../../decisions/0040-three-step-sales-flow.md) · [data-model](../../domains/data-model.md) · [architecture](../../architecture.md)

## Intent (왜)
영업 중에는 앱을 열어 칸을 찾아 적기 번거롭다. 수강생이 이미 쓰는 AI(claude.ai 웹·폰 앱, ChatGPT)에 「○○식당 내일 3시 미팅 잡았어」처럼 말하면, AI가 경영일지 도구를 불러 STEP 1 DB관리 · STEP 2 일정·계약 · STEP 3 실무/수납에 바로 적는다.

## 결정 (belie 2026-12-13)
- D1 대상 = **수강생 전체**, 각자 자기 기록만. 운영은 스위치(`MCP_CONNECTOR_EMAILS`)로 belie → 연습 기수 → 전체 순서로 켠다.
- D2 연결 앱 = **claude.ai 웹·폰 앱 + ChatGPT 등**. 둘 다 OAuth 2.1 로그인 필요 → 경영일지가 OAuth 인가 서버를 겸한다(로그인은 기존 구글 로그인 재사용).
- D3 방식 = **말로 시키면 기록**. 메일·캘린더를 AI가 읽어 옮기는 것은 이번 범위 밖(그건 AI 쪽 다른 커넥터의 일, 우리 도구는 받아 적기만).
- D4 저장 확인 = **미팅·계약·수납만 확인 후 저장**. DB 추가·컨택 메모·할 일은 바로 저장한다. 확인은 도구 두 번(미리보기 → 확정 토큰)으로 서버가 강제한다 — AI 앱의 「허용」 버튼에만 기대지 않는다.

## 목업 승인 (2026-12-13)
- 승인본: `tests/browser/mcp-connector-live`(`node tests/browser/mcp-connector-live/server.mjs`, 장면 `?s=consent|consent-busy|consent-error|list|empty|off|chat`), 화면 컴포넌트 `components/mcp/McpConsent.tsx`·`McpConnections.tsx`·`AppTile.tsx`, 기준 SHA d2322ac6.
- belie 피드백 반영: 「다른 서비스들처럼 예쁘게」 → 두 앱 타일 연결 헤더·STEP 색 배지·카드형 연결 목록·앱별 탭 안내 / 「클로드 챗지피티는 실제 로고」 → `public/brands/claude.svg`·`openai.svg`(Simple Icons, CC0 그림·상표는 각 회사), 토큰 `partner.claude`·`partner.openai`.
- 승인: belie 2026-12-13 「승인, 시작해」. 수용 기준 = 위 장면들이 모바일 375·PC 에서 같은 모양으로 동작.
- 미확인: ChatGPT 메뉴 이름(설정 › 앱 › 고급 설정 › 개발자 모드) — PR-5 실제 연결 때 고친다.

## 설계
### 주소
| 주소 | 역할 | 표준 |
|---|---|---|
| `/api/mcp` | MCP 서버(Streamable HTTP, 상태 없음) | MCP 2025-11-25 |
| `/.well-known/oauth-protected-resource` | 보호 자원 정보 → 인가 서버 위치 | RFC 9728 |
| `/.well-known/oauth-authorization-server` | 인가 서버 정보(S256·등록 방식) | RFC 8414 |
| `/api/oauth/register` | 동적 클라이언트 등록(DCR) | RFC 7591 |
| `/oauth/authorize` | 구글 로그인 확인 → 동의 화면 → 코드 발급 | OAuth 2.1 + PKCE S256 |
| `/api/oauth/token` | 코드·갱신 토큰 → 접근 토큰 | OAuth 2.1, `resource`(RFC 8707) |
| `/settings/connections` | 연결된 AI 앱 목록·끊기 | — |

- 클라이언트 등록은 **CIMD(주소형 client_id) + DCR** 둘 다 받는다. claude.ai·ChatGPT 모두 CIMD 를 우선하고 DCR 로 내려간다.
- 허용 리다이렉트: `https://claude.ai/api/mcp/auth_callback`, `https://chatgpt.com/connector_platform_oauth_redirect`, `https://chatgpt.com/connector/oauth/*`. 그 밖은 등록 거절(로컬 개발만 `localhost` 허용).
- 토큰: 불투명 랜덤 값, **DB에는 SHA-256 해시만** 저장. 접근 1시간 · 갱신 30일(회전, 재사용 감지 시 그 연결 전체 폐기). `aud` = `https://salesptlog.online/api/mcp` 확인.
- 범위(scope): `records:read`, `records:write`, `offline_access`.
- 미들웨어: `/api/mcp`·`/api/oauth/*`·`/.well-known/*` 는 쿠키 로그인 검사에서 빼고 각자 토큰을 검사한다. `/oauth/authorize` 는 구글 로그인 필요(없으면 로그인 후 돌아옴).

### 도구(1차)
| 도구 | 단계 | 저장 | 부르는 서비스 (2026-12-13 코드 실측) |
|---|---|---|---|
| `find_company` | 공통 | 읽기 | `loadDbSheet(ctx)`(`lib/service/db-sheet.ts:60`) + `isSameLead`(`lib/util/db-sheet-identity.ts:26`) 로 이름·전화·사업자번호 맞는 줄만. 서버 검색이 없어 service 에 얇은 필터 함수 추가 |
| `add_db` | STEP 1 | 바로 | `executeDbSheet(ctx, {action:"save", lead, revision:null})` — 중복이면 `DbSheetDuplicate` 그대로 돌려주고 AI가 사람에게 묻는다 |
| `log_contact` | STEP 1 | 바로 | `executeDbSheet` `contact`(결과·메모)·`absence`(부재)·`schedule`(다음 연락일). 매번 최신 `revision` 을 읽고 쓴다 |
| `book_meeting` | STEP 2 | 미리보기→확정 | `confirmCall`(`lib/service/call-confirm.ts:36`)과 같은 순서: `save`(contact 초안) → `meeting` → `contact`(컨택진행). DB 목록에 없는 업체면 `appendNewMeeting`(`lib/service/contact.ts:309`) |
| `meeting_result` | STEP 2 | 미리보기→확정 | `patchMeeting`(`contact.ts:318`) 상태·미팅사유·수임비 |
| `add_contract` | STEP 2 | 미리보기→확정 | `addFromContract`(`lib/service/contract-payment-add.ts:23`) `{계약일, 업체명, 수임비}` — 같은 날·같은 업체 미팅에 자동 연결 |
| `add_payment` | STEP 3 | 미리보기→확정 | `loadContractPayments` → 빈 수납 칸 하나만 채워 `patchContractPayment`(`contract-payment.ts:274`). 줄 전체 덮어쓰기라 읽은 줄과 다르면 거절(동시 수정 보호) |
| `add_todo` | STEP 3 | 바로 | `createTodo`(`lib/service/todos.ts:256`), `operationId` 로 중복 방지 |
| `confirm` | 공통 | 확정 | 미리보기 토큰(10분, 1회용)으로 저장 |

- 화면 경로가 하던 검사 중 MCP가 따로 해야 하는 것: 토큰의 이메일 = 쓰기 대상(대리 보기·아레나 `sheetOverride` 없음), 스위치, DB 전환 기수(`usesDbStorage`).

- 모든 쓰기는 **기존 service 함수**를 부른다(레이어 규칙: app → service). 저장 출처 선택(`chooseWriteSource`)·시트 미러·검증 규칙이 화면과 똑같이 적용된다.
- 신원은 토큰 → 이메일 → 기존 학생 맥락. 관리자 「다른 수강생 보기」 같은 대리 쓰기는 MCP에서 막는다.
- DB 전환 기수만 대상(시트 정본 기수는 `not_supported` 응답).
- 도구 응답에는 저장한 칸·경영일지 바로가기 주소를 돌려준다. 다른 수강생 정보·민감 칸(신용점수 등)은 돌려주지 않는다.
- 저장 이벤트 `source: "mcp"` 로 남겨 사용량을 본다.

## Acceptance Criteria
### PR-1 계약 `chore/mcp-connector-contract`
- [x] `lib/types/mcp.ts`(도구 입력 Zod·OAuth 클라이언트/토큰 타입), `0023_mcp_oauth.sql`(clients·grants·codes·tokens·previews·writes, 해시만, 브라우저 역할 권한 회수·RLS), 스위치·리다이렉트 허용 목록(`lib/config`), ADR-0041, data-model 등재, 승인 목업
- [x] 계약 시험: 토큰 원문이 타입·표에 없다, 리다이렉트 허용 목록 밖 거절(`tests/types/mcp-contract.test.ts` 12 · `tests/repo/mcp-oauth-migration.pglite.test.ts` 5)
- [x] check.sh · CI · 병합 · 배포 health(#1522, 68bace80, Deploy success · health 200). 운영 DB 적용은 PR-2 병합 전 DB Migrate

### PR-2 OAuth 인가 서버 `feat/mcp-oauth`
- [x] 메타데이터 2종(경로 붙은 형태 포함), DCR·CIMD(https·이름 주소만·사설 IP 거절·리다이렉트 안 따라감·5초·16KB), authorize(PKCE S256 필수, plain 거절, RFC 9207 `iss`), token(코드 1회·10분, 갱신 회전·재사용 감지 → 연결 폐기, `resource` 일치, client_id 필수)
- [x] 시험: 잘못된 verifier·만료 코드·다른 resource·다른 client·폐기·재사용 토큰 모두 거절, 토큰 원문 DB·로그 미노출, 남의 연결 못 끊음, 스위치에서 빠지면 토큰 무효(`tests/service/mcp-oauth.pglite.test.ts` 15)
- [x] 동의 화면·연결 관리 화면은 목업 승인본 컴포넌트 그대로(`McpConsentForm`·`McpConnectionsPanel` 이 잇기만), 새 `McpAuthError` 카드(목업 `?s=denied`)
- [x] 운영 DB 0023 적용(DB Migrate run 49095849185) → 병합(#1533, f83948a1) · 배포(run 49097971143 success) · 공개 주소 확인(메타데이터 2종·등록 거절·가짜 코드 invalid_grant·로그인 없는 동의 307·연결 목록 401)

### PR-3 MCP 서버·읽기 도구 `feat/mcp-server`
- [x] `/api/mcp` 401 + `WWW-Authenticate: Bearer resource_metadata=…`, 스위치 밖 사용자 403 — 상태 없는 JSON 응답(세션·SSE 없음, GET·DELETE 405), JSON-RPC 한 건씩(일괄 거절), `MCP-Protocol-Version` 2025-11-25·06-18·03-26
- [x] `find_company` — 자기 DB만, 민감 칸(신용·매출·연체·자금·사업자번호·메모) 미반환, 최대 10건, PGlite 시험(`tests/service/mcp-server.pglite.test.ts` 10)
- [x] 병합 · 배포 · 운영 `/api/mcp` 401 확인(#1534, a447276c, Deploy 49119393233 success · health 200 · 토큰 없음 401+`WWW-Authenticate` · GET 405)

### PR-4 쓰기 도구 `feat/mcp-write-tools`
- [x] `add_db`·`log_contact`·`add_todo` 바로 저장, `book_meeting`·`meeting_result`·`add_contract`·`add_payment` 미리보기 → `confirm` 1회 저장(같은 토큰 두 번 = 한 번, 동시 두 번도 한 번) — `lib/service/mcp-write.ts`·`mcp-confirm.ts`
- [x] 화면 경로와 같은 결과 시험 — 화면이 부르는 service 명령·인자와 같은지(DB 행·미러 큐는 그 service 가 만든다): add_db = DB 추가 save, book_meeting = 통화 정리 확정 순서, 계약 = 미팅 창 patch + `decideContractFanout` 장부 값, 수납 = 줄 덮어쓰기 전 재확인(`tests/service/mcp-write.pglite.test.ts` 19)
- [x] 병합 · 배포 · 운영 `/api/mcp` 401 확인 — #1536 `f47d20a3`, Deploy 49133918460, health 200·토큰 없음/가짜 토큰 401

### PR-5 켜기
- [x] 스위치 주입 경로(#1537 `631ab4d6`, Deploy 49224137728 · 주입 OK): `deploy.yml` 이 GitHub Variables `MCP_CONNECTOR_EMAILS` 를 VPS `.env` 에 넣는다(끄기 = 값 `off` + 재배포) → belie 계정
- [ ] belie 계정으로 claude.ai·ChatGPT 실제 연결·도구 호출 확인(합성 업체), 연결 안내 새소식
- [ ] 스위치에 연습 기수 → 전체

## 위험·복구
- 새 공개 인증 경로 → `security-review` 적용(리다이렉트·PKCE·토큰 저장·CSRF·속도 제한).
- 잘못된 기록: 확인 대상 3종은 미리보기 강제, 나머지는 기존 화면에서 고치거나 지운다(휴지통).
- 사고 시 스위치 끄기(Variables `MCP_CONNECTOR_EMAILS` = `off` + 재배포) = 모든 MCP 호출 403, 연결 표 비우기 = 모든 토큰 폐기.

## Log
- 2026-12-14 PR-5 첫 실제 연결에서 [연결 허용]이 403 `forbidden`. 원인: 동의 화면 `referrer: no-referrer` → 크롬이 폼 POST 에 `Origin: null` → 같은 사이트 검사 실패(운영에 `Origin: null` 로 재현 403). 고침: `same-origin`(밖으로 주소는 여전히 안 넘김). CSRF 검사는 그대로.
- 2026-12-14 PR-5 시작. 결정: 스위치는 SSH 직접 편집 대신 기존 배포 주입 경로(Variables)로 — 값 변경 기록이 남고 재배포로 되돌린다. 이메일 목록이라 비밀값이 아니지만 `.env` 정본 원칙은 같다. 새소식은 연습 기수로 넓힐 때 낸다(belie 만 켠 동안엔 수강생에게 안 보이는 기능이라 알리지 않는다).
- 2026-12-14 PR-4 쓰기 도구. 결정: ① `book_meeting` 은 DB 목록 업체(leadId)에만 — 업체가 없으면 AI 가 `add_db` 먼저(STEP 1→2 흐름·실적 집계가 화면과 같게, 단독 미팅 `appendNewMeeting` 은 쓰지 않음). ② `meeting_result` 는 예약 상태 미팅의 계약·완료·취소만 — 일정 변경(새 미팅 생성)과 이미 결과 있는 미팅 고치기는 앱에서. ③ `add_contract` 는 그날 그 업체 예약 미팅이 있으면 그 미팅을 계약으로(대시보드 계약 수와 장부가 어긋나지 않게), 없으면 `addStandaloneContract`(requestKey = previewId 로 멱등). ④ `add_payment` 는 기관이 맞는 빈 진행건 → 빈 칸 → 새 진행건, 기관이 여럿이면 되묻는다. ⑤ `log_contact` 메모는 기존 상담메모 뒤에 날짜와 이어 적고, 미팅예약 결과는 `book_meeting` 으로만. ⑥ `add_todo` 는 계약 업체 하나와 이름이 맞으면 그 계약 할 일, 아니면 캘린더 일반 일정. ⑦ 확정 중 오류면 미리보기를 풀어 다시 확정 가능, 미리보기 뒤 대상이 바뀌었으면 저장 안 함. 링크는 DB 목록 `/db-sheet`(PR-3 의 `/db` 고침).
- 2026-12-13 PR-3 MCP 서버. 결정: SDK 없이 JSON-RPC 를 직접 처리(도구 몇 개·상태 없음이라 의존성보다 작다), 스위치 밖 = 403(토큰은 살아 있어 다시 켜면 그대로), `records:read` 없는 연결엔 읽기 도구를 목록에서 뺀다. Origin 검사는 하지 않는다 — 쿠키를 받지 않고 Bearer 토큰만 받아 DNS 리바인딩으로 얻을 것이 없다.
- 2026-12-13 PR-2 OAuth 인가 서버. 결정: 갱신 토큰은 `offline_access` 요청과 무관하게 항상 발급(AI 앱이 1시간마다 다시 연결하지 않게), 공개 클라이언트(none)로만 등록하고 보낸 client_secret 은 쓰지 않는다(PKCE 가 보호). 동의 POST 는 같은 사이트 Origin 만. 연결 관리는 로그인한 본인 것만(대리 보기 무관).
- 2026-12-13 목업 승인 → PR-1 계약 작성.
- 2026-12-13 belie 결정 D1~D4. 스펙 확인: MCP 2025-11-25 인가(RFC 9728·8414·PKCE S256·CIMD SHOULD·DCR MAY·RFC 8707), claude.ai(CIMD/DCR/자체 클라이언트, 콜백 `claude.ai/api/mcp/auth_callback`, 443·공개), ChatGPT(CIMD 우선·DCR, `resource`→`aud`).
