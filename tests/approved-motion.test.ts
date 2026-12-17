import { afterEach, describe, expect, it, vi } from "vitest";
import { claimOnce, consumeSignIn, firstOnPhone, markSignIn } from "../components/ui/motion-once";

function memory() {
  const cache = new Map<string, string>();
  return {
    getItem: (key: string) => cache.get(key) ?? null,
    setItem: (key: string, value: string) => { cache.set(key, value); },
    removeItem: (key: string) => cache.delete(key),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("선택표 v5.1 · 첫 경험", () => {
  it("첫 저장만 구별하고 로그인과 저장은 별개로 본다", () => {
    const storage = memory();
    expect(claimOnce(storage, "record")).toBe(true);
    expect(claimOnce(storage, "record")).toBe(false);
    expect(claimOnce(storage, "login")).toBe(true);
    storage.setItem("used", "");
    expect(claimOnce(storage, "used")).toBe(false);
  });

  it("저장소 접근이 거절돼도 업무 흐름을 중단하지 않는다", () => {
    const deny = () => { throw new Error("차단"); };
    expect(claimOnce({ ...memory(), getItem: deny }, "record")).toBe(false);
    expect(claimOnce({ ...memory(), setItem: deny }, "login")).toBe(false);
    vi.stubGlobal("window", { get sessionStorage() { return deny(); } });
    expect(consumeSignIn()).toBe(false);
  });

  it("로그인 시도, 인증된 화면 도착, 재방문과 만료를 구분한다", () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { sessionStorage: memory(), localStorage: memory(), matchMedia: () => ({ matches: true }) });
    expect(consumeSignIn()).toBe(false);
    markSignIn();
    vi.advanceTimersByTime(600001);
    expect(consumeSignIn()).toBe(false);
    markSignIn();
    expect(consumeSignIn()).toBe(true);
    markSignIn();
    expect(consumeSignIn()).toBe(false);
    expect(firstOnPhone("record")).toBe(true);
    expect(firstOnPhone("record")).toBe(false);
  });

  it("승인하지 않은 기기와 동작 줄이기에서는 기회를 소비하지 않는다", () => {
    let enabled = false;
    vi.stubGlobal("window", { sessionStorage: memory(), localStorage: memory(), matchMedia: () => ({ matches: enabled }) });
    markSignIn();
    expect(firstOnPhone("record")).toBe(false);
    enabled = true;
    expect(consumeSignIn()).toBe(false);
    expect(firstOnPhone("record")).toBe(true);
  });
});
