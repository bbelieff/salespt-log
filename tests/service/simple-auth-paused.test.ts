/** 서류 조회 잠시 멈춤(SIMPLE_AUTH_PAUSED) — 키가 있어도 「준비 중」, 새 요청·다시 보내기는 CODEF 를 부르지 않고 503. */
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/config/simple-auth", async (orig) => ({ ...(await orig<typeof import("@/config/simple-auth")>()), SIMPLE_AUTH_PAUSED: true }));
vi.mock("@/repo/codef-client", () => ({
  CodefNotConfigured: class extends Error {},
  codefConfigured: () => true,
  codefEncrypt: (v: string) => v,
  codefCall: async () => { h.calls += 1; return { code: "CF-00000", message: "", extraMessage: "", data: null }; },
}));
vi.mock("@/repo/db/simple-auth", () => ({
  getSimpleAuthRequest: async () => ({ id: "r1", status: "failed", resends: 0 }),
  countSimpleAuthSince: async () => 0,
}));
vi.mock("@/repo/deploy-drain", () => ({ simpleAuthDraining: () => false, reportSimpleAuthActive: () => undefined }));

import { resendSimpleAuth, simpleAuthReady, startSimpleAuth } from "@/service/simple-auth";

const who = { email: "a@example.test", spreadsheetId: "sheet-a" };
const input = { mode: "simple", owner: "김가상", birth: "19780312", phone: "010-0000-1234", telecom: "", method: "카카오톡", docs: ["biz"] };

describe("서류 조회 잠시 멈춤", () => {
  it("키가 있어도 준비 중으로 본다", () => {
    expect(simpleAuthReady()).toBe(false);
  });
  it("새 요청은 CODEF 를 부르지 않고 503", async () => {
    await expect(startSimpleAuth(who, input)).rejects.toMatchObject({ status: 503, message: expect.stringContaining("준비") });
    expect(h.calls).toBe(0);
  });
  it("다시 보내기도 503", async () => {
    await expect(resendSimpleAuth(who, "r1")).rejects.toMatchObject({ status: 503 });
    expect(h.calls).toBe(0);
  });
});
