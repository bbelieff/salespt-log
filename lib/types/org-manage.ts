/**
 * Layer: types — 조직 관리 화면(새 조직 도입 3단계, ADR-0046)이 서버와 주고받는 모양.
 *
 * 조직 관리자 = 조직원 행의 captain_of 에 조직 라벨(아레나 회장과 같은 「선수 + 조회 범위」 방식).
 * 영업은 안 하고 관리만 하는 관리자도 있다(manageOnly) — 부서 명단·숫자에서 빠지고 앱이 조직 관리로 열린다.
 * 로그인 연결은 사람마다 한 번 쓰는 연결 링크로만 한다(조직 이름 + 이름만으로는 남이 연결할 수 있어서).
 * 담당 관리자 = assigned_trainer, 부서 = team, 보관(퇴사) = status archived, 관리만 = users.org_manage_only(0024).
 * 화면에는 이메일·드라이브 ID 를 내보내지 않는다. 사람은 명단 행 번호(`key`, 시트 없는 번호)로 가리킨다.
 */
import { z } from "zod";

/** 고른 기간(기본 = 이번 분기 12주, ADR-0046)의 퍼널 — 관리자 카드에 보이는 세 숫자. */
export interface OrgMemberStats {
  미팅예정: number;
  미팅완료: number;
  계약: number;
}

export interface OrgMemberView {
  /** 명단 행 번호 — 모든 동작의 대상. */
  key: string;
  name: string;
  /** "" = 부서 없음. */
  department: string;
  /** 본인이 연결 링크로 구글 계정을 이었는가. */
  connected: boolean;
  /** 조직 관리자인가. */
  isManager: boolean;
  /** 관리만 하는 관리자(영업 안 함) — 부서 명단·숫자에서 빠진다. */
  manageOnly: boolean;
  /** 담당 관리자의 key, "" = 없음. */
  managerKey: string;
  /** 보관(퇴사) — 접속만 막히고 기록은 남는다. */
  archived: boolean;
  stats: OrgMemberStats;
}

export interface OrgChangeView {
  /** ISO 시각. */
  at: string;
  /** 바꾼 사람 이름. */
  actor: string;
  /** 한 줄 설명 — 예: 「한지우 추가(영업2부)」. */
  text: string;
}

export interface OrgManageView {
  orgName: string;
  /** 조직 라벨 「이름(조직)」. */
  label: string;
  /** 관리자 지정·해제 — 마스터 관리자만. */
  canSetManager: boolean;
  /** 보는 사람 본인의 key("" = 조직원이 아님, 예: 마스터 관리자). */
  meKey: string;
  /** 조직을 시작한 금요일 — 분기(12주)를 여기서부터 끊는다. */
  orgStartISO: string;
  /** 숫자가 담긴 기간(ISO, 양끝 포함). */
  periodFrom: string;
  periodTo: string;
  /** 분기로 고른 경우 그 번호(1부터), 직접 설정이면 0. */
  quarterNo: number;
  /** 오늘이 든 분기 번호. */
  currentQuarterNo: number;
  members: OrgMemberView[];
  /** 최근 변경 — 새것부터. */
  changes: OrgChangeView[];
}

const Key = z.string().trim().min(1).max(80);
const Dept = z.string().trim().max(20);

/** POST /api/org 동작. 조직은 서버가 보는 사람으로 정한다(마스터 관리자만 `org` 로 고른다). */
export const OrgAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), name: z.string().trim().min(2).max(20), department: Dept }),
  z.object({ action: z.literal("move"), key: Key, department: Dept }),
  z.object({ action: z.literal("assign"), key: Key, managerKey: z.string().trim().max(80) }),
  z.object({ action: z.literal("archive"), key: Key }),
  z.object({ action: z.literal("restore"), key: Key }),
  z.object({ action: z.literal("renameDept"), from: z.string().trim().min(1).max(20), to: z.string().trim().min(1).max(20) }),
  z.object({ action: z.literal("setManager"), key: Key, on: z.boolean(), manageOnly: z.boolean().default(false) }),
  // 새 연결 링크 — 앞서 만든 링크는 못 쓰게 된다. 이미 연결된 사람이면 링크를 쓴 구글 계정으로 바뀐다.
  z.object({ action: z.literal("invite"), key: Key }),
]);
export type OrgAction = z.input<typeof OrgAction>;

/** 동작 결과 = 새 화면 값. 인원 추가·연결 링크는 한 번만 보이는 링크를 같이 준다(서버엔 해시만 남는다).
 * warning = 명단은 바꿨지만 드라이브 폴더를 못 옮긴 경우처럼, 일은 됐는데 알려야 할 것. */
export type OrgActionResult = OrgManageView & { inviteUrl?: string; warning?: string };

/** 기간 고르기 — 분기 번호(0 = 이번 분기) 또는 직접 설정. */
export type OrgPeriodPick = { quarter: number } | { from: string; to: string };

/** 주소 → 기간 — `from`·`to` 둘 다 있으면 직접 설정, 아니면 `q`(분기 번호, 없거나 0 = 이번 분기). */
export function orgPeriodPickFromParams(p: URLSearchParams): OrgPeriodPick {
  const from = p.get("from");
  const to = p.get("to");
  if (from && to) return { from, to };
  return { quarter: Number(p.get("q") ?? 0) || 0 };
}

/** 기간 → 주소 조각(이번 분기는 비운다). */
export function orgPeriodPickParams(pick: OrgPeriodPick, p = new URLSearchParams()): URLSearchParams {
  if ("from" in pick) {
    p.set("from", pick.from);
    p.set("to", pick.to);
  } else if (pick.quarter > 0) p.set("q", String(pick.quarter));
  return p;
}

/** 캐시 키 조각. */
export function orgPeriodPickKey(pick: OrgPeriodPick): string {
  return "from" in pick ? `${pick.from}~${pick.to}` : `q${pick.quarter}`;
}

/** 연결 링크를 보낼 때 붙이는 글. */
export function orgInviteGuide(orgName: string, name: string, url: string): string {
  return `${orgName} ${name} 님 경영일지 연결 링크예요. 눌러서 구글 계정으로 로그인하면 바로 연결돼요. 한 번만 쓸 수 있어요.\n${url}`;
}

/** 화면 묶음 순서 — 부서 이름 가나다, 부서 없음은 맨 뒤. */
export function orgDepartments(members: Pick<OrgMemberView, "department" | "archived" | "manageOnly">[]): string[] {
  const set = new Set(members.filter((m) => !m.archived && !m.manageOnly).map((m) => m.department));
  return [...set].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "ko")));
}
