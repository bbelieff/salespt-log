/**
 * MCP update_company_info(2026-12-29 belie) — 업체정보를 보낸 칸만 바꾼다. 바뀐 칸은 이전 값과 새 값을 돌려준다.
 * 자동 계산(매출 합계·증가율·재무 비율)과 옛 글을 기타메모로 옮기는 규칙은 화면 편집기와 같은 함수를 쓴다.
 * 저장하는 곳: 계약이 있으면 실무/수납 카드(+이어진 미팅), 계약 전이면 미팅, 미팅도 없으면 DB 목록 줄 — 화면이 저장하는 곳과 같다.
 */
import { appBaseUrl } from "@/config";
import { upsertCompanyInfoArchive } from "@/repo/company-info-archive";
import { readCompanyInfoFromDb } from "@/repo/db/read-daily";
import { CompanyInfo, type ContractPayment, type Meeting } from "@/types";
import { DB_SHEET_MEETING_DELETED, DbSheetLeadInput, type DbSheetContext, type DbSheetLead } from "@/types/db-sheet";
import { COMPANY_INFO_FIELDS, COMPANY_INFO_ROWS, type UpdateCompanyInfoInput } from "@/types/mcp-company-info";
import { BIZ_TYPE_OPTIONS, appendMemoLine, bizTypeChoose, bizTypeView, ownershipView } from "@/util/company-choice";
import { formatTenths } from "@/util/company-money";
import { SALES_GROWTH_DEFS, SALES_HALF_KEYS, SALES_YEAR_KEYS, resolveBaseYear, salesSlotOf } from "@/util/company-sales";
import { isManualContractLink, meetingIdFromLink } from "@/util/contract-link";
import { maskIdNumbers } from "@/util/id-number";
import { todayKST } from "@/util/week";
import { RATIO_KEYS, deriveCompanyInfo, salesRowView } from "./company-finance";
import { FOLLOW_KEYS, STATEMENT_KEYS, mergeCompanyInfo } from "./company-info-merge";
import { patchMeeting, resolveCtx as meetingCtx } from "./contact";
import { hasCompanyInfo } from "./contract-key-move";
import { loadCompanyInfoByContract, loadContractPayments } from "./contract-payment";
import { executeDbSheet, loadDbSheet } from "./db-sheet";
import { findMeetingsByDateRecord, getMeetingRecord, patchMeetingRecord, type MeetingCtx } from "./meetings-write";
import { appendOnce, isMcpFail, mcpDbContext, mcpFail, sameFirm, type McpToolResult } from "./mcp-tools";
import { dbSheetFail } from "./mcp-write";

export const infoToday = () => new Date(`${todayKST()}T00:00:00`);

/** 계약에 저장된 업체정보(DB 만 읽는다). 적힌 것이 없으면 null. */
export async function contractInfo(ctx: DbSheetContext, cp: Pick<ContractPayment, "계약일" | "업체명">): Promise<CompanyInfo | null> {
  const ci = await readCompanyInfoFromDb(ctx.spreadsheetId, cp.계약일, cp.업체명);
  return hasCompanyInfo(ci) ? ci : null;
}

/**
 * 실무/수납 카드에 보이는 업체정보 — 카드에 적힌 것이 없으면 이어진 미팅 것(lead = 이 계약과 이어진 DB 업체).
 * DB 를 직접 먼저 읽는다: 화면용 loadCompanyInfoByContract 는 DB 오류를 「적힌 것 없음」으로 넘겨, 그대로 저장하면 다른 칸이 지워진다.
 */
export async function cardInfo(email: string, ctx: DbSheetContext, cp: ContractPayment, lead?: DbSheetLead): Promise<CompanyInfo | null> {
  const saved = (await contractInfo(ctx, cp)) ?? lead?.contact.ci;
  return hasCompanyInfo(saved) ? saved! : loadCompanyInfoByContract(email, { 계약일: cp.계약일, 업체명: cp.업체명, meetingId: meetingIdFromLink(cp.linkedMeetingId) });
}

type TextKey = Exclude<keyof CompanyInfo, "커스텀">;
type Shown = { field: string; label: string; value: string; auto?: true };

