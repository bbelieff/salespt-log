/**
 * 가상 응답 — STEP 1 DB: DB생산(/api/db) · DB 목록(/api/db-sheet) · 일별 기록(/api/daily) · 발굴(/api/leads) ·
 * 컨택 대본(/api/contact-script) · 통화 정리(/api/calls, 꺼짐). 업체정보(/api/company-info)는 fx-pay 가 먼저 등록해 그쪽이 응답한다.
 *
 * 모양은 실제 서버(lib/service/db-sheet.ts · lib/repo/db/db-sheet.ts · lib/service/contact.ts)를 따른다.
 *  - DB 목록 줄 = CAST 15곳. 일정 목업(fx-schedule)이 미팅을 만든 업체는 meetingId = CAST id 로 잇는다.
 *  - 줄을 그릴 때마다 store.meetings(미팅 상태·업체정보)·store.contracts(실무/수납 상태·행 번호)를 다시 비춘다.
 *  - 유입·컨택 기여는 실제처럼 store.daily 에 더하고 뺀다(dbSheetInflow·dbSheetContacts 꼬리표).
 *    store.daily[날짜] = { channels: Record<채널, {production, inflow, contactProgress, meetingReservation, dbSheetInflow, dbSheetContacts}> }
 *    meetingReservation 은 읽을 때 store.meetings(예약일·채널 카드 수)로 다시 센다(ADR-0010).
 *  - DB 목록에서 미팅예약을 등록하면 store.meetings 에 미팅을 넣고 emit({type:"meeting-booked"}).
 * 이름·전화·주소는 전부 가상(story.ts). 네트워크·비밀값 없음.
 */
import { register, json } from "./mock";
import { CAST, PURCHASES, todayISO, addDays, type Cast } from "./story";
import { store, emit } from "./store";

type Channel = "매입DB" | "직접생산" | "현수막" | "콜·지·기·소";
const CHANNELS: Channel[] = ["매입DB", "직접생산", "현수막", "콜·지·기·소"];
const isChannel = (v: unknown): v is Channel => CHANNELS.includes(v as Channel);
const isISO = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const COURSE_START = addDays(todayISO, -38); // fx-core /api/me 와 같은 값
const MSG_CONFLICT = "다른 화면에서 변경되었습니다. 입력 내용을 보관한 뒤 새로고침해 주세요.";
const MSG_INPUT = "날짜·유입채널·필수 입력값을 확인해 주세요.";

function uuid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  const h = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16));
  h[12] = "4";
  h[16] = "89ab"[Math.floor(Math.random() * 4)] ?? "8";
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
const hhmmKST = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).replace(/^24/, "00");
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
/** 금~목 주의 금요일(lib/util/week friOf 와 같은 셈). */
function friOf(iso: string): string {
  const dow = new Date(iso + "T00:00:00Z").getUTCDay();
  return addDays(iso, -((dow + 2) % 7));
}
function formatPhone(raw: string): string {
  const d = String(raw ?? "").replace(/\D/g, "").replace(/^82(?=10)/, "0");
  return /^01[016789]\d{8}$/.test(d) ? d.replace(/^(\d{3})(\d{4})(\d{4})$/, "$1-$2-$3") : String(raw ?? "");
}
const normName = (s: string) => String(s ?? "").replace(/^\(변경\)\s*/, "").replace(/\(주\)|㈜|주식회사|\(유\)|유한회사/g, "").replace(/[\s.,·\-_()]/g, "").toLowerCase();
function similarName(a: string, b: string): boolean {
  const x = normName(a), y = normName(b);
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 2 && (x.includes(y) || y.includes(x)));
}

// ── 업체정보(CompanyInfo 63칸 — 빈 칸도 키를 다 채워 실제 서버 응답과 같게) ─────────────
const CI_KEYS = "개업일 사업자구분 사업자등록번호 소재지 소유여부 업종주생산품목 과년도매출 금년도매출 기대출사업자 사대보험직원 특허및인증 업체기타메모 대표자이름 연락처통신사 신용점수 기대출개인 자택주소지 대표소유여부 동종업계경력 대표기타메모 대표자생년월일 과년도매출Y2 과년도매출Y3 과세유형 업태 법인등록번호 임차보증금 임차월세 임차면적 주민등록번호 결산연도 영업이익 당기순이익 이자비용 자산총계 부채총계 자본총계 반기별매출 면세수입금액 부채비율 이자보상배율 당기순이익률 매출증가율 주생산품목 대표임차보증금 대표임차월세 대표임차면적 매출Y상 매출Y하 매출Y1상 매출Y1하 매출Y2상 매출Y2하 매출Y3상 매출Y3하 매출증가율Y3Y2 매출증가율Y2Y1 매출증가율Y1Y 매출기준연도 지역시도 지역시군구 대분류 제외업종 공고특성 표준산업분류 이메일".split(" ");
function fullCi(partial: Record<string, unknown> | null | undefined = {}): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of CI_KEYS) out[k] = typeof partial?.[k] === "string" ? partial[k] : "";
  if (partial && typeof partial.커스텀 === "object" && partial.커스텀) out.커스텀 = clone(partial.커스텀);
  return out;
}

// ── CAST → DB 목록 줄 ─────────────────────────────────────────────
const SUPPLIER: Record<Channel, string> = { 매입DB: "", 직접생산: "메타 광고", 현수막: "별빛현수막", "콜·지·기·소": "지인·소개" };
const CREDIT = ["720점", "680점", "750점", "640점", "800점"];
const SALES = ["3억", "1억 2천", "5억", "8천만", "2억 5천"];
const FUNDS = ["5천만원", "3천만원", "1억", "7천만원", "2억"];
/** fx-pay 가 계약 행을 아직 안 채웠을 때만 쓰는 실무/수납 상태(계약 5곳). */
const CAST_WORK: Record<number, string> = { 1: "수납완료", 2: "승인", 3: "진행", 4: "진행대기", 5: "진행대기" };
const bizNo = (n: number) => `000-00-${String(n).padStart(5, "0")}`;
const addressOf = (c: Cast, n: number) => `${c.region} 가상로 ${n * 7}`;
function castCi(c: Cast, n: number, full: boolean): Record<string, any> {
  const base = { 대표자이름: c.owner, 신용점수: CREDIT[n % 5] ?? "", 업종주생산품목: c.industry, 소재지: addressOf(c, n) };
  if (!full) return fullCi(base);
  const [시도 = "", 시군구 = ""] = c.region.split(" ");
  return fullCi({
    ...base, 개업일: `20${String(12 + (n % 10)).padStart(2, "0")}-0${1 + (n % 9)}-15`, 사업자구분: n % 3 === 0 ? "법인" : "개인",
    사업자등록번호: bizNo(n), 소유여부: n % 2 ? "임차" : "자가", 업태: c.industry, 과년도매출: SALES[n % 5] ?? "", 금년도매출: SALES[(n + 1) % 5] ?? "",
    사대보험직원: String(1 + (n % 6)), 연락처통신사: ["SKT", "KT", "LGU+"][n % 3] ?? "", 지역시도: 시도, 지역시군구: 시군구,
  });
}

