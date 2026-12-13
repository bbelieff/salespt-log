/**
 * 가상 응답 — 실무/수납(계약 장부)·할 일·업체정보·맞는 공고, 대시보드 숫자·배지·사서함·첫걸음, 주간목표, 비용 원장(읽기).
 * 응답 모양은 실제 라우트·서비스와 같게: app/api/{contract-payment/**,todos/**,company-info,grant-matches,dashboard,badges,
 * inbox/**,first-steps,weekly-goals/**,expenses,expense-categories,expense-recurring-rules} ·
 * lib/service/{contract-payment*,contract-meeting-link,todos,dashboard*,weekly-goals}.ts.
 *
 * 장부 행 = CAST 의 계약 5곳(계약일·업체명·수임비 = CAST, 연결 미팅 id = CAST id = fx-schedule 미팅 id).
 * 일정에서 계약을 저장하면 fx-schedule 의 contract-saved 와 화면의 POST /api/contract-payment 가 둘 다 오는데,
 * 서버 addFromContract 처럼 (연결 미팅 id → 계약일+업체명) 순으로 같은 행을 찾아 고치므로 행은 하나만 생긴다.
 * 대시보드 퍼널·주차 추이·주간목표 실적은 fx-schedule 의 주간 퍼널과 같은 규칙(store.daily 가 있으면 그 값, 없으면 CAST).
 * 저장은 브라우저 메모리(store)에서만 — 새로고침하면 처음으로.
 */
import { register, json } from "./mock";
import { CAST, PURCHASES, todayISO, addDays, type Cast } from "./story";
import { store, on, emit } from "./store";

type Row = Record<string, any>;

