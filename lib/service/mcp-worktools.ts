/**
 * MCP 업무도구 5종(2026-12-16 belie 「mcp가 업무도구에도 접근할 수 있게」) — 모두 읽기 전용, 저장 없음.
 * research_company(맞춤검색엔진) · grant_matches(맞춤공고) · policy_news(정책자금뉴스) · training_log(트레이닝일지) · work_tools(바로가기).
 * 화면과 같은 service 를 부른다. 본인 것만(토큰 이메일). 사업자번호·신용·매출 등 업체정보 원문은 조사 조건으로만 쓰고 돌려주지 않는다.
 * 간편·공동인증 서류 조회와 사업계획서 작성은 대표 승인·인증서·파일이 필요해 바로가기 주소만 준다.
 */
import type { z } from "zod";
import { appBaseUrl } from "@/config";
import { DRIVE_CONNECT_HREF, feedbackDriveUrl, workToolGroupsFor } from "@/config/work-tools";
import { isOrgCohortLabel } from "@/types";
import type { GrantMatchesInput, PolicyNewsInput, ResearchCompanyInput, TrainingLogInput } from "@/types/mcp";
import type { LogBlock, LogText } from "@/types/training-log";
import type { ResearchBusiness, ResearchFetch, ResearchGrantItem, ResearchGrants, ResearchNews, ResearchQuery } from "@/types/research";
import { findUserByEmail } from "@/repo/users";
import { readPolicyNewsDays } from "@/repo/policy-news";
import { isClosed, mergeAnnouncements, type PolicyAnnouncement } from "@/lib/analytics/policy-announcement";
import { queryFromRecord } from "@/lib/analytics/research";
import { todayKST } from "@/util/week";
import { loadDbSheet } from "./db-sheet";
import { runResearch } from "./research";
import { loadGrantMatches } from "./grant-matches";
import { getMyTrainingLog, listMyTrainingLogs } from "./training-log";
import { isMcpFail, mcpDbContext, mcpFail, type McpToolResult } from "./mcp-tools";

/** 분야마다 AI 에게 넘기는 최대 건수 — 화면은 더 보여 주지만 대화에는 이만큼이면 충분하다. */
export const RESEARCH_ITEM_LIMIT = 5;
/** 트레이닝일지 본문 글자 상한 — 넘으면 자르고 truncated 를 켠다. */
export const TRAINING_LOG_CHARS = 12_000;

const miss = (status: string) => ({ status });

const grantView = (g: ResearchGrantItem) => ({
  title: g.title, agency: g.agency, region: g.regionText, kind: g.kind, maxAmount: g.maxAmount, rate: g.rate,
  deadline: g.deadlineDate || g.deadlineText, verdict: g.verdict === "match" ? "맞음" : "확인 필요", reasons: g.reasons, urgent: g.urgent, link: g.link,
});

function businessView(r: ResearchBusiness) {
  if (r.status !== "ok") return miss(r.status);
  const nts = r.nts.status === "ok" ? { status: "ok", state: r.nts.state, taxType: r.nts.taxType, closedAt: r.nts.closedAt } : miss(r.nts.status);
  const nps = r.nps.status === "ok"
    ? { status: "ok", workplaces: r.nps.items.slice(0, RESEARCH_ITEM_LIMIT).map((w) => ({ name: w.name, industry: w.industry, members: w.members, registeredAt: w.registeredAt, address: w.address, active: w.active, dataMonth: w.dataMonth })) }
    : miss(r.nps.status);
  return { status: "ok", taxOffice: nts, pension: nps, links: r.links };
}

function newsView(r: ResearchNews) {
  if (r.status !== "ok") return miss(r.status);
  const items = [...r.items, ...(r.fill?.items ?? [])].slice(0, RESEARCH_ITEM_LIMIT);
  return { status: "ok", total: r.total, items: items.map((n) => ({ title: n.title, source: n.source, date: n.date, summary: n.summary, link: n.link })) };
}

function grantsView(r: ResearchGrants) {
  if (r.status !== "ok") return miss(r.status);
  const list = (l: typeof r.local) => ({ count: l.items.length, items: l.items.slice(0, RESEARCH_ITEM_LIMIT).map(grantView) });
  return { status: "ok", local: list(r.local), national: list(r.national), funds: list(r.funds) };
}