let autoSeq = 0;
const minISO = (...xs: string[]) => xs.filter(Boolean).sort()[0] ?? "";
function castLead(c: Cast, n: number): any {
  // 일정 목업(fx-schedule, 먼저 로드)이 이 업체 미팅을 만들었으면 그 미팅에 잇는다 — 차오름상회(완료)·큰별산업(취소) 포함.
  const seeded = store.meetings.find((m) => m?.id === c.id);
  const linked = !!seeded || c.stage === "meeting" || c.stage === "contract";
  const reserved = !linked ? "" : isISO(seeded?.예약일) ? (seeded.예약일 as string) : minISO(addDays(c.inflow, n <= 8 ? 2 : 1), c.meetingDate ?? "", todayISO);
  const address = addressOf(c, n);
  const lead: any = {
    id: c.id, supplier: c.supplier || SUPPLIER[c.channel], date: c.inflow, channel: c.channel,
    company: c.company, owner: c.owner, phone: c.phone, biz: bizNo(n), address, industry: c.industry,
    credit: CREDIT[n % 5], sales: SALES[n % 5], arrears: "없음", funds: FUNDS[n % 5], next: "", memo: "",
    asReceived: false, asNote: "",
    contact: { ci: castCi(c, n, linked), note: "", date: c.inflow, meetingDate: "", time: "", place: address, reservationNote: "", registered: false, companyName: c.company },
    recording: { inflow: true, activities: true },
    revision: 1, result: "미컨택", first: "", firstManual: false, hasQualifiedContact: false, stage: "미컨택", meetingId: null,
    followUp: { generation: 0, completedGeneration: null, lastContactDate: "" },
    _recorded: { inflow: true, contacts: [] as string[], meeting: false }, _hist: [] as any[], _cast: c.stage, _castNo: n,
  };
  if (linked) {
    Object.assign(lead, {
      result: "컨택진행", first: reserved, hasQualifiedContact: true, stage: c.stage === "contract" ? "계약" : "미팅예약", meetingId: c.id,
      followUp: { generation: 0, completedGeneration: null, lastContactDate: reserved },
      _auto: ++autoSeq, _autoDate: reserved,
    });
    lead.contact = { ...lead.contact, note: c.stage === "contract" ? "운전자금 상담 · 계약 진행" : "미팅 희망 · 재무자료 준비 요청", date: reserved, meetingDate: seeded?.미팅날짜 ?? c.meetingDate ?? "", time: seeded?.미팅시간 ?? c.meetingTime ?? "", registered: true };
    lead._hist = [{ date: reserved, result: "컨택진행", qualified: true }];
    lead._recorded = { inflow: true, contacts: [reserved], meeting: true };
  }
  // 컨택 중 두 곳 — 미팅 뒤 후속 통화가 오늘로 잡혀 있다(대시보드 「오늘 챙길 일」).
  const yesterday = addDays(todayISO, -1);
  if (c.company === "차오름상회") {
    const was = (lead._hist as any[]).find((h) => h.date === yesterday);
    Object.assign(lead, { result: "재통화", first: lead.first || yesterday, next: todayISO, followUp: { generation: 1, completedGeneration: 0, lastContactDate: yesterday } });
    if (!lead.meetingId) lead.stage = "DB컨택중";
    lead.contact = { ...lead.contact, date: yesterday, note: lead.meetingId ? "미팅 뒤 검토 중 · 오늘 오후 다시 통화" : "오후 3시 이후 다시 통화 원함" };
    lead._hist = [...(lead._hist as any[]).filter((h) => h.date !== yesterday), { date: yesterday, result: "재통화", qualified: !!was?.qualified }].sort((a, b) => a.date.localeCompare(b.date));
  } else if (c.company === "큰별산업") {
    const day = reserved || yesterday;
    Object.assign(lead, { result: "부재", next: todayISO, absences: [{ date: day, hour: 18 }], followUp: { generation: 1, completedGeneration: 0, lastContactDate: day } });
    lead.contact = { ...lead.contact, date: day, note: "미팅 취소 뒤 다시 잡으려 했으나 부재" };
    lead._hist = lead._hist.length ? lead._hist.map((h: any) => (h.date === day ? { ...h, result: "부재" } : h)) : [{ date: day, result: "부재", qualified: false }];
  }
  return lead;
}

// ── 일별 기록(store.daily) ───────────────────────────────────────
type Metrics = { production: number; inflow: number; contactProgress: number; meetingReservation: number; dbSheetInflow: number; dbSheetContacts: number };
/** 미팅예약 = 그 예약일·채널의 미팅 카드 수(ADR-0010). fx-schedule·fx-pay 와 같은 셈(변경으로 생긴 새 카드는 빼고). */
const reservationCount = (date: string, ch: Channel) =>
  store.meetings.filter((m) => m && !m._cleared && !m._deleted && m.예약일 === date && m.channel === ch && !m.previousMeetingId).length;
/** store.daily 칸 — meetingReservation 은 읽을 때마다 store.meetings 에서 다시 센다(일정 목업의 주간 퍼널도 같은 값을 읽는다). */
function newMetrics(date: string, ch: Channel): Metrics {
  const m = { production: 0, inflow: 0, contactProgress: 0, dbSheetInflow: 0, dbSheetContacts: 0 } as Metrics;
  Object.defineProperty(m, "meetingReservation", { enumerable: true, get: () => reservationCount(date, ch), set: () => {} });
  return m;
}
function dayRow(date: string): { channels: Record<Channel, Metrics> } {
  const cur = store.daily[date];
  if (cur?.channels) return cur;
  const row = { channels: Object.fromEntries(CHANNELS.map((ch) => [ch, newMetrics(date, ch)])) as Record<Channel, Metrics> };
  store.daily[date] = row;
  return row;
}
/** 손으로 적은 숫자(꼬리표 없음). 직접생산 생산 = 유입 미러(ADR-0024). */
function bumpManual(date: string, ch: Channel, d: Partial<Metrics>) {
  const m = dayRow(date).channels[ch];
  for (const k of Object.keys(d) as (keyof Metrics)[]) m[k] = Math.max(0, m[k] + (d[k] ?? 0));
  if (ch === "직접생산" && d.inflow) m.production = Math.max(0, m.production + d.inflow);
}
/** DB 목록이 넣은 숫자(꼬리표 함께) — 실제 applyDeltas 와 같은 셈. */
function bumpTagged(date: string, ch: Channel, inflow: number, contacts: number) {
  if (!isISO(date) || !isChannel(ch)) return;
  const m = dayRow(date).channels[ch];
  m.inflow = Math.max(0, m.inflow + inflow);
  m.dbSheetInflow = Math.max(0, m.dbSheetInflow + inflow);
  if (ch === "직접생산" || ch === "콜·지·기·소") m.production = Math.max(0, m.production + inflow);
  m.contactProgress = Math.max(0, m.contactProgress + contacts);
  m.dbSheetContacts = Math.max(0, m.dbSheetContacts + contacts);
}

type ImpactRow = { date: string; channel: Channel; inflow: number; contacts: number; meetings: number };
type Impact = { inflow: number; contacts: number; meetings: number; rows: ImpactRow[]; blockedReason?: string };
const zeroImpact = (): Impact => ({ inflow: 0, contacts: 0, meetings: 0, rows: [] });
/** contributionImpact 와 같은 셈 — 유입(유입일·채널)과 실적 컨택(컨택일·채널) 기여의 차이. */
function impactOf(before: any | null, after: any | null): Impact {
  const rows = new Map<string, ImpactRow>();
  for (const [lead, sign] of [[before, -1], [after, 1]] as const) {
    if (!lead?._recorded) continue;
    const add = (date: string, inflow: number, contacts: number) => {
      const key = date + ":" + lead.channel;
      const r = rows.get(key) ?? { date, channel: lead.channel, inflow: 0, contacts: 0, meetings: 0 };
      r.inflow += inflow * sign; r.contacts += contacts * sign; rows.set(key, r);
    };
    if (lead._recorded.inflow) add(lead.date, 1, 0);
    for (const date of lead._recorded.contacts ?? []) add(date, 0, 1);
  }
  const changed = [...rows.values()].filter((r) => r.inflow || r.contacts);
  return { inflow: changed.reduce((n, r) => n + r.inflow, 0), contacts: changed.reduce((n, r) => n + r.contacts, 0), meetings: 0, rows: changed };
}
function applyImpact(impact: Impact) { for (const r of impact.rows) bumpTagged(r.date, r.channel, r.inflow, r.contacts); }
function mergeImpact(list: Impact[]): Impact {
  const out = zeroImpact();
  for (const i of list) {
    for (const r of i.rows) {
      const t = out.rows.find((x) => x.date === r.date && x.channel === r.channel);
      if (t) { t.inflow += r.inflow; t.contacts += r.contacts; t.meetings += r.meetings; } else out.rows.push({ ...r });
    }
    out.inflow += i.inflow; out.contacts += i.contacts; out.meetings += i.meetings;
    if (i.blockedReason) out.blockedReason = i.blockedReason;
  }
  return out;
}

