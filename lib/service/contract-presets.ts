/** Layer: service — 미팅 창 「계약」의 자주 쓰는 단추. 줄이 없거나 저장값이 이상한 칸은 처음 값. */
import { mergeScheduleNote, readScheduleNotes } from "@/repo/db/schedule-notes";
import { ContractPresetFees, ContractPresetFirsts, DEFAULT_CONTRACT_PRESETS, type ContractPresets, type ContractPresetsPut } from "@/types";

const KEY = "contract_presets";

function view(body: unknown): ContractPresets {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const fees = ContractPresetFees.safeParse(b.fees), firsts = ContractPresetFirsts.safeParse(b.firsts);
  return {
    fees: fees.success ? fees.data : DEFAULT_CONTRACT_PRESETS.fees,
    firsts: firsts.success ? firsts.data : DEFAULT_CONTRACT_PRESETS.firsts,
  };
}

export async function getContractPresets(email: string): Promise<ContractPresets> {
  return view((await readScheduleNotes(email, [KEY]))[0]?.body);
}

export async function saveContractPresets(email: string, patch: ContractPresetsPut): Promise<ContractPresets> {
  return view(await mergeScheduleNote(email, KEY, patch));
}
