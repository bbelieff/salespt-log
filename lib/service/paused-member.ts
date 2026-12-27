/**
 * Layer: service. 보관(퇴사)한 조직원의 계정인가(ADR-0046 결정 9) — 로그인(getSessionEmail)·AI 연결·알림·자동 가져오기가 모두 이것으로 쉰다.
 * 기록은 남고 관리자는 계속 본다. 되돌리면 그대로 다시 쓴다.
 */
import { findUserByEmail } from "@/repo/users";
import { isPausedOrgMember } from "@/types";

/** 명단을 못 읽으면 막지 않는다 — 기록을 여는 길은 같은 명단이 또 필요해 거기서 멈춘다. */
export async function isPausedAccount(email: string): Promise<boolean> {
  try {
    return isPausedOrgMember(await findUserByEmail(email));
  } catch {
    return false;
  }
}