// ── DB생산(/api/db) 장부 ─────────────────────────────────────────
const dbBook: Record<"purchases" | "productions" | "banners" | "leads", any[]> = {
  purchases: PURCHASES.map((p, i) => ({ row: i + 2, 구매일: p.date, 업체명: p.supplier, 개당단가: Math.round(p.amount / p.qty), 주문개수: p.qty, 기타: "", 부가세여부: false })),
  productions: [
    { row: 2, 시작일: addDays(todayISO, -30), 종료일: addDays(todayISO, -16), 소재: "메타", 기간예산: 150_000, 생산개수: 0, 기타: "1차 리드광고", 부가세여부: false, _auto: true },
    { row: 3, 시작일: addDays(todayISO, -6), 종료일: addDays(todayISO, 8), 소재: "메타", 기간예산: 300_000, 생산개수: 0, 기타: "2차 리드광고", 부가세여부: false, _auto: true },
  ],
  banners: [
    { row: 2, 날짜: addDays(todayISO, -21), 업체명: "별빛현수막", 도착일: addDays(todayISO, -19), 개당단가: 9_000, 주문개수: 30, 기타: "", 부가세여부: false },
    { row: 3, 날짜: addDays(todayISO, -8), 업체명: "별빛현수막", 도착일: addDays(todayISO, -6), 개당단가: 9_500, 주문개수: 20, 기타: "", 부가세여부: false },
  ],
  leads: CAST.filter((c) => c.channel === "콜·지·기·소").map((c, i) => ({
    row: i + 2, 구분: ["소개", "기고객", "지인"][i % 3], 접수일: c.inflow, 대표자명: c.owner, 업체명: c.company,
    소개처: ["가상 거래처", "기존 고객", "지인 모임"][i % 3], 연락처: c.phone, 조건: "",
  })),
};
const BOOK_KEY: Record<Channel, keyof typeof dbBook> = { 매입DB: "purchases", 직접생산: "productions", 현수막: "banners", "콜·지·기·소": "leads" };
const FORM_ONLY = ["총액", "예산입력", "row", "_auto"];
const directProduced = (from: string, to: string) =>
  Object.entries(store.daily).reduce((n, [d, v]) => n + (isISO(from) && isISO(to) && d >= from && d <= to ? Number(v?.channels?.직접생산?.inflow ?? 0) : 0), 0);
function bookView(key: keyof typeof dbBook): any[] {
  return dbBook[key].map((r) => {
    const out = clone(r);
    delete out._auto;
    if (key === "purchases" || key === "banners") out.주문금액 = Number(r.개당단가 || 0) * Number(r.주문개수 || 0);
    if (key === "productions" && r._auto) out.생산개수 = directProduced(r.시작일, r.종료일);
    return out;
  });
}

// ── 씨앗: DB 목록 · 일별 기록 ───────────────────────────────────
store.dbRows.push(...CAST.map((c, i) => castLead(c, i + 1)));
// 공급처 비교용 — 산 DB 중 거절로 끝난 줄(한빛DB 19 · 온누리DB 17). 다음 연락일이 없어 「오늘 챙길 일」에는 안 나온다.
{
  const NAMES = ["가온", "나눔", "다올", "라온", "마중", "바다", "새봄", "아라", "자연", "차림", "큰솔", "타래", "파랑", "하늘", "고운", "늘봄", "단비", "로운", "미소", "보람"];
  const KIND = ["상사", "산업", "유통", "식품", "기업", "테크", "물류", "건설"];
  const REGIONS = ["서울 강서", "경기 부천", "인천 서구", "경기 화성", "대전 유성", "광주 서구"];
  const fill = (supplier: string, n: number, from: number, seed: number) => {
    for (let i = 0; i < n; i++) {
      const k = seed + i;
      const inflow = addDays(todayISO, -(from - Math.floor((i * (from - 5)) / n)));
      const c: Cast = {
        id: `00000000-0000-4000-9100-${String(k).padStart(12, "0")}`, phone: `010-0000-${String(2000 + k)}`,
        company: `${NAMES[k % NAMES.length] ?? "가온"}${KIND[(k * 3) % KIND.length] ?? "상사"}`, owner: `${"김이박최정강조윤장임"[k % 10]}가상`, channel: "매입DB", supplier,
        inflow, stage: "contacted", region: REGIONS[k % REGIONS.length] ?? "서울 강서", industry: "도소매업",
      };
      const lead = castLead(c, 100 + k);
      const day = addDays(inflow, 1);
      const consulted = k % 4 === 0;
      Object.assign(lead, {
        result: consulted ? "상담 후 거절" : "단순거절", first: day, hasQualifiedContact: consulted,
        followUp: { generation: 1, completedGeneration: 1, lastContactDate: day },
      });
      lead.contact = { ...lead.contact, date: day, note: consulted ? "상담했으나 자금 필요 없음" : "관심 없음" };
      lead._hist = [{ date: day, result: lead.result, qualified: consulted }];
      lead._recorded = { inflow: true, contacts: consulted ? [day] : [], meeting: false };
      store.dbRows.push(lead);
    }
  };
  fill("한빛DB", 19, 30, 1);
  fill("온누리DB", 17, 14, 40);
  // 구매목록에 안 적은 공급처 — DB관리 탭 「DB생산」 옆 숫자·공급처별 비용 「구매 기록 없음」 줄을 보여 준다.
  fill("새빛DB", 6, 9, 70);
}
for (const lead of store.dbRows) applyImpact(impactOf(null, lead));
for (const p of dbBook.purchases) bumpManual(p.구매일, "매입DB", { production: p.주문개수 });
bumpManual(addDays(todayISO, -18), "현수막", { production: 12 });
bumpManual(addDays(todayISO, -10), "현수막", { production: 10 });
// 수강 첫날~2주 뒤까지 칸을 미리 만든다 — 일정·대시보드 목업이 모든 날을 같은 규칙(store.daily)으로 읽게.
for (let d = COURSE_START; d <= addDays(todayISO, 14); d = addDays(d, 1)) dayRow(d);
// 이번 주(금~어제) — DB 목록 밖에서 손으로 적은 작은 숫자. 오늘은 CAST 기여만.
for (let d = friOf(todayISO); d < todayISO; d = addDays(d, 1)) {
  const k = daysBetween(d, todayISO);
  bumpManual(d, "매입DB", { inflow: k % 2 ? 2 : 1, contactProgress: k % 3 === 1 ? 1 : 0 });
  if (k === 1 || k === 3) bumpManual(d, "직접생산", { inflow: 1 });
  if (k === 1 || k === 3) bumpManual(d, "현수막", { production: k === 1 ? 4 : 6 });
}

