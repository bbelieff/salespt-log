/**
 * Layer: service — 계약 키(계약일|업체명)가 바뀔 때 그 키에 묶인 할 일·지난 기록·업체정보를 새 키로 옮긴다.
 * 안 옮기면 지워지지 않았는데도 업체 카드에서 사라진 것처럼 보인다. 미팅 연결(contract-meeting-link)에만 있던 것을
 * 업체명·계약일 고치기(contract-payment)와 계약한 미팅 고치기(contact)도 함께 쓴다(2026-12-26).
 */
import { CompanyInfo } from "@/types";
import { CONTRACT_KEY_TAKEN, contractRef } from "@/util/contract-ref";
import { applyChanges } from "@/util/record-merge";
import { isSheetlessTenantKey } from "@/util/tenant-key";
import { renameCompanyInfoKey, upsertCompanyInfoArchive } from "@/repo/company-info-archive";
import { persistCompanyArchiveRename } from "@/repo/db/company-archive-sync";
import { readCompanyInfoFromDb, readContractsFromDb } from "@/repo/db/read-daily";
import { listTodos, patchTodo } from "./todos";

export interface ContractKey {
  계약일: string;
  업체명: string;
}

/** 키가 바뀌는 계약 — left 는 장부만 먼저 바뀌었을 때 업체정보가 아직 남아 있을 수 있는 옛 키들. */
export interface KeyMove {
  from: ContractKey;
  to: ContractKey;
  left?: ContractKey[];
}

const refOf = (k: ContractKey) => contractRef(k.계약일, k.업체명);

/** 다시 불러도 안전하다 — 이미 옮긴 것은 옛 키로 찾히지 않는다. */
export async function moveContractTodos(email: string, from: ContractKey, to: ContractKey): Promise<void> {
  const ref = refOf(to);
  for (const t of await listTodos(email, refOf(from))) {
    if (t.contractRef !== ref) await patchTodo(email, t.id, { contractRef: ref, 업체명: to.업체명.trim() });
  }
}

/** 장부에 적힌 지금 키 — 계약일만 따로 고친 계약은 미팅 날짜와 다르고, 다른 기기에서 이미 고쳤을 수도 있다. 못 찾으면(시트 기수도) 받은 값. */
export async function ledgerContractKey(
  spreadsheetId: string,
  meetingId: string | undefined,
  known: ContractKey,
  syncDb: boolean,
): Promise<ContractKey> {
  if (!syncDb || !meetingId) return known;
  const cp = (await readContractsFromDb(spreadsheetId)).find((c) => c.linkedMeetingId === meetingId);
  return cp ? { 계약일: cp.계약일, 업체명: cp.업체명 } : known;
}

/**
 * 업체명·계약일 고치기 — 장부의 지금 키에 **바꾼 칸만** 얹어 새 키를 정하고, 장부보다 **먼저** 할 일을 옮긴다.
 * 장부를 먼저 바꾸면 도중에 끊겼을 때 옛 키를 알 길이 없어, 다시 저장해도 할 일만 남는다.
 *
 * 할 일·업체정보에는 어느 계약 것인지 키 말고 적힌 게 없다. 한 번 섞이면 다시 가를 수 없고, 업체정보는 다른 계약 것을
 * 덮는다(검토 2026-12-27). 그래서 새 키를 다른 계약이 쓰고 있으면 거절하고, 옛 키를 다른 계약도 쓰고 있으면 할 일을
 * 옮기지 않는다(전과 같음). 장부에 옛 키가 없으면(고친 뒤 같은 저장이 또 온 것) 새 키가 자기 것이라 막지 않는다.
 * 시트 기수(syncDb=false)는 할 일도 시트에 있어 옮기지 않는다 — 저장하는 동안 시트를 더 부르지 않는다(CLAUDE.md §2).
 */
export async function moveContractKey(a: {
  email: string;
  spreadsheetId: string;
  syncDb: boolean;
  meetingId?: string;
  known: ContractKey;
  change: Partial<ContractKey>;
}): Promise<KeyMove> {
  const from = await ledgerContractKey(a.spreadsheetId, a.meetingId, a.known, a.syncDb);
  const to = { 계약일: a.change.계약일 ?? from.계약일, 업체명: a.change.업체명 ?? from.업체명 };
  if (!a.syncDb) return { from, to };
  const refs = (await readContractsFromDb(a.spreadsheetId)).map(refOf);
  const unused = (k: ContractKey) => !refs.includes(refOf(k));
  // 바꾸는 칸이 장부에서는 이미 바뀌어 있으면, 지난번에 업체정보만 못 옮겼을 수 있다. 그 옛 키를 쓰는 계약이 있으면 그 계약 것이다.
  const old = { 계약일: a.change.계약일 === undefined ? from.계약일 : a.known.계약일, 업체명: a.change.업체명 === undefined ? from.업체명 : a.known.업체명 };
  const left = [old].filter(unused);
  // 못 옮긴 뒤 한 칸은 되돌려 적고 다른 칸만 고치면 old 가 장부의 지금 키와 같아진다 → 화면이 알던 키에 DB 내용이 남아 있으면 거기서도 찾는다.
  if (unused(a.known) && hasCompanyInfo(await readCompanyInfoFromDb(a.spreadsheetId, a.known.계약일, a.known.업체명))) left.push(a.known);
  if (refOf(from) === refOf(to)) return { from, to, left };
  const mine = refs.filter((r) => r === refOf(from)).length;
  if (mine && refs.includes(refOf(to))) throw new Error(CONTRACT_KEY_TAKEN);
  if (mine <= 1) await moveContractTodos(a.email, from, to);
  return { from, to, left };
}

