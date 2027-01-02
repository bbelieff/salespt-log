// @vitest-environment jsdom
/**
 * 간편·공동인증 서류함 — 작년에 조회한 결과를 해가 바뀐 뒤 업체정보에 반영해도 매출 연도가 밀리지 않는다.
 * 서버는 조회한 해를 기준으로 매출 칸(금년·과년도…)을 고르고, 결과는 90일 보관한다. 업체는 저마다 기준 연도를 가질 수 있다. 가상 업체만.
 */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import DocBox from "@/components/simple-auth/DocBox";
import { toView } from "@/components/simple-auth/view";
import type { SimpleAuthRequest } from "@/types/simple-auth";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); vi.useRealTimers(); });

/** 부가세 과세표준증명 한 장 — 조회한 해의 전년도 매출 5억이 「과년도매출」 칸에 들어 있다. */
const asked = (sentAt: string): SimpleAuthRequest => ({
  id: "11111111-1111-4111-8111-111111111111", owner: "김가상", phone: "010-0000-1234", method: "공동인증서", docs: ["vat"],
  status: "done", sentAt, deadline: 0, resends: 0, progress: 1,
  businesses: [{
    bizNo: "214-88-77123", name: "가상정밀", applied: false, link: { state: "linked", dbId: "d1", company: "가상정밀", why: "bizNo" },
    results: [{ key: "vat", ok: true, facts: ["2025년 500,000,000원"], fields: [{ key: "과년도매출", value: "500", confidence: 0.9, sourceWon: 500_000_000 }], hasOriginal: false }],
  }],
});

async function openApply(sentAt: string, today: string, ci: Record<string, string> = {}) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(today) });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ci, readOnly: false }))));
  const onApply = vi.fn(async (_patch: Record<string, string>) => true);
  const req = toView(asked(sentAt));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(DocBox, { req, biz: req.businesses[0]!, busy: false, onLink: vi.fn(), onApply })));
  const btn = (t: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes(t))!;
  await act(async () => { btn("업체정보에 반영").click(); });
  await vi.waitFor(() => act(async () => { expect(host!.querySelector("table")).not.toBeNull(); }));
  return { onApply, table: host.querySelector("table")!.textContent!, apply: () => act(async () => { btn("칸 반영하기").click(); }) };
}

describe("작년에 조회한 결과를 올해 반영", () => {
  it("★2025년 매출은 2025년으로 보이고, 기준 연도는 조회한 2026년으로 저장된다", async () => {
    const s = await openApply("2026-12-20T03:00:00.000Z", "2027-01-05T03:00:00Z");
    expect(s.table).toContain("(2025)");
    expect(s.table).not.toContain("(2026)");
    await s.apply();
    expect(s.onApply).toHaveBeenCalledWith({ 과년도매출: "500", 매출기준연도: "2026" });
  });
});

describe("업체에 저장된 기준 연도가 조회한 해와 다를 때", () => {
  it.each([
    ["기준 2027 업체 ← 2026년 조회(2025년 매출)", "2026-12-20T03:00:00.000Z", "2027", "Y-2(2025)", "과년도매출Y2"],
    ["기준 2026 업체 ← 2027년 조회(2026년 매출)", "2027-01-02T03:00:00.000Z", "2026", "Y(2026)", "금년도매출"],
  ])("★%s → 같은 해의 칸에 들어간다", async (_name, sentAt, saved, label, key) => {
    const s = await openApply(sentAt, "2027-01-05T03:00:00Z", { 매출기준연도: saved });
    expect(s.table).toContain(label);
    await s.apply();
    expect(s.onApply).toHaveBeenCalledWith({ [key]: "500" });
  });
});

it("조회한 해는 한국시간으로 센다", () => {
  expect(["2026-12-31T14:59:59Z", "2026-12-31T15:00:00Z"].map((at) => toView(asked(at)).baseYear)).toEqual([2026, 2027]);
});