// ── 미팅·계약 비추기 ────────────────────────────────────────────
const MEETING_STAGE: Record<string, string> = { 예약: "미팅예약", 변경: "미팅변경", 계약: "계약", 완료: "완료", 취소: "미팅취소" };
const liveMeetings = (): any[] => store.meetings.filter((m) => m && !m._cleared && !m._deleted && isChannel(m.channel));
function effectiveMeeting(id: string | null): { meeting: any; lineage: string[] } {
  const seen = new Set<string>();
  let current = store.meetings.find((m) => m?.id === id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    const cur = current;
    const child = store.meetings.find((m) => m?.previousMeetingId === cur.id && !m._cleared && !seen.has(m.id));
    if (!child) break;
    current = child;
  }
  return { meeting: current, lineage: [...seen] };
}
/** 일정 목업이 미팅을 받은 예약일로 CAST 줄의 컨택일·실적 날짜를 맞춘다(일정·일별 기록·DB 목록 숫자 일치). */
function syncAuto() {
  for (const lead of store.dbRows) {
    if (!lead._auto || !lead.meetingId) continue;
    const m = store.meetings.find((x) => x?.id === lead.meetingId);
    const want = isISO(m?.예약일) ? (m.예약일 as string) : null;
    if (!want || want === lead._autoDate) continue;
    const before = clone(lead), from = lead._autoDate as string;
    const swap = (d: string) => (d === from ? want : d);
    lead._hist = lead._hist.map((h: any) => ({ ...h, date: swap(h.date) }));
    lead._recorded.contacts = [...new Set<string>(lead._recorded.contacts.map(swap))].sort();
    if (lead.first === from) lead.first = want;
    lead.contact.date = swap(lead.contact.date);
    if (lead.followUp) lead.followUp.lastContactDate = swap(lead.followUp.lastContactDate);
    lead._autoDate = want;
    applyImpact(impactOf(before, lead));
  }
}
const QUALIFIED = ["컨택진행", "상담 후 거절"];
const CONTACT_STAGES = ["미컨택", "DB컨택중", "상담 중", "장기관리", "진행종료"];
function contactStage(l: any, consulted: boolean): string {
  if (l.meetingId || (l.stage && !CONTACT_STAGES.includes(l.stage))) return l.stage;
  if (l.manualStage) return l.manualStage;
  if (l.result === "AS예정") return "진행종료";
  if (consulted) return "상담 중";
  if (l.result === "단순거절" || l.result === "재통화") return "DB컨택중";
  return "미컨택";
}
const consultedOf = (l: any) => (l._hist?.length ? l._hist.some((h: any) => QUALIFIED.includes(h.result)) : (l.hasQualifiedContact ?? !!l.first));
function funnelOf(l: any): string {
  if (l.meetingId && l.stage === "계약") return "계약";
  if (l.meetingId && ["미팅예약", "미팅변경", "완료"].includes(l.stage)) return "미팅";
  if (l.hasQualifiedContact ?? !!l.first) return "상담";
  return l.result !== "미컨택" ? "연락" : "유입";
}
/** buildWorkStatusItems 의 줄인 판정(할 일 연결은 빼고) — 진행대기·진행·승인·수납대기·수납완료. */
function workStage(contracts: any[]): string {
  const ORDER: [string, string][] = [["waiting", "진행대기"], ["progress", "진행"], ["approved", "승인"], ["collection-waiting", "수납대기"], ["collected", "수납완료"]];
  const text = (v: unknown) => String(v ?? "").trim();
  const has = (s: any) => !!(text(s.진행기관) || text(s.진행상품) || text(s.메모) || text(s.현황) || (s.진행률 && s.진행률 !== "0%") || Number(s.승인금액) > 0 || Number(s.수납액) > 0 || s.수납일);
  const seen = new Set<string>();
  for (const cp of contracts) {
    const slots = [cp.수납1, cp.수납2, cp.수납3, ...(Array.isArray(cp.추가진행) ? cp.추가진행 : [])].map((s) => s ?? {});
    const filled = slots.filter(has), live = filled.filter((s) => s.진행률 !== "중도중지");
    if (filled.length && !live.length) continue;
    for (const s of live.length ? live : slots.slice(0, 1)) {
      if (Number(s.수납액) > 0) seen.add("collected");
      else if (s.수납일 && s.수납일 >= todayISO) seen.add("collection-waiting");
      else if (Number(s.승인금액) > 0) seen.add("approved");
      else if (text(s.진행상품) || text(s.메모) || text(s.현황) || (s.진행률 && s.진행률 !== "0%") || s.수납일) seen.add("progress");
      else seen.add("waiting");
    }
  }
  return ORDER.filter(([k]) => seen.has(k)).map(([, label]) => label).join(" · ") || "진행대기";
}
/** 서버 읽기 투영 — 내부 기록(_recorded 등)은 빼고, 미팅·계약 상태를 비춘다. */
function present(l: any): any {
  const out = clone(l);
  for (const k of Object.keys(out)) if (k.startsWith("_")) delete out[k];
  out.inflowStatus = l._recorded?.inflow ? { state: "recorded", date: l.date, channel: l.channel, count: 1 } : { state: "excluded", count: 0 };
  if (!out.meetingId) out.stage = contactStage(out, consultedOf(l));
  else {
    const { meeting: m, lineage } = effectiveMeeting(out.meetingId);
    // 일정에서 지운 미팅(fx-schedule 은 store.meetings 에서 빼 둔다) → 실제 투영처럼 「미팅 삭제됨」.
    if (m?._cleared || (!m && store.meetings.length > 0)) out.stage = "미팅 삭제됨";
    else if (m && MEETING_STAGE[m.상태 ?? "예약"]) {
      out.result = !out.result || out.result === "미컨택" ? "컨택진행" : out.result;
      out.stage = MEETING_STAGE[m.상태 ?? "예약"];
      out.effectiveMeetingId = m.id;
      out.meetingLineageIds = lineage;
      out.contact = { ...out.contact, ci: m.업체정보 ? fullCi(m.업체정보) : out.contact.ci, companyName: m.업체명 || out.contact.companyName, meetingDate: m.미팅날짜 ?? "", time: m.미팅시간 ?? "", place: m.장소 ?? "", reservationNote: m.예약비고 ?? "" };
    }
  }
  out.funnel = funnelOf(out);
  if (!out.meetingId) return out;
  const ids = new Set([out.meetingId, out.effectiveMeetingId, ...(out.meetingLineageIds ?? [])].filter(Boolean));
  const linked = store.contracts.filter((cp) => cp?.linkedMeetingId && ids.has(cp.linkedMeetingId));
  if (linked.length) {
    const live = linked.filter((cp) => !cp.해지숨김 && !String(cp.해지일 ?? "").trim());
    if (!live.length) return { ...out, stage: "계약해지", funnel: "미팅" };
    const row = live.find((cp) => typeof cp.row === "number")?.row;
    return { ...out, funnel: "계약", stage: workStage(live), ...(row ? { contractRow: row } : {}) };
  }
  // 실무/수납 목업이 아직 계약 행을 안 채웠을 때만 — CAST 계약 5곳을 계약 단계로 보인다.
  if (!store.contracts.length && l._cast === "contract") return { ...out, funnel: "계약", stage: CAST_WORK[l._castNo] ?? "진행대기" };
  return out;
}
const listView = () => [...store.dbRows].sort((a, b) => (a.date === b.date ? String(a.id).localeCompare(b.id) : a.date < b.date ? 1 : -1)).map(present);
const trash: { lead: any; deletedAt: string }[] = [];
const suppliers = () => [...new Set([...store.dbRows, ...trash.map((t) => t.lead)].map((l) => String(l.supplier ?? "").trim()).filter(Boolean))].sort();

