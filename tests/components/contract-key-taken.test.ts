// @vitest-environment jsdom
/** 고친 이름·날짜가 다른 계약과 겹쳐 거절될 때 — 서버는 409 와 이유를, 화면은 「저장 실패」만이 아니라 그 이유를 보여 준다(2026-12-27). */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import type { ContractPayment } from "@/types";
import { CONTRACT_KEY_TAKEN } from "@/util/contract-ref";

const save = vi.hoisted(() => vi.fn());
vi.mock("@/auth/identity", () => ({
  getWritableUserEmail: async () => "student@example.test",
  requireStudentViewContext: async () => ({ email: "student@example.test" }),
  StudentViewContextError: class extends Error {},
}));
vi.mock("@/service", () => ({ editContractLinkedFields: save, patchMeeting: save, removeMeetingWithCascade: vi.fn() }));
vi.mock("@/query/contract-payment-hooks", () => ({ useEditContractLinkedFields: () => ({ mutateAsync: save, isPending: false }) }));

import AutosaveStatus from "@/components/autosave/AutosaveStatus";
import CompanyNameEdit from "@/app/(app)/payment/_components/CompanyNameEdit";
import { POST } from "@/app/api/contract-payment/edit-linked/route";
import { PATCH } from "@/app/api/meeting/[id]/route";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
const request = (method: string, body: unknown) => new NextRequest("http://local/api", { method, body: JSON.stringify(body) });

it.each([
  ["실무/수납", () => POST(request("POST", { old: { 계약일: "2026-12-01", 업체명: "가나상사" }, next: { 업체명: "다른상사" } }))],
  ["컨택관리", () => PATCH(request("PATCH", { 업체명: "다른상사" }), { params: Promise.resolve({ id: "m1" }) })],
])("%s 저장 — 겹쳐서 거절하면 409 와 이유, 다른 실패는 전처럼 500", async (_where, call) => {
  save.mockRejectedValueOnce(new Error(CONTRACT_KEY_TAKEN));
  const refused = await call();
  expect([refused.status, (await refused.json()).error]).toEqual([409, CONTRACT_KEY_TAKEN]);
  save.mockRejectedValueOnce(new Error("연결 끊김"));
  expect((await call()).status).toBe(500);
});

it("자동 저장 표시 — 겹쳐서 거절한 것만 이유를 글로 보여 준다", () => {
  const shown = (error: string) => renderToStaticMarkup(h(AutosaveStatus, { status: "error", error, onRetry() {} })).replace(/<[^>]*>/g, "");
  expect(shown(CONTRACT_KEY_TAKEN)).toBe(`저장 실패다시 시도${CONTRACT_KEY_TAKEN}`);
  expect(shown("연결 끊김")).toBe("저장 실패다시 시도");
});

it("업체명 고치기 창 — 이유를 그대로 보여 준다", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(h(CompanyNameEdit, { cp: { row: 4, 계약일: "2026-12-01", 업체명: "(변경) 가나상사" } as ContractPayment })));
  save.mockRejectedValueOnce(new Error(CONTRACT_KEY_TAKEN));
  await act(async () => [...host.querySelectorAll("button")].at(-1)!.click()); // 「(변경)」 떼기
  expect(host.querySelector("[role=alert]")?.textContent).toBe(CONTRACT_KEY_TAKEN);
  act(() => root.unmount());
});
