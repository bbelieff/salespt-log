/** /api/contract-presets — 남의 기록을 볼 때는 읽기만. 대상은 늘 보고 있는 기록의 주인. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({ context: { ok: true, mode: "own", email: "a@example.test" } as Record<string, unknown>, get: vi.fn(), save: vi.fn() }));
vi.mock("@/auth/identity", () => {
  class StudentViewContextError extends Error { constructor(readonly code: string, readonly status: number) { super(code); } }
  class TabIdentityMismatchError extends Error { readonly status = 409; }
  return { StudentViewContextError, TabIdentityMismatchError, assertTabIdentity: async () => {}, requireStudentViewContext: async () => h.context };
});
vi.mock("@/service", () => ({ canSaveFirstTodo: async () => true, getContractPresets: h.get, saveContractPresets: h.save }));
import { GET, PUT } from "@/app/api/contract-presets/route";

const view = { fees: [0], firsts: ["서류 수집"] };
const put = (body: unknown) => PUT(new NextRequest("http://x.test/api/contract-presets", { method: "PUT", body: JSON.stringify(body) }));
const get = () => GET();
beforeEach(() => { h.context = { ok: true, mode: "own", email: "a@example.test" }; h.get.mockReset().mockResolvedValue(view); h.save.mockReset().mockResolvedValue(view); });

describe("단추 목록 길", () => {
  it("내 기록이면 읽고 고친다", async () => {
    expect(await (await get()).json()).toEqual({ ...view, editable: true, firstTodo: true });
    expect((await put({ fees: [0] })).status).toBe(200);
    expect(h.save).toHaveBeenCalledWith("a@example.test", { fees: [0] });
  });
  it("남의 기록이면 읽기만 — 연필이 없고 쓰기는 403", async () => {
    h.context = { ok: true, mode: "assigned", email: "b@example.test" };
    expect(await (await get()).json()).toMatchObject({ editable: false });
    expect(h.get).toHaveBeenCalledWith("b@example.test");
    expect((await put({ fees: [0] })).status).toBe(403);
    expect(h.save).not.toHaveBeenCalled();
  });
  it("표를 못 읽으면 503, 이상한 본문은 400", async () => {
    h.get.mockRejectedValue(new Error("x"));
    expect((await get()).status).toBe(503);
    expect((await put({ fees: [5] })).status).toBe(400);
  });
});