// ── /api/db-sheet 명령 ─────────────────────────────────────────
class Fail { constructor(public status: number, public body: Record<string, unknown>) {} }
const fail = (status: number, error: string, extra: Record<string, unknown> = {}): never => { throw new Fail(status, { error, ...extra }); };
const find = (id: unknown) => store.dbRows.find((l) => l.id === id);
function expected(id: unknown, revision: unknown): any {
  const lead = find(id);
  if (!lead || lead.revision !== revision) fail(409, MSG_CONFLICT);
  return lead;
}
function replace(next: any) { const i = store.dbRows.findIndex((l) => l.id === next.id); if (i >= 0) store.dbRows[i] = next; }
function commit(old: any, next: any): Impact { const impact = impactOf(old, next); replace(next); applyImpact(impact); return impact; }
const one = (lead: any, impact: Impact = zeroImpact()) => ({ leads: [present(lead)], impact });
const withoutManual = (l: any) => { const c = { ...l }; delete c.manualStage; return c; };
/** 서버 withAbsence 와 같은 규칙 — 같은 날짜·시각은 한 번, 최근 60줄. */
const withAbsence = (list: any[] | undefined, add: { date: string; hour: number }, drop?: { date: string; hour: number }) => {
  const same = (a: any, b?: any) => !!b && a.date === b.date && a.hour === b.hour;
  return [...(list ?? []).filter((a) => !same(a, add) && !same(a, drop)), add].sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour).slice(-60);
};
const qualifiedDates = (l: any): string[] => [...new Set<string>((l._hist ?? []).filter((h: any) => h.qualified).map((h: any) => h.date))].sort();
const TEXT_KEYS = ["supplier", "company", "owner", "biz", "address", "industry", "credit", "sales", "arrears", "funds", "memo"];
function normalizeInput(raw: any): any {
  if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !isISO(raw.date) || !isChannel(raw.channel)) fail(400, MSG_INPUT);
  const out: any = { ...raw, phone: formatPhone(raw.phone ?? ""), next: isISO(raw.next) ? raw.next : "" };
  for (const k of TEXT_KEYS) out[k] = typeof raw[k] === "string" ? raw[k] : "";
  const c = raw.contact ?? {};
  out.contact = { ci: fullCi(c.ci), note: c.note ?? "", date: isISO(c.date) ? c.date : "", meetingDate: c.meetingDate ?? "", time: c.time ?? "", place: c.place ?? "", reservationNote: c.reservationNote ?? "", registered: !!c.registered, companyName: c.companyName ?? "" };
  return out;
}
function duplicatesOf(input: any, except: Set<string>): any[] {
  const digits = (p: string) => String(p ?? "").replace(/\D/g, "");
  const key = (s: string) => String(s ?? "").normalize("NFKC").replace(/\s/g, "").toLowerCase();
  return store.dbRows.filter((l) => !except.has(l.id) && (
    (digits(input.biz).length === 10 && digits(input.biz) === digits(l.biz)) ||
    (!!key(input.company) && key(input.company) === key(l.company)) ||
    (digits(input.phone).length >= 9 && digits(input.phone) === digits(l.phone))));
}
function create(input: any): any {
  const recording = input.recording && typeof input.recording.inflow === "boolean" ? { inflow: input.recording.inflow, activities: input.recording.activities !== false } : { inflow: true, activities: true };
  return {
    ...input, asReceived: input.asReceived ?? false, asNote: input.asNote ?? "", firstManual: false, recording,
    contact: { ...input.contact, registered: false }, revision: 1, result: "미컨택", first: "", hasQualifiedContact: false,
    stage: "미컨택", meetingId: null, followUp: { generation: 0, completedGeneration: null, lastContactDate: "" },
    _recorded: { inflow: recording.inflow, contacts: [], meeting: false }, _hist: [],
  };
}
const batches = new Map<string, string[]>();
const LINKED_KEYS = ["ci", "companyName", "meetingDate", "time", "place", "reservationNote"];