/** fx-core /api/me 의 courseStartISO·기수·이메일과 같은 값. */
const COURSE_START = addDays(todayISO, -38);
const ME = { email: "mock@example.invalid", name: "김가상", cohort: "13기" };
const STATS_WEEKS = 12; // 10기 이후 12주 통계(ADR-0032)
const COURSE_LAST = addDays(COURSE_START, STATS_WEEKS * 7 - 1);
const CHANNELS = ["매입DB", "직접생산", "현수막", "콜·지·기·소"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^\d{2}:\d{2}$/;

// ── 날짜 ──────────────────────────────────────────────────────
const dayNum = (iso: string) => Date.parse(iso + "T00:00:00Z") / 86_400_000;
const daysBetween = (later: string, earlier: string) => Math.round(dayNum(later) - dayNum(earlier));
/** lib/util/week weekIndexOf(시작일 앵커) — 시작 전 0, 당일 1주차. */
const courseWeek = (iso: string) => {
  const d = daysBetween(iso, COURSE_START);
  return d < 0 ? 0 : Math.floor(d / 7) + 1;
};
/** lib/util/week friOf — 그 날이 든 금~목 주의 금요일. */
const friOf = (iso: string) => addDays(iso, -((new Date(iso + "T00:00:00Z").getUTCDay() + 2) % 7));
/** lib/util/week goalWeekOf·goalWeekWindow — 주간목표는 금~목 주. */
const goalWeekOf = (iso: string) => {
  const d = daysBetween(friOf(iso), friOf(COURSE_START));
  return Math.max(1, d < 0 ? 0 : Math.floor(d / 7) + 1);
};
const goalWindow = (week: number) => {
  const first = friOf(COURSE_START);
  const start = addDays(first, (week - 1) * 7);
  return { start, end: addDays(start, 6), prevStart: addDays(start, -7), prevEnd: addDays(start, -1), firstStart: first };
};
const datesBetween = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
const kst = (iso: string, hm: string) => new Date(`${iso}T${hm}:00+09:00`).toISOString();
const nowISO = () => new Date().toISOString();
const uuid = (): string => {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    /* 아래 */
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
};

// ── 글·키 ─────────────────────────────────────────────────────
const str = (v: unknown) => (typeof v === "string" ? v : "");
const won = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
const n0 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
/** lib/util/reschedule-mark stripRescheduleMark. */
const stripMark = (name: unknown) => {
  const raw = String(name ?? "").trim();
  return raw.replace(/^(?:\(변경\)\s*)+/, "").trim() || raw;
};
/** lib/util/contract-ref contractRef·normalizeContractRef. */
const refOf = (계약일: string, 업체명: string) => `${String(계약일).trim()}|${String(업체명).trim()}`;
const normRef = (ref: unknown) => {
  const s = String(ref ?? "");
  const i = s.indexOf("|");
  return i < 0 ? s.trim() : `${s.slice(0, i).trim()}|${s.slice(i + 1).trim()}`;
};
const isManual = (link: unknown) => typeof link === "string" && link.trim().startsWith("manual:");
const realMeetingId = (link: unknown) => (typeof link === "string" && link.trim() && !isManual(link) ? link.trim() : undefined);
const isCarry = (x: Row | undefined) => String(x?.구분 ?? "").trim() === "이월";
const isTerminated = (r: Row) => str(r.해지일).trim() !== "";
const castNo = (c: Cast) => Number(c.id.slice(-12));
const castOf = (n: number) => CAST.find((c) => castNo(c) === n)!;

// ── 업체정보(CompanyInfo) — 빈 칸까지 모두 채운 객체(fx-schedule 미팅과 같은 키) ─────────
const CI_KEYS = (
  "개업일 사업자구분 사업자등록번호 소재지 소유여부 업종주생산품목 과년도매출 금년도매출 기대출사업자 사대보험직원 특허및인증 업체기타메모 " +
  "대표자이름 연락처통신사 신용점수 기대출개인 자택주소지 대표소유여부 동종업계경력 대표기타메모 대표자생년월일 과년도매출Y2 과년도매출Y3 " +
  "과세유형 업태 법인등록번호 임차보증금 임차월세 임차면적 주민등록번호 결산연도 영업이익 당기순이익 이자비용 자산총계 부채총계 자본총계 " +
  "반기별매출 면세수입금액 부채비율 이자보상배율 당기순이익률 매출증가율 주생산품목 대표임차보증금 대표임차월세 대표임차면적 " +
  "매출Y상 매출Y하 매출Y1상 매출Y1하 매출Y2상 매출Y2하 매출Y3상 매출Y3하 매출증가율Y3Y2 매출증가율Y2Y1 매출증가율Y1Y 매출기준연도 " +
  "지역시도 지역시군구 대분류 제외업종 공고특성 표준산업분류 이메일"
).split(" ");
function companyInfo(src: Row = {}): Row {
  const out: Row = {};
  for (const k of CI_KEYS) out[k] = src[k] == null ? "" : String(src[k]);
  if (src.커스텀 && typeof src.커스텀 === "object") out.커스텀 = src.커스텀;
  return out;
}
const hasInfo = (ci: Row | null | undefined) =>
  !!ci && Object.entries(ci).some(([k, v]) => (k === "커스텀" ? !!v && Object.keys({ ...v.업체, ...v.대표자 }).length > 0 : typeof v === "string" && v.trim() !== ""));
/** 06 업체정보 보관(계약ref → CompanyInfo). 비면 계약일=미팅날짜·업체명이 같은 미팅의 업체정보(서버 fallback). */
const archive = new Map<string, Row>();
function meetingFor(계약일: string, 업체명: string): Row | undefined {
  const name = 업체명.trim();
  const same = store.meetings.filter((m) => m?.미팅날짜 === 계약일);
  return same.find((m) => String(m.업체명 ?? "").trim() === name) ?? same.find((m) => stripMark(m.업체명) === stripMark(name));
}
function companyInfoFor(계약일: string, 업체명: string): Row | null {
  const saved = archive.get(refOf(계약일, 업체명));
  if (hasInfo(saved)) return saved!;
  const m = meetingFor(계약일, 업체명);
  if (m?.업체정보 && hasInfo(m.업체정보)) return companyInfo(m.업체정보);
  return null;
}

// ── 실무/수납(02 계약수납) 장부 ────────────────────────────────
const PROGRESS = ["", "0%", "20%", "40%", "60%", "80%", "100%", "조건 대기", "중도중지"];
/** PaymentSlot — zod 기본값을 채운 모양. 대기사유·대기기간은 있을 때만. */
function slot(o: Row = {}): Row {
  const s: Row = {
    진행기관: str(o.진행기관), 진행상품: str(o.진행상품), 진행률: PROGRESS.includes(o.진행률) ? o.진행률 : "", 현황: str(o.현황),
    승인금액: won(o.승인금액), 수납액: won(o.수납액), 수납일: str(o.수납일), 메모: str(o.메모),
  };
  if (typeof o.대기사유 === "string") s.대기사유 = o.대기사유;
  if (o.대기기간 === "단기" || o.대기기간 === "장기") s.대기기간 = o.대기기간;
  return s;
}
const DOCS = ["공동인증서", "임대차계약서", "신분증", "드라이브업로드", "사업계획서초안발송", "컨설팅5종서류발송", "플러그이관"];
/** 서버 USER_AREA_KEYS(lib/repo/db/contracts-clear.ts) — PATCH /api/contract-payment/:row 가 바꾸는 칸. */
const USER_KEYS = [...DOCS, "수납1", "수납2", "수납3", "추가진행", "로드맵메모", "계약비고", "관리상태", "관리상태진행건"];
function newRow(row: number, 계약일: string, 업체명: string, 수임비: number, extra: Row = {}): Row {
  const r: Row = { row, 계약일, 업체명, 수임비 };
  for (const k of DOCS) r[k] = false;
  Object.assign(r, { 수납1: slot(), 수납2: slot(), 수납3: slot(), 로드맵메모: "", 계약비고: "", 해지일: "", 해지사유: "", 반환액: 0, 해지숨김: false });
  return applyUserFields(Object.assign(r, extra.linkedMeetingId ? { linkedMeetingId: extra.linkedMeetingId } : {}), extra);
}
function applyUserFields(r: Row, body: Row): Row {
  for (const k of USER_KEYS) {
    const v = body[k];
    if (v === undefined) continue;
    if (DOCS.includes(k)) r[k] = v === true;
    else if (k.startsWith("수납")) r[k] = slot(v ?? {});
    else if (k === "추가진행") {
      if (Array.isArray(v)) r[k] = v.map((s) => slot(s ?? {}));
      else delete r[k];
    } else if (k === "관리상태") {
      if (v === "진행" || v === "장기관리") r[k] = v;
      else delete r[k];
    } else if (k === "관리상태진행건") {
      if (Array.isArray(v)) r[k] = v.filter((x) => Number.isInteger(x) && x >= 1);
      else delete r[k];
    } else r[k] = str(v);
  }
  return r;
}
const rowOf = (row: number) => store.contracts.find((r) => r?.row === row);
const nextRow = () => Math.max(2, ...store.contracts.map((r) => (typeof r?.row === "number" ? r.row : 2))) + 1;
/** 행 마지막 저장 시각(연결 비교 화면용) — 응답 행에는 싣지 않는다(서버 행에도 없는 칸). */
const touched = new Map<number, string>();
const touch = (r: Row) => {
  if (typeof r.row === "number") touched.set(r.row, nowISO());
  return r;
};
const rowParam = (s: string) => {
  const n = Number(s);
  return Number.isInteger(n) && n >= 3 ? n : null;
};

// 처음 장부 — CAST 계약 5곳(계약일 순 = 시트 행 순). 진행 단계가 서로 다르게.
{
  const c1 = castOf(1), c2 = castOf(2), c3 = castOf(3), c4 = castOf(4), c5 = castOf(5);
  // 한 행씩 바로 넣는다(행 번호 = 지금 마지막 행 + 1).
  const seed = (c: Cast, extra: Row) => {
    if (store.contracts.some((x) => x?.linkedMeetingId === c.id)) return;
    const r = newRow(nextRow(), c.contractDate!, c.company, c.fee ?? 0, { linkedMeetingId: c.id, ...extra });
    store.contracts.push(r);
    touched.set(r.row, kst(r.계약일, "18:00"));
  };
  const all = (v: boolean, except: string[] = []) => Object.fromEntries(DOCS.map((k) => [k, v && !except.includes(k)]));
  // 진행 1 수납완료 · 진행 2 신보 보증 심사 중
  seed(c1, {
    ...all(true, ["컨설팅5종서류발송", "플러그이관"]),
    로드맵메모: "① 소진공 직접대출 → ② 신용보증재단 특례보증 → ③ 하반기 시설자금 검토",
    수납1: { 진행기관: "소진공", 진행상품: "신용취약소상공인자금", 진행률: "100%", 현황: "대출 실행 완료", 승인금액: 30_000_000, 수납액: 2_400_000, 수납일: addDays(todayISO, -5), 메모: "성공보수 8%" },
    수납2: { 진행기관: "신용보증재단", 진행상품: "특례보증", 진행률: "60%", 현황: "현장 실사 끝, 심사 중" },
  });
  // 진행 1건 수납완료 → 자동 장기관리(목록 「장기관리」 칸)
  seed(c2, {
    ...all(true, ["플러그이관"]),
    수납1: { 진행기관: "소진공", 진행상품: "대환대출", 진행률: "100%", 현황: "대환 실행 완료", 승인금액: 20_000_000, 수납액: 900_000, 수납일: addDays(todayISO, -2) },
  });
  // 진행 2건 진행 중(밀린 할 일 · 오늘 실사)
  seed(c3, {
    ...all(false), 공동인증서: true, 임대차계약서: true, 신분증: true,
    로드맵메모: "중진공 혁신성장자금 먼저, 기보 기술평가보증은 서류 보완 뒤",
    수납1: { 진행기관: "중진공", 진행상품: "혁신성장자금", 진행률: "40%", 현황: "사업계획서 1차 제출" },
    수납2: { 진행기관: "기술보증기금", 진행상품: "기술평가보증", 진행률: "20%", 현황: "기술평가 신청" },
  });
  // 진행 1 시작 · 진행 2 조건 대기(단기)
  seed(c4, {
    ...all(false), 공동인증서: true, 신분증: true,
    수납1: { 진행기관: "신용보증재단", 진행상품: "일반보증", 진행률: "20%", 현황: "상담 예약" },
    수납2: { 진행기관: "소진공", 진행상품: "성장기반자금", 진행률: "조건 대기", 현황: "담보 설정 뒤 신청", 대기사유: "담보 설정 완료", 대기기간: "단기" },
  });
  // 오늘 계약 — 아직 아무것도 안 적은 새 업체
  seed(c5, {});
}

/**
 * 서버 addFromContract — 출발 미팅을 찾아(같은 날·같은 이름, 「(변경)」 떼고) 연결 미팅 id 로, 없으면 계약일+업체명으로
 * 기존 행을 먼저 찾는다(멱등). 있으면 C/D/E·AK 만 고치고, 없으면 새 행. 06 업체정보에 미팅 업체정보를 남긴다.
 */
function upsertFromContract(data: { 계약일: string; 업체명: string; 수임비: number }, meeting?: Row): { row: number } {
  const 업체명 = stripMark(data.업체명);
  const m = meeting ?? meetingFor(data.계약일, data.업체명);
  const carry = isCarry(m) ? { 구분: "이월", 이월원본행id: m!.이월원본행id || m!.id } : null;
  const existing =
    (m?.id ? store.contracts.find((r) => r?.linkedMeetingId === m.id) : undefined) ??
    store.contracts.find((r) => r?.계약일 === data.계약일 && stripMark(r?.업체명) === 업체명 && !isManual(r?.linkedMeetingId));
  let r: Row;
  if (existing) {
    r = Object.assign(existing, { 계약일: data.계약일, 업체명, 수임비: data.수임비 }, m?.id ? { linkedMeetingId: m.id } : {}, carry ?? {});
  } else {
    r = newRow(nextRow(), data.계약일, 업체명, data.수임비, m?.id ? { linkedMeetingId: m.id } : {});
    if (carry) Object.assign(r, carry);
    store.contracts.push(r);
  }
  touch(r);
  const ref = refOf(data.계약일, 업체명);
  if (m?.업체정보 && !hasInfo(archive.get(ref))) archive.set(ref, companyInfo(m.업체정보));
  return { row: r.row };
}
// 일정·대시보드에서 미팅 결과를 「계약」으로 저장 → 장부 행(fx-schedule 이 보낸다).
on((e) => {
  if (e.type !== "contract-saved" || !e.meeting) return;
  const m = e.meeting;
  if (!ISO.test(String(m.미팅날짜 ?? "")) || !String(m.업체명 ?? "").trim()) return;
  try {
    upsertFromContract({ 계약일: m.미팅날짜, 업체명: m.업체명, 수임비: Number.isInteger(m.수임비) ? m.수임비 : 0 }, m);
  } catch (err) {
    console.error("[mock] contract-saved", err);
  }
});

// ── 할 일(05 실무투두) ─────────────────────────────────────────
const TID = (i: number) => `00000000-0000-4000-b000-${String(i).padStart(12, "0")}`;
function seedTodo(i: number, c: Cast, o: Row): Row {
  const due = String(o.예정일자);
  const history = o.기록종류 === "history";
  const made = [c.contractDate!, addDays(due < todayISO ? due : todayISO, -2)].sort()[1]!;
  return {
    id: TID(i), contractRef: refOf(c.contractDate!, c.company), institutionRef: "", 업체명: c.company, type: "기타", 제목: "",
    예정일자: due, 예정시각: "", 장소: "", 상세: "", showOnCalendar: !history, 완료여부: false,
    생성시각: kst(made, `${String(9 + (i % 9)).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}`),
    분류: "", 기록종류: "todo", slot: null, result: "", prevId: "", ...o,
  };
}
{
  const [c1, c2, c3, c4] = [castOf(1), castOf(2), castOf(3), castOf(4)];
  const d = (n: number) => addDays(todayISO, n);
  const todos = [
    seedTodo(1, c1, { slot: 1, institutionRef: "소진공", type: "기타", 제목: "대출 실행 확인", 예정일자: d(-6), 완료여부: true, result: "실행 완료 · 수납 안내함" }),
    seedTodo(2, c1, { slot: 1, institutionRef: "소진공", 기록종류: "history", 제목: "성공보수 입금 확인", 예정일자: d(-5) }),
    seedTodo(3, c1, { slot: 2, institutionRef: "신용보증재단", type: "메시지", 제목: "추가 서류(부가세 신고서) 요청", 예정일자: d(-8), 상세: "대표님께 문자로 요청" }),
    seedTodo(4, c1, { slot: 2, institutionRef: "신용보증재단", type: "전화", 제목: "보증 심사 결과 확인", 예정일자: d(0), 예정시각: "10:00" }),
    seedTodo(5, c2, { slot: 1, institutionRef: "소진공", type: "전화", 제목: "대환 실행 확인", 예정일자: d(-3), 완료여부: true, result: "실행 완료" }),
    seedTodo(6, c2, { slot: 1, institutionRef: "소진공", 기록종류: "history", 제목: "수납 완료 · 감사 인사", 예정일자: d(-2) }),
    seedTodo(7, c3, { slot: 1, institutionRef: "중진공", 기록종류: "history", 제목: "중진공 온라인 신청서 접수", 예정일자: d(-8) }),
    seedTodo(8, c3, { slot: 1, institutionRef: "중진공", type: "메시지", 제목: "사업계획서 보완 자료 요청", 예정일자: d(-3) }),
    seedTodo(9, c3, { slot: 2, institutionRef: "기술보증기금", type: "미팅", 제목: "기보 기술평가 실사", 예정일자: d(0), 예정시각: "15:30", 장소: "가상 장소 · 충남 천안" }),
    seedTodo(10, c4, { slot: 1, institutionRef: "신용보증재단", 기록종류: "history", 제목: "신보 상담 예약", 예정일자: d(-4) }),
    seedTodo(11, c4, { slot: 1, institutionRef: "신용보증재단", type: "전화", 제목: "보증 상담 결과 확인", 예정일자: d(3), 예정시각: "11:00" }),
  ];
  for (const t of todos) if (!store.todos.some((x) => x?.id === t.id)) store.todos.push(t);
}
const TODO_TYPES = ["기타", "미팅", "전화", "메시지", "일반"];
const byCreated = (a: Row, b: Row) => String(a.생성시각).localeCompare(String(b.생성시각)) || String(a.id).localeCompare(String(b.id));
/** POST /api/todos 본문 검사(CreateBody) — 틀리면 이유, 맞으면 null. */
function todoInvalid(b: Row): string | null {
  if (!b || typeof b !== "object") return "잘못된 요청";
  const type = b.type ?? "기타";
  if (!TODO_TYPES.includes(type)) return "type 형식";
  if (!(typeof b.제목 === "string" && b.제목.length >= 1)) return "제목 필수";
  if (!ISO.test(String(b.예정일자 ?? ""))) return "예정일자: YYYY-MM-DD";
  if (b.예정시각 !== undefined && b.예정시각 !== "" && !HM.test(String(b.예정시각))) return "예정시각: HH:MM";
  if (type !== "일반" && !String(b.contractRef ?? "").trim()) return "contractRef 필수 (일반이벤트 제외)";
  if (b.slot != null && !(Number.isInteger(b.slot) && b.slot >= 1)) return "slot 형식";
  if (b.기록종류 !== undefined && b.기록종류 !== "todo" && b.기록종류 !== "history") return "기록종류 형식";
  return null;
}

// ── 일별 영업 기록(퍼널) — fx-schedule weekFunnel 과 같은 규칙 ─────
type Funnel = { production: number; inflow: number; contactProgress: number; meetingReservation: number };
const zero = (): Funnel => ({ production: 0, inflow: 0, contactProgress: 0, meetingReservation: 0 });
function daySales(d: string): Record<string, Funnel> {
  const out: Record<string, Funnel> = Object.fromEntries(CHANNELS.map((c) => [c, zero()]));
  const ch = store.daily[d]?.channels;
  if (ch && typeof ch === "object") {
    for (const k of CHANNELS) {
      const r = ch[k];
      if (r) out[k] = { production: n0(r.production), inflow: n0(r.inflow), contactProgress: n0(r.contactProgress), meetingReservation: n0(r.meetingReservation) };
    }
    return out;
  }
  for (const c of CAST) {
    if (c.inflow !== d) continue;
    const f = out[c.channel]!;
    f.production++;
    f.inflow++;
    if (c.stage !== "lead") f.contactProgress++;
  }
  for (const m of store.meetings) if (m?.예약일 === d && !m.previousMeetingId && out[m.channel]) out[m.channel]!.meetingReservation++;
  return out;
}
const done = (m: Row) => m?.상태 === "완료" || m?.상태 === "계약";
const inCourse = (d: unknown) => typeof d === "string" && ISO.test(d) && d >= COURSE_START && d <= COURSE_LAST;
/** 주간목표 실적(lib/service/weekly-goals-actuals) — 생산·유입·컨택=일별 합, 미팅=완료+계약, 계약=계약(이월 제외). */
function actuals(start: string, end: string) {
  const a = { production: 0, inflow: 0, contacts: 0, meetings: 0, contracts: 0 };
  for (const d of datesBetween(start, end < todayISO ? end : todayISO)) {
    for (const f of Object.values(daySales(d))) {
      a.production += f.production;
      a.inflow += f.inflow;
      a.contacts += f.contactProgress;
    }
  }
  const ms = store.meetings.filter((m) => typeof m?.미팅날짜 === "string" && m.미팅날짜 >= start && m.미팅날짜 <= end && !isCarry(m));
  a.meetings = ms.filter(done).length;
  a.contracts = ms.filter((m) => m.상태 === "계약").length;
  return a;
}

// ── 계약 → 채널(대시보드 「채널별 남은 돈」) ────────────────────
/** lib/util/contract-link contractChannelKey. */
const channelKey = (r: Row) => {
  const link = String(r.linkedMeetingId ?? "").trim();
  return link ? `${r.row ?? ""}|ak:${link}` : `${r.row ?? ""}|${r.계약일}|${r.업체명}`;
};
function channelOf(r: Row): string | null {
  if (isManual(r.linkedMeetingId)) return null;
  const id = realMeetingId(r.linkedMeetingId);
  const m = id ? store.meetings.find((x) => x?.id === id) : meetingFor(r.계약일, r.업체명);
  if (m && CHANNELS.includes(m.channel)) return m.channel;
  const c = id ? CAST.find((x) => x.id === id) : CAST.find((x) => x.company === stripMark(r.업체명));
  return c ? c.channel : null;
}

// ═══ 라우트 ═══════════════════════════════════════════════════

// ── /api/contract-payment ────────────────────────────────────
// 실제 서버처럼 연결 미팅의 계약조건을 함께 싣는다(실무/수납 「계약 메모」가 비고가 비면 이 값을 보여 줌).
register("GET", "/api/contract-payment", () => ({
  rows: [...store.contracts]
    .filter(Boolean)
    .sort((a, b) => a.row - b.row)
    .map((r) => {
      const m = store.meetings.find((x: { id?: string }) => x.id === r.linkedMeetingId);
      return m?.계약조건 ? { ...r, 계약조건: m.계약조건 } : r;
    }),
}));

const feeBody = (b: Row): string | null =>
  !b || !ISO.test(String(b.계약일 ?? "")) ? "계약일: YYYY-MM-DD"
    : !(typeof b.업체명 === "string" && b.업체명.length >= 1) ? "업체명 필수"
      : !(typeof b.수임비 === "number" && b.수임비 >= 0) ? "수임비 형식" : null;

/** POST — 일정에서 계약(자동 연동 3칸). → { ok, row } */
register("POST", "/api/contract-payment", ({ body }) => {
  const b = body as Row;
  const err = feeBody(b);
  if (err) return json(400, { error: err });
  return { ok: true, ...upsertFromContract({ 계약일: b.계약일, 업체명: b.업체명, 수임비: b.수임비 }) };
});

/** PATCH — 이미 계약인 미팅의 수임비 수정 → 계약일+업체명 행의 수임비만. → { ok, synced, row? } */
register("PATCH", "/api/contract-payment", ({ body }) => {
  const b = body as Row;
  const err = feeBody(b);
  if (err) return json(400, { error: err });
  const r = store.contracts.find((x) => x?.계약일 === b.계약일 && String(x?.업체명 ?? "").trim() === String(b.업체명).trim());
  if (!r) return { ok: true, synced: false };
  r.수임비 = b.수임비;
  touch(r);
  return { ok: true, synced: true, row: r.row };
});

/** POST /standalone — 「영업기록 없이 업체추가」. AK = manual:<requestKey> 로 재시도 멱등. → { ok, row } */
register("POST", "/api/contract-payment/standalone", ({ body }) => {
  const b = (body ?? {}) as Row;
  if (!ISO.test(String(b.계약일 ?? ""))) return json(400, { error: "계약일을 다시 골라 주세요." });
  const name = String(b.업체명 ?? "").trim();
  if (!name) return json(400, { error: "업체명을 입력해주세요." });
  if (name.length > 100) return json(400, { error: "업체명은 100자까지 적을 수 있어요." });
  if (!(Number.isInteger(b.수임비) && b.수임비 >= 0)) return json(400, { error: "invalid_input" });
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(b.requestKey ?? ""))) return json(400, { error: "invalid_input" });
  const link = `manual:${b.requestKey}`;
  const existing = store.contracts.find((r) => r?.linkedMeetingId === link);
  if (existing) {
    Object.assign(existing, { 계약일: b.계약일, 업체명: name, 수임비: b.수임비 });
    return { ok: true, row: touch(existing).row };
  }
  const r = newRow(nextRow(), b.계약일, name, b.수임비, { linkedMeetingId: link });
  store.contracts.push(touch(r));
  return { ok: true, row: r.row };
});