/** 저장된 업체정보를 도구 칸 이름으로 편 목록. 주민등록번호·생년월일·법인등록번호·추가 칸은 싣지 않는다. */
function shownFields(ci: CompanyInfo): Shown[] {
  const base = resolveBaseYear(ci.매출기준연도, infoToday());
  const biz = bizTypeView(ci.사업자구분, ci.과세유형).value;
  const bizLabel = BIZ_TYPE_OPTIONS.find((o) => o.value === biz)?.label ?? [ci.사업자구분, ci.과세유형].filter((v) => v.trim()).join(" · ");
  const rows: Shown[] = [
    ...COMPANY_INFO_ROWS.map(([name, f]) => ({ field: name, label: f.label, value: name === "bizType" ? bizLabel : ci[f.key] })),
    { field: "salesBaseYear", label: "매출 기준 연도", value: ci.매출기준연도 },
    ...SALES_YEAR_KEYS.flatMap((key, i): Shown[] => {
      const [at, label, [first, second]] = [`sales.${base - i}`, `${base - i}년 매출`, SALES_HALF_KEYS[i]!];
      return [
        { field: `${at}.total`, label, value: ci[key], ...(salesRowView(ci, i).auto ? { auto: true } : {}) },
        { field: `${at}.firstHalf`, label: `${label} 상반기`, value: ci[first] },
        { field: `${at}.secondHalf`, label: `${label} 하반기`, value: ci[second] },
      ];
    }),
    ...SALES_GROWTH_DEFS.map((d): Shown => ({ field: `salesGrowth.${base - d.fromAgo + 1}`, label: `${base - d.fromAgo}→${base - d.fromAgo + 1}년 매출증가율`, value: ci[d.key], auto: true })),
    ...RATIO_KEYS.map((k): Shown => ({ field: k, label: k, value: ci[k], auto: true })),
  ];
  return rows.map((r) => ({ ...r, value: maskIdNumbers(r.value.trim()) }));
}

/** company_detail 에 싣는 업체정보 — 적힌 칸만. */
export const companyInfoView = (ci: CompanyInfo | null | undefined): Record<string, string> =>
  Object.fromEntries(shownFields(CompanyInfo.parse(ci ?? {})).filter((r) => r.value).map((r) => [r.field, r.value]));

function changesOf(prev: CompanyInfo, next: CompanyInfo) {
  const before = new Map(shownFields(prev).map((r) => [r.field, r.value]));
  return shownFields(next).filter((r) => r.value !== (before.get(r.field) ?? ""))
    .map(({ value, ...r }) => ({ ...r, before: before.get(r.field) ?? "", after: value }));
}

/** 값을 돌려주지 않는 칸 — 서로 달랐다는 것만 이름으로 알린다. */
const SHOWN_KEYS = new Set<string>([
  ...COMPANY_INFO_ROWS.map(([, f]) => f.key), "과세유형", "매출기준연도", "커스텀",
  ...SALES_YEAR_KEYS, ...SALES_HALF_KEYS.flat(), ...SALES_GROWTH_DEFS.map((d) => d.key), ...RATIO_KEYS,
]);
const HIDDEN_KEYS = (Object.keys(CompanyInfo.shape) as TextKey[]).filter((k) => !SHOWN_KEYS.has(k));
const JOINED = ["ownerMemo", "companyMemo", "salesBaseYear"]; // 이어 적거나 해를 맞춘 칸이라 빠지는 값이 없다