function command(cmd: any): unknown {
  switch (cmd?.action) {
    case "save": {
      const input = normalizeInput(cmd.lead), old = find(input.id);
      if (cmd.revision === null ? !!old : !old || old.revision !== cmd.revision) fail(409, MSG_CONFLICT);
      if (!old) {
        if (!cmd.allowDuplicate) { const dup = duplicatesOf(input, new Set([input.id])); if (dup.length) fail(409, "같은 업체가 이미 있어요. 기존 업체를 수정하거나 별도로 등록해 주세요.", { code: "duplicate", duplicates: dup.map((l) => ({ id: l.id, company: l.company, phone: l.phone })), duplicateLeadId: input.id }); }
        const lead = create(input); store.dbRows.push(lead);
        const impact = impactOf(null, lead); applyImpact(impact); return one(lead, impact);
      }
      const linked = !!old.meetingId, g = old.followUp?.generation ?? 0;
      const next = {
        ...old, ...Object.fromEntries(TEXT_KEYS.map((k) => [k, input[k]])), date: input.date, channel: linked ? old.channel : input.channel, phone: input.phone,
        asReceived: input.asReceived ?? old.asReceived ?? false, asNote: input.asNote ?? old.asNote ?? "",
        next: cmd.scheduleNext ? input.next : old.next, revision: old.revision + 1,
        contact: { ...input.contact, ...(linked ? Object.fromEntries(LINKED_KEYS.map((k) => [k, old.contact[k]])) : {}), registered: old.contact.registered },
        followUp: { generation: g + (cmd.scheduleNext ? 1 : 0), completedGeneration: old.followUp?.completedGeneration ?? null, lastContactDate: old.followUp?.lastContactDate ?? "" },
      };
      return one(next, commit(old, next));
    }
    case "contact": {
      const old = expected(cmd.id, cmd.revision);
      if (!isISO(cmd.date) || typeof cmd.result !== "string") fail(400, MSG_INPUT);
      if (cmd.result === "컨택진행" && !old.meetingId) fail(409, "미팅예약은 미팅 날짜·시간을 넣어 예약해야 기록돼요. 오른쪽 「미팅예약」에서 날짜·시간을 정해 주세요.");
      const qualified = QUALIFIED.includes(cmd.result);
      const prev = (old._hist as any[]).find((h) => h.date === cmd.date);
      const hist = [...(old._hist as any[]).filter((h) => h.date !== cmd.date), { date: cmd.date, result: cmd.result, qualified: qualified || !!prev?.qualified }].sort((a, b) => a.date.localeCompare(b.date));
      const consulted = hist.some((h) => QUALIFIED.includes(h.result));
      const g = old.followUp?.generation ?? 0, consumed = !old.next || cmd.date >= old.next, kept = consumed ? "" : old.next;
      const nextDate = ["부재", "재통화"].includes(cmd.result) && !kept ? addDays(cmd.date, 1) : kept;
      const first = old.first || (["단순거절", "재통화", "컨택진행", "상담 후 거절"].includes(cmd.result) ? cmd.date : "");
      const base = withoutManual(old);
      const called = cmd.result === "부재" && Number.isInteger(cmd.hour) && cmd.hour >= 8 && cmd.hour <= 21;
      const next = {
        ...base, ...(called ? { absences: withAbsence(old.absences, { date: cmd.date, hour: cmd.hour }) } : {}), next: nextDate, revision: old.revision + 1, result: cmd.result, first, hasQualifiedContact: hist.some((h) => h.qualified),
        stage: old.meetingId ? old.stage : contactStage({ ...base, stage: "", result: cmd.result }, consulted),
        contact: { ...old.contact, date: cmd.date, note: typeof cmd.note === "string" ? cmd.note : old.contact.note },
        followUp: { generation: g + (nextDate !== kept ? 1 : 0), completedGeneration: consumed ? g : old.followUp?.completedGeneration ?? null, lastContactDate: [old.followUp?.lastContactDate ?? "", cmd.date].sort().at(-1) },
        _hist: hist, _recorded: { ...old._recorded, contacts: old.recording?.activities === false ? old._recorded.contacts : [...new Set([...old._recorded.contacts, ...hist.filter((h) => h.qualified).map((h) => h.date)])].sort() },
      };
      return one(next, commit(old, next));
    }
    case "first-date": {
      const old = expected(cmd.id, cmd.revision);
      const first = isISO(cmd.first) ? cmd.first : "";
      const next: any = { ...old, first, firstManual: first !== "", hasQualifiedContact: old.hasQualifiedContact ?? !!old.first, revision: old.revision + 1 };
      if (!first && old.first) next.firstCleared = true; else if (first) delete next.firstCleared;
      replace(next); return one(next);
    }
    case "schedule": {
      const old = expected(cmd.id, cmd.revision);
      const next = { ...old, next: isISO(cmd.next) ? cmd.next : "", revision: old.revision + 1, followUp: { ...(old.followUp ?? { completedGeneration: null, lastContactDate: "" }), generation: (old.followUp?.generation ?? 0) + 1 } };
      replace(next); return one(next);
    }
    case "stage": {
      const old = expected(cmd.id, cmd.revision);
      if (old.meetingId) fail(409, "미팅이 연결된 업체는 STEP 2 일정·계약에서 상태를 바꿔 주세요.");
      if (!["장기관리", "진행종료", "DB컨택중"].includes(cmd.stage)) fail(400, MSG_INPUT);
      const next = { ...old, manualStage: cmd.stage, stage: cmd.stage, revision: old.revision + 1 };
      replace(next); return one(next);
    }
    case "absence": {
      const old = expected(cmd.id, cmd.revision), e = cmd.entry;
      if (!isISO(e?.date) || !Number.isInteger(e?.hour) || e.hour < 8 || e.hour > 21) fail(400, MSG_INPUT);
      const rest = (old.absences ?? []).filter((a: any) => !(a.date === e.date && a.hour === e.hour));
      let next: any;
      if (cmd.remove) next = { ...old, absences: rest, revision: old.revision + 1 };
      else {
        const reschedule = !old.next || old.next <= e.date;
        next = { ...old, absences: withAbsence(old.absences, { date: e.date, hour: e.hour }, cmd.replace), revision: old.revision + 1 };
        if (reschedule) next = { ...next, next: addDays(e.date, 1), followUp: { ...(old.followUp ?? { completedGeneration: null, lastContactDate: "" }), generation: (old.followUp?.generation ?? 0) + 1 } };
      }
      replace(next); return one(next);
    }
    case "inflow-preview": case "inflow": {
      const old = expected(cmd.id, cmd.revision), inflow = !!cmd.inflow;
      const next = { ...old, revision: old.revision + 1, recording: { inflow, activities: old.recording?.activities !== false }, _recorded: { ...old._recorded, inflow } };
      if (cmd.action === "inflow-preview") return one(old, impactOf(old, next));
      return one(next, commit(old, next));
    }
    case "recording-preview": case "recording": {
      const old = expected(cmd.id, cmd.revision), rec = { inflow: !!cmd.recording?.inflow, activities: cmd.recording?.activities !== false };
      const next = { ...old, recording: rec, revision: old.revision + 1, _recorded: { ...old._recorded, inflow: old._recorded.inflow || rec.inflow, contacts: rec.activities ? [...new Set([...old._recorded.contacts, ...qualifiedDates(old)])].sort() : old._recorded.contacts } };
      if (cmd.action === "recording-preview") return one(old, impactOf(old, next));
      return one(next, commit(old, next));
    }
    case "delete-preview": case "delete": {
      const old = expected(cmd.id, cmd.revision);
      const impact = impactOf(old, null);
      let reason: string | undefined;
      if (old.meetingId) {
        const m = store.meetings.find((x) => x?.id === old.meetingId);
        if ((m && !m._cleared) || (!store.meetings.length && (old._cast === "meeting" || old._cast === "contract"))) reason = "미팅이 남아 있어요. STEP 2 일정·계약에서 먼저 확인해 주세요.";
        else if (store.contracts.some((cp) => cp?.linkedMeetingId === old.meetingId)) reason = "연결된 일정·계약이 있어 영구삭제할 수 없어요.";
      }
      if (reason) impact.blockedReason = reason;
      if (cmd.action === "delete-preview") return one(old, impact);
      if (reason) fail(409, reason);
      trash.unshift({ lead: clone(old), deletedAt: new Date().toISOString() });
      store.dbRows.splice(store.dbRows.indexOf(old), 1);
      applyImpact(impact);
      return { leads: [], impact, deletedId: old.id };
    }
    case "trash-restore": {
      const ids: string[] = Array.isArray(cmd.ids) ? cmd.ids : [];
      const picked = trash.filter((t) => ids.includes(t.lead.id) && !find(t.lead.id));
      if (!cmd.allowDuplicate) for (const t of picked) {
        const dup = duplicatesOf(t.lead, new Set([t.lead.id]));
        if (dup.length) fail(409, "같은 업체가 이미 있어요. 기존 업체를 수정하거나 별도로 등록해 주세요.", { code: "duplicate", duplicates: dup.map((l) => ({ id: l.id, company: l.company, phone: l.phone })), duplicateLeadId: t.lead.id });
      }
      const back = picked.map((t) => t.lead);
      for (let i = trash.length - 1; i >= 0; i--) if (ids.includes(trash[i]!.lead.id)) trash.splice(i, 1);
      store.dbRows.push(...back);
      const impact = mergeImpact(back.map((l) => impactOf(null, l)));
      applyImpact(impact);
      return { leads: back.map(present), impact };
    }
    case "trash-empty": {
      const ids: string[] | null = Array.isArray(cmd.ids) ? cmd.ids : null;
      const before = trash.length;
      for (let i = trash.length - 1; i >= 0; i--) if (!ids || ids.includes(trash[i]!.lead.id)) trash.splice(i, 1);
      return { leads: [], impact: zeroImpact(), emptied: before - trash.length };
    }
    case "import": {
      const done = batches.get(cmd.batchId);
      if (done) return { leads: done.map(find).filter(Boolean).map(present), impact: zeroImpact() };
      if (!Array.isArray(cmd.leads) || !cmd.leads.length) fail(400, MSG_INPUT);
      const inputs = (cmd.leads as any[]).map(normalizeInput);
      const allow = new Set<string>(Array.isArray(cmd.allowDuplicateIds) ? cmd.allowDuplicateIds : []);
      for (const input of inputs) {
        if (allow.has(input.id) || find(input.id)) continue;
        const dup = duplicatesOf(input, new Set([input.id]));
        if (dup.length) fail(409, "같은 업체가 이미 있어요. 기존 업체를 수정하거나 별도로 등록해 주세요.", { code: "duplicate", duplicates: dup.map((l) => ({ id: l.id, company: l.company, phone: l.phone })), duplicateLeadId: input.id });
      }
      const added = inputs.filter((i) => !find(i.id)).map(create);
      store.dbRows.push(...added);
      batches.set(cmd.batchId, inputs.map((i) => i.id));
      const impact = mergeImpact(added.map((l) => impactOf(null, l)));
      applyImpact(impact);
      return { leads: inputs.map((i) => find(i.id)).filter(Boolean).map(present), impact };
    }
    case "link-meeting": {
      const old = expected(cmd.id, cmd.revision);
      if (old.meetingId) fail(409, "이미 미팅이 연결된 업체예요.");
      const m = store.meetings.find((x) => x?.id === cmd.meetingId);
      if (!m || m._cleared) fail(409, "연결할 미팅을 찾지 못했어요. 새로고침해 주세요.");
      if (store.dbRows.some((l) => l.meetingId === cmd.meetingId)) fail(409, "이 미팅은 이미 다른 DB 에 연결돼 있어요.");
      const next = { ...withoutManual(old), meetingId: cmd.meetingId, linkedExisting: true, contact: { ...old.contact, registered: true }, revision: old.revision + 1 };
      replace(next); return one(next);
    }
    case "channel": {
      // 유형 바꾸기(서버 changeDbSheetChannel 과 같은 모양) — DB·이어진 미팅 유형을 함께 옮긴다. 유입·컨택은 commit 이, 미팅 수는 읽을 때 미팅 목록에서 다시 센다.
      const old = expected(cmd.id, cmd.revision);
      if (!isChannel(cmd.channel)) fail(400, MSG_INPUT);
      if (cmd.channel === old.channel) return one(old);
      const next = { ...old, channel: cmd.channel, revision: old.revision + 1 };
      const ids = new Set([old.meetingId].filter(Boolean));
      for (const m of store.meetings) if (m && !m._cleared && (ids.has(m.id) || ids.has(m.previousMeetingId))) { ids.add(m.id); m.channel = cmd.channel; }
      return one(next, commit(old, next));
    }
    case "unlink-meeting": {
      const old = expected(cmd.id, cmd.revision);
      if (!old.meetingId || !old.linkedExisting) fail(409, "이 DB 에서 직접 등록한 미팅은 연결을 풀 수 없어요. STEP 2 일정·계약에서 관리해 주세요.");
      const next: any = { ...old, meetingId: null, contact: { ...old.contact, registered: false }, revision: old.revision + 1 };
      delete next.linkedExisting;
      next.stage = contactStage({ ...next, stage: "" }, consultedOf(next));
      replace(next); return one(next);
    }
    case "meeting": {
      const old = expected(cmd.id, cmd.revision);
      if (old.meetingId) return one(old);
      const draft = old.contact;
      const place = String(cmd.place ?? "").trim() || String(draft.ci?.소재지 ?? "").trim();
      if (!isISO(draft.date) || !isISO(draft.meetingDate) || !/^\d{2}:\d{2}$/.test(draft.time) || !place) fail(400, MSG_INPUT);
      const meeting = {
        id: store.meetings.some((m) => m?.id === old.id) ? uuid() : old.id,
        예약일: draft.date, 예약시각: hhmmKST(), 미팅날짜: draft.meetingDate, 미팅시간: draft.time, channel: old.channel,
        업체명: String(draft.companyName ?? "").trim() || old.company, 장소: place, 예약비고: draft.reservationNote ?? "",
        상태: "예약", 계약여부: false, 수임비: 0, 미팅사유: "", 계약조건: "", 업체정보: fullCi(draft.ci),
      };
      store.meetings.push(meeting);
      const hist = [...(old._hist as any[]).filter((h) => h.date !== meeting.예약일), { date: meeting.예약일, result: "컨택진행", qualified: true }].sort((a, b) => a.date.localeCompare(b.date));
      const next = {
        ...withoutManual(old), revision: old.revision + 1, result: "컨택진행", first: old.first || meeting.예약일, hasQualifiedContact: true,
        stage: "미팅예약", meetingId: meeting.id,
        contact: { ...draft, registered: true, date: meeting.예약일, ci: meeting.업체정보, companyName: meeting.업체명, reservationNote: meeting.예약비고, meetingDate: meeting.미팅날짜, time: meeting.미팅시간, place: meeting.장소 },
        _hist: hist, _recorded: { ...old._recorded, meeting: true, contacts: old.recording?.activities === false ? old._recorded.contacts : [...new Set([...old._recorded.contacts, meeting.예약일])].sort() },
      };
      const impact = commit(old, next);
      if (old.recording?.activities !== false) {
        const r = impact.rows.find((x) => x.date === meeting.예약일 && x.channel === old.channel);
        if (r) r.meetings += 1; else impact.rows.push({ date: meeting.예약일, channel: old.channel, inflow: 0, contacts: 0, meetings: 1 });
        impact.meetings += 1;
      }
      emit({ type: "meeting-booked", meeting });
      return one(next, impact);
    }
    default:
      return fail(400, MSG_INPUT);
  }
}

