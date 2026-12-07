/**
 * 목업 이야기 — 모든 화면이 같은 가상 업체들을 본다(DB → 미팅 → 계약 → 수납 흐름이 이어지게).
 * 실제 상호·이름·전화 아님. 전화는 010-0000-0xxx 고정 형식.
 */
const kst = new Date(Date.now() + 9 * 3600e3);
export const todayISO = kst.toISOString().slice(0, 10);
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** 이번 주 토요일 시작(주차 정본은 lib/util/week — 목업은 화면 채우기용 날짜만). */
export const dow = new Date(todayISO + "T00:00:00Z").getUTCDay();

export type Stage = "lead" | "contacted" | "meeting" | "contract";
export type Channel = "매입DB" | "직접생산" | "현수막" | "콜·지·기·소";
export interface Cast {
  id: string;
  company: string;
  owner: string;
  phone: string;
  channel: Channel;
  supplier: string;
  inflow: string; // 유입일
  stage: Stage;
  meetingDate?: string;
  meetingTime?: string;
  contractDate?: string;
  fee?: number; // 수임비(부가세 제외)
  region: string;
  industry: string;
}

const c = (i: number, o: Omit<Cast, "id" | "phone">): Cast => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  phone: `010-0000-0${String(100 + i)}`,
  ...o,
});

export const CAST: Cast[] = [
  // 실무/수납까지 간 계약 5곳 — 하나는 오늘 계약(새 계약이 맨 위로 오는지 보기)
  c(1, { company: "가람정밀", owner: "김가상", channel: "매입DB", supplier: "한빛DB", inflow: addDays(todayISO, -30), stage: "contract", meetingDate: addDays(todayISO, -24), meetingTime: "10:00", contractDate: addDays(todayISO, -24), fee: 1_500_000, region: "경기 안산", industry: "제조업" }),
  c(2, { company: "나래푸드", owner: "이가상", channel: "직접생산", supplier: "", inflow: addDays(todayISO, -26), stage: "contract", meetingDate: addDays(todayISO, -19), meetingTime: "14:00", contractDate: addDays(todayISO, -19), fee: 1_100_000, region: "서울 마포", industry: "음식점업" }),
  c(3, { company: "다솜환경", owner: "박가상", channel: "콜·지·기·소", supplier: "", inflow: addDays(todayISO, -20), stage: "contract", meetingDate: addDays(todayISO, -12), meetingTime: "11:00", contractDate: addDays(todayISO, -12), fee: 2_200_000, region: "충남 천안", industry: "서비스업" }),
  c(4, { company: "마루전기", owner: "최가상", channel: "매입DB", supplier: "온누리DB", inflow: addDays(todayISO, -14), stage: "contract", meetingDate: addDays(todayISO, -6), meetingTime: "15:00", contractDate: addDays(todayISO, -6), fee: 1_650_000, region: "인천 남동", industry: "전기공사업" }),
  c(5, { company: "바름물산", owner: "정가상", channel: "현수막", supplier: "", inflow: addDays(todayISO, -9), stage: "contract", meetingDate: todayISO, meetingTime: "10:30", contractDate: todayISO, fee: 1_320_000, region: "부산 사상", industry: "도소매업" }),
  // 미팅 잡힌 곳 3 — 하나는 오늘(결과 입력 대기)
  c(6, { company: "사랑식품", owner: "강가상", channel: "매입DB", supplier: "한빛DB", inflow: addDays(todayISO, -7), stage: "meeting", meetingDate: addDays(todayISO, -1), meetingTime: "14:00", region: "대구 달서", industry: "식료품제조" }),
  c(7, { company: "아름공방", owner: "조가상", channel: "콜·지·기·소", supplier: "", inflow: addDays(todayISO, -5), stage: "meeting", meetingDate: addDays(todayISO, 1), meetingTime: "11:00", region: "광주 북구", industry: "공예품" }),
  c(8, { company: "자람유통", owner: "윤가상", channel: "매입DB", supplier: "온누리DB", inflow: addDays(todayISO, -4), stage: "meeting", meetingDate: addDays(todayISO, 2), meetingTime: "16:00", region: "경기 수원", industry: "도소매업" }),
  // 컨택 중 · 새 DB
  c(9, { company: "차오름상회", owner: "장가상", channel: "매입DB", supplier: "한빛DB", inflow: addDays(todayISO, -3), stage: "contacted", region: "서울 송파", industry: "도소매업" }),
  c(10, { company: "큰별산업", owner: "임가상", channel: "매입DB", supplier: "온누리DB", inflow: addDays(todayISO, -2), stage: "contacted", region: "경남 창원", industry: "제조업" }),
  c(11, { company: "태양식당", owner: "한가상", channel: "직접생산", supplier: "", inflow: addDays(todayISO, -1), stage: "lead", region: "서울 은평", industry: "음식점업" }),
  c(12, { company: "푸른농원", owner: "오가상", channel: "콜·지·기·소", supplier: "", inflow: addDays(todayISO, -1), stage: "lead", region: "전북 전주", industry: "농업" }),
  c(13, { company: "하늘인쇄", owner: "서가상", channel: "매입DB", supplier: "한빛DB", inflow: todayISO, stage: "lead", region: "서울 중구", industry: "인쇄업" }),
  c(14, { company: "가온테크", owner: "신가상", channel: "매입DB", supplier: "온누리DB", inflow: todayISO, stage: "lead", region: "대전 유성", industry: "소프트웨어" }),
  c(15, { company: "누리화학", owner: "권가상", channel: "현수막", supplier: "", inflow: todayISO, stage: "lead", region: "울산 남구", industry: "화학제품" }),
];

/** 매입DB 구매 장부(공급처별) — DB생산 탭 · 공급처 비용 묶음 확인용. */
export const PURCHASES = [
  { id: "p1", date: addDays(todayISO, -31), supplier: "한빛DB", qty: 40, amount: 600_000 },
  { id: "p2", date: addDays(todayISO, -15), supplier: "온누리DB", qty: 30, amount: 540_000 },
  { id: "p3", date: addDays(todayISO, -4), supplier: "한빛DB", qty: 20, amount: 300_000 },
];
