/** 맞춤검색엔진 서비스·외부 호출(2026-11-30). 외부는 모두 가짜 fetch — 실제 국세청·네이버 호출 없음. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readNtsStatus } from "@/repo/nts-business";
import { searchNaverNews } from "@/repo/naver-news";
import { readNpsDetail, searchNpsWorkplaces } from "@/repo/nps-workplace";
import { EMPTY_QUERY } from "@/lib/analytics/research";

const TODAY = "2026-11-30";
vi.mock("@/repo/policy-news", () => ({ readPolicyNewsDays: vi.fn(async () => []) }));

const json = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
const env = { ...process.env };
beforeEach(() => { delete process.env.DATA_GO_KR_SERVICE_KEY; delete process.env.NAVER_API_HUB_CLIENT_ID; delete process.env.NAVER_API_HUB_CLIENT_SECRET; });
afterEach(() => { process.env = { ...env }; vi.restoreAllMocks(); });

describe("국세청 상태조회", () => {
  it("키가 없으면 부르지 않는다", async () => {
    const f = json({});
    expect(await readNtsStatus("2208162517", f)).toEqual({ kind: "no_key" });
    expect(f).not.toHaveBeenCalled();
  });
  it("Decoding 키는 인코딩, 사업자번호만 body 로", async () => {
    process.env.DATA_GO_KR_SERVICE_KEY = "a+b/c==";
    const f = json({ data: [{ b_no: "2208162517", b_stt: "계속사업자", tax_type: "부가가치세 일반과세자", end_dt: "" }] });
    expect(await readNtsStatus("2208162517", f)).toEqual({ kind: "ok", state: "계속사업자", taxType: "부가가치세 일반과세자", closedAt: "" });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("serviceKey=a%2Bb%2Fc%3D%3D");
    expect(JSON.parse(String(init.body))).toEqual({ b_no: ["2208162517"] });
  });
  it("등록되지 않은 번호·서버 오류", async () => {
    process.env.DATA_GO_KR_SERVICE_KEY = "k";
    expect(await readNtsStatus("2208162517", json({ data: [{ b_stt: "", tax_type: "국세청에 등록되지 않은 사업자등록번호입니다." }] }))).toEqual({ kind: "not_found" });
    expect(await readNtsStatus("2208162517", json({}, 500))).toEqual({ kind: "error" });
  });
});

describe("NAVER 뉴스", () => {
  it("키 두 개가 다 있어야 부른다 · 헤더에 키", async () => {
    process.env.NAVER_API_HUB_CLIENT_ID = "id";
    expect(await searchNaverNews("가상", json({}))).toEqual({ kind: "no_key" });
    process.env.NAVER_API_HUB_CLIENT_SECRET = "secret";
    const f = json({ total: 1, items: [{ title: "<b>가상</b>", originallink: "https://a.invalid/1", link: "", description: "d", pubDate: "Mon, 30 Nov 2026 07:30:00 +0900" }] });
    const r = await searchNaverNews("금속 가공", f);
    expect(r).toMatchObject({ kind: "ok", total: 1 });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("query=%EA%B8%88%EC%86%8D+%EA%B0%80%EA%B3%B5");
    expect(url).toContain("sort=date");
    expect((init.headers as Record<string, string>)["X-NCP-APIGW-API-KEY-ID"]).toBe("id");
  });
});

describe("국민연금 가입 사업장", () => {
  it("키가 없으면 부르지 않는다", async () => {
    const f = json({});
    expect(await searchNpsWorkplaces("가상", "", f)).toEqual({ kind: "no_key" });
    expect(f).not.toHaveBeenCalled();
  });
  it("item 이 하나면 객체로 와도 배열로 · 상세는 첫 줄", async () => {
    process.env.DATA_GO_KR_SERVICE_KEY = "k";
    const one = json({ response: { header: { resultCode: "00" }, body: { items: { item: { seq: "9", wkplNm: "예시정밀", bzowrRgstNo: "123816", wkplStylDvcd: "1", wkplJnngStcd: "1", wkplRoadNmDtlAddr: "경기도 안산시 가상로", dataCrtYm: "202610" } } } } });
    const r = await searchNpsWorkplaces("예시정밀", "", one);
    expect(r).toMatchObject({ kind: "ok", items: [{ seq: "9", wkplNm: "예시정밀" }] });
    const [url] = one.mock.calls[0] as [string];
    expect(url).toContain("/getBassInfoSearchV2?serviceKey=k&");
    expect(url).toContain("dataType=json");
    const d = json({ response: { header: { resultCode: "00" }, body: { items: { item: [{ jnngpCnt: "12", vldtVlKrnNm: "금속 가공", adptDt: "20190401", scsnDt: "", wkplRoadNmDtlAddr: "가상로 1" }] } } } });
    expect(await readNpsDetail("9", d)).toEqual({ jnngpCnt: "12", vldtVlKrnNm: "금속 가공", adptDt: "20190401", scsnDt: "", wkplRoadNmDtlAddr: "가상로 1" });
  });
  it("결과 코드가 00 이 아니면 오류", async () => {
    process.env.DATA_GO_KR_SERVICE_KEY = "k";
    expect(await searchNpsWorkplaces("가상", "", json({ response: { header: { resultCode: "30" } } }))).toEqual({ kind: "error" });
  });
  it("03(결과 없음)은 실패가 아니라 0곳 · 감싸개 없는 {header, body} 도 읽는다", async () => {
    process.env.DATA_GO_KR_SERVICE_KEY = "k";
    expect(await searchNpsWorkplaces("가상", "", json({ response: { header: { resultCode: "03" } } }))).toEqual({ kind: "ok", items: [] });
    const bare = json({ header: { resultCode: "00" }, body: { items: { item: { seq: "7", wkplNm: "예시상사" } } } });
    expect(await searchNpsWorkplaces("예시상사", "", bare)).toMatchObject({ kind: "ok", items: [{ seq: "7", wkplNm: "예시상사" }] });
    expect(await searchNpsWorkplaces("가상", "", json({ header: { resultCode: "30" } }))).toEqual({ kind: "error" });
  });
  it("0건은 결과 코드 00 + 빈 items 로 온다 — 0곳 · 관문 거절(400)은 오류", async () => {
    process.env.DATA_GO_KR_SERVICE_KEY = "k";
    expect(await searchNpsWorkplaces("가상", "123456", json({ response: { header: { resultCode: "00" }, body: { items: {}, totalCount: 0 } } }))).toEqual({ kind: "ok", items: [] });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const denied = json({ OpenAPI_ServiceResponse: { cmmMsgHeader: { errMsg: "INVALID_REQUEST_PARAMETER_ERROR", returnReasonCode: "10" } } }, 400);
    expect(await searchNpsWorkplaces("가상", "", denied)).toEqual({ kind: "error" });
    expect(warn).toHaveBeenCalledWith("[nps] 조회 실패", "getBassInfoSearchV2", 400, "INVALID_REQUEST_PARAMETER_ERROR");
  });
});

describe("서비스", () => {
  it("사업자정보: 업체명·번호 둘 다 없으면 no_input, 검증식 틀림은 국세청을 부르지 않는다, 바로가기는 상호가 있으면", async () => {
    const { researchBusiness } = await import("@/service/research");
    expect(await researchBusiness({ ...EMPTY_QUERY })).toEqual({ status: "no_input" });
    expect(await researchBusiness({ ...EMPTY_QUERY, bizNo: "220-81-62518" })).toEqual({ status: "ok", nts: { status: "invalid" }, nps: { status: "no_input" }, links: [] });
    const r = await researchBusiness({ ...EMPTY_QUERY, company: "예시정밀(주)", bizNo: "220-81-62517" });
    expect(r).toMatchObject({ status: "ok", nts: { status: "no_key" }, nps: { status: "no_key" } });
    expect(r.status === "ok" && "web" in r).toBe(false); // 사업자번호 웹문서 검색은 뺐다(2026-12-03)
    expect(r.status === "ok" && r.links.map((l) => l.label)).toEqual(["사람인", "잡코리아"]);
  });
  it("국민연금: 사업자번호가 맞으면 앞 6자리로 좁혀 찾고, 틀리면 업체명만", async () => {
    process.env.DATA_GO_KR_SERVICE_KEY = "k";
    const f = json({ response: { header: { resultCode: "00" }, body: { items: {}, totalCount: 0 } } });
    vi.stubGlobal("fetch", f);
    try {
      const { researchBusiness } = await import("@/service/research");
      const npsUrl = () => (f.mock.calls as unknown as [string][]).map((c) => String(c[0])).filter((u) => u.includes("getBassInfoSearchV2")).pop() ?? "";
      await researchBusiness({ ...EMPTY_QUERY, company: "예시정밀(주)", bizNo: "220-81-62517" });
      expect(npsUrl()).toContain("bzowrRgstNo=220816");
      await researchBusiness({ ...EMPTY_QUERY, company: "예시정밀(주)", bizNo: "220-81-62518" });
      expect(npsUrl()).not.toContain("bzowrRgstNo");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("뉴스: 업계 동향은 정확도순 100건에서 아이템이 든 기사만 최근 것부터", async () => {
    process.env.NAVER_API_HUB_CLIENT_ID = "id"; process.env.NAVER_API_HUB_CLIENT_SECRET = "s";
    const item = (t: string, d: string) => ({ title: t, originallink: `https://a.invalid/${t}`, link: "", description: "", pubDate: d });
    // 같은 사건으로 묶이지 않게 제목을 서로 다르게(lib/analytics/research.ts sameStory)
    const topics = ["수요 늘어", "가격 인상", "친환경 전환", "공장 증설", "재활용 협약", "신소재 개발", "수출 계약", "인력 채용", "설비 투자", "품질 인증", "물류 개선", "매출 신기록"];
    const many = topics.map((t, i) => item(`포장용 필름 ${t}`, `Mon, ${String(10 + i).padStart(2, "0")} Nov 2026 09:00:00 +0900`));
    const f = json({ total: 99, items: [item("주식 마감", "Mon, 30 Nov 2026 09:00:00 +0900"), ...many] });
    vi.stubGlobal("fetch", f);
    try {
      const { researchNews } = await import("@/service/research");
      const industry = await researchNews({ ...EMPTY_QUERY, industry: "제조업", industryText: "플라스틱 제품", item: "포장용 필름" }, "industryNews", TODAY);
      expect(industry).toMatchObject({ status: "ok", query: "포장용 필름" });
      expect(industry.status === "ok" && industry.items.map((i) => i.title).slice(0, 2)).toEqual(["포장용 필름 매출 신기록", "포장용 필름 물류 개선"]);
      expect(industry.status === "ok" && [industry.items.length, industry.fill]).toEqual([10, undefined]);
      expect(f).toHaveBeenCalledTimes(1); // 10건이 차면 업종으로 넓히지 않는다
      const url = String((f.mock.calls[0] as [string])[0]);
      expect(url).toContain("sort=sim");
      expect(url).toContain("display=100");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("뉴스: 아이템 기사가 10건이 안 되면 업종 말로 넓혀 채우고, 넓히기가 실패하면 아이템 기사만", async () => {
    process.env.NAVER_API_HUB_CLIENT_ID = "id"; process.env.NAVER_API_HUB_CLIENT_SECRET = "s";
    const item = (t: string, d = "Mon, 30 Nov 2026 09:00:00 +0900") => ({ title: t, originallink: `https://a.invalid/${t}`, link: "", description: "", pubDate: d });
    const reply = (items: unknown[]) => new Response(JSON.stringify({ total: items.length, items }), { status: 200 });
    const f = vi.fn(async (url: string) => (decodeURIComponent(url.replace(/\+/g, " ")).includes("query=자동차 브래킷")
      ? reply([item("자동차 브래킷 국산화"), item("로봇 신모델 공개")])
      : reply([item("자동차 브래킷 국산화"), item("금속 가공 설비 투자"), item("주가 급등")])));
    vi.stubGlobal("fetch", f);
    const q = { ...EMPTY_QUERY, industry: "제조업", industryText: "금속 가공", item: "자동차 브래킷" };
    try {
      const { researchNews } = await import("@/service/research");
      const r = await researchNews(q, "industryNews", TODAY);
      expect(r.status === "ok" && r.items.map((i) => i.title)).toEqual(["자동차 브래킷 국산화"]);
      expect(r.status === "ok" && r.fill).toEqual({ query: "금속 가공", items: [expect.objectContaining({ title: "금속 가공 설비 투자" })] });
      f.mockImplementationOnce(async () => reply([item("자동차 브래킷 국산화")])).mockImplementationOnce(async () => new Response("", { status: 500 }));
      const failed = await researchNews(q, "industryNews", TODAY);
      expect(failed.status === "ok" && [failed.items.length, failed.fill]).toEqual([1, undefined]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("뉴스: 재료 없으면 no_input, 키 없으면 no_key", async () => {
    const { researchNews } = await import("@/service/research");
    expect(await researchNews({ ...EMPTY_QUERY }, "regionNews", TODAY)).toEqual({ status: "no_input" });
    expect(await researchNews({ ...EMPTY_QUERY }, "companyNews", TODAY)).toEqual({ status: "no_input" });
    expect(await researchNews({ ...EMPTY_QUERY }, "costNews", TODAY)).toEqual({ status: "no_input" });
    expect(await researchNews({ ...EMPTY_QUERY, industry: "제조업" }, "industryNews", TODAY)).toEqual({ status: "no_key" });
    expect(await researchNews({ ...EMPTY_QUERY, industry: "제조업" }, "riskNews", TODAY)).toEqual({ status: "no_key" });
  });
  it("주제 칸: 찾는 말마다 정확도순 100건 → 업종 말 + 고르는 말이 든 국내 기사 최근 5건, 3건이 안 되면 윗말로 넓혀 채운다", async () => {
    process.env.NAVER_API_HUB_CLIENT_ID = "id"; process.env.NAVER_API_HUB_CLIENT_SECRET = "s";
    const item = (t: string, d = "Mon, 30 Nov 2026 09:00:00 +0900") => ({ title: t, originallink: `https://a.invalid/${t}`, link: "", description: "", pubDate: d });
    const reply = (items: unknown[]) => new Response(JSON.stringify({ total: items.length, items }), { status: 200 });
    const asked: string[] = [];
    const f = vi.fn(async (url: string) => {
      const query = new URL(url).searchParams.get("query") ?? "";
      asked.push(query);
      if (query === "금속 가공 원자재 가격") return reply([item("금속 가공 원자재 가격 급등"), item("中 금속 가공 원자재 가격 폭등"), item("금속 가공 설비 투자")]);
      if (query === "금속 가공 인건비") return reply([item("금속 가공 원자재 가격 급등")]); // 같은 원문은 한 번
      if (query === "뿌리산업 인건비") return reply([item("뿌리산업 인력난에 인건비 부담", "Sun, 29 Nov 2026 09:00:00 +0900"), item("뿌리산업 날씨")]);
      return reply([]);
    });
    vi.stubGlobal("fetch", f);
    try {
      const { researchNews } = await import("@/service/research");
      const q = { ...EMPTY_QUERY, industry: "제조업", industryText: "금속 가공", keywords: ["수출"] };
      const r = await researchNews(q, "costNews", TODAY);
      expect(r).toMatchObject({ status: "ok", query: "금속 가공 원자재 가격 · 금속 가공 인건비" });
      expect(r.status === "ok" && r.items.map((i) => i.title)).toEqual(["금속 가공 원자재 가격 급등"]);
      expect(r.status === "ok" && r.fill).toEqual({ query: "뿌리산업 원자재 가격 · 뿌리산업 인건비", items: [expect.objectContaining({ title: "뿌리산업 인력난에 인건비 부담" })] });
      expect(asked).toEqual(["금속 가공 원자재 가격", "금속 가공 인건비", "뿌리산업 원자재 가격", "뿌리산업 인건비"]);
      for (const c of f.mock.calls as unknown as [string][]) expect(c[0]).toContain("sort=sim");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("주제 칸: 찾는 말 하나가 실패해도 받은 것으로, 모두 실패하면 오류 · 이 회사는 상호가 제목에 든 기사(해외 포함)", async () => {
    process.env.NAVER_API_HUB_CLIENT_ID = "id"; process.env.NAVER_API_HUB_CLIENT_SECRET = "s";
    const item = (t: string) => ({ title: t, originallink: `https://a.invalid/${t}`, link: "", description: "", pubDate: "Mon, 30 Nov 2026 09:00:00 +0900" });
    const reply = (items: unknown[]) => new Response(JSON.stringify({ total: items.length, items }), { status: 200 });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = vi.fn(async (url: string) => {
      const query = new URL(url).searchParams.get("query") ?? "";
      if (query === "베이커리 사기") return new Response("", { status: 500 });
      if (query === "베이커리 적발") return reply([item("베이커리 원산지 표시 위반 적발"), item("베이커리 위생 단속 결과")]);
      return reply([item("베이커리 매장 오븐 화재 사고"), item("베이커리 위생 단속 결과")]);
    });
    vi.stubGlobal("fetch", f);
    try {
      const { researchNews } = await import("@/service/research");
      const q = { ...EMPTY_QUERY, company: "예시정밀(주)", industry: "음식·숙박업", industryText: "베이커리" };
      const risk = await researchNews(q, "riskNews", TODAY);
      expect(risk.status === "ok" && risk.items.map((i) => i.title).sort()).toEqual(["베이커리 매장 오븐 화재 사고", "베이커리 원산지 표시 위반 적발", "베이커리 위생 단속 결과"]);
      expect(risk.status === "ok" && risk.fill).toBeUndefined(); // 3건이면 넓히지 않는다
      f.mockImplementation(async () => new Response("", { status: 500 }));
      expect(await researchNews(q, "riskNews", TODAY)).toEqual({ status: "error" });
      f.mockImplementation(async (url: string) => (new URL(url).searchParams.get("query") === "예시정밀" ? reply([item("예시정밀, 베트남 공장 착공"), item("정밀 기계 시장")]) : reply([])));
      const company = await researchNews(q, "companyNews", TODAY);
      expect(company).toMatchObject({ status: "ok", query: "예시정밀" });
      expect(company.status === "ok" && company.items.map((i) => i.title)).toEqual(["예시정밀, 베트남 공장 착공"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("지역이슈: 제목에 지역 말 + 업종 말이 든 최근 1년 국내 기사, 3건이 안 되면 지역 말 + 윗말·지역 경제 말로 넓혀 채운다", async () => {
    process.env.NAVER_API_HUB_CLIENT_ID = "id"; process.env.NAVER_API_HUB_CLIENT_SECRET = "s";
    const item = (t: string, d = "Mon, 30 Nov 2026 09:00:00 +0900") => ({ title: t, originallink: `https://a.invalid/${t}`, link: "", description: "", pubDate: d });
    const reply = (items: unknown[]) => new Response(JSON.stringify({ total: items.length, items }), { status: 200 });
    const asked: string[] = [];
    const f = vi.fn(async (url: string) => {
      const query = new URL(url).searchParams.get("query") ?? "";
      asked.push(query);
      if (query === "안산 금속 가공") return reply([item("안산 금속가공 업체 인력난"), item("안산 금속가공공장 가건물 붕괴", "Thu, 28 Nov 2019 09:00:00 +0900"), item("안산 금속 가공 해외 바이어 상담회"), item("금속 가공 업계 원가 부담"), item("안산 초등학교 개교")]);
      if (query === "안산 뿌리산업") return reply([item("안산 뿌리산업 기술인력 양성", "Sun, 29 Nov 2026 09:00:00 +0900")]);
      if (query === "안산 기업") return reply([item("안산 반월산단 주차난", "Sat, 28 Nov 2026 09:00:00 +0900"), item("안산 맛집 축제")]);
      return new Response("", { status: 500 }); // 「안산 경제」 실패 — 받은 것만
    });
    vi.stubGlobal("fetch", f);
    try {
      const { researchNews } = await import("@/service/research");
      const r = await researchNews({ ...EMPTY_QUERY, sido: "경기", sigungu: "안산시", industry: "제조업", industryText: "금속 가공", keywords: ["수출"] }, "regionNews", TODAY);
      expect(r).toMatchObject({ status: "ok", query: "안산 금속 가공" });
      expect(r.status === "ok" && r.items.map((i) => i.title)).toEqual(["안산 금속가공 업체 인력난"]);
      expect(r.status === "ok" && r.fill).toEqual({
        query: "안산 뿌리산업 · 안산 기업 · 안산 경제",
        items: [expect.objectContaining({ title: "안산 뿌리산업 기술인력 양성" }), expect.objectContaining({ title: "안산 반월산단 주차난" })],
      });
      expect(asked).toEqual(["안산 금속 가공", "안산 뿌리산업", "안산 기업", "안산 경제"]);
      for (const c of f.mock.calls as unknown as [string][]) expect(c[0]).toContain("sort=sim");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("공고 피드를 못 받으면 오류", async () => {
    const { researchGrantsFor } = await import("@/service/research");
    expect(await researchGrantsFor({ ...EMPTY_QUERY }, "2026-11-30")).toEqual({ status: "error" });
  });
});