register("GET", "/api/db-sheet/feeds", () => ({ feeds: [], editable: true }));
register("POST", "/api/db-sheet/feeds", ({ body }) =>
  (body as any)?.action === "connect" ? json(400, { error: "목업에서는 구글 시트를 연결하지 않아요." }) : { feeds: [] });
register("POST", "/api/db-sheet/import-url", () => json(400, { error: "목업에서는 구글 시트를 내려받지 않아요. 엑셀 파일이나 붙여넣기로 넣어 주세요." }));
register("GET", "/api/db-sheet/meeting-candidates", ({ query }) => {
  const lead = find(query.get("lead"));
  if (!lead || lead.meetingId) return { candidates: [] };
  const names = [lead.company, lead.contact?.companyName].filter((n) => n && String(n).trim());
  const taken = new Set(store.dbRows.map((l) => l.meetingId).filter(Boolean));
  const superseded = new Set(store.meetings.map((m) => m?.previousMeetingId).filter(Boolean));
  const candidates = liveMeetings()
    .filter((m) => !taken.has(m.id) && !superseded.has(m.id) && m.상태 !== "취소" && names.some((n) => similarName(n, m.업체명 ?? "")))
    .slice(0, 10)
    .map((m) => ({ id: m.id, company: m.업체명, reservedOn: m.예약일 ?? "", meetingDate: m.미팅날짜 ?? "", state: m.상태 ?? "예약" }));
  return { candidates };
});
register("GET", "/api/db-sheet", ({ query }) => {
  syncAuto();
  if (query.get("trash") === "1") {
    return { trash: trash.map(({ lead: l, deletedAt }) => ({ id: l.id, company: l.company, owner: l.owner, phone: l.phone, channel: l.channel, supplier: l.supplier, date: l.date, deletedAt })) };
  }
  return { leads: listView(), suppliers: suppliers() };
});
register("POST", "/api/db-sheet", ({ body }) => {
  syncAuto();
  try {
    return command(body);
  } catch (e) {
    if (e instanceof Fail) return json(e.status, e.body);
    throw e;
  }
});

// ── /api/db (DB생산 4채널 장부) ─────────────────────────────────
register("GET", "/api/db", () => ({ purchases: bookView("purchases"), productions: bookView("productions"), banners: bookView("banners"), leads: bookView("leads") }));
function bookRow(body: unknown): Record<string, any> {
  const out: Record<string, any> = { ...((body ?? {}) as Record<string, any>) };
  for (const k of FORM_ONLY) delete out[k];
  delete out.주문금액;
  return out;
}
register("POST", "/api/db/:channel", ({ parts, body }) => {
  const ch = parts[0];
  if (!isChannel(ch)) return json(400, { error: "invalid_request" });
  const list = dbBook[BOOK_KEY[ch]];
  const row = Math.max(1, ...list.map((r) => r.row)) + 1;
  const data: Record<string, any> = { ...bookRow(body), row, ...(ch === "직접생산" ? { _auto: true } : {}) };
  list.push(data);
  if (ch === "매입DB" && isISO(data.구매일)) bumpManual(data.구매일, "매입DB", { production: Number(data.주문개수) || 0 });
  return { ok: true, row, idempotent: false, replayed: false };
});
register("PATCH", "/api/db/:channel/:row", ({ parts, body }) => {
  const ch = parts[0], rowNo = Number(parts[1]);
  if (!isChannel(ch)) return json(400, { error: "invalid_request" });
  const list = dbBook[BOOK_KEY[ch]], i = list.findIndex((r) => r.row === rowNo);
  if (i < 0) return json(404, { error: "기록을 찾지 못했어요. 새로고침해 주세요." });
  const old = list[i]!, next = { ...old, ...bookRow(body), row: rowNo };
  list[i] = next;
  if (ch === "매입DB") {
    if (isISO(old.구매일)) bumpManual(old.구매일, "매입DB", { production: -(Number(old.주문개수) || 0) });
    if (isISO(next.구매일)) bumpManual(next.구매일, "매입DB", { production: Number(next.주문개수) || 0 });
  }
  return { ok: true };
});
register("DELETE", "/api/db/:channel/:row", ({ parts }) => {
  const ch = parts[0], rowNo = Number(parts[1]);
  if (!isChannel(ch)) return json(400, { error: "invalid_request" });
  const list = dbBook[BOOK_KEY[ch]], i = list.findIndex((r) => r.row === rowNo);
  if (i < 0) return json(404, { error: "기록을 찾지 못했어요. 새로고침해 주세요." });
  const [old] = list.splice(i, 1);
  if (ch === "매입DB" && old && isISO(old.구매일)) bumpManual(old.구매일, "매입DB", { production: -(Number(old.주문개수) || 0) });
  return { ok: true };
});

