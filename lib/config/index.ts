/**
 * Layer: config — 환경변수와 시트 주소(A1 range). 로직 없음.
 * 구조 테스트가 이 레이어의 상위 import를 차단한다.
 *
 * 시트 구조: docs/domains/sheet-structure.md
 *   - 대시보드 (읽기 전용 — 수식이 계산)
 *   - 영업관리 (4채널×4지표 카운트, E~H 직접 쓰기 / I~T 수식)
 *   - 업체관리 (1행 = 1미팅, append/update)
 *   - 수납관리 (1행 = 1입금, append)
 *   - 회고노트 (자유 텍스트, 1행 = 1주차)
 */

import { GUIDE_URL } from "./links";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`환경변수 ${name} 가 비어있습니다. .env 를 확인하세요.`);
  return v;
}

// ⚠️ 모든 secret은 lazy로. 모듈 로드 시점이 아닌 첫 호출 시점에만 검증.
// (Next.js build의 "collect page data" 단계가 라우트 모듈을 로드할 때
//  env vars 없으면 build가 깨지는 것을 방지)

export const authConfig = () => ({
  secret: required("AUTH_SECRET"),
  googleId: required("AUTH_GOOGLE_ID"),
  googleSecret: required("AUTH_GOOGLE_SECRET"),
});

/** 앱 공개 origin — 사용자에게 보내는 리디렉션의 유일 기준 (AUTH_URL, 배포 가드가 존재 보장).
 * 프록시 뒤에서 req.url 호스트가 localhost:3000 이라 절대 req.url 로 복귀 URL 을 만들지
 * 말 것 — 2026-07-10 gcal 콜백이 수강생을 localhost 로 돌려보낸 실사용 사고. */
export const appBaseUrl = (): string =>
  (process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "");