/** research_company — 맞춤검색엔진. 내 DB 업체면 업체정보(지역·업종·개업일 등)로 공고까지 판정한다. */
export async function researchCompany(email: string, input: z.output<typeof ResearchCompanyInput>): Promise<McpToolResult> {
  let query: ResearchQuery;
  let company = input.company;
  if (input.leadId) {
    const ctx = await mcpDbContext(email);
    if (isMcpFail(ctx)) return ctx;
    const lead = (await loadDbSheet(ctx)).find((l) => l.id === input.leadId);
    if (!lead) return mcpFail("not_found", "내 DB 목록에 그 업체가 없어요. find_company 로 leadId 를 다시 찾아 주세요.");
    company = lead.company || lead.contact?.companyName || "";
    query = queryFromRecord(company, lead.contact?.ci ?? {}, lead);
  } else {
    query = queryFromRecord(input.company, { 사업자등록번호: input.bizNo });
  }
  const today = todayKST();
  const results = await Promise.all(input.parts.map(async (part) => {
    try {
      const r = await runResearch(part as ResearchFetch, query, today);
      if (part === "business") return [part, businessView(r as ResearchBusiness)] as const;
      if (part === "grants") return [part, grantsView(r as ResearchGrants)] as const;
      return [part, newsView(r as ResearchNews)] as const;
    } catch {
      return [part, miss("error")] as const;
    }
  }));
  return {
    ok: true,
    data: {
      company, fromMyDb: !!input.leadId, region: [query.sido, query.sigungu].filter(Boolean).join(" "), industry: query.industry || query.industryText,
      results: Object.fromEntries(results), openUrl: `${appBaseUrl()}/work-tools/research`,
    },
  };
}

/** grant_matches — 내 계약 업체별 맞는 정책공고(실무/수납 맞춤공고와 같은 판정). */
export async function grantMatches(email: string, input: z.output<typeof GrantMatchesInput>): Promise<McpToolResult> {
  let r;
  try { r = await loadGrantMatches(email, todayKST()); } catch (e) {
    if (e instanceof Error && e.message.startsWith("[no-sheet]")) return mcpFail("not_supported", "경영일지 시트가 연결되지 않은 계정이에요.");
    throw e;
  }
  if (r.unavailable) return mcpFail("unavailable", "맞춤공고를 지금 불러올 수 없어요(공고 피드가 비었거나 DB 전환 전 기수).");
  const word = input.company.replace(/\s/g, "");
  const companies = Object.entries(r.companies)
    .map(([ref, c]) => {
      const i = ref.indexOf("|");
      return { company: ref.slice(i + 1), contractDate: ref.slice(0, i), hasInfo: c.hasInfo, noRegion: c.noRegion, matches: c.matches };
    })
    .filter((c) => !word || c.company.replace(/\s/g, "").includes(word))
    .map((c) => ({
      company: c.company, contractDate: c.contractDate,
      ...(c.hasInfo ? {} : { note: "업체정보가 비어 공고를 판정하지 못했어요" }),
      ...(c.noRegion ? { noRegion: true } : {}),
      grants: c.matches.map((m) => {
        const a = r.announcements[m.id];
        return { title: a?.title ?? "", agency: a?.agency ?? "", maxAmount: a?.maxAmount ?? "", deadline: a?.deadlineDate || a?.deadlineText || "", verdict: m.verdict === "match" ? "맞음" : "확인 필요", reasons: m.reasons, urgent: m.urgent, link: a?.link ?? "" };
      }),
    }));
  return { ok: true, data: { companies, openUrl: `${appBaseUrl()}/payment` } };
}

const newsItem = (a: PolicyAnnouncement) => ({
  title: a.title, agency: a.agency, region: a.regionText, kind: a.kind, maxAmount: a.maxAmount, target: a.target, rate: a.rate,
  deadline: a.deadline.kind === "date" ? a.deadline.date : a.deadlineText, postedAt: a.postedAt, firstSeen: a.firstSeen, link: a.link,
});