type Replaced = { field: string; label: string; kept: string; dropped: string };
/** 두 곳의 업체정보를 하나로 맞추면서 남지 않은 값 — 말없이 바꾸지 않고 응답에 싣는다. */
export function leftOut(kept: CompanyInfo, sources: readonly (CompanyInfo | null | undefined)[]): { replaced: Replaced[]; note: string } {
  const now = new Map(shownFields(kept).map((r) => [r.field, r.value]));
  const replaced: Replaced[] = [];
  const hidden = new Set<string>();
  for (const ci of sources.map((s) => CompanyInfo.parse(s ?? {}))) {
    for (const { field, label, value, auto } of shownFields(ci)) {
      const left = now.get(field) ?? "";
      if (!value || auto || value === left || JOINED.includes(field) || replaced.some((r) => r.field === field && r.dropped === value)) continue;
      replaced.push({ field, label, kept: left, dropped: value });
    }
    for (const key of HIDDEN_KEYS) if (ci[key].trim() && !kept[key].startsWith(ci[key].trim())) hidden.add(key); // 앞자리만 적힌 번호는 전체 번호에 남아 있다
    for (const part of ["업체", "대표자"] as const) {
      if (Object.entries(ci.커스텀?.[part] ?? {}).some(([k, v]) => v.trim() && v !== kept.커스텀?.[part]?.[k])) hidden.add("추가한 칸");
    }
  }
  const labels = [...new Set(replaced.map((r) => r.label)), ...hidden].join(" · ");
  return { replaced, note: labels ? `업체정보가 두 곳에 다르게 적혀 있던 칸은 나중에 적은 값으로 맞췄어요(${labels}).` : "" };
}

const LEASES = [
  { own: "homeOwnership", memo: "대표기타메모", money: ["homeDeposit", "homeRent"] },
  { own: "siteOwnership", memo: "업체기타메모", money: ["siteDeposit", "siteRent"] },
] as const;

/** 보낸 칸을 얹는다. sent = 보낸 칸의 저장 키, problems = 적힌 값과 맞지 않아 저장할 수 없는 이유(하나라도 있으면 아무것도 저장하지 않는다). */
function applyInput(prev: CompanyInfo, input: UpdateCompanyInfoInput): { next: CompanyInfo; sent: Set<TextKey>; problems: string[] } {
  const next = { ...prev };
  const sent = new Set<TextKey>(COMPANY_INFO_ROWS.filter(([name]) => input[name] !== undefined).map(([, f]) => f.key));
  if (STATEMENT_KEYS.some((k) => sent.has(k))) sent.add("결산연도");
  const problems: string[] = [];
  for (const [name, f] of COMPANY_INFO_ROWS) {
    const value = input[name];
    if (value === undefined || name === "bizType") continue;
    next[f.key] = name === "ownerMemo" || name === "companyMemo" ? appendOnce(next[f.key], value) : value;
  }
  // 목록 밖 옛 글은 화면에서 고를 때처럼 기타메모로 옮긴다(말없이 지우지 않는다).
  const biz = BIZ_TYPE_OPTIONS.find((o) => o.label === input.bizType);
  const chosen = biz && bizTypeChoose(biz.value, prev);
  if (chosen) {
    Object.assign(next, { 사업자구분: chosen.사업자구분, 과세유형: chosen.과세유형 });
    sent.add("과세유형");
    if (chosen.lost.length) next.업체기타메모 = appendMemoLine(next.업체기타메모, `이전 ${chosen.lost.join(" · ")}`);
  }
  for (const { own, memo, money } of LEASES) {
    const { key } = COMPANY_INFO_FIELDS[own];
    const { legacy } = ownershipView(prev[key]);
    if (input[own] && legacy) next[memo] = appendMemoLine(next[memo], `소유여부 이전 내용: ${legacy}`);
    const amounts = money.filter((name) => input[name] !== undefined);
    if (amounts.length) sent.add(key);
    if (amounts.length && ownershipView(next[key]).choice !== "임차") problems.push(`${amounts.join("·")}: 소유여부가 임차일 때만 적어요. ${own} 에 임차를 함께 넣어 주세요`);
  }

  const hasSales = [...SALES_YEAR_KEYS, ...SALES_HALF_KEYS.flat()].some((k) => prev[k].trim());
  const written = resolveBaseYear(prev.매출기준연도, infoToday());
  const base = Number(input.salesBaseYear ?? written);
  // 기준 연도만 바꾸면 적혀 있는 매출이 통째로 다른 해의 값이 된다.
  if (hasSales && base !== written) problems.push(`salesBaseYear: ${written}년 기준으로 적힌 매출이 이미 있어요. 기준 연도는 경영일지 화면에서 바꿔 주세요`);
  else if (input.salesBaseYear) next.매출기준연도 = input.salesBaseYear;
  if (input.salesBaseYear || input.sales) sent.add("매출기준연도");
  for (const row of input.sales ?? []) {
    const slot = salesSlotOf(row.year, base);
    if (slot === null) {
      problems.push(`sales ${row.year}: 기준 연도가 ${base}년이라 ${base - 3}~${base}년만 적을 수 있어요${hasSales ? "" : ". 다른 해면 salesBaseYear 에 가장 최근 해를 함께 넣어 주세요"}`);
      continue;
    }
    const [first, second] = SALES_HALF_KEYS[slot]!;
    for (const key of [SALES_YEAR_KEYS[slot]!, first, second]) sent.add(key);
    next[first] = row.firstHalf ?? next[first];
    next[second] = row.secondHalf ?? next[second];
    if (row.total === undefined) continue;
    const view = salesRowView(next, slot);
    if (!view.auto) next[SALES_YEAR_KEYS[slot]!] = row.total;
    else if (formatTenths(view.total ?? 0) !== row.total) {
      problems.push(`sales ${row.year}: 연매출은 상·하반기를 더한 값이에요(지금 ${formatTenths(view.total ?? 0)}). total ${row.total} 과 맞게 firstHalf·secondHalf 를 넣어 주세요`);
    }
  }
  return { next, sent, problems };
}

