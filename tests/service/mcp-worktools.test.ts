/**
 * MCP 업무도구 5종(2026-12-16) — research_company · grant_matches · policy_news · training_log · work_tools.
 * 바깥 조회(국세청·국민연금·뉴스·노션)와 DB 는 가짜. 가상 값만 쓴다.
 * 본인 업체만 조사되는지, 업체정보 원문(사업자번호·신용·매출)이 안 나가는지, 마감 지난 공고가 빠지는지 본다.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DbSheetLeadInput, type DbSheetLead } from "@/types/db-sheet";
import type { PolicyNewsDay } from "@/types/policy-news";
import type { ResearchQuery } from "@/types/research";

const h = vi.hoisted(() => ({
  leads: [] as DbSheetLead[],
  queries: [] as { fetch: string; q: ResearchQuery }[],
  days: [] as PolicyNewsDay[],
}));
const LEAD = "11111111-1111-4111-8111-111111111111";
const me = "student@example.test";

vi.mock("@/service/db-sheet", async (orig) => ({
  ...(await orig<typeof import("@/service/db-sheet")>()),
  resolveDbSheetContext: async (email: string) => ({ spreadsheetId: `sheet-${email}`, cohort: "15", email }),
  loadDbSheet: async (ctx: { email: string }) => h.leads.filter((l) => l.supplier === ctx.email),
}));
vi.mock("@/service/research", () => ({
  runResearch: vi.fn(async (fetch: string, q: ResearchQuery) => {
    h.queries.push({ fetch, q });
    if (fetch === "business") return { status: "ok", nts: { status: "ok", bizNo: "1234567891", state: "계속사업자", taxType: "일반과세자", closedAt: "", entityGuess: "개인" }, nps: { status: "no_key" }, links: [] };
    if (fetch === "grants") return { status: "ok", local: { items: [], withoutKeywords: 0 }, national: { items: [], withoutKeywords: 0 }, funds: { items: Array.from({ length: 7 }, (_, i) => ({ id: `g${i}`, title: `합성 공고 ${i}`, agency: "합성기관", regionText: "전국", kind: "융자", maxAmount: "1억", target: "", rate: "", apply: "", deadlineText: "", deadlineDate: "2026-12-31", verdict: "match", reasons: [], urgent: false, link: "https://example.test/g" })), withoutKeywords: 0 } };
    throw new Error("뉴스 실패");
  }),
}));
vi.mock("@/repo/policy-news", () => ({ readPolicyNewsDays: async () => h.days }));
vi.mock("@/repo/users", async (orig) => ({
  ...(await orig<typeof import("@/repo/users")>()),
  findUserByEmail: vi.fn(async (email: string) => ({ email, spreadsheetId: `sheet-${email}`, feedbackFolderId: "folder-x", driveLinkStatus: "ok" })),
}));
vi.mock("@/service/training-log", () => ({
  listMyTrainingLogs: async (email: string) => (email === me ? { status: "ok", items: [{ id: "a".repeat(32), title: "3주차 일지", week: 3, createdTime: "2026-12-01" }] } : { status: "no_cohort", items: [] }),
  getMyTrainingLog: async (email: string, id: string) => (email === me && id === "a".repeat(32)
    ? { id, title: "3주차 일지", week: 3, createdTime: "2026-12-01", blocks: [
      { type: "h2", text: [{ text: "피드백" }] },
      { type: "ul", text: [{ text: "첫마디를 짧게" }], children: [{ type: "p", text: [{ text: "10초 안에" }] }] },
      { type: "table", text: [], rows: [[[{ text: "항목" }], [{ text: "점수" }]]] },
    ] }
    : null),
}));
vi.mock("@/service/grant-matches", () => ({
  loadGrantMatches: async () => ({
    unavailable: false,
    announcements: { g1: { id: "g1", title: "합성 청년 자금", agency: "합성공단", regionText: "전국", maxAmount: "5천만", deadlineText: "", deadlineDate: "2026-12-30", link: "https://example.test/g1", lastSeen: "2026-12-15" } },
    companies: {
      "2026-12-01|합성 한빛식당": { hasInfo: true, noRegion: false, matches: [{ id: "g1", verdict: "check", reasons: ["대표자 나이 확인 필요"], urgent: true }] },
      "2026-11-20|합성 바다상사": { hasInfo: false, noRegion: false, matches: [] },
    },
  }),
}));

const wt = await import("@/service/mcp-worktools");
const { ResearchCompanyInput, PolicyNewsInput, GrantMatchesInput, TrainingLogInput } = await import("@/types/mcp");

beforeEach(() => {
  h.queries = [];
  h.leads = [
    { ...DbSheetLeadInput.parse({ id: LEAD, date: "2026-12-01", channel: "매입DB", company: "합성 한빛식당", supplier: me, biz: "123-45-67891", credit: "820", sales: "3억",
      contact: { ci: { 소재지: "경기도 수원시 팔달구", 업태: "음식점업", 신용점수: "820" } } }), revision: 1 } as DbSheetLead,
    { ...DbSheetLeadInput.parse({ id: "22222222-2222-4222-8222-222222222222", date: "2026-12-01", channel: "매입DB", company: "남의 업체", supplier: "other@example.test" }), revision: 1 } as DbSheetLead,
  ];
  const row = (사업명: string, 마감: string, 링크: string) => ({ 사업명, 주관기관: "합성기관", 지역: "전국", 성격: "융자", 최대지원금액: "1억", 지원대상: "청년 창업자", 마감일: 마감, 공고원문링크: 링크 });
  h.days = [{ date: "2026-12-15", rows: [row("합성 청년 창업자금", "2026-12-31", "https://example.test/a?pblancId=A1"), row("합성 지난 공고", "2026-12-01", "https://example.test/b?pblancId=B1"), row("합성 수출 바우처", "2026-12-28", "https://example.test/c?pblancId=C1")] }] as unknown as PolicyNewsDay[];
});

describe("research_company", () => {
  it("내 DB 업체: 업체정보로 조사 조건을 만들고, 사업자번호·신용은 돌려주지 않는다 · 분야마다 5건까지 · 실패한 분야만 error", async () => {
    const r = await wt.researchCompany(me, ResearchCompanyInput.parse({ leadId: LEAD, parts: ["business", "grants", "companyNews"] }));
    expect(r.ok).toBe(true);
    const d = (r as { data: Record<string, unknown> }).data as { company: string; region: string; results: Record<string, { status: string; funds?: { count: number; items: unknown[] } }> };
    expect(d.company).toBe("합성 한빛식당");
    expect(d.region).toContain("경기");
    expect(h.queries.find((x) => x.fetch === "business")!.q.bizNo).toBe("123-45-67891");
    expect(d.results.business!.status).toBe("ok");
    expect(d.results.grants!.funds).toMatchObject({ count: 7 });
    expect(d.results.grants!.funds!.items).toHaveLength(5);
    expect(d.results.companyNews).toEqual({ status: "error" });
    const json = JSON.stringify(r);
    expect(json).not.toContain("1234567891");
    expect(json).not.toContain("820");
  });
  it("남의 업체 leadId 는 not_found · 아무 조건도 없으면 입력 거절", async () => {
    const r = await wt.researchCompany(me, ResearchCompanyInput.parse({ leadId: "22222222-2222-4222-8222-222222222222" }));
    expect(r).toMatchObject({ ok: false, code: "not_found" });
    expect(ResearchCompanyInput.safeParse({}).success).toBe(false);
  });
  it("업체명만으로도 조사한다(DB 밖 업체)", async () => {
    const r = await wt.researchCompany(me, ResearchCompanyInput.parse({ company: "합성 새업체", parts: ["business"] }));
    expect(r).toMatchObject({ ok: true, data: { company: "합성 새업체", fromMyDb: false } });
  });
});

describe("grant_matches · policy_news", () => {
  it("계약 업체별 공고 · 업체정보 없는 곳은 note · company 로 좁힌다", async () => {
    const all = await wt.grantMatches(me, GrantMatchesInput.parse({}));
    const cs = (all as unknown as { data: { companies: { company: string; note?: string; grants: { title: string; verdict: string }[] }[] } }).data.companies;
    expect(cs.map((c) => c.company)).toEqual(["합성 한빛식당", "합성 바다상사"]);
    expect(cs[0]!.grants).toEqual([expect.objectContaining({ title: "합성 청년 자금", verdict: "확인 필요", deadline: "2026-12-30" })]);
    expect(cs[1]!.note).toBeTruthy();
    const one = await wt.grantMatches(me, GrantMatchesInput.parse({ company: "바다" }));
    expect((one as unknown as { data: { companies: unknown[] } }).data.companies).toHaveLength(1);
  });
  it("정책자금뉴스: 마감 지난 공고는 빼고 keyword 로 좁힌다 · 피드가 비면 unavailable", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-16T03:00:00Z"), toFake: ["Date"] });
    try {
      const all = (await wt.policyNews(PolicyNewsInput.parse({}))) as unknown as { data: { total: number; items: { title: string }[] } };
      expect(all.data.items.map((i) => i.title).sort()).toEqual(["합성 수출 바우처", "합성 청년 창업자금"]);
      const kw = (await wt.policyNews(PolicyNewsInput.parse({ keyword: "수출" }))) as unknown as { data: { total: number } };
      expect(kw.data.total).toBe(1);
      h.days = [];
      expect(await wt.policyNews(PolicyNewsInput.parse({}))).toMatchObject({ ok: false, code: "unavailable" });
    } finally { vi.useRealTimers(); }
  });
});

describe("training_log · work_tools", () => {
  it("목록 → 본문을 들여쓴 글로 · 남의 것·없는 것은 not_found", async () => {
    const list = await wt.trainingLog(me, TrainingLogInput.parse({}));
    expect(list).toMatchObject({ ok: true, data: { logs: [{ logId: "a".repeat(32), week: 3 }] } });
    const one = (await wt.trainingLog(me, TrainingLogInput.parse({ logId: "a".repeat(32) }))) as unknown as { data: { text: string; truncated: boolean } };
    expect(one.data.text).toBe("## 피드백\n- 첫마디를 짧게\n  10초 안에\n항목 | 점수");
    expect(one.data.truncated).toBe(false);
    expect(await wt.trainingLog("other@example.test", TrainingLogInput.parse({ logId: "a".repeat(32) }))).toMatchObject({ ok: false, code: "not_found" });
  });
  it("업무도구 9개 주소 · 드라이브는 내 피드백 폴더 · AI 가 직접 다루는 도구는 aiTool 표시", async () => {
    const r = (await wt.workTools(me)) as unknown as { data: { groups: { tools: { name: string; url: string; aiTool?: string }[] }[] } };
    const tools = r.data.groups.flatMap((g) => g.tools);
    expect(tools).toHaveLength(9);
    expect(tools.find((t) => t.name === "구글드라이브")!.url).toContain("folder-x");
    expect(tools.find((t) => t.name === "맞춤검색엔진")).toMatchObject({ aiTool: "research_company" });
    expect(tools.find((t) => t.name === "간편인증 서류 조회")!.aiTool).toBeUndefined();
  });
  it("상시형 조직 사람에게는 세일즈PT 전용 도구(트레이닝일지·카페)를 빼고 준다 — 사이드바와 같다", async () => {
    const users = await import("@/repo/users");
    vi.mocked(users.findUserByEmail).mockResolvedValueOnce({ email: "org@example.test", cohort: "영업2팀(조직)", feedbackFolderId: "", driveLinkStatus: "" } as never);
    const r = (await wt.workTools("org@example.test")) as unknown as { data: { groups: { tools: { name: string }[] }[] } };
    const names = r.data.groups.flatMap((g) => g.tools.map((t) => t.name));
    expect(names).toHaveLength(7);
    expect(names).not.toContain("트레이닝일지");
  });
});
