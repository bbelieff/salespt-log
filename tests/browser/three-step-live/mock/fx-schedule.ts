/**
 * 가상 응답 — 일정·계약(주간)·캘린더(월간) 미팅과 그 저장(결과·변경·추가·삭제·복원·되돌리기),
 * 일정 메모·주간 이슈, 구글 캘린더(연결 안 됨).
 * 응답 모양은 실제 라우트·서비스와 같게: app/api/meetings/**, app/api/meeting/**, app/api/schedule-notes,
 * app/api/gcal/{route,states,import} · lib/service/{contact-week,calendar,contact-cascade}.ts.
 * 미팅 id = CAST id(변경 전 원본처럼 CAST 밖 미팅만 MID()). 저장은 store.meetings 에서만 바뀐다.
 */
import { register, json } from "./mock";
import { CAST, todayISO, addDays, type Cast } from "./story";
import { store, emit } from "./store";

type Meeting = Record<string, any>;

/** fx-core /api/me 의 courseStartISO 와 같은 값(주차·weekIndex 계산 기준). */
const COURSE_START = addDays(todayISO, -38);
const CHANNELS = ["매입DB", "직접생산", "현수막", "콜·지·기·소"];
const STATES = ["예약", "계약", "완료", "변경", "취소"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^\d{2}:\d{2}$/;

// ── 날짜 ──────────────────────────────────────────────────────
const dayNum = (iso: string) => Date.parse(iso + "T00:00:00Z") / 86_400_000;
const seven = (from: string) => Array.from({ length: 7 }, (_, i) => addDays(from, i));
/** lib/util/week weekIndexOf(시작일 앵커) — 시작 전 0, 당일 1주차. */
const weekIndexOf = (iso: string) => {
  const diff = Math.round(dayNum(iso) - dayNum(COURSE_START));
  return diff < 0 ? 0 : Math.floor(diff / 7) + 1;
};
/** lib/util/week friOf — 그 날이 든 금~목 주의 금요일. */
const friOf = (iso: string) => addDays(iso, -((new Date(iso + "T00:00:00Z").getUTCDay() + 2) % 7));
const byTime = (a: Meeting, b: Meeting) => String(a.미팅시간 ?? "").localeCompare(String(b.미팅시간 ?? ""));
const stripMark = (name: string) => {
  const raw = String(name ?? "").trim();
  return raw.replace(/^(?:\(변경\)\s*)+/, "").trim() || raw;
};

// ── 업체정보(CompanyInfo) — 서버는 값이 있으면 기본값을 모두 채운 객체로 준다 ─────────────
const CI_KEYS = (
  "개업일 사업자구분 사업자등록번호 소재지 소유여부 업종주생산품목 과년도매출 금년도매출 기대출사업자 사대보험직원 특허및인증 업체기타메모 " +
  "대표자이름 연락처통신사 신용점수 기대출개인 자택주소지 대표소유여부 동종업계경력 대표기타메모 대표자생년월일 과년도매출Y2 과년도매출Y3 " +
  "과세유형 업태 법인등록번호 임차보증금 임차월세 임차면적 주민등록번호 결산연도 영업이익 당기순이익 이자비용 자산총계 부채총계 자본총계 " +
  "반기별매출 면세수입금액 부채비율 이자보상배율 당기순이익률 매출증가율 주생산품목 대표임차보증금 대표임차월세 대표임차면적 " +
  "매출Y상 매출Y하 매출Y1상 매출Y1하 매출Y2상 매출Y2하 매출Y3상 매출Y3하 매출증가율Y3Y2 매출증가율Y2Y1 매출증가율Y1Y 매출기준연도 " +
  "지역시도 지역시군구 대분류 제외업종 공고특성 표준산업분류 이메일"
).split(" ");
function companyInfo(src: Record<string, any> = {}) {
  const out: Record<string, any> = {};
  for (const k of CI_KEYS) out[k] = src[k] == null ? "" : String(src[k]);
  if (src.커스텀 && typeof src.커스텀 === "object") out.커스텀 = src.커스텀;
  return out;
}

// ── 미팅 검사·정리(zod Meeting 과 같은 규칙) ───────────────────
const MEETING_KEYS = [
  "id", "예약일", "예약시각", "미팅날짜", "미팅시간", "channel", "업체명", "장소", "예약비고", "상태", "계약여부", "수임비",
  "미팅사유", "계약조건", "표시상세", "표시요약", "계약합성라인", "previousMeetingId", "주차", "업체정보", "구분", "이월원본행id", "발굴id", "미팅길이",
];
const REQUIRED = ["id", "예약일", "예약시각", "미팅날짜", "미팅시간", "channel", "업체명", "장소"];
const STR_KEYS = ["미팅사유", "계약조건", "표시상세", "표시요약", "계약합성라인", "previousMeetingId", "구분", "이월원본행id", "발굴id"];

/** 틀린 칸이 있으면 이유 한 줄, 없으면 null. full = 새 미팅(POST) — 필수칸 검사. */
function invalid(p: Record<string, any>, full: boolean): string | null {
  if (!p || typeof p !== "object" || Array.isArray(p)) return "잘못된 요청";
  if (full) for (const k of REQUIRED) if (p[k] === undefined) return `${k} 필수`;
  const has = (k: string) => p[k] !== undefined;
  if (has("id") && typeof p.id !== "string") return "id 형식";
  for (const k of ["예약일", "미팅날짜"]) if (has(k) && !ISO.test(String(p[k]))) return `${k}: YYYY-MM-DD`;
  for (const k of ["예약시각", "미팅시간"]) if (has(k) && !HM.test(String(p[k]))) return `${k}: HH:MM`;
  if (has("channel") && !CHANNELS.includes(p.channel)) return "channel 형식";
  if (has("업체명") && !(typeof p.업체명 === "string" && p.업체명.length >= 1)) return "업체명 필수";
  if (has("장소") && !(typeof p.장소 === "string" && p.장소.length >= 1)) return "장소 필수";
  if (has("예약비고") && !(typeof p.예약비고 === "string" && p.예약비고.length <= 500)) return "예약비고 형식";
  if (has("상태") && !STATES.includes(p.상태)) return "상태 형식";
  if (has("계약여부") && typeof p.계약여부 !== "boolean") return "계약여부 형식";
  if (has("수임비") && !(Number.isInteger(p.수임비) && p.수임비 >= 0)) return "수임비 형식";
  if (has("주차") && !(Number.isInteger(p.주차) && p.주차 >= 1)) return "주차 형식";
  if (has("업체정보") && (typeof p.업체정보 !== "object" || p.업체정보 === null)) return "업체정보 형식";
  for (const k of STR_KEYS) if (has(k) && typeof p[k] !== "string") return `${k} 형식`;
  return null;
}
/** 아는 칸만(zod 가 모르는 키를 떼듯), 업체정보는 기본값 채워서. */
function pick(p: Record<string, any>): Meeting {
  const out: Meeting = {};
  for (const k of MEETING_KEYS) if (p[k] !== undefined) out[k] = k === "업체정보" ? companyInfo(p[k]) : p[k];
  return out;
}
const withDefaults = (m: Meeting): Meeting => ({ 예약비고: "", 상태: "예약", 계약여부: false, 수임비: 0, 미팅사유: "", 계약조건: "", ...m });

// ── 처음 미팅(CAST) ─────────────────────────────────────────────
/** CAST 밖 미팅 id(변경 전 원본 등). */
const MID = (i: number) => `00000000-0000-4000-9000-${String(i).padStart(12, "0")}`;
const BOOK_TIMES = ["10:20", "15:40", "11:05", "16:30", "13:15", "09:50", "14:25", "17:10", "12:35", "18:05"];
const TERMS = ["착수금 30% · 잔금은 승인 후", "부가세 별도 · 2회 분납", "착수금 50% · 서류 받은 뒤 진행", "부가세 별도 · 일시불", "착수금 30% · 잔금 2회"];
const minISO = (...xs: string[]) => xs.filter(Boolean).sort()[0]!;
const ci = (c: Cast) => companyInfo({ 대표자이름: c.owner, 연락처통신사: c.phone, 소재지: `${c.region} (가상 주소)`, 업태: c.industry });
const castNo = (c: Cast) => Number(c.id.slice(-12));

function seedMeeting(c: Cast, o: Partial<Meeting> & { 미팅날짜: string; 미팅시간: string }): Meeting {
  return withDefaults({
    id: c.id,
    예약일: minISO(addDays(c.inflow, castNo(c) <= 8 ? 2 : 1), o.미팅날짜, todayISO),
    예약시각: BOOK_TIMES[castNo(c) % BOOK_TIMES.length],
    channel: c.channel,
    업체명: c.company,
    장소: `가상 장소 · ${c.region}`,
    업체정보: ci(c),
    ...o,
  });
}

function seed(): Meeting[] {
  const out: Meeting[] = [];
  for (const c of CAST) {
    if (c.stage === "contract" && c.meetingDate && c.meetingTime) {
      out.push(seedMeeting(c, {
        미팅날짜: c.meetingDate, 미팅시간: c.meetingTime,
        상태: "계약", 계약여부: true, 수임비: c.fee ?? 0, 계약조건: TERMS[castNo(c) % TERMS.length],
      }));
    }
  }
  const find = (name: string) => CAST.find((c) => c.company === name);
  const sarang = find("사랑식품"), areum = find("아름공방"), jaram = find("자람유통");
  const chaoreum = find("차오름상회"), keunbyul = find("큰별산업");
  // 오늘 14:00 사랑식품 — 시간이 지나면 화면이 「결과 입력 필요」로 보인다(needsResult, 클라이언트 계산).
  if (sarang?.meetingDate && sarang.meetingTime) out.push(seedMeeting(sarang, { 미팅날짜: sarang.meetingDate, 미팅시간: sarang.meetingTime }));
  // 아름공방 — 어제 10:00 이었다가 사장님 사정으로 내일로 옮김(변경 원본 + 「(변경)」 새 미팅, 실제 handleReschedule 과 같은 모양).
  if (areum?.meetingDate && areum.meetingTime) {
    const original = seedMeeting(areum, {
      id: MID(7), 미팅날짜: addDays(todayISO, -1), 미팅시간: "10:00", 상태: "변경", 미팅사유: "아름공방, 사장님 사유",
    });
    out.push(original, {
      ...original, id: areum.id, 업체명: `(변경) ${areum.company}`, 미팅날짜: areum.meetingDate, 미팅시간: areum.meetingTime,
      상태: "예약", 계약여부: false, 수임비: 0, 미팅사유: "", 계약조건: "", previousMeetingId: original.id,
    });
  }
  if (jaram?.meetingDate && jaram.meetingTime) out.push(seedMeeting(jaram, { 미팅날짜: jaram.meetingDate, 미팅시간: jaram.meetingTime }));
  // 컨택 중인 두 곳 — 어제 만났지만 계약은 아님(완료) / 어제 취소.
  if (chaoreum) out.push(seedMeeting(chaoreum, { 미팅날짜: addDays(todayISO, -1), 미팅시간: "15:00", 상태: "완료", 미팅사유: "차오름상회, 긍정적, 검토중" }));
  if (keunbyul) out.push(seedMeeting(keunbyul, { 미팅날짜: addDays(todayISO, -1), 미팅시간: "17:00", 상태: "취소", 미팅사유: "큰별산업, 일정 충돌" }));
  return out;
}
for (const m of seed()) if (!store.meetings.some((x) => x.id === m.id)) store.meetings.push(m);

// ── 공용 ───────────────────────────────────────────────────────
const findIdx = (id: string) => store.meetings.findIndex((m) => m.id === id);
const childOf = (pid: string) => store.meetings.find((m) => m.previousMeetingId === pid);

/** 실무/수납(02) 행 중 이 미팅의 계약 — 연결 미팅 id 우선, 없으면 계약일+업체명(서버 clearRowByLink 와 같은 순서). */
function contractIdx(m: Meeting): number {
  const byId = store.contracts.findIndex((r) => r?.linkedMeetingId === m.id);
  if (byId >= 0) return byId;
  const name = stripMark(m.업체명);
  return store.contracts.findIndex((r) => !r?.linkedMeetingId && r?.계약일 === m.미팅날짜 && stripMark(r?.업체명) === name);
}
/** 계약 → 다른 상태·삭제·되돌리기 때 그 장부 행을 지운다(서버 cascade). 지운 행 번호, 없으면 null. */
function clearContract(m: Meeting): number | null {
  const i = contractIdx(m);
  if (i < 0) return null;
  const [r] = store.contracts.splice(i, 1);
  return typeof r?.row === "number" ? r.row : i + 3;
}
/** 계약 미팅의 날짜·업체명이 바뀌면 장부 행 키도 옮긴다(서버 updateContractLink). */
function relinkContract(cur: Meeting, partial: Meeting) {
  const i = contractIdx(cur);
  if (i < 0) return;
  const r = store.contracts[i];
  if (partial.미팅날짜 !== undefined) r.계약일 = partial.미팅날짜;
  if (partial.업체명 !== undefined) r.업체명 = stripMark(partial.업체명);
}

type Deleted = { meeting: Meeting; restorable: boolean; reason: string; deletedAt: string };
const deleted: Deleted[] = [];
const R_HISTORY = "계약·일정 변경 이력이 있는 미팅은 여기서 복원할 수 없어요.";
const R_CHILD = "연결된 미팅 이력이 있어 개별 복원할 수 없어요.";
const R_CONTRACT = "연결된 계약 이력이 있어 개별 복원할 수 없어요.";

function archive(m: Meeting, reason: string) {
  const i = findIdx(m.id);
  if (i >= 0) store.meetings.splice(i, 1);
  deleted.unshift({ meeting: { ...m }, restorable: !reason, reason, deletedAt: new Date().toISOString() });
  emit({ type: "meeting-changed", meeting: { ...m, _deleted: true } });
}
/** 자손 미팅(변경·추가 미팅 체인) 뒤에서부터 지운다 — 자손이 계약이면 장부 행도. (cascadeDescendantMeetings) */
function cascadeDescendants(pid: string): { count: number; paymentRows: number } {
  let count = 0, paymentRows = 0;
  const walk = (id: string) => {
    const c = childOf(id);
    if (!c) return;
    walk(c.id);
    if (c.상태 === "계약" && clearContract(c) !== null) paymentRows++;
    archive(c, R_HISTORY);
    count++;
  };
  walk(pid);
  return { count, paymentRows };
}

// ── 조회 ───────────────────────────────────────────────────────
/** 그 주 영업 퍼널 — 수강 주 블록(시작일 앵커 7일) 합. fx-db 의 일별 기록이 있으면 그 값, 없으면 CAST 로. */
function weekFunnel(weekStart: string) {
  const f = { 생산: 0, 유입: 0, 컨택진행: 0, 미팅예약: 0 };
  const week = weekIndexOf(weekStart);
  if (week < 1) return f;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  for (const d of seven(addDays(COURSE_START, (week - 1) * 7))) {
    const day = store.daily[d];
    const ch = day?.channels;
    if (ch && typeof ch === "object") {
      for (const k of CHANNELS) {
        const r = ch[k];
        if (!r) continue;
        f.생산 += n(r.production); f.유입 += n(r.inflow); f.컨택진행 += n(r.contactProgress); f.미팅예약 += n(r.meetingReservation);
      }
      continue;
    }
    const came = CAST.filter((c) => c.inflow === d);
    f.생산 += came.length;
    f.유입 += came.length;
    f.컨택진행 += came.filter((c) => c.stage !== "lead").length;
    f.미팅예약 += store.meetings.filter((m) => m.예약일 === d && !m.previousMeetingId).length;
  }
  return f;
}

/** GET /api/meetings/week/:weekStart → ScheduleWeekView. 서버는 받은 날짜부터 7일을 그대로 쓴다(요일 무관). */
register("GET", "/api/meetings/week/:weekStart", ({ parts }) => {
  const weekStart = parts[0]!;
  if (!ISO.test(weekStart)) return json(400, { error: "YYYY-MM-DD" });
  const dates = seven(weekStart);
  const slot = (key: "미팅날짜" | "예약일") =>
    dates.map((date) => ({ date, meetings: store.meetings.filter((m) => m[key] === date).sort(byTime) }));
  return {
    weekStart,
    weekIndex: weekIndexOf(weekStart),
    courseStart: COURSE_START,
    daysByMeetingDate: slot("미팅날짜"),
    daysByReservationDate: slot("예약일"),
    weekFunnel: weekFunnel(weekStart),
  };
});

/** GET /api/meetings/month/:yyyymm → CalendarMonthView. 미팅=미팅날짜, 할 일=showOnCalendar && 예정일자(store.todos). */
register("GET", "/api/meetings/month/:yyyymm", ({ parts }) => {
  const ym = parts[0]!;
  const m = ym.match(/^(\d{4})-(\d{2})$/);
  if (!m) return json(400, { error: "YYYY-MM" });
  const last = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  const dates = Array.from({ length: last }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`);
  return {
    yyyyMM: ym,
    daysByMeetingDate: dates.map((date) => ({ date, meetings: store.meetings.filter((x) => x.미팅날짜 === date).sort(byTime) })),
    daysByTodoDate: dates.map((date) => ({
      date,
      todos: store.todos
        .filter((t) => t && t.showOnCalendar !== false && t.예정일자 === date)
        .sort((a, b) => String(a.예정시각 ?? "").localeCompare(String(b.예정시각 ?? ""))),
    })),
  };
});

/** GET /api/meetings/follow-ups?through= → { meetings } — 결과 안 난 예약 중 through 까지. */
register("GET", "/api/meetings/follow-ups", ({ query }) => {
  const through = query.get("through") ?? todayISO;
  if (!ISO.test(through)) return json(400, { error: "날짜를 확인해 주세요." });
  return { meetings: store.meetings.filter((m) => m.상태 === "예약" && ISO.test(m.미팅날짜) && m.미팅날짜 <= through) };
});

/** GET /api/meetings/linkable → { meetings: LinkableMeeting[] } — 취소·이미 장부에 붙은 미팅 제외, 최근 미팅날짜 순. */
register("GET", "/api/meetings/linkable", () => ({
  meetings: store.meetings
    .filter((m) => m.상태 !== "취소" && String(m.업체명 ?? "").trim() && contractIdx(m) < 0)
    .sort((a, b) => String(b.미팅날짜).localeCompare(String(a.미팅날짜)))
    .map((m) => ({ id: m.id, 미팅날짜: m.미팅날짜, 업체명: m.업체명, 상태: m.상태, 수임비: m.수임비, channel: m.channel })),
}));

/** GET /api/meetings/deleted → { meetings: {meeting, restorable, reason, deletedAt}[], canRestore } */
register("GET", "/api/meetings/deleted", () => ({
  meetings: [...deleted].sort((a, b) => String(b.meeting.미팅날짜).localeCompare(String(a.meeting.미팅날짜))),
  canRestore: true,
}));

// ── 저장 ───────────────────────────────────────────────────────
/** POST /api/meeting — 새 미팅(일정 변경의 새 미팅·추가 미팅·컨택 화면 예약). → { ok, id } */
register("POST", "/api/meeting", ({ body }) => {
  const b = body as Record<string, any>;
  const err = invalid(b, true);
  if (err) return json(400, { error: err });
  const m = withDefaults(pick(b));
  const i = findIdx(m.id);
  if (i >= 0) store.meetings[i] = m;
  else store.meetings.push(m);
  emit({ type: "meeting-booked", meeting: m });
  return { ok: true, id: m.id };
});

/** PATCH /api/meeting/:id — 결과(계약·완료·취소·변경 표시)·내용 고침. → { ok } */
register("PATCH", "/api/meeting/:id", ({ parts, body }) => {
  const id = parts[0]!;
  const b = body as Record<string, any>;
  const err = invalid(b, false);
  if (err) return json(400, { error: err });
  const i = findIdx(id);
  if (i < 0) return json(500, { error: `[meetings] 존재하지 않는 미팅: ${id}` });
  const cur = store.meetings[i]!;
  const partial = pick(b);
  delete partial.id;
  if (cur.상태 === "계약") {
    // 계약 → 다른 결과면 장부 행 삭제, 계약 유지 + 날짜/업체명 변경이면 장부 키 이동(서버 patchMeeting).
    if (partial.상태 !== undefined && partial.상태 !== "계약") clearContract(cur);
    else if (partial.미팅날짜 !== undefined || partial.업체명 !== undefined) relinkContract(cur, partial);
  }
  Object.assign(cur, partial);
  emit({ type: "meeting-changed", meeting: cur });
  // 계약 저장(새 계약·계약 고치기 모두) — fx-pay 가 실무/수납 행을 만들거나 갱신한다.
  if (partial.상태 === "계약") emit({ type: "contract-saved", meeting: cur });
  return { ok: true };
});

/** DELETE /api/meeting/:id — 단순 예약은 보관함(복원 가능), 그 밖은 자손·계약까지 함께 삭제. */
register("DELETE", "/api/meeting/:id", ({ parts }) => {
  const id = parts[0]!;
  const i = findIdx(id);
  if (i < 0) return json(500, { error: `[removeMeetingWithCascade] 미팅 못 찾음: ${id}` });
  const m = store.meetings[i]!;
  const hasChild = !!childOf(id), hasContract = contractIdx(m) >= 0;
  const history = m.상태 !== "예약" || m.계약여부 || !!m.previousMeetingId || m.구분 === "이월";
  if (!history && !hasChild && !hasContract) {
    archive(m, "");
    return { ok: true, cascade: "미팅 보관함으로 이동 · 유입/컨택 기록 유지", removedPaymentRow: null, removedDescendantCount: 0, 업체명: m.업체명, 미팅날짜: m.미팅날짜, 상태: m.상태 };
  }
  const { count, paymentRows } = cascadeDescendants(id);
  const removedPaymentRow = m.상태 === "계약" ? clearContract(m) : null;
  archive(m, history ? R_HISTORY : hasChild ? R_CHILD : hasContract ? R_CONTRACT : "");
  const cascade = ["영업관리 H -1"];
  if (count > 0) cascade.push(`자손 미팅 ${count}건 cascade`);
  if (paymentRows > 0) cascade.push(`자손 계약 ${paymentRows}건`);
  if (removedPaymentRow !== null) cascade.push("본인 계약카드 삭제");
  return { ok: true, cascade: cascade.join(", "), removedPaymentRow, removedDescendantCount: count, 업체명: m.업체명, 미팅날짜: m.미팅날짜, 상태: m.상태 };
});

/** POST /api/meeting/:id/restore — 보관함의 단순 예약만. → { ok, meeting } */
register("POST", "/api/meeting/:id/restore", ({ parts }) => {
  const id = parts[0]!;
  const k = deleted.findIndex((d) => d.meeting.id === id);
  if (k < 0) return json(404, { error: "미팅을 찾을 수 없어요." });
  if (!deleted[k]!.restorable) return json(409, { error: "계약·연결된 미팅 이력이 있어 개별 복원할 수 없어요." });
  const [{ meeting }] = deleted.splice(k, 1) as [Deleted];
  store.meetings.push(meeting);
  emit({ type: "meeting-changed", meeting });
  return { ok: true, meeting };
});

/** POST /api/meeting/:id/revert — 결과 되돌리기(→ 예약). → { ok, status, cascade } */
register("POST", "/api/meeting/:id/revert", ({ parts }) => {
  const id = parts[0]!;
  const m = store.meetings[findIdx(id)];
  if (!m) return json(500, { error: `[revert] 미팅 못 찾음: ${id}` });
  let cascade: string;
  if (m.상태 === "계약") {
    const row = clearContract(m);
    Object.assign(m, { 상태: "예약", 계약여부: false, 수임비: 0, 계약조건: "" });
    cascade = row !== null ? `02 계약수납관리 row ${row} clear` : "02 계약수납관리 매칭 row 없음 (이미 정리됨)";
  } else if (m.상태 === "완료" || m.상태 === "취소") {
    Object.assign(m, { 상태: "예약", 계약여부: false, 미팅사유: "" });
    cascade = "사유 초기화";
  } else if (m.상태 === "변경") {
    const { count } = cascadeDescendants(id);
    Object.assign(m, { 상태: "예약", 미팅사유: "" });
    cascade = count > 0 ? `변경 자손 미팅 ${count}건 cascade 삭제` : "변경 자식 미팅 없음";
  } else {
    return { ok: true, status: m.상태, cascade: "되돌릴 항목 없음" };
  }
  emit({ type: "meeting-changed", meeting: m });
  return { ok: true, status: "예약", cascade };
});

/** POST /api/meeting/:id/revive-case — 끝난 카드의 추가 미팅(자식) 삭제. → { ok, cascade, childId } */
register("POST", "/api/meeting/:id/revive-case", ({ parts }) => {
  const child = childOf(parts[0]!);
  if (!child) return { ok: true, cascade: "자식 미팅 없음 — 되살릴 항목 없음", childId: null };
  const { count } = cascadeDescendants(child.id);
  const row = child.상태 === "계약" ? clearContract(child) : null;
  archive(child, R_HISTORY);
  return {
    ok: true,
    cascade: `자식 미팅(${child.업체명}) 삭제${count > 0 ? ` (자손 ${count}건 포함)` : ""}${row !== null ? ` + 02 row ${row}` : ""}`,
    childId: child.id,
  };
});

// ── 일정 메모·주간 이슈(/api/schedule-notes) ───────────────────
type Issue = { id: string; text: string; urgent: boolean; done: boolean };
const memos: Record<string, string> = {
  [addDays(todayISO, -1)]: "사랑식품 14시 — 업종 자료 챙기기",
  [addDays(todayISO, 2)]: "자람유통 가는 길 주차 확인",
};
const issues: Record<string, Issue[]> = {
  [friOf(todayISO)]: [
    { id: "mock-issue-1", text: "아름공방 바뀐 일정 다시 확인", urgent: true, done: false },
    { id: "mock-issue-2", text: "마루전기 서류 받기", urgent: false, done: true },
  ],
};

/** GET ?from&issuesWeek[&days=1~42] → { memos, issues } */
register("GET", "/api/schedule-notes", ({ query }) => {
  const from = query.get("from") ?? "", week = query.get("issuesWeek") ?? "";
  const days = query.get("days") === null ? 7 : Number(query.get("days"));
  if (!ISO.test(from) || !ISO.test(week) || !Number.isInteger(days) || days < 1 || days > 42) return json(400, { error: "invalid" });
  const out: Record<string, string> = {};
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    if (memos[d]) out[d] = memos[d]!;
  }
  return { memos: out, issues: issues[week] ?? [] };
});

/** PUT { kind:"memo", date, text } | { kind:"issues", weekStart, issues } → { ok } */
register("PUT", "/api/schedule-notes", ({ body }) => {
  const b = body as Record<string, any>;
  if (b?.kind === "memo" && ISO.test(String(b.date)) && typeof b.text === "string" && b.text.length <= 2000) {
    if (b.text) memos[b.date] = b.text;
    else delete memos[b.date];
    return { ok: true };
  }
  if (b?.kind === "issues" && ISO.test(String(b.weekStart)) && Array.isArray(b.issues) && b.issues.length <= 50) {
    const list: Issue[] = [];
    for (const x of b.issues) {
      const text = typeof x?.text === "string" ? x.text.trim() : "";
      if (typeof x?.id !== "string" || !x.id || x.id.length > 64 || !text || text.length > 300) return json(400, { error: "invalid" });
      list.push({ id: x.id, text, urgent: x.urgent === true, done: x.done === true });
    }
    issues[b.weekStart] = list;
    return { ok: true };
  }
  return json(400, { error: "invalid" });
});

// ── 구글 캘린더 — 연결 안 된 계정 ──────────────────────────────
// localStorage mock.gcalConnected=1 이면 연결된 카드(화면 확인용).
const gcalOn = () => { try { return localStorage.getItem("mock.gcalConnected") === "1"; } catch { return false; } };
register("GET", "/api/gcal", () => gcalOn()
  ? { connected: true, settings: { calendarId: "primary" }, calendars: [{ id: "primary", summary: "가상 캘린더", primary: true }], account: "", error: false, impersonated: false }
  : { connected: false, settings: { calendarId: "" }, calendars: [], account: "", error: false, impersonated: false });
register("POST", "/api/gcal/states", () => ({ connected: false, states: {} }));

// 구글 캘린더 가져오기 — 목업에선 아무것도 안 가져온다. localStorage mock.gcalBroken=1 이면 「연결이 풀렸어요」 상태(gcal 개선 1c 화면 확인용).
register("POST", "/api/gcal/import", () => ({
  ran: false, reason: "not_connected", created: 0, updated: 0, removed: 0,
  broken: (() => { try { return localStorage.getItem("mock.gcalBroken") === "1"; } catch { return false; } })(),
}));
