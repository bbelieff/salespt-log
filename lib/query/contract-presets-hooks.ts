/** React Query 훅 — 미팅 창 「계약」의 자주 쓰는 단추(/api/contract-presets). 못 읽으면 처음 값을 보이고 고치기와 첫 할 일 칸은 감춘다(첫 할 일을 저장할 수 없는 옛 기수일 수 있다). */
"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DEFAULT_CONTRACT_PRESETS, type ContractPresetsPut, type ContractPresetsView } from "@/types";
import { fetchJSON } from "@/util/api-fetch";

const KEY = ["contract-presets"] as const;
const URL = "/api/contract-presets";
const FALLBACK: ContractPresetsView = { ...DEFAULT_CONTRACT_PRESETS, editable: false, firstTodo: false };

/** 고치면 바로 바꿔 보이고, 실패하면 고친 쪽만 옛 단추로 돌린다. meta.silent = 화면을 덮는 「저장하고 있어요」 없음. */
export function useContractPresets() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => fetchJSON<ContractPresetsView>(URL), staleTime: 5 * 60_000 });
  const save = useMutation({
    mutationFn: (patch: ContractPresetsPut) => fetchJSON<ContractPresetsView>(URL, { method: "PUT", body: JSON.stringify(patch) }),
    meta: { silent: true },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: KEY });
      const old = qc.getQueryData<ContractPresetsView>(KEY);
      if (old) qc.setQueryData<ContractPresetsView>(KEY, { ...old, ...patch });
      return old;
    },
    onError: (_e, patch, old) => {
      qc.setQueryData<ContractPresetsView>(KEY, (now) => now && old
        ? { ...now, ...(patch.fees && { fees: old.fees }), ...(patch.firsts && { firsts: old.firsts }) } : now);
    },
    onSuccess: (next, patch) => {
      qc.setQueryData<ContractPresetsView>(KEY, (now) => now
        ? { ...now, ...(patch.fees && { fees: next.fees }), ...(patch.firsts && { firsts: next.firsts }) } : next);
    },
  });
  return { ...(q.data ?? FALLBACK), ready: q.isSuccess, editable: q.isSuccess && q.data.editable, failed: save.isError, save: save.mutate };
}