// ── /api/leads (콜·지·기·소 발굴 후보 + matched) ───────────────────
register("GET", "/api/leads", ({ query }) => {
  syncAuto();
  const q = (query.get("q") ?? "").trim().toLowerCase();
  const ids = new Set<string>(), names = new Set<string>();
  for (const m of store.meetings) {
    if (!m) continue;
    if (m.발굴id) ids.add(m.발굴id);
    if (m.channel === "콜·지·기·소" && m.업체명) names.add(normName(m.업체명));
  }
  const castLinked = (name: string) => CAST.some((c) => c.company === name && (c.stage === "meeting" || c.stage === "contract"));
  const leads = bookView("leads")
    .filter((l) => !q || [l.업체명, l.대표자명, l.연락처, l.소개처].some((v) => String(v ?? "").toLowerCase().includes(q)))
    .sort((a, b) => String(b.접수일).localeCompare(String(a.접수일)))
    .map((l) => ({ ...l, matched: l.발굴id ? ids.has(l.발굴id) : store.meetings.length ? names.has(normName(l.업체명)) : castLinked(l.업체명) }));
  return { leads };
});

// ── /api/daily (일별 기록) ───────────────────────────────────────
function dayView(date: string) {
  syncAuto();
  const meetings = liveMeetings().filter((m) => m.예약일 === date);
  const row = dayRow(date);
  let p매입 = 0, i매입 = 0, p현수막 = 0;
  for (const d of Object.values(store.daily)) {
    p매입 += Number(d?.channels?.매입DB?.production ?? 0);
    i매입 += Number(d?.channels?.매입DB?.inflow ?? 0);
    p현수막 += Number(d?.channels?.현수막?.production ?? 0);
  }
  const bannerOrderQty = dbBook.banners.reduce((n, b) => n + (Number(b.주문개수) || 0), 0);
  const diff = daysBetween(COURSE_START, date);
  return {
    date, weekIndex: diff < 0 ? 0 : Math.floor(diff / 7) + 1, courseStart: COURSE_START,
    channels: clone(row.channels), meetings: clone(meetings),
    inflowWaitBase: p매입 - i매입 + row.channels.매입DB.inflow,
    bannerStockBase: bannerOrderQty - p현수막 + row.channels.현수막.production,
    bannerOrderQty,
  };
}
const directHold = (date: string) => !dbBook.productions.some((p) => isISO(p.시작일) && isISO(p.종료일) && p.시작일 <= date && date <= p.종료일);
register("POST", "/api/daily/move", ({ body }) => {
  const b = body as any;
  const from = b?.from, to = b?.to;
  if (!isISO(from?.date) || !isISO(to?.date) || !isChannel(from?.channel) || !isChannel(to?.channel)) return json(400, { error: "invalid_request" });
  if (from.date === to.date && from.channel === to.channel) return json(400, { error: "옮길 자리가 지금 자리와 같아요" });
  const src = dayRow(from.date).channels[from.channel as Channel], dst = dayRow(to.date).channels[to.channel as Channel];
  const applied: Record<string, number> = {};
  for (const key of ["inflow", "contactProgress"] as const) {
    const want = Math.max(0, Math.trunc(Number(b?.deltas?.[key] ?? 0)));
    if (!want) continue;
    const tagged = key === "inflow" ? src.dbSheetInflow : src.dbSheetContacts;
    const movable = Math.max(0, src[key] - tagged);
    if (!movable && tagged) return json(409, { error: "DB 목록에서 잡힌 숫자가 있는 기록은 DB 목록에서 바꿔 주세요", code: "db_sheet_metrics_conflict" });
    const move = Math.min(want, movable);
    if (!move) continue;
    applied[key] = move;
    bumpManual(from.date, from.channel, { [key]: -move });
    bumpManual(to.date, to.channel, { [key]: move });
  }
  return { ok: true, from: dayView(from.date).channels[from.channel as Channel], to: dayView(to.date).channels[to.channel as Channel], applied };
});
register("GET", "/api/daily/:date", ({ parts }) => {
  const date = parts[0];
  if (!isISO(date)) return json(400, { error: "YYYY-MM-DD" });
  return dayView(date);
});
register("POST", "/api/daily/:date", ({ parts, body }) => {
  const date = parts[0];
  if (!isISO(date) || !body || typeof body !== "object") return json(400, { error: "invalid_request" });
  const row = dayRow(date);
  for (const [ch, v] of Object.entries(body as Record<string, any>)) {
    if (!isChannel(ch) || !v || typeof v !== "object") continue;
    const m = row.channels[ch];
    const n = (x: unknown) => Math.max(0, Math.trunc(Number(x) || 0));
    m.inflow = Math.max(n(v.inflow), m.dbSheetInflow);
    m.contactProgress = Math.max(n(v.contactProgress), m.dbSheetContacts);
    m.production = ch === "직접생산" ? m.inflow : n(v.production);
  }
  return { ok: true, directProductionHold: row.channels.직접생산.inflow > 0 && directHold(date) };
});

// ── /api/calls — 통화 정리는 스위치(CALL_SUMMARY_EMAILS) 밖 계정이 기본: 404 = 📞·칩을 그리지 않는다(use-calls.ts). ──
register("GET", "/api/calls", () => json(404, { error: "not_found" }));

// ── /api/contact-script (업체정보 팝업 「대본」) ─────────────────────
const DEFAULT_SCRIPT = {
  script: "안녕하세요.\n정책자금 문의 남겨주신 ( 회사이름 )입니다. 짧게 통화드리겠습니다.\n\n[질문 LIST]\n1. 사업자등록증상 대표님 맞으신가요?\n2. 업종·세부종목이 어떻게 되시나요?\n3. 작년 연 매출이 어떻게 되시나요?\n4. 기존에 쓰고 있는 사업자 대출이 있으신가요?\n5. 필요한 자금은 얼마나 되십니까?",
  sms: "안녕하세요. OOO대표님, 방금 통화드린 [회사명/이름]입니다.\n말씀드린 자료 목록 보내드립니다.",
};
let savedScript: { script: string; sms: string } | null = null;
register("GET", "/api/contact-script", () => (savedScript ? { ...savedScript, custom: true } : { ...DEFAULT_SCRIPT, custom: false }));
register("PUT", "/api/contact-script", ({ body }) => {
  const b = body as any;
  if (typeof b?.script !== "string" || typeof b?.sms !== "string" || b.script.length > 20_000 || b.sms.length > 5_000) return json(400, { error: "대본이 너무 길거나 형식이 맞지 않아요." });
  savedScript = { script: b.script, sms: b.sms };
  return { ...savedScript, custom: true };
});
register("DELETE", "/api/contact-script", () => { savedScript = null; return { ...DEFAULT_SCRIPT, custom: false }; });

syncAuto();