export const serviceAccount = () => ({
  client_email: required("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
  // Vercel/VPS 환경변수에서 \n 이스케이프 복원
  private_key: required("GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY").replace(/\\n/g, "\n"),
});

// 마스터 레지스트리 — email → { cohort, name, spreadsheetId }
export const registry = () => ({
  spreadsheetId: required("SHEETS_REGISTRY_ID"),
  tab: process.env.SHEETS_REGISTRY_TAB ?? "users",
});

/** registry 스프레드시트 내 cohorts 탭 이름 (기수별 active/archived 상태). */
export const cohortsTab = (): string => process.env.SHEETS_COHORTS_TAB ?? "cohorts";

/**
 * Admin (마스터) 이메일 목록.
 * env ADMIN_EMAILS="a@x.com,b@y.com" (콤마 구분). 미설정 시 빈 배열.
 *
 * Admin 권한:
 *   - registry 등록 안 되어 있어도 로그인 허용 (claim 건너뜀)
 *   - 다른 사용자 시트 조회·편집 (impersonation, /api/admin/switch)
 *   - /api/admin/users 로 전체 등록자 목록 조회
 */
export const adminEmails = (): string[] => {
  const raw = process.env.ADMIN_EMAILS ?? "";
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
};

/**
 * 통화 정리 기능 스위치(call-summary). env CALL_SUMMARY_EMAILS="a@x.com,b@y.com" 에 든 사람에게만 📞·녹음 올리기를 보인다.
 * 미설정 = 아무에게도 안 보임. 화면(PR-5)보다 먼저 들어가 운영에 나가도 꺼진 채로 조립한다.
 * "*" = 로그인한 모두(belie 2026-11-05 전체 공개). 되돌리기 = 이메일 목록이나 빈 값으로 바꾸고 재시작.
 */
export const callSummaryEmails = (): string[] =>
  (process.env.CALL_SUMMARY_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
export const isCallSummaryUser = (email: string): boolean => {
  const on = callSummaryEmails();
  return on.includes("*") || on.includes(email.trim().toLowerCase());
};

/**
 * MCP 커넥터 스위치(mcp-connector, ADR-0041). env MCP_CONNECTOR_EMAILS 에 든 사람만 AI 앱 연결·도구 호출.
 * 미설정 = 아무도 안 됨(모든 MCP 호출 403). "*" = 로그인한 모두. 켜는 순서: belie → 연습 기수 → 전체.
 */
export const isMcpConnectorUser = (email: string): boolean => {
  const on = (process.env.MCP_CONNECTOR_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return on.includes("*") || on.includes(email.trim().toLowerCase());
};

/**
 * AI 앱이 돌아갈 수 있는 주소(OAuth redirect_uri) — 공식 콜백만. 그 밖은 등록·인가 거절.
 * claude.ai 커스텀 커넥터 · ChatGPT(RFC 9207 iss 지원 시 고정 주소, 아니면 /connector/oauth/{callback_id}).
 * 개발에서만 localhost 를 허용한다(allowLocal).
 */
export const MCP_REDIRECT_EXACT = [
  "https://claude.ai/api/mcp/auth_callback",
  "https://chatgpt.com/connector_platform_oauth_redirect",
] as const;
export const isAllowedMcpRedirect = (uri: string, opts: { allowLocal?: boolean } = {}): boolean => {
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  if (u.username || u.password || u.hash) return false;
  if ((MCP_REDIRECT_EXACT as readonly string[]).includes(uri)) return true;
  if (u.protocol === "https:" && u.host === "chatgpt.com" && /^\/connector\/oauth\/[A-Za-z0-9_-]{1,128}$/.test(u.pathname) && !u.search) return true;
  return !!opts.allowLocal && u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
};

/**
 * 📞 없이 올린 통화(녹음 파일)의 통화 시각을 받는 기간 — 지난 90일(12주 과정을 넉넉히 덮음, 미래 금지).
 * 7일이던 것을 늘렸다(belie 2026-11-08): 지난 녹음으로 만든 새 DB 의 유입일과 통화·미팅 날짜가 어긋나지 않게.
 */
export const CALL_PAST_DAYS = 90;

/**
 * 관리자(소유자) Google Drive refresh token (ADR-0015).
 * SA(masterbot)는 Drive 용량 0 → My-Drive 공유 폴더에 파일을 *소유*하며 만들 수 없음.
 * 시트 복제/폴더 생성만 이 토큰(belie OAuth)으로 수행해 belie 소유로 생성한다.
 * 미설정이면 빈 문자열 → drive-client 가 SA 폴백(공유 드라이브가 아니면 실패).
 * 발급: `node scripts/get-admin-drive-token.mjs` (scope=drive, offline).
 */
export const adminDriveRefreshToken = (): string =>
  (process.env.ADMIN_DRIVE_REFRESH_TOKEN ?? "").trim();

/**
 * 공지 이미지 업로드 폴더 (announcement-popup §4, 2026-06-11 사용자 지정).
 * 폴더 ID 는 비밀 아님 → env 오버라이드 + config 기본값 (#324 마스터 템플릿 패턴).
 * 업로드는 belie OAuth(driveCreatorClient, ADR-0015) — VPS env 추가 불필요.
 */
export const noticeImageFolderId = (): string =>
  (process.env.NOTICE_IMAGE_FOLDER_ID ?? "").trim() ||
  "1vujHrGt5gf6iIERz8-LpmLt2mLoXt5xG";

/**
 * 사용 가이드 URL — 팝업·새소식·상단 헤더 **3곳**이 이 한 곳을 본다.
 * 정본은 `./links.ts` 의 `GUIDE_URL` **하나뿐**이다.
 *
 * ## env 를 왜 안 보나 (2026-09-07, 같은 날 두 번째 교훈)
 * 처음엔 `NEXT_PUBLIC_GUIDE_URL` 이 있으면 그쪽이 이기게 뒀다 — "서버에서 급히 덮을
 * 여지"를 남긴다는 이유였다. 배포하고 보니 **VPS `.env` 에 남아 있던 옛 노션 주소가
 * 조용히 이겨서** 카페로 안 갔다. 여지가 아니라 **함정**이었다.
 *
 * env 로 둘 이유도 애초에 없었다 — `NEXT_PUBLIC_*` 은 **빌드할 때 값이 박히므로**
 * 서버에서 고쳐도 재배포가 필요하다. 서버에 들어가 고치고 재배포할 바엔 PR 한 줄이 빠르다.
 * 즉 **긴급 수단으로서 이점이 0 이면서, 낡은 값이 조용히 이기는 위험만 있었다.**
 *
 * 주소를 바꾸려면 `links.ts` 한 줄을 고쳐라. 이력이 남고 되돌리기도 한 줄이다.
 */
export const guideUrl = (): string => GUIDE_URL;

/**
 * Admin email → 표시 이름 매핑 (env ADMIN_NAMES).
 *
 * 포맷: `"email1:name1,email2:name2"` (또는 `email1=name1`).
 *   예: ADMIN_NAMES="beliefkimkim@gmail.com:김믿음,leadbzcenter@gmail.com:이00,xorud910115@gmail.com:김00"
 *
 * 트레이너 명단 등에서 admin row 의 표시 이름이 email 앞부분으로 떨어지는 것을
 * 방지. registry users 탭에 admin row 가 있다면 그 name 을 우선, 없으면 이 env
 * 매핑, 그것도 없으면 email split("@")[0] fallback.
 */
export const adminNames = (): Record<string, string> => {
  const raw = process.env.ADMIN_NAMES ?? "";
  const out: Record<string, string> = {};
  for (const pair of raw.split(",")) {
    const m = pair.match(/^\s*([^:=]+@[^:=]+)\s*[:=]\s*(.+?)\s*$/);
    if (!m) continue;
    out[m[1]!.toLowerCase()] = m[2]!;
  }
  return out;
};

/**
 * 수강생 개인 시트의 섹션별 A1 범위.
 * 시트 구조가 바뀌면 여기만 고친다. Repo 코드는 건드리지 않는다.
 *
 * 실제 시트 구조 (Drive MCP로 검증, 2026-04-27):
 *   - 대시보드(자동작성)        — 읽기 전용
 *   - 01 영업관리              — 주차 × 28행 블록(물리 1~10주, 수식 자동 집계)
 *   - 02 계약수납관리          — 1행=1계약 (앱이 계약·수납을 쓴다 — 정본은 DB, 시트는 미러)
 *   - 03 DB관리                — 채널별 DB 매입/생산 4섹션 (앱이 쓴다 — 정본은 DB, 시트는 미러)
 *   - 04 업체관리(앱자동작성용) — 1행=1미팅 (앱이 쓴다 — 정본은 DB, 시트는 미러)
 *   - 06 업체정보 · 공지 · 할일 · 새소식 탭은 아래 각 키 참조.
 *
 * (2026-04 첫 판의 '02·03 앱 사용 X', '수납은 01 실적관리 칸' 은 옛 설계 — 2026-10-15 정정.)
 */
export const SHEET_RANGES = {
  // ── 대시보드 (읽기 전용) ───────────────────────────────────
  dashboard: {
    tab: "대시보드(자동작성)",
  },

  // ── 영업관리 (8주차 × 28행 블록) ───────────────────────────
  // 웹 직접 쓰기: E~H (4지표). (옛 Q~T 실적관리 입력 칸은 폐기 — 2026-10-15 좌표도 삭제)
  // 시트 수식 자동: I~P (절대 쓰기 금지 — formulaCols로 가드)
  //
  // 좌표 측정 (사용자 시트 2026-04-28):
  //   1주차 토요일 매입DB = E10 → BLOCK_START = 10
  //   2주차 토요일 매입DB = E44 → BLOCK_STRIDE = 34
  //   8주차 첫 행 = 10 + 7×34 = 248
  //
  // 한 주 28행 (7일 × 4채널) + 6행 (헤더·합계·여백) = 34행 stride
  sales: {
    tab: "01 영업관리",
    startDateCell: "O1", // 수강시작일 — repo가 읽어서 주차 계산 (N1은 "시작일" 라벨)
    graduationDateCell: "O2", // 종강총회일 — N2는 "종강총회" 라벨, 값은 O2
    blockStart: 10, // 1주차 첫 데이터 행 (토요일 매입DB)
    blockStride: 34, // 주차 간 행 간격
    metricCols: {
      production: "E",
      inflow: "F",
      contactProgress: "G",
      meetingReservation: "H", // 시트 헤더 "미팅 예약건 수" (구 "컨택성공")
    },
    // ⚠️ 시트 수식 자동 — 웹 쓰기 금지. repo가 런타임 가드로 차단.
    formulaCols: ["I", "J", "K", "L", "M", "N", "O", "P"] as const,
  },

  // ── 업체관리 (1행 = 1미팅, 19컬럼 A~S) ─────────────────────
  // 앱이 append/update 직접. id/예약일/예약시각/미팅날짜/미팅시간/채널/
  // 업체명/장소/예약비고/상태/계약여부/수임비/미팅사유/표시_상세(수식)/
  // 표시_요약(수식)/계약조건/계약합성라인(수식)/previousMeetingId/주차(수식)
  meetings: {
    tab: "04 업체관리(앱자동작성용)",
    headerRow: "A1:CJ1",
    // A~S(미팅) + T~AN(업체정보) + AO~AP(이월 깃발: 구분/이월원본행id — 마이그레이션만 기록).
    // + AQ~AS(업체정보 확장 3 — field-grid; AO~AP 이월깃발 뒤 append).
    // + AT(gcal_event_ids 맵 — gcal-event-ids.ts 전용) + AU~BN(업체정보 확장2 20 — 2026-09-28)
    // + BO~CC(업체정보 확장3 15 — company-info-restructure 2026-09-28)
    // + CD(업체정보 확장4 — 매출기준연도, company-finance-won-grid 2026-09-28)
    // + CE~CI(업체정보 확장5 — 맞춤공고 수동값 5, company-grant-fields 2026-10-25).
    // + CJ(업체정보 확장6 — 고른 표준산업분류, company-ksic-save 2026-11-05).
    // 쓰기는 split(A:M/P/R/T~AN/AQ~AS/AU~CJ)이라 수식·이월깃발·gcal맵 비접촉 보존.
    range: "A2:CJ",
  },

  // ── 06 업체정보 (계약 고객 동기화 표 — consultation-log §1-2) ─────
  // 신규 탭(ensure 자동 생성). A=업체명 B=계약일 C=계약ref(계약일|업체명) D=갱신시각
  // + E~X=04 업체정보 20필드 미러 + Y=커스텀 JSON + Z~AB=확장 3필드 미러(field-grid)
  // + AC~AV=확장2 20필드 미러(04 AU~BN, 2026-09-28) + AW~BK=확장3 15필드 미러(04 BO~CC)
  // + BL=확장4 매출기준연도 미러(04 CD) + BM~BQ=확장5 맞춤공고 5필드 미러(04 CE~CI)
  // + BR=확장6 표준산업분류 미러(04 CJ). 키=계약ref. 04 가 SSOT, 06 은 동기화 사본.
  companyInfoArchive: {
    tab: "06 업체정보",
    headerRow: "A1:BR1",
    range: "A2:BR",
  },

  // ── 계약수납관리 v2 (1행 = 1계약, A~AD) ─────────────────────
  // 일정·계약 탭에서 계약 액션 시 row 자동 생성 (C/D/E 자동 채움).
  // 사용자가 계약수납탭에서 F~L (체크박스 7, "ㅇ" 표기) + M~AD (분할수납 3슬롯×6필드) 입력.
  // SSOT: docs/domains/sheet-structure.md §4 v2
  contractPayment: {
    tab: "02 계약수납관리",
    // 1~5행 = 헤더 + 예시/안내 row (실제 시트 검증 결과 — 사용자 ★★★세일즈PT 양식),
    // 6행~ = 실제 데이터. headerRows·firstDataRow 변경 시 같이 업데이트.
    headerRows: 5,
    firstDataRow: 6,
    // 실사용 A~AH(v3: AE=로드맵메모, AF~AH=슬롯메모) + AI~AJ(이월 깃발: 구분/이월원본행id —
    // 출발 미팅 04 AO 상속, arena-carryover §3) + AK(연결 미팅 id — 개명·계약일변경 안전 키).
    // 일반 쓰기(F:AH)는 AI~AK 비접촉.
    range: "A6:AK",
    // 자동 연동 컬럼 — 계약 액션 시 04 업체관리에서 채움 (D/G/L → C/D/E)
    autoCols: { 계약일: "C", 업체명: "D", 수임비: "E" },
    // 연결 미팅 id (04 업체관리 A) — 02↔04 매칭을 (계약일+업체명) 대신 id 로(rename/계약일변경 안전).
    linkMeetingIdCol: "AK",
    // 7 체크박스 ("ㅇ" / "" 표기)
    checkboxCols: ["F", "G", "H", "I", "J", "K", "L"] as const,
    checkboxLabels: [
      "공동인증서",
      "임대차계약서",
      "신분증",
      "드라이브업로드",
      "사업계획서초안발송",
      "컨설팅5종서류발송",
      "플러그이관",
    ] as const,
    // 3 분할 수납 슬롯 (v2: 각 슬롯 6필드 — 진행기관/진행률/현황/승인금액/수납액/수납일)
    paymentSlots: [
      { startCol: "M", endCol: "R" }, // 수납1: M~R
      { startCol: "S", endCol: "X" }, // 수납2: S~X
      { startCol: "Y", endCol: "AD" }, // 수납3: Y~AD
    ] as const,
  },

  // ── DB관리 (4채널 raw log, 비용 + 영업기회) ───────────────
  // 앱은 raw 입력만. 합계/평균단가 수식은 시트 자체에 이미 박혀있음.
  // 합계 행("합계" 텍스트 시작)은 절대 덮어쓰지 않음.
  // SSOT: docs/domains/sheet-structure.md §5
  dbManagement: {
    tab: "03 DB관리",
    // 1~3행 = 섹션 타이틀 + 컬럼 헤더 + 안내 row, 4행~ = 실제 데이터 (4채널 동일).
    // FIRST_DATA_ROW = headerRow + 1 = 4.
    headerRow: 3,
    // 데이터 영역 상한 (사용자가 합계 행을 row 100 이후에 두면 모두 데이터로 인식).
    // 너무 크게 잡으면 read 비용↑, 너무 작게 잡으면 합계 행 만남.
    maxRow: 100,
    // 컬럼맵 SSOT = pr-db-channels-full §3-A. 주문금액·개당단가는 미저장(계산값) — 수식 없음.
    // 부가세여부: 매입DB F·직접생산 N·현수막 U. (ADR-0021/0022/0023)
    sections: {
      매입DB: {
        startCol: "B",
        endCol: "G",
        cols: ["구매일", "업체명", "개당단가", "주문개수", "부가세여부", "기타"] as const,
      },
      직접생산: {
        startCol: "I",
        endCol: "O",
        cols: ["시작일", "종료일", "소재", "기간예산", "생산개수", "부가세여부", "기타"] as const,
      },
      현수막: {
        startCol: "P",
        endCol: "V",
        cols: ["날짜", "업체명", "도착일", "개당단가", "주문개수", "부가세여부", "기타"] as const,
      },
      "콜·지·기·소": {
        startCol: "X",
        endCol: "AD",
        cols: ["구분", "접수일", "대표자명", "업체명", "소개처", "연락처", "조건"] as const,
      },
      // (현수막게시 AF:AI 섹션 — ADR-0023 폐기, ADR-0025: 게시=생산은 컨택 영업관리 E 소유.)
    },
  },

  // ── 실무투두 (A:N 앱 데이터, O 캘린더 ID, P 기록종류, Q 진행건 번호, R 결과, S 이전 기록) ──
  // 앱이 자동 생성(ensureTodoTab): 탭 없으면 addSheet + 헤더행.
  // (계약 × 기관) 단위 ToDo. 04 미팅·02 수납과 격리. 수식 컬럼 없음.
  // SSOT: docs/domains/sheet-structure.md §5-2
  todos: {
    tab: "05 실무투두",
    headerRow: "A1:N1",
    range: "A2:S", // O=gcal_event_ids 보존, P=Todo/History 구분, Q=진행건 번호(1~3), R=결과 메모, S=이전 기록 id
  },

  // ── 새소식 (레지스트리 SHEETS_REGISTRY_ID 내 탭 — 개인 시트 아님!) ──
  // announcement-popup §1. 배포 시 append-updates.mjs 자동 수집(updates) +
  // admin 팝업관리 작성(notices). lib/repo/announcements.ts 전용.
  updates: {
    tab: "updates",
    headerRow: "A1:H1",
    range: "A2:H", // pr/date/type/title_user/body_md/milestone/visible/anchor
  },
  notices: {
    tab: "notices",
    headerRow: "A1:K1",
    range: "A2:K", // id/created/updated/title/body_md/audience/display_mode/start/end/pinned/active
  },
  // 전광판 공유왕 수동 점수 (arena-scoreboard-v2). registry 스프레드시트 내 탭.
  // 탭 없으면 시트에 수동 생성: 헤더 A1:E1 = email/name/cohort/points/updatedAt.
  share_scores: {
    tab: "share_scores",
    headerRow: "A1:E1",
    range: "A2:E", // email/name/cohort/points/updatedAt
  },
} as const;
