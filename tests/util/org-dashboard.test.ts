/**
 * 조직 관리 「현황」 탭 순수 계산(lib/util/org-dashboard.ts) — 범위 고르기·더하기·챙길 사람·정렬·날짜 글자·화면 순서 저장값.
 * 합성 이름만.
 */
import { describe, expect, it } from "vitest";
import { CHANNEL_ORDER, type OrgDashPerson } from "@/types";
import {
  careDetailText,
  careList,
  careReasonText,
  channelRows,
  defaultSectionPrefs,
  deptRows,
  dropSection,
  lastRecordLabel,
  moveSection,
  parseSectionPrefs,
  pct,
  peopleInScope,
  railOrder,
  scopeChips,
  serializeSectionPrefs,
  sortPeople,
  sumFunnel,
  sumRevenue,
  weekDayRows,
  weekTotals,
} from "@/util/org-dashboard";

const TODAY = "2026-12-21";
const zeroCh = () => Object.fromEntries(CHANNEL_ORDER.map((c) => [c, { db: 0, contract: 0 }])) as OrgDashPerson["channels"];

function person(p: Partial<OrgDashPerson> & { key: string; name: string }): OrgDashPerson {
  return {
    department: "",
    managerKey: "",
    isManager: false,
    connected: true,
    funnel: { db: 0, contact: 0, planned: 0, done: 0, contract: 0 },
    revenue: 0,
    channels: zeroCh(),
    weeks: [],
    thisWeek: [0, 0, 0, 0, 0, 0, 0],
    lastISO: TODAY,
    openMeetings: [],
    overdueTodos: [],
    ...p,
  };
}

const ME = "local:me";
const A = person({ key: "a", name: "가나다", department: "영업1부", managerKey: ME, funnel: { db: 40, contact: 20, planned: 8, done: 6, contract: 3 }, revenue: 9_000_000, weeks: [{ done: 2, contract: 1 }, { done: 4, contract: 2 }], thisWeek: [1, 0, 2, 0, 0, 0, 0] });
const B = person({ key: "b", name: "마바사", department: "영업2부", funnel: { db: 10, contact: 5, planned: 2, done: 2, contract: 0 }, revenue: 0, weeks: [{ done: 2, contract: 0 }], lastISO: "2026-12-11" });
const C = person({ key: "c", name: "아자차", department: "", managerKey: ME, lastISO: "", openMeetings: ["2026-12-15", "2026-12-18"] });
const D = person({ key: "d", name: "카타파", department: "영업1부", connected: false, lastISO: "" });
const ALL = [A, B, C, D];

describe("보는 범위", () => {
  it("조직 전체 · 내 담당 · 부서(부서 없음 포함)", () => {
    expect(peopleInScope(ALL, { kind: "all" }, ME)).toHaveLength(4);
    expect(peopleInScope(ALL, { kind: "mine" }, ME).map((p) => p.key)).toEqual(["a", "c"]);
    expect(peopleInScope(ALL, { kind: "mine" }, "")).toEqual([]); // 마스터 관리자 = 내 담당 없음
    expect(peopleInScope(ALL, { kind: "dept", dept: "영업1부" }).map((p) => p.key)).toEqual(["a", "d"]);
    expect(peopleInScope(ALL, { kind: "dept", dept: "" }).map((p) => p.key)).toEqual(["c"]);
  });
  it("범위 칩 — 내 담당은 있을 때만, 부서 칩은 이름 있는 부서가 있을 때만(부서 없음은 맨 뒤)", () => {
    expect(scopeChips(ALL, ME).map((c) => `${c.label} ${c.count}`)).toEqual(["조직 전체 4", "내 담당 2", "영업1부 2", "영업2부 1", "부서 없음 1"]);
    expect(scopeChips(ALL, "").map((c) => c.label)).not.toContain("내 담당");
    expect(scopeChips([C], "").map((c) => c.label)).toEqual(["조직 전체"]);
    expect(scopeChips([], ME)).toEqual([{ scope: { kind: "all" }, label: "조직 전체", count: 0 }]);
  });
});

describe("더하기", () => {
  it("퍼널·매출·비율 — 0명·분모 0 은 null", () => {
    expect(sumFunnel(ALL)).toEqual({ db: 50, contact: 25, planned: 10, done: 8, contract: 3 });
    expect(sumRevenue(ALL)).toBe(9_000_000);
    expect(sumFunnel([])).toEqual({ db: 0, contact: 0, planned: 0, done: 0, contract: 0 });
    expect(pct(3, 8)).toBe(38);
    expect(pct(1, 0)).toBeNull();
  });
  it("채널·부서·주별·이번 주", () => {
    const withCh = person({ key: "e", name: "하", channels: { ...zeroCh(), 현수막: { db: 7, contract: 1 } } });
    const rows = channelRows([A, withCh], CHANNEL_ORDER);
    expect(rows.map((r) => r.channel)).toEqual([...CHANNEL_ORDER]);
    expect(rows.find((r) => r.channel === "현수막")).toEqual({ channel: "현수막", db: 7, contract: 1 });
    expect(deptRows(ALL).map((d) => `${d.dept || "-"}:${d.count}:${d.contract}`)).toEqual(["영업1부:2:3", "영업2부:1:0", "-:1:0"]);
    expect(weekTotals(ALL, 3)).toEqual([{ done: 4, contract: 1 }, { done: 4, contract: 2 }, { done: 0, contract: 0 }]);
    const days = weekDayRows(ALL, "2026-12-18");
    expect(days.map((d) => d.label)).toEqual(["금 18", "토 19", "일 20", "월 21", "화 22", "수 23", "목 24"]);
    expect(days[2]).toMatchObject({ iso: "2026-12-20", count: 2, who: [{ key: "a", name: "가나다", count: 2 }] });
  });
});