/** POST /prior — 이전(아레나 시작 전) 계약 직접 등록. 구분=이월 강제, 폼의 서류·진행건 함께. → { ok, row } */
register("POST", "/api/contract-payment/prior", ({ body }) => {
  const b = (body ?? {}) as Row;
  const 계약일 = str(b.계약일).trim(), 업체명 = str(b.업체명).trim();
  if (!계약일 || !업체명) return json(400, { error: "계약일·업체명을 입력해주세요." });
  const 수임비 = won(b.수임비);
  const retry = store.contracts.find(
    (r) => isCarry(r) && String(r.이월원본행id ?? "").startsWith("prior:") && r.계약일 === 계약일 && String(r.업체명).trim() === 업체명 && r.수임비 === 수임비,
  );
  const r = retry ?? newRow(nextRow(), 계약일, 업체명, 수임비);
  if (!retry) {
    Object.assign(r, { 구분: "이월", 이월원본행id: `prior:${uuid()}` });
    store.contracts.push(r);
  }
  applyUserFields(r, b);
  return { ok: true, row: touch(r).row };
});

/** POST /edit-linked — 업체명·계약일·수임료 고침. 02 행 + 연결 미팅(업체명·수임비) + 06 업체정보 키. → { ok, failures } */
register("POST", "/api/contract-payment/edit-linked", ({ body }) => {
  const b = (body ?? {}) as Row;
  const old = b.old;
  if (!old || typeof old.계약일 !== "string" || typeof old.업체명 !== "string" || !b.next || typeof b.next !== "object") {
    return json(400, { error: "잘못된 요청" });
  }
  const next = b.next as Row;
  if (next.수임비 !== undefined && !(typeof next.수임비 === "number" && next.수임비 >= 0)) return json(400, { error: "수임비 형식" });
  const new계약일 = next.계약일 ?? old.계약일;
  const new업체명 = next.업체명 ?? old.업체명;
  const nameChanged = next.업체명 !== undefined && new업체명 !== old.업체명;
  const dateChanged = next.계약일 !== undefined && new계약일 !== old.계약일;
  const failures: string[] = [];
  const r =
    (b.meetingId ? store.contracts.find((x) => x?.linkedMeetingId === b.meetingId) : undefined) ??
    store.contracts.find((x) => x?.계약일 === old.계약일 && x?.업체명 === old.업체명);
  if (!r) {
    if (nameChanged || dateChanged) failures.push("02 계약수납(업체명·계약일)");
    if (next.수임비 !== undefined) failures.push("02 계약수납(수임료)");
  } else {
    if (nameChanged || dateChanged) Object.assign(r, { 계약일: new계약일, 업체명: new업체명 });
    if (next.수임비 !== undefined) r.수임비 = next.수임비;
    touch(r);
  }
  // 04 미팅: 업체명·수임비만(미팅날짜는 그대로 — 서버와 같음). 수동 업체(manual:)는 미팅이 없다.
  const mid = realMeetingId(b.meetingId);
  if ((nameChanged || next.수임비 !== undefined) && mid) {
    const m = store.meetings.find((x) => x?.id === mid);
    if (!m) failures.push("04 업체관리(미팅)");
    else {
      if (nameChanged) m.업체명 = new업체명;
      if (next.수임비 !== undefined) m.수임비 = next.수임비;
      emit({ type: "meeting-changed", meeting: m });
    }
  }
  if (nameChanged || dateChanged) {
    const oldRef = refOf(old.계약일, old.업체명);
    const saved = archive.get(oldRef);
    if (saved) {
      archive.delete(oldRef);
      archive.set(refOf(new계약일, new업체명), saved);
    }
  }
  return { ok: failures.length === 0, failures };
});

