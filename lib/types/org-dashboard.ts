/**
 * Layer: types — 조직 관리 「현황」 탭(조직 관리자 대시보드, ADR-0046 안의 화면)과 「기록 보기」 띠의 사람 목록.
 *
 * 서버는 **사람마다의 숫자만** 준다. 보는 범위(조직 전체·내 담당·부서)별 합계는 화면이 더한다(lib/util/org-dashboard.ts).
 * 숫자에 드는 사람 = 보관하지 않았고, 관리만 하는 관리자가 아닌 조직원. 연결 전인 사람은 0으로 들어가고 누를 수 없다.
 * 사람은 명단 행 번호(`key`)로 가리킨다 — 이메일·드라이브 ID 는 내보내지 않는다.
 */
import type { Channel } from "./channel";

/** 고른 기간의 영업 퍼널 — 개인 대시보드와 같은 칸. */
export interface OrgDashFunnel {
  /** DB 유입 = 영업 기록 유입 합. */
  db: number;
  /** 컨택 = 컨택진행 합. */
  contact: number;
  /** 미팅 예정 = 미팅예약 합. */
  planned: number;
  /** 미팅 완료 = 미팅 카드 상태 완료·계약(이월 제외, 미팅날짜). */
  done: number;
  /** 계약 = 미팅 카드 상태 계약(이월 제외, 미팅날짜). */
  contract: number;
}

export interface OrgDashPerson {
  key: string;
  name: string;
  /** "" = 부서 없음. */
  department: string;
  /** 담당 관리자의 key, "" = 없음. */
  managerKey: string;
  /** 영업도 하는 관리자. */
  isManager: boolean;
  connected: boolean;
  funnel: OrgDashFunnel;
  /** 기간 매출(ADR-0034) = 수임비(계약일) + 수납액(수납일) − 반환액(해지일, 없으면 계약일). 원. */
  revenue: number;
  /** 채널별 DB 유입·계약. */
  channels: Record<Channel, { db: number; contract: number }>;
  /** 기간을 금~목 주로 나눈 칸마다 미팅 완료·계약 — 길이 = 기간 주 수. */
  weeks: { done: number; contract: number }[];
  /** 이번 주(금~목) 날마다 잡힌 미팅 수(예약·완료·계약) — 길이 7, [0] = 금요일. */
  thisWeek: number[];
  /** 마지막 기록(KST ISO) — 기록 행이 바뀐 날과 DB 목록에 적은 통화 날짜 중 늦은 날. "" = 아직 없음. */
  lastISO: string;
  /** 지난 30일(어제까지) 미팅 결과를 안 적은(아직 「예약」) 미팅 날짜 — 오래된 것부터. */
  openMeetings: string[];
  /** 지난 30일(어제까지) 기한이 지난 할 일의 예정일 — 오래된 것부터. 일반 일정 제외. */
  overdueTodos: string[];
}

export interface OrgDashboardView {
  orgName: string;
  label: string;
  /** 보는 사람 본인의 key("" = 조직원이 아님, 예: 마스터 관리자) — 「내 담당」은 managerKey 가 이것인 사람. */
  meKey: string;
  orgStartISO: string;
  periodFrom: string;
  periodTo: string;
  /** 분기로 고른 경우 그 번호(1부터), 직접 설정이면 0. */
  quarterNo: number;
  currentQuarterNo: number;
  todayISO: string;
  /** 이번 주 금요일·목요일. */
  weekFrom: string;
  weekTo: string;
  /** 기간 안에서 오늘이 든 주(1부터), 0 = 오늘이 기간 밖. */
  currentWeekNo: number;
  /** 머리줄 — 조직원(관리만·보관 제외) 수, 그중 연결, 관리만 하는 관리자, 보관. */
  counts: { players: number; connected: number; manageOnly: number; archived: number };
  people: OrgDashPerson[];
}

/** 「기록 보기」 띠의 이전/다음·사람 바꾸기 — 연결된 조직원(관리만·보관·본인 제외), 내 담당 먼저 가나다. */
export interface OrgViewPeople {
  /** 지금 보는 사람의 key, "" = 목록에 없음(예: 보관한 사람). */
  currentKey: string;
  people: { key: string; name: string; department: string; mine: boolean; lastISO: string }[];
}