describe("마지막 기록 · 챙길 사람", () => {
  it("글자 — 오늘·어제·날짜·N일째 없음·기록 없음·연결 전", () => {
    expect(lastRecordLabel({ lastISO: TODAY, connected: true }, TODAY)).toEqual({ text: "오늘", bad: false });
    expect(lastRecordLabel({ lastISO: "2026-12-20", connected: true }, TODAY)).toEqual({ text: "어제", bad: false });
    expect(lastRecordLabel({ lastISO: "2026-12-16", connected: true }, TODAY)).toEqual({ text: "12/16", bad: false });
    expect(lastRecordLabel({ lastISO: "2026-12-14", connected: true }, TODAY)).toEqual({ text: "12/14", bad: false }); // 정확히 7일 = 아직 괜찮음
    expect(lastRecordLabel({ lastISO: "2026-12-11", connected: true }, TODAY)).toEqual({ text: "10일째 없음", bad: true });
    expect(lastRecordLabel({ lastISO: "", connected: true }, TODAY)).toEqual({ text: "기록 없음", bad: true });
    expect(lastRecordLabel({ lastISO: "", connected: false }, TODAY)).toEqual({ text: "연결 전", bad: false });
  });
  it("챙길 사람 — 연결 전은 빼고, 오래 기록 없는 사람 먼저", () => {
    const care = careList(ALL, TODAY);
    expect(care.map((c) => c.person.key)).toEqual(["c", "b"]);
    expect(care[0]!.reasons.map(careReasonText)).toEqual(["아직 기록 없음", "미팅 결과 안 적음 2건"]);
    expect(careDetailText(care[0]!)).toBe("미팅 결과 안 적음 2건");
    expect(careDetailText(care[1]!)).toBe("마지막 기록 12/11 · 이번 주 미팅 0건");
    const todo = person({ key: "t", name: "할일", overdueTodos: ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"] });
    expect(careDetailText(careList([todo], TODAY)[0]!)).toBe("12/1 · 12/2 · 12/3 외 1 예정");
    expect(careList([A], TODAY)).toEqual([]);
  });
  it("사람 목록 — 내 담당 먼저, 그 안은 가나다", () => {
    expect(railOrder(ALL, ME).map((p) => p.key)).toEqual(["a", "c", "b", "d"]);
    expect(railOrder([{ name: "나", mine: false }, { name: "다", mine: true }, { name: "가", mine: false }], "").map((p) => p.name)).toEqual(["다", "가", "나"]);
  });
});

describe("사람별 정렬", () => {
  it("숫자는 큰 순, 같으면 가나다 — 마지막 기록은 최근 순, 기록 없음·연결 전은 끝", () => {
    expect(sortPeople(ALL, "revenue", true, TODAY).map((p) => p.key)).toEqual(["a", "b", "c", "d"]);
    expect(sortPeople(ALL, "done", false, TODAY).map((p) => p.key)).toEqual(["c", "d", "b", "a"]);
    expect(sortPeople(ALL, "last", true, TODAY).map((p) => p.key)).toEqual(["a", "b", "c", "d"]);
    expect(sortPeople(ALL, "name", true, TODAY).map((p) => p.key)).toEqual(["d", "c", "b", "a"]);
    expect(sortPeople(ALL, "rate", true, TODAY)[0]!.key).toBe("a");
  });
});

describe("화면 순서 저장값", () => {
  it("깨진 값·빈 값은 처음 순서, 모르는 구역은 버리고 빠진 구역은 끝에", () => {
    expect(parseSectionPrefs(null)).toEqual(defaultSectionPrefs());
    expect(parseSectionPrefs("{깨짐")).toEqual(defaultSectionPrefs());
    const p = parseSectionPrefs(JSON.stringify({ order: ["people", "x", "people", "care"], hidden: ["dept", "nope"] }));
    expect(p.order.slice(0, 2)).toEqual(["people", "care"]);
    expect(p.order).toHaveLength(7);
    expect(p.hidden).toEqual(["dept"]);
    expect(parseSectionPrefs(serializeSectionPrefs(p))).toEqual(p);
  });
  it("한 칸 위·아래, 끌어 놓기", () => {
    const o = defaultSectionPrefs().order;
    expect(moveSection(o, "care", -1).slice(0, 2)).toEqual(["care", "funnel"]);
    expect(moveSection(o, "funnel", -1)).toEqual(o);
    expect(moveSection(o, "dept", 1)).toEqual(o);
    expect(dropSection(o, "funnel", "people").slice(0, 3)).toEqual(["care", "people", "funnel"]);
    expect(dropSection(o, "dept", "care").slice(0, 3)).toEqual(["funnel", "dept", "care"]);
  });
});