/** PATCH /:row — 사용자 칸(서류 체크·진행건·로드맵·계약비고·업체 상태)만. 계약일·업체명·수임비·해지·연결은 그대로. */
register("PATCH", "/api/contract-payment/:row", ({ parts, body }) => {
  const row = rowParam(parts[0]!);
  if (row === null) return json(400, { error: "row 정수 필수 (≥3)" });
  const b = (body ?? {}) as Row;
  if (typeof b !== "object" || Array.isArray(b)) return json(400, { error: "잘못된 요청" });
  const r = rowOf(row);
  if (!r) return json(500, { error: `[contract-payment] row ${row} 없음` });
  applyUserFields(r, b);
  touch(r);
  return { ok: true };
});

/** DELETE /:row[?cascade=meeting] — 행 삭제. cascade 면 계약 미팅을 예약으로 되돌린다. */
register("DELETE", "/api/contract-payment/:row", ({ parts, query }) => {
  const row = rowParam(parts[0]!);
  if (row === null) return json(400, { error: "row 정수 필수 (≥3)" });
  const i = store.contracts.findIndex((r) => r?.row === row);
  const r = i >= 0 ? store.contracts[i] : undefined;
  if (i >= 0) store.contracts.splice(i, 1);
  touched.delete(row);
  if (query.get("cascade") !== "meeting") return { ok: true };
  if (r && isManual(r.linkedMeetingId)) return { ok: true, cascade: "영업기록 없이 추가한 업체 — 되돌릴 미팅 없음", meetingId: null, 미팅날짜: null };
  const 계약일 = str(r?.계약일).trim(), 업체명 = str(r?.업체명).trim();
  if (!계약일 || !업체명) return { ok: true, cascade: "row 의 계약일/업체명 비어있어 cascade 생략", meetingId: null, 미팅날짜: null };
  const m = store.meetings.find((x) => x?.미팅날짜 === 계약일 && String(x.업체명 ?? "").trim() === 업체명 && x.상태 === "계약");
  if (!m) return { ok: true, cascade: `매칭 계약 미팅 없음 (${계약일} / ${업체명}) — 미팅 상태 변경 안 함`, meetingId: null, 미팅날짜: 계약일 };
  Object.assign(m, { 상태: "예약", 계약여부: false, 수임비: 0, 계약조건: "" });
  emit({ type: "meeting-changed", meeting: m });
  return { ok: true, cascade: `미팅 ${m.업체명} (${계약일}) 계약 → 예약 복원`, meetingId: m.id, 미팅날짜: 계약일 };
});