/** DB 목록이 이 계약의 업체정보로 보여 주는 미팅. 연결 표시가 없는 옛 계약만 화면처럼 날짜·이름으로 찾고, 미팅 없이 넣은 계약은 없다. */
async function meetingOf(mctx: MeetingCtx, cp: ContractPayment, lead: DbSheetLead | undefined): Promise<Meeting | null> {
  const id = lead?.effectiveMeetingId ?? lead?.meetingId ?? meetingIdFromLink(cp.linkedMeetingId);
  if (id) return getMeetingRecord(mctx, id);
  if (isManualContractLink(cp.linkedMeetingId)) return null;
  return (await findMeetingsByDateRecord(mctx, cp.계약일, "meeting")).find((m) => m.업체명.trim() === cp.업체명.trim()) ?? null;
}

/**
 * 계약이 있는 업체 — 이어진 미팅에도 보낸 칸을 적는다. 거기 따로 적힌 다른 칸은 그대로 두고 빈칸만 카드 내용으로 채운다.
 * 카드를 마지막에 적는다: 도중에 끊기면 카드가 옛 값이라, 다시 부를 때 처음부터 다시 적힌다. 돌려주는 것 = 미팅에서 바뀌어 사라진 값.
 */
async function storeContract(email: string, ctx: DbSheetContext, cp: ContractPayment, lead: DbSheetLead | undefined, next: CompanyInfo, sent: Set<TextKey>, changed: boolean): Promise<Replaced[]> {
  const mctx = await meetingCtx(email);
  const meeting = await meetingOf(mctx, cp, lead);
  let replaced: Replaced[] = [];
  if (meeting) {
    const had = CompanyInfo.parse(meeting.업체정보 ?? {});
    const pick = (keys: TextKey[]) => Object.fromEntries(keys.map((k) => [k, next[k]]));
    const typed = CompanyInfo.parse(pick([...sent]));
    // 주소나 이름만 고쳤을 때 미팅에 적힌 지역·생년월일이 「다른 주소·다른 사람의 것」으로 빠지지 않게, 고친 칸은 미팅에도 얹어 놓고 합친다.
    const edited = { ...had, ...pick([...sent].filter((k) => FOLLOW_KEYS.has(k))) };
    const both = mergeCompanyInfo([{ info: typed, at: "2" }, { info: edited, at: "1" }, { info: next }], infoToday());
    replaced = leftOut(both, [had]).replaced;
    if (JSON.stringify(both) !== JSON.stringify(had)) await patchMeetingRecord(mctx, meeting.id, { 업체정보: both });
  }
  // 카드에 적힌 것이 없으면(전에 카드만 못 적고 끝난 것) 값이 같아도 채운다.
  if (changed || !(await contractInfo(ctx, cp))) await upsertCompanyInfoArchive(ctx.spreadsheetId, { 계약일: cp.계약일, 업체명: cp.업체명, 업체정보: next }, { syncDb: true });
  return replaced;
}