/** CompanyInfo 에 채워진 값이 하나라도 있는지(전부 빈 문자열·빈 커스텀이면 false). */
export function hasCompanyInfo(ci: CompanyInfo | null | undefined): boolean {
  if (!ci) return false;
  for (const [k, v] of Object.entries(ci)) {
    if (k === "커스텀") {
      const c = v as CompanyInfo["커스텀"];
      if (c && (Object.keys(c.업체 ?? {}).length || Object.keys(c.대표자 ?? {}).length))
        return true;
      continue;
    }
    if (typeof v === "string" && v.trim() !== "") return true;
  }
  return false;
}

/** 업체정보(06)를 새 키로 옮긴다. 장부의 지금 키에 없으면 left 에서 차례로 찾는다. */
export async function moveCompanyInfo(spreadsheetId: string, { from, to, left = [] }: KeyMove, syncDb: boolean): Promise<void> {
  for (const key of [from, ...left]) if (await moveInfo(spreadsheetId, key, to, syncDb)) return;
}

/**
 * 옮긴 것이 있으면 true. 시트가 붙은 계정은 renameCompanyInfoKey 가 DB 줄에 키만 남기고 내용은 시트에 둔다 —
 * DB 에 있던 내용을 새 줄에도 실어, 그 뒤로 카드와 컨택관리가 시트를 부르지 않고 지금 값에서 이어지게 한다.
 */
async function moveInfo(spreadsheetId: string, from: ContractKey, to: ContractKey, syncDb: boolean): Promise<boolean> {
  const kept = syncDb ? await readCompanyInfoFromDb(spreadsheetId, from.계약일, from.업체명) : null;
  if (syncDb && refOf(from) === refOf(to)) return hasCompanyInfo(kept);
  const carry = hasCompanyInfo(kept) && !isSheetlessTenantKey(spreadsheetId);
  const { moved } = await renameCompanyInfoKey(spreadsheetId, from, to, { syncDb }).catch((e) => {
    if (!carry) throw e;
    return { moved: false }; // 시트가 안 돼도 내용이 DB 에 있으면 카드는 따라간다.
  });
  if (!carry) return moved;
  const key = { 업체명: to.업체명.trim(), 계약일: to.계약일 };
  await persistCompanyArchiveRename(spreadsheetId, refOf(from), { rowKey: refOf(to), payload: { ...kept, _cleared: false, ...key } }, { syncDb });
  // 시트에서 이름을 못 바꿨으면 새 이름 줄을 저장 뒤에 따로 보낸다 — 업체정보를 저장할 때와 같은 길(다시 시도하고, 끝내 안 되면 표시를 남긴다).
  if (!moved) await upsertCompanyInfoArchive(spreadsheetId, { ...key, 업체정보: kept! }, { syncDb });
  return true;
}

/**
 * 계약일·이름을 따로 고쳐 미팅과 키가 달라진 계약 — 미팅에서 고친 업체정보를 카드(06)에 옮긴다(DB 기수만).
 * 실무/수납에서만 고친 칸은 미팅에 없으므로 보관된 값에 **이번에 바뀐 칸만** 얹고, 바뀐 칸이 없으면 쓰지 않는다
 * (컨택관리는 장소만 고쳐도 업체정보를 통째로 보낸다).
 */
export async function carryCompanyInfo(
  spreadsheetId: string,
  key: ContractKey,
  before: CompanyInfo | undefined,
  after: CompanyInfo,
): Promise<void> {
  const was = CompanyInfo.parse(before ?? {});
  const now = CompanyInfo.parse(after);
  if (JSON.stringify(was) === JSON.stringify(now)) return;
  const saved = await readCompanyInfoFromDb(spreadsheetId, key.계약일, key.업체명);
  // DB 에 내용이 없으면 시트에만 있을 수 있다(2026-12-27 전에 옮긴 계약은 키만 옮겨졌다). 모르고 쓰면 카드와 시트가 함께 빈칸이
  // 되고, 저장하는 동안 시트를 읽지도 않는다(CLAUDE.md §2) → 실무/수납에서 업체정보를 한 번 저장할 때까지는 카드에 옮기지 않는다.
  if (!hasCompanyInfo(saved) && hasCompanyInfo(was) && !isSheetlessTenantKey(spreadsheetId)) return;
  const 업체정보 = saved ? CompanyInfo.parse(applyChanges(saved, was, now)) : now;
  await upsertCompanyInfoArchive(spreadsheetId, { ...key, 업체정보 }, { syncDb: true });
}