/** POST /:row/terminate — 해지(해지일=오늘 KST, 사유 필수, 반환액, 숨김). */
register("POST", "/api/contract-payment/:row/terminate", ({ parts, body }) => {
  const row = rowParam(parts[0]!);
  if (row === null) return json(400, { error: "row 정수 필수 (≥3)" });
  const b = (body ?? {}) as Row;
  if (!str(b.사유).trim()) return json(400, { error: "해지 사유를 입력해 주세요" });
  if (b.반환액 !== undefined && !(typeof b.반환액 === "number" && b.반환액 >= 0)) return json(400, { error: "반환액은 0 이상의 숫자여야 해요" });
  const r = rowOf(row);
  if (!r) return json(500, { error: `[contract-payment] row ${row} 없음` });
  Object.assign(r, { 해지일: todayISO, 해지사유: str(b.사유).trim(), 반환액: won(b.반환액), 해지숨김: b.숨김 === true });
  touch(r);
  return { ok: true };
});

/** GET /:row/link-meeting?meetingId= — 「영업기록 없이 추가」 업체 ↔ 미팅 연결 전 비교 자료. */
register("GET", "/api/contract-payment/:row/link-meeting", ({ parts, query }) => {
  const row = rowParam(parts[0]!);
  if (row === null) return json(400, { error: "row 정수 필수 (≥3)" });
  const r = rowOf(row);
  if (!r) return json(404, { error: "업체를 찾지 못했어요. 새로고침 후 다시 해 주세요." });
  if (!isManual(r.linkedMeetingId)) return json(409, { error: "이미 영업기록과 연결된 업체예요." });
  const id = query.get("meetingId") ?? "";
  const m = store.meetings.find((x) => x?.id === id);
  if (!m) return json(404, { error: "미팅을 찾지 못했어요." });
  const saved = archive.get(refOf(r.계약일, r.업체명));
  return {
    contract: { row, 계약일: r.계약일, 업체명: r.업체명, 수임비: r.수임비, 업체정보: hasInfo(saved) ? saved : null },
    meeting: { id: m.id, 미팅날짜: m.미팅날짜, 업체명: m.업체명, 상태: m.상태, 수임비: m.수임비 ?? 0, 업체정보: m.업체정보 ?? null },
    updatedAt: { contract: touched.get(row) ?? null, contractInfo: null, meeting: null },
  };
});

/** POST /:row/link-meeting — 연결 실행. 02 행 재사용(계약일=미팅날짜) → 미팅 계약 → 06 업체정보 → 할 일 키 이동. */
register("POST", "/api/contract-payment/:row/link-meeting", ({ parts, body }) => {
  const row = rowParam(parts[0]!);
  if (row === null) return json(400, { error: "row 정수 필수 (≥3)" });
  const b = (body ?? {}) as Row;
  const 업체명 = str(b.업체명).trim();
  if (!str(b.meetingId) || !업체명 || 업체명.length > 100 || !(Number.isInteger(b.수임비) && b.수임비 >= 0)) return json(400, { error: "입력을 확인해 주세요." });
  const r = rowOf(row);
  if (!r) return json(404, { error: "업체를 찾지 못했어요. 새로고침 후 다시 해 주세요." });
  if (!isManual(r.linkedMeetingId)) return json(409, { error: "이미 영업기록과 연결된 업체예요." });
  const m = store.meetings.find((x) => x?.id === b.meetingId);
  if (!m) return json(404, { error: "미팅을 찾지 못했어요." });
  if (store.contracts.some((x) => x !== r && x?.linkedMeetingId === m.id)) return json(409, { error: "이 미팅은 이미 다른 업체와 연결돼 있어요." });
  if (!m.미팅날짜) return json(400, { error: "미팅 날짜가 없는 미팅은 연결할 수 없어요." });
  const oldRef = refOf(r.계약일, r.업체명);
  const 계약일 = m.미팅날짜;
  const 수임비 = Math.max(0, Math.round(b.수임비));
  const info = companyInfo(b.업체정보 && typeof b.업체정보 === "object" ? b.업체정보 : {});
  Object.assign(r, { 계약일, 업체명, 수임비, linkedMeetingId: m.id }, isCarry(m) ? { 구분: "이월", 이월원본행id: m.이월원본행id || m.id } : {});
  touch(r);
  Object.assign(m, { 상태: "계약", 계약여부: true, 수임비, 업체명, 업체정보: info });
  emit({ type: "meeting-changed", meeting: m });
  const newRef = refOf(계약일, 업체명);
  archive.delete(oldRef);
  archive.set(newRef, info);
  for (const t of store.todos) if (t && normRef(t.contractRef) === normRef(oldRef)) Object.assign(t, { contractRef: newRef, 업체명 });
  return { ok: true, row, failures: [] };
});

// ── /api/todos ───────────────────────────────────────────────
register("GET", "/api/todos", ({ query }) => {
  if (query.get("all") === "1") return { todos: [...store.todos].filter(Boolean).sort(byCreated) };
  const ref = query.get("contractRef");
  if (!ref) return json(400, { error: "contractRef 필수" });
  return { todos: store.todos.filter((t) => t && normRef(t.contractRef) === normRef(ref)).sort(byCreated) };
});

/** POST — 새 할 일·이미 한 일. operationId 가 있으면 그 id(같은 키 재시도 = 원본, 다른 내용 = 409). → { ok, todo } */
register("POST", "/api/todos", ({ body }) => {
  const b = (body ?? {}) as Row;
  const err = todoInvalid(b);
  if (err) return json(400, { error: err });
  const todo: Row = {
    id: typeof b.operationId === "string" && b.operationId ? b.operationId : uuid(),
    contractRef: str(b.contractRef), institutionRef: str(b.institutionRef), 업체명: str(b.업체명), type: b.type ?? "기타",
    제목: b.제목, 예정일자: b.예정일자, 예정시각: str(b.예정시각), 장소: str(b.장소), 상세: str(b.상세),
    showOnCalendar: b.showOnCalendar !== false, 완료여부: false, 생성시각: nowISO(), 분류: str(b.분류),
    기록종류: b.기록종류 ?? "todo", slot: Number.isInteger(b.slot) ? b.slot : null, result: "", prevId: str(b.prevId), 종료시각: str(b.종료시각),
  };
  const same = store.todos.find((t) => t?.id === todo.id);
  if (same) {
    const keys = ["contractRef", "제목", "예정일자", "예정시각", "type", "기록종류"];
    if (keys.every((k) => same[k] === todo[k])) return { ok: true, todo: same };
    return json(409, { error: "같은 요청 키로 다른 내용이 저장돼 있어요.", todo: same });
  }
  store.todos.push(todo);
  return { ok: true, todo };
});