/** policy_news — 최근 14게시일 정책자금 공고 중 마감 안 지난 것, 새로 올라온 순. keyword 는 제목·기관·대상·지역에서 찾는다. */
export async function policyNews(input: z.output<typeof PolicyNewsInput>): Promise<McpToolResult> {
  const days = await readPolicyNewsDays(14);
  if (days.length === 0) return mcpFail("unavailable", "정책자금뉴스를 지금 불러올 수 없어요.");
  const today = todayKST();
  const word = input.keyword.replace(/\s/g, "");
  const open = mergeAnnouncements(days).filter((a) => !isClosed(a, today))
    .filter((a) => !word || `${a.title}${a.agency}${a.target}${a.regionText}${a.kind}`.replace(/\s/g, "").includes(word))
    .sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || a.title.localeCompare(b.title));
  return { ok: true, data: { keyword: input.keyword, total: open.length, items: open.slice(0, input.limit).map(newsItem), openUrl: `${appBaseUrl()}/payment/news` } };
}

const plain = (t: LogText[]) => t.map((x) => x.text).join("");

/** 노션 블록 → 들여쓴 글. 표는 칸을 「 | 」로 잇는다. */
export function logBlocksToText(blocks: readonly LogBlock[], depth = 0): string {
  const pad = "  ".repeat(depth);
  const lines: string[] = [];
  for (const b of blocks) {
    const body = plain(b.text);
    const head = /^h[1-4]$/.test(b.type) ? `${"#".repeat(Number(b.type.slice(1)))} ` : b.type === "ul" ? "- " : b.type === "ol" ? "1. " : b.type === "todo" ? (b.checked ? "[x] " : "[ ] ") : b.type === "quote" ? "> " : "";
    if (body || head) lines.push(`${pad}${head}${body}`.trimEnd());
    if (b.rows) for (const row of b.rows) lines.push(`${pad}${row.map(plain).join(" | ")}`);
    if (b.children?.length) lines.push(logBlocksToText(b.children, depth + 1));
  }
  return lines.filter((l) => l.trim()).join("\n");
}

/** training_log — logId 없으면 내 일지 목록, 있으면 그 일지 본문(글). 남의 것·없는 것은 not_found. */
export async function trainingLog(email: string, input: z.output<typeof TrainingLogInput>): Promise<McpToolResult> {
  const openUrl = `${appBaseUrl()}/training-log`;
  if (!input.logId) {
    const list = await listMyTrainingLogs(email);
    if (list.status !== "ok") return mcpFail(list.status === "unavailable" ? "unavailable" : "not_supported", list.status === "no_cohort" ? "트레이닝일지는 기수 수강생만 볼 수 있어요." : "트레이닝일지를 지금 불러올 수 없어요.");
    return { ok: true, data: { logs: list.items.map((l) => ({ logId: l.id, title: l.title, week: l.week, createdTime: l.createdTime })), openUrl } };
  }
  const log = await getMyTrainingLog(email, input.logId);
  if (!log) return mcpFail("not_found", "내 트레이닝일지에서 그 일지를 찾지 못했어요. 목록을 먼저 불러 logId 를 확인해 주세요.");
  const text = logBlocksToText(log.blocks);
  const truncated = text.length > TRAINING_LOG_CHARS;
  return { ok: true, data: { logId: log.id, title: log.title, week: log.week, text: truncated ? text.slice(0, TRAINING_LOG_CHARS) : text, truncated, openUrl } };
}

/** work_tools — 업무도구 이름·설명·주소(사이드바와 같은 목록 — 상시형 조직은 세일즈PT 전용 도구 빼고). 구글드라이브는 내 피드백 폴더(없으면 연결 화면). */
export async function workTools(email: string): Promise<McpToolResult> {
  const base = appBaseUrl();
  const user = await findUserByEmail(email);
  const drive = feedbackDriveUrl(user?.feedbackFolderId || undefined, user?.driveLinkStatus || undefined) || `${base}${DRIVE_CONNECT_HREF}`;
  const viaAi: Record<string, string> = {
    research: "research_company", news: "policy_news", "training-log": "training_log",
  };
  return {
    ok: true,
    data: {
      groups: workToolGroupsFor(isOrgCohortLabel(user?.cohort ?? "")).map((g) => ({
        group: g.label,
        tools: g.tools.map((t) => ({
          name: t.label, description: t.description,
          url: t.kind === "drive" ? drive : t.kind === "internal" ? `${base}${t.href}` : t.href,
          ...(viaAi[t.id] ? { aiTool: viaAi[t.id] } : {}),
        })),
      })),
      note: "간편인증·공동인증 서류 조회와 사업계획서 작성은 대표 승인·인증서·파일이 필요해 화면에서 해요.",
    },
  };
}
