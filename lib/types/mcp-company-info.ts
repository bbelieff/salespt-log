/**
 * MCP update_company_info 의 칸 표(2026-12-29 belie) — 화면 업체정보의 칸 하나가 한 줄(도구 칸 이름 · 저장 칸 · 라벨 · 받는 모양).
 * 입력 검사(zod)와 AI 에게 보이는 입력 모양(JSON Schema)이 같은 줄에서 나오고, 검사를 지난 값은 화면이 저장하는 글 모양이다.
 * 주민등록번호·생년월일·법인등록번호 칸은 일부러 없다. 매출증가율·재무 비율은 자동 계산이라 받지 않는다.
 */
import { z } from "zod";
import { formatPhone } from "@/lib/format/phone";
import { BIZ_TYPE_OPTIONS, OWNERSHIP_OPTIONS, formatWonInput } from "@/util/company-choice";
import { formatTenths } from "@/util/company-money";
import { BASE_YEAR_MAX, BASE_YEAR_MIN } from "@/util/company-sales";
import { looksLikeContactEmail, tidyContactEmail } from "@/util/contact-email";
import { bizNoTyping } from "@/util/live-format";
import { partialInput, realDay } from "./mcp";
import type { CompanyInfo } from "./meeting";

type Kind = { zod: z.ZodType<string, z.ZodTypeDef, unknown>; json: Record<string, unknown> };
type StoredKey = Exclude<keyof CompanyInfo, "커스텀">;

const num = (message: string) => z.number({ invalid_type_error: message });
const chars = (max: number) => z.string({ invalid_type_error: "글로 적어 주세요" }).trim().max(max, `${max}자까지 적을 수 있어요`);
const text = (max: number): Kind => ({ zod: chars(max), json: { type: "string", maxLength: max } });
const phone: Kind = { zod: chars(100).transform(formatPhone), json: { type: "string", maxLength: 100 } };
const email: Kind = {
  zod: chars(200).transform(tidyContactEmail).refine(looksLikeContactEmail, "이메일 모양이 아니에요(예: ceo@example.com)"),
  json: { type: "string", maxLength: 200 },
};
const day: Kind = { zod: realDay.transform((v) => v.replaceAll("-", ".")), json: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } };
const bizNo: Kind = {
  zod: chars(20).refine((v) => /^[\d\s-]+$/.test(v) && v.replace(/\D/g, "").length === 10, "사업자등록번호는 숫자 10자리예요")
    .transform((v) => bizNoTyping(v, v.length)?.value ?? v),
  json: { type: "string", maxLength: 20 },
};
const choice = (options: readonly string[]): Kind => ({
  zod: z.string().refine((v) => options.includes(v), `${options.join(" / ")} 중 하나로 적어 주세요`),
  json: { type: "string", enum: options },
});
const area: Kind = {
  zod: num("㎡ 숫자로 적어 주세요").positive("0보다 큰 ㎡ 숫자로 적어 주세요").max(10_000_000, "㎡ 숫자가 너무 커요").transform(String),
  json: { type: "number", exclusiveMinimum: 0 },
};
const won: Kind = {
  zod: num("원 단위 숫자로 적어 주세요").int("원 단위 정수로 적어 주세요").min(0, "0 이상이어야 해요").max(1_000_000_000_000, "금액이 너무 커요")
    .transform((v) => formatWonInput(String(v))),
  json: { type: "integer", minimum: 0 },
};
/** 백만원, 소수 한 자리. 1,000,000(1조) 이상은 화면도 원으로 적은 값으로 보므로 받지 않는다. */
const million = (signed = false): Kind => ({
  zod: num("백만원 단위 숫자로 적어 주세요").superRefine((v, ctx) => {
    const message = v < 0 && !signed ? "0 이상이어야 해요"
      : Math.abs(v) >= 1_000_000 ? "백만원 단위예요(1억원 = 100). 원 단위 금액이면 1,000,000 으로 나눠 주세요"
      : Math.abs(v * 10 - Math.round(v * 10)) > 1e-6 ? "소수 한 자리까지만 적어 주세요" : "";
    if (message) ctx.addIssue({ code: "custom", message });
  }).transform((v) => formatTenths(Math.round(v * 10))),
  json: { type: "number", ...(signed ? {} : { minimum: 0 }) },
});
const yearNumber = num("네 자리 연도로 적어 주세요").int("네 자리 연도로 적어 주세요")
  .min(BASE_YEAR_MIN, `${BASE_YEAR_MIN}~${BASE_YEAR_MAX} 사이 연도로 적어 주세요`).max(BASE_YEAR_MAX, `${BASE_YEAR_MIN}~${BASE_YEAR_MAX} 사이 연도로 적어 주세요`);
const yearJson = { type: "integer", minimum: BASE_YEAR_MIN, maximum: BASE_YEAR_MAX };
const year: Kind = { zod: yearNumber.transform(String), json: yearJson };

const field = (key: StoredKey, label: string, kind: Kind, hint = "") => ({ key, label, hint, ...kind });