const TODO_PATCH_KEYS = ["institutionRef", "slot", "업체명", "type", "제목", "예정일자", "예정시각", "장소", "상세", "showOnCalendar", "완료여부", "result", "종료시각"];
register("PATCH", "/api/todos/:id", ({ parts, body }) => {
  const b = (body ?? {}) as Row;
  if (b.제목 !== undefined && !(typeof b.제목 === "string" && b.제목.length >= 1)) return json(400, { error: "제목 필수" });
  if (b.예정일자 !== undefined && !ISO.test(String(b.예정일자))) return json(400, { error: "YYYY-MM-DD" });
  if (b.예정시각 !== undefined && b.예정시각 !== "" && !HM.test(String(b.예정시각))) return json(400, { error: "HH:MM" });
  if (b.type !== undefined && !TODO_TYPES.includes(b.type)) return json(400, { error: "type 형식" });
  if (b.result !== undefined && !(typeof b.result === "string" && b.result.length <= 200)) return json(400, { error: "result 형식" });
  const t = store.todos.find((x) => x?.id === parts[0]);
  if (!t) return json(500, { error: `[todos] 존재하지 않는 할 일: ${parts[0]}` });
  for (const k of TODO_PATCH_KEYS) if (b[k] !== undefined) t[k] = b[k];
  return { ok: true };
});

register("DELETE", "/api/todos/:id", ({ parts }) => {
  const i = store.todos.findIndex((x) => x?.id === parts[0]);
  if (i >= 0) store.todos.splice(i, 1);
  return { ok: true };
});

// ── /api/company-info (계약 카드 업체정보) ────────────────────
register("GET", "/api/company-info", ({ query }) => {
  const 계약일 = (query.get("계약일") ?? "").trim(), 업체명 = (query.get("업체명") ?? "").trim();
  if (!계약일 || !업체명) return json(400, { error: "계약일·업체명 필수" });
  return { 업체정보: companyInfoFor(계약일, 업체명) };
});
/** POST — 06 보관 + 04 원본 미팅(같은 날·같은 이름)의 업체정보도 같이. */
register("POST", "/api/company-info", ({ body }) => {
  const b = (body ?? {}) as Row;
  const 계약일 = str(b.계약일).trim(), 업체명 = str(b.업체명).trim();
  if (!계약일 || !업체명 || (b.업체정보 != null && typeof b.업체정보 !== "object")) return json(400, { error: "invalid_input" });
  const info = companyInfo(b.업체정보 ?? {});
  archive.set(refOf(계약일, 업체명), info);
  const m = meetingFor(계약일, 업체명);
  if (m) m.업체정보 = info;
  return { ok: true };
});

// ── /api/grant-matches (맞춤공고 — 가상 공고 4건) ──────────────
const GRANTS = [
  { id: "g-mock-1", title: "소상공인 정책자금(일반경영안정) 2차 접수", agency: "가상 소상공인 지원기관", region: "", regionText: "전국", maxAmount: "7천만원", due: 10, seen: -1, industry: "" },
  { id: "g-mock-2", title: "중소기업 혁신성장 지원사업 추가 모집", agency: "가상 중소기업 지원기관", region: "", regionText: "전국", maxAmount: "최대 3억원", due: 4, seen: 0, industry: "제조" },
  { id: "g-mock-3", title: "충남 소상공인 경영안정자금", agency: "가상 충남 보증기관", region: "충남", regionText: "충남", maxAmount: "5천만원", due: null, seen: -2, industry: "" },
  { id: "g-mock-4", title: "경기 중소기업 육성자금(시설)", agency: "가상 경기 지원기관", region: "경기", regionText: "경기", maxAmount: "10억원", due: 20, seen: -3, industry: "" },
];
register("GET", "/api/grant-matches", () => {
  const announcements: Row = {};
  for (const g of GRANTS) {
    const deadlineDate = g.due === null ? "" : addDays(todayISO, g.due);
    announcements[g.id] = {
      id: g.id, title: g.title, agency: g.agency, regionText: g.regionText, maxAmount: g.maxAmount,
      deadlineText: deadlineDate ? `${md(deadlineDate)} 마감` : "예산 소진 시까지", deadlineDate, link: "", lastSeen: addDays(todayISO, g.seen),
    };
  }
  const companies: Row = {};
  for (const r of store.contracts) {
    if (!r || isTerminated(r)) continue;
    const ci = companyInfoFor(r.계약일, r.업체명);
    const ref = refOf(r.계약일, r.업체명);
    if (!ci) {
      companies[ref] = { hasInfo: false, noRegion: false, matches: [] };
      continue;
    }
    const region = (ci.지역시도 || ci.소재지.split(/\s+/)[0] || "").trim();
    const industry = `${ci.업태} ${ci.업종주생산품목} ${ci.주생산품목}`;
    const matches: Row[] = [];
    for (const g of GRANTS) {
      if (g.region && !region.startsWith(g.region)) continue;
      const urgent = g.due !== null && g.due <= 7;
      const reasons = [`지역 ${g.regionText}`];
      if (g.industry && !industry.includes(g.industry)) matches.push({ id: g.id, verdict: "check", reasons: ["업종 확인 필요"], urgent });
      else matches.push({ id: g.id, verdict: "match", reasons: g.industry ? [...reasons, `업종 ${g.industry}업`] : reasons, urgent });
    }
    companies[ref] = { hasInfo: true, noRegion: !region, matches };
  }
  return { announcements, companies, unavailable: false };
});

// ── /api/dashboard ───────────────────────────────────────────
register("GET", "/api/dashboard", () => {
  const meetings = store.meetings.filter((m) => m && inCourse(m.미팅날짜) && !isCarry(m));
  const rows = store.contracts.filter(Boolean);
  const terminated = rows.filter((r) => isTerminated(r) && !isManual(r.linkedMeetingId) && inCourse(r.계약일));
  const matrix = CHANNELS.map((채널) => ({ 채널, 생산: 0, 유입: 0, 컨택진행: 0, 미팅예약: 0, 미팅완료: 0, 계약: 0 }));
  const byCh = (c: string) => matrix.find((x) => x.채널 === c);
  const weeklyContracts = new Array(STATS_WEEKS).fill(0);
  const weeklyActivity = new Array(STATS_WEEKS).fill(0);
  for (const d of datesBetween(COURSE_START, COURSE_LAST < todayISO ? COURSE_LAST : todayISO)) {
    const w = courseWeek(d);
    for (const [c, f] of Object.entries(daySales(d))) {
      const x = byCh(c)!;
      x.생산 += f.production;
      x.유입 += f.inflow;
      x.컨택진행 += f.contactProgress;
      x.미팅예약 += f.meetingReservation;
      weeklyActivity[w - 1] += f.production + f.contactProgress * 1.5;
    }
  }
  for (const m of meetings) {
    const x = byCh(m.channel);
    const w = courseWeek(m.미팅날짜);
    if (done(m)) {
      if (x) x.미팅완료++;
      weeklyActivity[w - 1] += 2;
    }
    if (m.상태 === "계약") {
      if (x) x.계약++;
      weeklyContracts[w - 1]++;
    }
  }
  // 해지 계약은 계약 수에서 뺀다(서버 렌더 직전 오버레이).
  for (const r of terminated) {
    const x = byCh(channelOf(r) ?? "");
    if (x && x.계약 > 0) x.계약--;
    const w = courseWeek(r.계약일);
    if (weeklyContracts[w - 1] > 0) weeklyContracts[w - 1]--;
  }
  const dbCost = PURCHASES.filter((p) => p.date >= COURSE_START && p.date <= COURSE_LAST).reduce((s, p) => s + p.amount, 0);
  const fee = rows.filter((r) => !isCarry(r) && !isTerminated(r) && inCourse(r.계약일)).reduce((s, r) => s + won(r.수임비), 0);
  return {
    kpi: { 누적수임비: fee },
    channelMatrix: matrix,
    weeklyTrend: weeklyContracts.map((계약수, i) => ({ 주차: i + 1, 계약수, 활동량: Math.round(weeklyActivity[i] * 10) / 10 })),
    costBreakdown: [
      { 채널: "매입DB", 비용: dbCost },
      { 채널: "직접생산", 비용: 0 },
      { 채널: "현수막", 비용: 0 },
    ],
    콜지기소수임비: 0,
    contractChannels: rows.map((r) => ({ key: channelKey(r), channel: channelOf(r) })),
  };
});

