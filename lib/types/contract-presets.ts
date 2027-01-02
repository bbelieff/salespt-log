/** 미팅 창 「계약」의 자주 쓰는 단추 — 사람마다 한 줄(DB schedule_notes 의 `contract_presets`, 2027-01-02). */
import { z } from "zod";

/** 1원~9,999원은 만 원을 빠뜨린 값으로 보고 단추로도 수임비로도 받지 않는다(0원은 고른 값). */
export const MIN_FEE = 10_000;
export const MAX_FEE = 999_999_999;
export const PRESET_SLOTS = 3;
export const FIRST_TODO_PRESET_MAX = 12;

const Fee = z.number().int().max(MAX_FEE).refine((v) => v === 0 || v >= MIN_FEE, "0원이거나 1만 원 이상");
export const ContractPresetFees = z.array(Fee).max(PRESET_SLOTS).transform((a) => [...new Set(a)].sort((x, y) => x - y));
export const ContractPresetFirsts = z.array(z.string().trim().min(1).max(FIRST_TODO_PRESET_MAX)).max(PRESET_SLOTS).transform((a) => [...new Set(a)]);

export interface ContractPresets { fees: number[]; firsts: string[] }
export const DEFAULT_CONTRACT_PRESETS: ContractPresets = { fees: [0, 500_000, 1_000_000], firsts: ["서류 수집", "기관 접수"] };

/** PUT 본문 — 고친 쪽만 보낸다(다른 쪽은 그대로 남는다). */
export const ContractPresetsPut = z.object({ fees: ContractPresetFees.optional(), firsts: ContractPresetFirsts.optional() })
  .strict().refine((v) => v.fees !== undefined || v.firsts !== undefined, "고친 것이 없어요");
export type ContractPresetsPut = z.infer<typeof ContractPresetsPut>;

/** GET 응답 — editable: 연필을 보일지(내 기록일 때만) · firstTodo: 첫 할 일을 저장할 수 있는 기록인지. */
export interface ContractPresetsView extends ContractPresets { editable: boolean; firstTodo: boolean }

/** 계약과 함께 잡는 첫 할 일. */
export const FirstTodoInput = z.object({
  제목: z.string().trim().min(1).max(60),
  예정일자: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD"),
});
export type FirstTodoInput = z.infer<typeof FirstTodoInput>;
