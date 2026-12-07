/**
 * 2026-09-05 belie 두 건 — 회귀 가드.
 *
 * [1] 실무·수납 탭의 「이전 계약업체 등록」 자리를 **업무매뉴얼(노션)** 버튼으로 교체.
 *     기능은 **지우지 않았다** — `PriorContractRegister.tsx` 로 옮겨 두 줄이면 되살아난다.
 *     서버(API·서비스)는 손대지 않았으므로 **이미 등록된 이전 계약은 계속 보인다.**
 *     3STEP 개편: 매뉴얼·뉴스 버튼이 있던 PriorContractSection 은 PC 에서만 그리면서 PC 폭에서 숨겨
 *     어디에도 안 보였다 — 지웠다. 폰은 실무 도구 줄(MobileTools), PC 는 왼쪽 메뉴(DesktopNav)가 같은 두 링크를 맡는다.
 *
 * [2] 저장 전 확인 화면에서 **기록일 = 미팅예정일**이면 **빨강**(확인 필요).
 *     못 채운 칸(노랑)과 색을 나눈다 — 둘 다 노랑이면 「채우면 되는 것」과
 *     「맞는지 봐야 하는 것」이 섞여 안 읽힌다.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const TOOLS = "app/(app)/payment/_components/MobileTools.tsx";
const PAGE = "app/(app)/payment/page.tsx";
const REGISTER = "app/(app)/payment/_components/PriorContractRegister.tsx";
const CONFIRM = "app/(app)/contact/_components/SaveConfirmModal.tsx";
const LINKS = "lib/config/links.ts";

/** 주석은 빼고 **실제 코드**만 본다 — 「무엇을 왜 뺐는지」 설명하는 주석에 걸리지 않게. */
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

const tools = readFileSync(TOOLS, "utf8");
const toolsCode = stripComments(tools);
const pageCode = stripComments(readFileSync(PAGE, "utf8"));
const register = readFileSync(REGISTER, "utf8");
const confirm = readFileSync(CONFIRM, "utf8");
const links = readFileSync(LINKS, "utf8");

describe("[1] 업무매뉴얼 버튼", () => {
  it("실무·수납 탭에 노션 링크가 새 탭으로 열린다", () => {
    expect(toolsCode).toContain('tool("manual", "업무매뉴얼 보기", { href: WORK_MANUAL_URL, external: true })');
    expect(toolsCode).toContain('target={options.external ? "_blank" : undefined}');
    expect(toolsCode).toContain('rel={options.external ? "noopener noreferrer" : undefined}'); // 새 탭 보안 기본
    expect(pageCode).toContain("<MobileTools ");
  });

  it("주소는 config 한 곳에만 있다 — 바뀌면 한 줄만 고친다", () => {
    expect(links).toContain("climbing-caraway-ec3.notion.site");
    expect(toolsCode).not.toContain("notion.site"); // 컴포넌트에 하드코딩 금지
  });

  it("★「이전 계약업체 등록」 버튼은 화면에서 빠졌다", () => {
    for (const code of [toolsCode, pageCode]) {
      expect(code).not.toContain("이전 계약업체 등록");
      expect(code).not.toContain("useAddPriorContract");
      expect(code).not.toContain("PriorContractRegister"); // 등록 흐름도 안 붙어 있다
    }
    expect(pageCode).not.toContain("PriorContractSection"); // 어디에도 안 보이던 빈 구역은 지웠다
  });

  it("★기능은 지워지지 않았다 — 통째로 보존돼 있다", () => {
    expect(register).toContain("이전 계약업체 등록");
    expect(register).toContain("useAddPriorContract");
    expect(register).toContain("ContractPayment.parse");
    expect(register).toContain("되살리는 법"); // 복구 안내가 파일 머리말에 있다
  });

  it("★성과 요약과 중복되는 모바일 매출 2카드는 보이지 않는다", () => {
    expect(toolsCode).not.toContain("isCarryoverContract");
    expect(toolsCode).not.toContain("이월 매출");
    expect(toolsCode).not.toContain("아레나 매출");
  });
});