// ── /api/badges (lib/analytics/badges 판정을 줄여서) ───────────
register("GET", "/api/badges", () => {
  const rows = store.contracts.filter((r) => r && !isCarry(r));
  const contractDates = rows.map((r) => r.계약일).filter((d) => ISO.test(d) && d <= todayISO).sort();
  const paidDates = rows.flatMap((r) => [r.수납1, r.수납2, r.수납3, ...(r.추가진행 ?? [])])
    .filter((s) => s && s.수납액 > 0 && ISO.test(s.수납일) && s.수납일 <= todayISO).map((s) => s.수납일).sort();
  const meetings = store.meetings.filter((m) => m && !isCarry(m));
  const doneDates = meetings.filter((m) => done(m) && m.미팅날짜 <= todayISO).map((m) => m.미팅날짜).sort();
  const bookDates = meetings.map((m) => m.예약일).filter((d) => ISO.test(String(d)) && d <= todayISO).sort();
  const todoDates = store.todos.filter(Boolean).map((t) => String(t.생성시각).slice(0, 10)).filter((d) => ISO.test(d) && d <= todayISO).sort();
  const active = new Set<string>();
  const contactDays: string[] = [];
  for (const d of datesBetween(COURSE_START, todayISO)) {
    const fs = Object.values(daySales(d));
    if (fs.some((f) => f.production || f.inflow || f.contactProgress || f.meetingReservation)) active.add(d);
    if (fs.some((f) => f.contactProgress)) contactDays.push(d);
  }
  const dbDates = PURCHASES.map((p) => p.date).filter((d) => d <= todayISO).sort();
  for (const d of [...doneDates, ...bookDates, ...contractDates]) active.add(d);
  const days = [...active].sort();
  const at = (list: string[], n: number) => list[n - 1] ?? null;
  const badge = (id: string, earnedOn: string | null, progress: Row | null = null) => ({ id, earned: !!earnedOn, earnedOn, progress });
  const step = (id: string, list: string[], max: number, unit: string) =>
    badge(id, at(list, max), { cur: Math.min(list.length, max), max, unit });
  return {
    partial: false,
    badges: [
      badge("first-activity", at(days, 1)),
      step("days-3", days, 3, "일"),
      step("days-7", days, 7, "일"),
      step("days-10", days, 10, "일"),
      step("days-30", days, 30, "일"),
      step("days-100", days, 100, "일"),
      badge("first-consult", at(contactDays, 1)),
      badge("first-meeting", at(doneDates, 1)),
      badge("first-contract", at(contractDates, 1)),
      badge("first-payment", at(paidDates, 1)),
      step("contracts-5", contractDates, 5, "건"),
      badge("first-db", at(dbDates, 1)),
      badge("first-dbsheet", at(dbDates, 1)),
      badge("first-contact", at(contactDays, 1)),
      badge("first-booking", at(bookDates, 1)),
      badge("first-todo", at(todoDates, 1)),
      badge("first-goal", friOf(COURSE_START) < COURSE_START ? COURSE_START : friOf(COURSE_START)),
      badge("first-company", at(contractDates, 1), { cur: 3, max: 3, unit: "칸" }),
      badge("push-on", null),
      badge("graduate", null),
    ],
  };
});

// ── /api/inbox (비서 사서함 — 아침·저녁 요약 2건) ──────────────
const yesterday = addDays(todayISO, -1);
const INBOX: Row[] = [
  {
    id: "00000000-0000-4000-c000-000000000001", slot: "morning", localDate: todayISO, sentAt: "08:00", readAt: null,
    headline: "오늘 미팅 1건 · 밀린 할 일 2건부터 챙겨요",
    sections: [
      { key: "meeting", title: "오늘 미팅", items: [{ key: "m1", label: "사랑식품", detail: "14:00 · 대구 달서", badge: "오늘", href: "/schedule", time: "14:00" }] },
      { key: "work", title: "실무 할 일", items: [
        { key: "w1", label: "가람정밀", detail: "보증 심사 결과 확인 · 신용보증재단", badge: "오늘", href: "/payment" },
        { key: "w2", label: "다솜환경", detail: "기보 기술평가 실사 · 15:30", badge: "오늘", href: "/payment" },
      ] },
      { key: "missed", title: "놓친 일", items: [
        { key: "x1", label: "가람정밀", detail: "추가 서류(부가세 신고서) 요청", badge: "D+08", href: "/payment", overdueDays: 8 },
        { key: "x2", label: "다솜환경", detail: "사업계획서 보완 자료 요청", badge: "D+03", href: "/payment", overdueDays: 3 },
      ] },
    ],
  },
  {
    id: "00000000-0000-4000-c000-000000000002", slot: "evening", localDate: yesterday, sentAt: "21:00", readAt: kst(yesterday, "21:20"),
    headline: "내일 미팅 1건 · 오늘 남은 일 1건",
    sections: [
      { key: "left", title: "오늘 남은 일", items: [{ key: "l1", label: "다솜환경", detail: "사업계획서 보완 자료 요청", badge: "D+02", href: "/payment" }] },
      { key: "tomorrow", title: "내일 약속", items: [{ key: "t1", label: "사랑식품", detail: "14:00 미팅", badge: "내일", href: "/schedule", time: "14:00" }] },
    ],
  },
];
const entryOf = (r: Row) => ({
  id: r.id, slot: r.slot, localDate: r.localDate, sentAt: r.sentAt, headline: r.headline, readAt: r.readAt,
  counts: r.sections.map((s: Row) => ({ key: s.key, title: s.title, n: s.items.length })),
});
register("GET", "/api/inbox", () => ({
  available: true, viewingOther: false, entries: INBOX.map(entryOf), unread: INBOX.filter((r) => !r.readAt).length,
}));
register("GET", "/api/inbox/:id", ({ parts }) => {
  const r = INBOX.find((x) => x.id === parts[0]);
  if (!r) return json(404, { error: "요약을 찾지 못했어요." });
  const report = { ...entryOf(r), sections: r.sections };
  if (!r.readAt) r.readAt = nowISO(); // 열면 읽음(응답은 열기 전 상태)
  return { report };
});

// ── /api/first-steps (6주차 수강생 — 첫걸음은 이미 끝나 숨김) ─────
let firstSteps: Row = {
  memory: { hidden: true, never: [], finished: ["purchase", "db-add", "contact", "meeting", "result", "payment"], reviewSeen: true, started: true },
  done: ["purchase", "lead", "contact", "meeting", "result", "payment", "review"],
};
register("GET", "/api/first-steps", () => ({ state: firstSteps }));
register("PUT", "/api/first-steps", ({ body }) => {
  const b = body as Row;
  if (!b || typeof b !== "object" || !b.memory || typeof b.memory !== "object") return json(400, { error: "invalid" });
  firstSteps = {
    memory: {
      hidden: b.memory.hidden === true, never: Array.isArray(b.memory.never) ? b.memory.never : [],
      finished: Array.isArray(b.memory.finished) ? b.memory.finished : [], reviewSeen: b.memory.reviewSeen === true, started: b.memory.started === true,
    },
    done: Array.isArray(b.done) ? b.done : [],
  };
  return { state: firstSteps };
});

