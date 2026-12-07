/** 컨택탭 채널 메타(설명·지표 도움말·색·배지) — ChannelTabsAndPanel 에서 분리(500줄 캡). 데이터 전용. */
import { METRIC_LABEL, type Channel, type MetricKey } from "@/types";
import { DAILY_CONTACT_LABEL } from "@/types/db-sheet";

/** 일별 기록 화면의 지표 이름 — contactProgress 만 DB 목록과 같은 「컨택완료」로 보인다(저장 키 그대로). */
export const DAILY_METRIC_LABEL: Record<MetricKey, string> = { ...METRIC_LABEL, contactProgress: DAILY_CONTACT_LABEL };

export const CHANNEL_META: Record<
  Channel,
  {
    desc: string;
    helps: { production: string; inflow: string; contactProgress: string; meetingReservation: string };
    color: "blue" | "green" | "amber" | "purple";
    badgeClass: string;
  }
> = {
  매입DB: {
    desc: "DB생산업체로부터 구매",
    helps: {
      production: "구매한 DB 수",
      inflow: "오늘 전달받은 DB 수",
      contactProgress: "부재 제외, 실제 통화 수",
      meetingReservation: "미팅 예약 확정된 수",
    },
    color: "blue",
    badgeClass: "badge badge-purchase",
  },
  직접생산: {
    desc: "메타·구글·당근 등",
    helps: {
      production: "오늘 생산된 DB 수",
      inflow: "오늘 유입된 DB 수 (보통=생산)",
      contactProgress: "부재 제외, 실제 통화 수",
      meetingReservation: "미팅 예약 확정된 수",
    },
    color: "green",
    badgeClass: "badge badge-direct",
  },
  현수막: {
    desc: "오프라인 현수막 광고",
    helps: {
      production: "오늘 부착·노출된 현수막 수",
      inflow: "오늘 유입된 문의 수",
      contactProgress: "부재 제외, 실제 통화 수",
      meetingReservation: "미팅 예약 확정된 수",
    },
    color: "amber",
    badgeClass: "badge badge-banner",
  },
  "콜·지·기·소": {
    desc: "콜드콜·지인·기존고객·소개",
    helps: {
      production: "발굴한 컨택대상 수 (=유입)",
      inflow: "컨택대상 수 (생산과 동일)",
      contactProgress: "부재 제외, 실제 통화 수",
      meetingReservation: "미팅 예약 확정된 수",
    },
    color: "purple",
    badgeClass: "badge badge-referral",
  },
};
/** 채널 4색(고정) 클래스 — 일별 기록 탭·스테퍼가 쓴다. */
export const COLOR_CLASS: Record<
  "blue" | "green" | "amber" | "purple",
  { bg50: string; bg100: string; bg500: string; text700: string; under: string; hover: string; border: string }
> = {
  blue: {
    bg50: "bg-blue-50",
    bg100: "bg-blue-100",
    bg500: "bg-blue-500",
    text700: "text-blue-700",
    under: "bg-blue-500",
    hover: "hover:bg-blue-600",
    border: "border-blue-200",
  },
  green: {
    bg50: "bg-green-50",
    bg100: "bg-green-100",
    bg500: "bg-green-500",
    text700: "text-green-700",
    under: "bg-green-500",
    hover: "hover:bg-green-600",
    border: "border-green-200",
  },
  amber: {
    bg50: "bg-amber-50",
    bg100: "bg-amber-100",
    bg500: "bg-amber-500",
    text700: "text-amber-700",
    under: "bg-amber-500",
    hover: "hover:bg-amber-600",
    border: "border-amber-200",
  },
  purple: {
    bg50: "bg-purple-50",
    bg100: "bg-purple-100",
    bg500: "bg-purple-500",
    text700: "text-purple-700",
    under: "bg-purple-500",
    hover: "hover:bg-purple-600",
    border: "border-purple-200",
  },
};
