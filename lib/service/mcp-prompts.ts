/**
 * MCP 바로가기 메뉴(prompts) — Claude·ChatGPT 의 메뉴에서 눌러 쓰는 정해진 부탁 3개(2026-12-15 belie 「A~Z 비서」 1차).
 * 서버는 문장만 건넨다. 실제 조회·기록은 AI 가 도구(today_brief · my_stats · company_detail · research_company)로 한다.
 * 스펙: MCP 2025-11-25 server/prompts.
 */
type PromptArg = { name: string; description: string; required?: boolean };
type McpPrompt = { name: string; title: string; description: string; arguments?: PromptArg[]; text: (args: Record<string, string>) => string };

export const MCP_PROMPTS: McpPrompt[] = [
  {
    name: "morning_brief",
    title: "아침 브리핑",
    description: "오늘 미팅·다시 연락할 곳·할 일을 한눈에",
    text: () => "경영일지 today_brief 로 오늘 할 일을 확인해서 정리해 줘. 미팅은 시각 순으로, 다시 연락할 곳은 밀린 것부터, 할 일은 끝낼 순서대로. 맨 위에 오늘 가장 먼저 할 일 한 가지를 짚어 줘.",
  },
  {
    name: "weekly_review",
    title: "주간 회고",
    description: "이번 주 실적과 다음 주 할 일",
    text: () => "경영일지 my_stats(이번 주)와 list_contracts(unpaidOnly)로 이번 주를 돌아봐 줘. 숫자(새 DB·컨택·미팅·계약·매출)를 짧게 정리하고, 잘한 점 한 가지, 아쉬운 점 한 가지, 다음 주에 할 일 세 가지를 내 기록을 근거로 말해 줘.",
  },
  {
    name: "call_prep",
    title: "전화·미팅 전 준비",
    description: "업체 기록을 요약하고 첫마디를 제안",
    arguments: [{ name: "company", description: "업체명", required: true }],
    text: (a) => `경영일지에서 「${a.company ?? ""}」를 find_company 로 찾고 company_detail 로 기록을 읽고, research_company(leadId, parts: business·grants·companyNews)로 사업자 상태·최근 뉴스·맞는 공고도 찾아 줘. 지난 통화·부재 시각·미팅·계약 상황을 다섯 줄 안으로 요약하고, 대화 재료가 될 뉴스·공고를 두세 개 골라 주고, 이번에 전화(또는 미팅)할 때 첫마디와 꼭 확인할 것 두 가지를 제안해 줘. 기록에 없는 내용은 지어내지 마.`,
  },
];

/** prompts/get — 없는 이름이면 null(라우트가 -32602). 필수 인자가 빠지면 빈 칸으로 둔다(AI 가 사용자에게 묻는다). */
export function getMcpPrompt(name: string, args: Record<string, unknown>) {
  const p = MCP_PROMPTS.find((x) => x.name === name);
  if (!p) return null;
  const clean = Object.fromEntries(Object.entries(args).filter(([, v]) => typeof v === "string").map(([k, v]) => [k, (v as string).slice(0, 100)]));
  return { description: p.description, messages: [{ role: "user", content: { type: "text", text: p.text(clean) } }] };
}