// ── /api/weekly-goals (주간목표·PT과제) ───────────────────────
const GOAL_KEYS = ["production", "inflow", "contacts", "meetings", "contracts"];
const ENROLLMENT = JSON.stringify([ME.cohort, COURSE_START]);
type GoalRecord = { goals: Row; task: string; revision: number; updatedAt: string | null };
const goals = new Map<string, GoalRecord>();
const privates = new Map<string, Row>();
{
  const current = goalWeekOf(todayISO);
  const TASKS: Record<number, string> = {
    1: "1. 매입DB 첫 구매분 정리\n2. 첫 통화 스크립트 연습",
    2: "1. 매입DB 40건 첫 연락\n2. 미팅 1건 잡기",
    3: "1. 가람정밀 미팅 준비\n2. 직접생산 DB 만들기",
    4: "1. 다솜환경 계약 서류 받기\n2. 추가 매입DB 구매",
    5: "1. 마루전기 서류 안내\n2. 사랑식품 미팅 잡기",
  };
  for (let w = 1; w <= current; w++) {
    const { start } = goalWindow(w);
    goals.set(start, {
      goals: { production: 8 + w * 2, inflow: 6 + w * 2, contacts: 5 + w * 2, meetings: w >= 2 ? 2 : 1, contracts: w >= 3 ? 1 : 0 },
      task: w === current
        ? "1. 사랑식품 미팅 결과 정리\n2. 바름물산 서류 안내 · 진행기관 정하기\n3. 새 DB 3곳(하늘인쇄·가온테크·누리화학) 첫 연락"
        : TASKS[w] ?? "1. 진행건 할 일 정리\n2. 새 DB 첫 연락",
      revision: 1,
      updatedAt: kst(start, "09:30"),
    });
  }
}
const goalRecord = (start: string): GoalRecord => goals.get(start) ?? { goals: Object.fromEntries(GOAL_KEYS.map((k) => [k, null])), task: "", revision: 0, updatedAt: null };
/** 서버 context() — 다른 수강생·바뀐 수강 정보·틀린 주차는 막는다. */
function goalTarget(q: URLSearchParams): { week: number } | Row {
  const student = q.get("student")?.trim();
  if (student && student.toLowerCase() !== ME.email) return json(403, { error: "수강생 계정을 확인해 주세요." });
  const date = q.get("date") || todayISO;
  if (!ISO.test(date)) return json(400, { error: "날짜를 확인해 주세요." });
  const sel = q.get("week");
  const week = sel === null ? goalWeekOf(date) : Number(sel);
  if (!Number.isSafeInteger(week) || week < 1 || week > 5200) return json(400, { error: "주차를 확인해 주세요." });
  const enrollment = q.get("enrollment");
  if (enrollment !== null && enrollment !== ENROLLMENT) return json(409, { error: "수강 정보가 바뀌었어요. 새로 불러와 주세요." });
  return { week };
}
const isTarget = (x: Row): x is { week: number } => typeof x.week === "number";
register("GET", "/api/weekly-goals", ({ query }) => {
  const t = goalTarget(query);
  if (!isTarget(t)) return t;
  const win = goalWindow(t.week);
  const weekData = (start: string, week: number) => ({ week, start, end: addDays(start, 6), record: goalRecord(start), actuals: actuals(start, addDays(start, 6)) });
  return {
    student: { email: ME.email, name: ME.name, cohort: ME.cohort, courseStart: COURSE_START, region: "서울", trainers: ["가상 트레이너"] },
    current: weekData(win.start, t.week),
    previous: t.week > 1 ? weekData(win.prevStart, t.week - 1) : null,
    reporting: { start: win.prevStart, end: win.prevEnd, actuals: actuals(win.prevStart, win.prevEnd) },
    cumulative: t.week > 1 ? actuals(win.firstStart, win.prevEnd) : { production: 0, inflow: 0, contacts: 0, meetings: 0, contracts: 0 },
    canReadInternal: false,
    graduated: false,
  };
});
const isCount = (v: unknown) => v === null || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 2147483647);
register("PUT", "/api/weekly-goals", ({ query, body }) => {
  if (!query.get("student")?.trim()) return json(400, { error: "저장할 수강생을 확인해 주세요." });
  const t = goalTarget(query);
  if (!isTarget(t)) return t;
  if (!query.has("week") || !query.has("enrollment")) return json(400, { error: "저장할 주차와 수강 정보를 확인해 주세요." });
  const b = body as Row;
  const ok = b && typeof b === "object" && b.goals && typeof b.goals === "object" &&
    Object.keys(b.goals).every((k) => GOAL_KEYS.includes(k)) && GOAL_KEYS.every((k) => isCount(b.goals[k])) &&
    typeof b.task === "string" && b.task.length <= 10000 && Number.isInteger(b.revision) && b.revision >= 0;
  if (!ok) return json(400, { error: "목표는 0 이상의 정수 또는 빈칸으로 입력해 주세요." });
  const start = goalWindow(t.week).start;
  if (goalRecord(start).revision !== b.revision) return json(409, { error: "다른 곳에서 수정했어요. 입력을 보관한 뒤 최신 내용을 불러와 주세요." });
  goals.set(start, { goals: { ...b.goals }, task: b.task, revision: b.revision + 1, updatedAt: nowISO() });
  return { revision: b.revision + 1 };
});
register("GET", "/api/weekly-goals/internal", ({ query }) => {
  const t = goalTarget(query);
  if (!isTarget(t)) return t;
  return privates.get(goalWindow(t.week).start) ?? { specialNotes: "", priorOutcome: "", revision: 0, updatedAt: null };
});
register("PUT", "/api/weekly-goals/internal", ({ query, body }) => {
  const t = goalTarget(query);
  if (!isTarget(t)) return t;
  if (!query.has("week") || !query.has("enrollment")) return json(400, { error: "저장할 주차와 수강 정보를 확인해 주세요." });
  const b = body as Row;
  if (!b || typeof b.specialNotes !== "string" || typeof b.priorOutcome !== "string" || !Number.isInteger(b.revision)) return json(400, { error: "입력을 확인해 주세요." });
  const start = goalWindow(t.week).start;
  const cur = privates.get(start);
  if ((cur?.revision ?? 0) !== b.revision) return json(409, { error: "다른 곳에서 수정했어요. 입력을 보관한 뒤 최신 내용을 불러와 주세요." });
  privates.set(start, { specialNotes: b.specialNotes, priorOutcome: b.priorOutcome, revision: b.revision + 1, updatedAt: nowISO() });
  return { revision: b.revision + 1 };
});
register("GET", "/api/weekly-goals/overview", () => {
  const week = goalWeekOf(todayISO);
  return [{ email: ME.email, name: ME.name, cohort: ME.cohort, week, record: goalRecord(goalWindow(week).start), error: null }];
});

// ── /api/expenses (비용 원장 — 읽기만. 대시보드 「추가 비용」 칸) ───
const CAT = (i: number) => `00000000-0000-4000-d000-${String(i).padStart(12, "0")}`;
const created = kst(COURSE_START, "09:00");
const CATEGORIES = [
  { id: CAT(1), name: "홍보물", isSystem: false, deletedAt: null, archivedAt: null, createdAt: created, updatedAt: created },
  { id: CAT(2), name: "교통비", isSystem: false, deletedAt: null, archivedAt: null, createdAt: created, updatedAt: created },
  { id: CAT(9), name: "미분류", isSystem: true, deletedAt: null, archivedAt: null, createdAt: created, updatedAt: created },
];
const EXPENSES = [
  { id: CAT(101), categoryId: CAT(1), categoryName: "홍보물", itemName: "명함·리플릿 인쇄", amountWon: 88_000, periodStart: addDays(COURSE_START, 2), periodEnd: addDays(COURSE_START, 2), source: "one_time" },
  { id: CAT(102), categoryId: CAT(2), categoryName: "교통비", itemName: "미팅 이동 주유비", amountWon: 120_000, periodStart: addDays(todayISO, -20), periodEnd: addDays(todayISO, -20), source: "one_time" },
];
register("GET", "/api/expenses", ({ query }) => {
  const view = query.get("view") ?? "month";
  const month = query.get("month");
  if (view === "month" && !/^\d{4}-\d{2}$/.test(month ?? "")) return json(400, { error: "month가 필요해요." });
  const categoryId = query.get("categoryId");
  const entries = EXPENSES.filter((e) =>
    view === "month" ? e.periodStart.slice(0, 7) === month : view === "category" ? e.categoryId === categoryId : true);
  const totals = new Map<string, Row>();
  for (const e of entries) {
    const t = totals.get(e.categoryId) ?? { categoryId: e.categoryId, categoryName: e.categoryName, amountWon: 0 };
    t.amountWon += e.amountWon;
    totals.set(e.categoryId, t);
  }
  return {
    view, month: view === "month" ? month : null,
    categories: CATEGORIES.filter((c) => !c.isSystem),
    entries, categoryTotals: [...totals.values()], additionalCostTotal: entries.reduce((s, e) => s + e.amountWon, 0),
  };
});
register("GET", "/api/expense-categories", () => ({ categories: CATEGORIES }));
register("GET", "/api/expense-recurring-rules", () => ({ asOfDate: todayISO, rules: [] }));