export const COMPANY_INFO_FIELDS = {
  ownerName: field("대표자이름", "대표자 이름", text(100)),
  creditScore: field("신용점수", "신용점수(KCB/NCB)", text(100), "예: 900/850"),
  ownerPhone: field("연락처통신사", "대표자 연락처/통신사", phone, "예: 010-0000-0000(통신사)"),
  ownerEmail: field("이메일", "대표자 이메일", email),
  personalLoans: field("기대출개인", "기대출 개인", text(2000), "금융기관마다 한 줄"),
  homeAddress: field("자택주소지", "자택주소지", text(300)),
  homeOwnership: field("대표소유여부", "자택 소유여부", choice(OWNERSHIP_OPTIONS)),
  homeArea: field("대표임차면적", "자택 면적", area, "㎡"),
  homeDeposit: field("대표임차보증금", "자택 보증금", won, "원. 임차일 때만"),
  homeRent: field("대표임차월세", "자택 월세", won, "원. 임차일 때만"),
  career: field("동종업계경력", "동종업계경력", text(1000)),
  ownerMemo: field("대표기타메모", "대표자 기타메모", text(5000), "적힌 메모 뒤에 이어 적는다"),
  openedOn: field("개업일", "개업일", day, "YYYY-MM-DD"),
  bizType: field("사업자구분", "사업자구분 · 과세유형", choice(BIZ_TYPE_OPTIONS.map((o) => o.label))),
  bizNo: field("사업자등록번호", "사업자등록번호", bizNo, "숫자 10자리(하이픈은 자동)"),
  industry: field("업종주생산품목", "업종", text(300), "사업자등록증의 종목"),
  businessCategory: field("업태", "업태", text(300), "사업자등록증의 업태"),
  mainItem: field("주생산품목", "아이템", text(300), "주로 만들거나 파는 물건"),
  address: field("소재지", "사업장 소재지", text(300)),
  siteOwnership: field("소유여부", "사업장 소유여부", choice(OWNERSHIP_OPTIONS)),
  siteArea: field("임차면적", "사업장 면적", area, "㎡"),
  siteDeposit: field("임차보증금", "사업장 보증금", won, "원. 임차일 때만"),
  siteRent: field("임차월세", "사업장 월세", won, "원. 임차일 때만"),
  employees: field("사대보험직원", "4대보험 직원", text(200), "예: 3명"),
  patents: field("특허및인증", "특허 및 인증", text(1000)),
  companyMemo: field("업체기타메모", "기업 기타메모", text(5000), "적힌 메모 뒤에 이어 적는다"),
  fiscalYear: field("결산연도", "결산연도", year, "재무제표 기준 연도"),
  operatingProfit: field("영업이익", "영업이익", million(true), "백만원. 손실은 음수"),
  netIncome: field("당기순이익", "당기순이익", million(true), "백만원. 손실은 음수"),
  interestExpense: field("이자비용", "이자비용", million(), "백만원"),
  totalAssets: field("자산총계", "자산총계", million(), "백만원"),
  totalLiabilities: field("부채총계", "부채총계", million(), "백만원"),
  totalEquity: field("자본총계", "자본총계", million(true), "백만원. 자본잠식은 음수"),
  taxFreeIncome: field("면세수입금액", "면세 수입금액", million(), "백만원"),
  businessLoans: field("기대출사업자", "기대출 사업자", text(2000), "금융기관마다 한 줄"),
};
export type CompanyInfoField = keyof typeof COMPANY_INFO_FIELDS;
export const COMPANY_INFO_ROWS = Object.entries(COMPANY_INFO_FIELDS) as [CompanyInfoField, ReturnType<typeof field>][];

const sale = million();
const SalesRow = z.object({ year: yearNumber, total: sale.zod.optional(), firstHalf: sale.zod.optional(), secondHalf: sale.zod.optional() })
  .strict("year·total·firstHalf·secondHalf 만 받아요")
  .refine((r) => !!(r.total ?? r.firstHalf ?? r.secondHalf), "total·firstHalf·secondHalf 중 하나는 필요해요");

/** 업체는 leadId(DB 목록)나 contractRow(실무/수납) 중 하나로 찾는다. 보낸 칸만 바꾼다. */
export const UpdateCompanyInfoInput = partialInput({
  leadId: z.string().uuid().optional(),
  contractRow: z.number().int().min(3).optional(),
  ...(Object.fromEntries(COMPANY_INFO_ROWS.map(([name, f]) => [name, f.zod.optional()])) as Record<CompanyInfoField, z.ZodOptional<Kind["zod"]>>),
  salesBaseYear: year.zod.optional(),
  sales: z.array(SalesRow).max(4, "네 해까지 적을 수 있어요").refine((rows) => new Set(rows.map((r) => r.year)).size === rows.length, "같은 해가 두 번 있어요").optional(),
}).superRefine((v, ctx) => {
  if (!v.leadId === !v.contractRow) ctx.addIssue({ code: "custom", message: "leadId 와 contractRow 중 하나만 넣어 주세요" });
});
export type UpdateCompanyInfoInput = z.output<typeof UpdateCompanyInfoInput>;

/** 도구 목록에 싣는 입력 모양(JSON Schema properties). */
export const COMPANY_INFO_PROPS: Record<string, unknown> = {
  ...Object.fromEntries(COMPANY_INFO_ROWS.map(([name, f]) => [name, { ...f.json, description: [f.label, f.hint].filter(Boolean).join(" — ") }])),
  salesBaseYear: { ...yearJson, description: "매출 기준 연도(네 해 중 가장 최근 해). 비우면 적혀 있는 연도, 없으면 올해" },
  sales: {
    type: "array", maxItems: 4, description: "연도별 매출(백만원, 소수 한 자리). 기준 연도부터 앞으로 네 해",
    items: {
      type: "object", required: ["year"], additionalProperties: false,
      properties: {
        year: yearJson,
        total: { ...sale.json, description: "연매출. 상·하반기를 적으면 자동으로 더해지므로 생략" },
        firstHalf: { ...sale.json, description: "상반기(1~6월)" }, secondHalf: { ...sale.json, description: "하반기(7~12월)" },
      },
    },
  },
};
