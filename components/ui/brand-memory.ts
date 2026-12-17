/**
 * 마지막으로 본 내 브랜드(ADR-0044)를 이 기기에 기억한다 — 내 정보가 오기 전에 뜨는 화면
 * (첫 로딩 팝업·사이드탭 로고)이 세일즈PT 로고로 번쩍이지 않게. 값은 "salespt" | "gyeongyeong" 하나뿐(개인정보 없음).
 * 기억이 없으면 세일즈PT — 기존 수강생·트레이너 화면은 그대로다.
 */
import { useSyncExternalStore } from "react";
import type { Brand } from "@/types";

const KEY = "gy.brand";
const listeners = new Set<() => void>();

function read(): Brand {
  try {
    return window.localStorage.getItem(KEY) === "gyeongyeong" ? "gyeongyeong" : "salespt";
  } catch {
    return "salespt";
  }
}

export function rememberBrand(brand: Brand): void {
  try {
    if (read() === brand) return;
    window.localStorage.setItem(KEY, brand);
  } catch {
    return; // 저장 못 하는 브라우저 — 다음에도 세일즈PT 로 시작할 뿐
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRememberedBrand(): Brand {
  return useSyncExternalStore(subscribe, read, () => "salespt");
}