/**
 * 2026-09-18 belie — 실무(수납) 탭 업무매뉴얼 **옆에** 정책자금 뉴스 버튼.
 *
 * 이 가드가 지키는 것은 문구가 아니라 **날짜를 박지 않는 것**이다.
 * 뉴스 페이지는 날짜별 주소로도 열리지만 그날치만 남는다(실측 2026-09-18:
 * `/news/2026-09-17` → 404). 날짜를 박은 링크를 배포하면 **다음 날 404** 를 띄운다.
 * `/news/latest` 는 그날치와 바이트 단위로 동일한 별칭이라 매일 알아서 최신이 된다.
 */
describe("[3] 정책자금 뉴스 버튼", () => {
  it("업무매뉴얼 옆에 앱 안 정책자금 뉴스 진입점이 있다", () => {
    const news = 'tool("news", "정책자금 뉴스", { action: onNews })';
    expect(toolsCode).toContain(news);
    expect(pageCode).toContain('onNews={() => guardedNav(() => router.push("/payment/news"))}');
    // 두 버튼이 한 줄 도구 띠에 바로 이웃 — 세로로 쌓으면 모바일에서 계약 목록이 밀린다.
    const lines = toolsCode.split("\n");
    const manualLine = lines.findIndex((l) => l.includes('tool("manual"'));
    expect(lines[manualLine + 1]).toContain(news);
  });

  it("주소는 config 한 곳에만 있다", () => {
    expect(links).toContain("POLICY_NEWS_URL");
    expect(toolsCode).not.toContain("salesptlog.online"); // 컴포넌트 하드코딩 금지
  });

  it("★날짜를 박지 않는다 — 박으면 다음 날 404", () => {
    const url = links.match(/POLICY_NEWS_URL\s*=\s*"([^"]+)"/)?.[1] ?? "";
    expect(url).toContain("/news/latest");
    expect(url).not.toMatch(/\d{4}-\d{2}-\d{2}/); // 날짜가 들어간 주소 금지
  });

  it("★모바일은 앱 안 정책 뉴스 화면으로 이동하고, 원문 DATA 검증은 전용 뉴스 화면에 맡긴다", () => {
    const newsCall = toolsCode.match(/tool\("news"[^\n]*/)?.[0] ?? "";
    expect(newsCall).not.toContain("external"); // 새 탭이 아니라 앱 안 이동
    expect(newsCall).not.toContain("href");
    expect(toolsCode).not.toContain("<iframe");
  });

  it("기존 업무매뉴얼 버튼은 그대로 남아 있다", () => {
    expect(tools).toContain("WORK_MANUAL_URL");
    expect(tools).toContain("업무매뉴얼 보기");
  });
});

describe("[2] 기록일 = 미팅예정일 → 빨강", () => {
  it("★같은 날은 빨강, 못 채운 칸은 노랑 — 색이 겹치지 않는다", () => {
    expect(confirm).toContain('check: "bg-red-50"');
    expect(confirm).toContain('warn: "bg-amber-50"');
    expect(confirm).toMatch(/const mark: Mark = !done \? "warn" : sameDay \? "check" : "none"/);
  });

  it("★왜 확인이 필요한지 사유를 칸에 적는다", () => {
    expect(confirm).toContain("확인 필요 · 기록일과 미팅예정일 동일");
  });

  it("하단 안내도 빨강으로 맞춘다 — 칸 색과 말이 어긋나지 않게", () => {
    expect(confirm).toContain("border-red-300 bg-red-50");
    expect(confirm).toContain("빨간 칸");
    expect(confirm).not.toContain("노란 칸");
  });

  it("막지는 않는다 — 당일 미팅은 실제로 있으므로 저장 가능", () => {
    // 당일 예약 자체는 차단하지 않는다. 미완성/저장 중/일정 조회 실패/동일 일시 충돌만 차단.
    expect(confirm).toContain("disabled={unfilled.length > 0 || saving || checking || checkFailed || conflicts.length > 0}");
  });
});