/** 계약 전 업체 — 미팅이 있으면 그 미팅, 없으면 DB 목록 줄. */
async function storeLead(email: string, ctx: DbSheetContext, lead: DbSheetLead, next: CompanyInfo): Promise<void> {
  if (lead.meetingId) await patchMeeting(email, lead.effectiveMeetingId ?? lead.meetingId, { 업체정보: next });
  else await executeDbSheet(ctx, { action: "save", revision: lead.revision, lead: DbSheetLeadInput.parse({ ...lead, contact: { ...lead.contact, ci: next } }) });
}

export async function updateCompanyInfo(email: string, input: UpdateCompanyInfoInput): Promise<McpToolResult> {
  const { leadId, contractRow, ...values } = input;
  if (!Object.values(values).some((v) => v !== undefined)) return mcpFail("invalid_input", "바꿀 업체정보 칸을 하나 이상 넣어 주세요. 빈 값은 안 보낸 것으로 봐요(지우기는 경영일지 화면에서).");
  const ctx = await mcpDbContext(email);
  if (isMcpFail(ctx)) return ctx;
  const lead = (await loadDbSheet(ctx)).find((l) => (leadId ? l.id === leadId : l.contractRow === contractRow));
  if (leadId && !lead) return mcpFail("not_found", "내 DB 목록에 없는 업체예요. find_company 로 leadId 를 다시 찾아 주세요.");
  const contracts = (await loadContractPayments(email)).filter((c) => !c.해지일);
  const row = contractRow ?? lead?.contractRow;
  const cp = row ? contracts.find((c) => c.row === row) : undefined;
  if (contractRow && !cp) return mcpFail("not_found", "실무/수납에 없는 계약이에요. find_company 나 list_contracts 의 contractRow 를 다시 확인해 주세요.");
  if (!cp && lead?.stage === DB_SHEET_MEETING_DELETED) return mcpFail("conflict", "이 업체에 이어진 미팅이 지워져 업체정보를 넣을 수 없어요. 경영일지에서 그 미팅을 되돌린 뒤 다시 불러 주세요.");

  const prev = CompanyInfo.parse((cp ? await cardInfo(email, ctx, cp, lead) : lead!.contact.ci) ?? {});
  const { next: typed, sent, problems } = applyInput(prev, input);
  if (problems.length) return mcpFail("invalid_input", `아무것도 저장하지 않았어요. ${problems.join(" / ")}`);
  const next = deriveCompanyInfo(prev, typed, infoToday());
  const changes = changesOf(prev, next);
  const company = cp?.업체명 ?? lead!.company;
  let replaced: Replaced[] = [];
  try {
    if (cp) replaced = await storeContract(email, ctx, cp, lead, next, sent, changes.length > 0);
    else if (changes.length) await storeLead(email, ctx, lead!, next);
  } catch (e) { return dbSheetFail(e); }
  replaced = replaced.filter((r) => !changes.some((c) => c.field === r.field && c.before === r.dropped));

  const apart = cp ? undefined : contracts.find((c) => isManualContractLink(c.linkedMeetingId) && sameFirm(c.업체명, lead!.company));
  const typedChanges = changes.filter((c) => !c.auto);
  const labels = (typedChanges.length ? typedChanges : changes).map((c) => c.label).join(" · ");
  return {
    ok: true,
    data: {
      summary: [
        changes.length ? `${company} 업체정보를 저장했어요(${labels}).` : `${company} 업체정보는 이미 같은 내용이에요.`,
        replaced.length ? `${lead ? "DB 목록에" : "이어진 미팅에"} 다르게 적혀 있던 값도 함께 바꿨어요(${replaced.map((r) => r.label).join(" · ")}).` : "",
      ].filter(Boolean).join(" "),
      saved: { company, leadId: lead?.id ?? null, contractRow: cp?.row ?? null },
      changes,
      ...(replaced.length ? { replaced } : {}),
      ...(apart ? { next: `이름이 같은 계약(계약일 ${apart.계약일})이 실무/수납에 따로 있어 거기에는 이 내용이 안 보여요. 같은 업체인지 사용자에게 묻고, 맞으면 add_contract 를 leadId 와 contractDate ${apart.계약일} · company ${apart.업체명} · fee ${apart.수임비} 로 불러 이어 주세요.` } : {}),
      openUrl: `${appBaseUrl()}/${cp ? "payment" : "db-sheet"}`,
    },
  };
}
