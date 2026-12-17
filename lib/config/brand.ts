/**
 * Layer: config — 화면 로고(ADR-0044). 세일즈PT(기수형) / 경영일지(상시형 조직).
 * 어느 브랜드인지는 기수 라벨이 정한다(brandForCohort, lib/types/org-cohort.ts).
 */
import type { Brand } from "@/types";

export interface BrandAssets {
  /** 가로 로고(심볼 + 글자) */
  logo: string;
  /** 정사각 표식(사이드탭 접힘) */
  mark: string;
  alt: string;
}

export const BRAND_ASSETS: Record<Brand, BrandAssets> = {
  salespt: { logo: "/salespt-logo.png", mark: "/icons/mark.svg", alt: "세일즈PT" },
  gyeongyeong: { logo: "/gyeongyeong-logo.svg", mark: "/gyeongyeong-mark.svg", alt: "경영일지" },
};

/**
 * 로그인 전 화면(로그인·앱 연결) 브랜드 — 누가 들어오는지 모르는 화면이라 조직을 따르지 못한다.
 * 목표는 경영일지 통일(새 조직 기획 「남은 결정 1」)이지만, 2026-12-17 belie 결정으로 첫 조직이 들어오기 전까지는
 * 세일즈PT 유지 — 세피 사람이 로그인 화면에서 변화를 모르게. 첫 조직을 받을 때 "gyeongyeong" 으로 바꿔 배포한다.
 */
export const PRE_LOGIN_BRAND: Brand = "salespt";
