/**
 * 화면끼리 같이 쓰는 메모리 저장소 — 일정에서 계약을 저장하면 실무/수납 목록에 생기는 식의 연결을 여기서 잇는다.
 * 각 fx-*.ts 가 자기 배열을 채우고, 다른 화면에 알릴 일은 아래 이벤트로 보낸다.
 */
export const store = {
  /** DB 목록(/api/db-sheet) 행 */
  dbRows: [] as any[],
  /** 미팅(/api/meetings/*) — row_key=id */
  meetings: [] as any[],
  /** 실무/수납(/api/contract-payment) 행 */
  contracts: [] as any[],
  /** 할 일(/api/todos) */
  todos: [] as any[],
  /** 날짜별 일별 기록(/api/daily/:date) */
  daily: {} as Record<string, any>,
};

type Ev = { type: "contract-saved"; meeting: any } | { type: "meeting-booked"; meeting: any } | { type: "meeting-changed"; meeting: any };
const subs: ((e: Ev) => void)[] = [];
export const on = (f: (e: Ev) => void) => subs.push(f);
export const emit = (e: Ev) => subs.forEach((f) => f(e));
