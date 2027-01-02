/**
 * 서버의 답을 받지 못한 요청 — 화면에는 우리말 한 문장, 오류 수집에는 바꾸기 전 원문.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, fetchJSON, originalMessage } from "@/util/api-fetch";

const HTML = "<!DOCTYPE html><html><body><h1>502 Bad Gateway</h1></body></html>";
const answer = (body: string | null, status: number) => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
const failed = (run: Promise<unknown>): Promise<Error> => run.then(() => { throw new Error("실패해야 하는 요청이 성공했다"); }, (e: Error) => e);

afterEach(() => vi.unstubAllGlobals());

describe("fetchJSON", () => {
  it.each(["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."])("연결 끊김(%s)", async (raw) => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError(raw); }));
    const e = await failed(fetchJSON("/api/x"));
    expect(e.message).toBe("서버에 연결하지 못했으니 인터넷을 확인하고 다시 시도해 주세요.");
    expect(originalMessage(e)).toBe(raw);
  });

  it.each([["502 HTML", HTML, 502], ["빈 502", null, 502], ["이유 없는 500", "{}", 500], ["404 HTML", HTML, 404]])("%s", async (_name, body, status) => {
    answer(body, status);
    const e = await failed(fetchJSON("/api/x"));
    expect(e.message).toBe("서버가 응답하지 않으니 잠시 뒤 다시 시도해 주세요.");
    expect(originalMessage(e)).toBe(`HTTP ${status}`);
  });

  it.each(["timeout exceeded when trying to connect", "student_view_unavailable"])("5xx 인데 이유가 영어뿐(%s) — 화면은 우리말, 수집은 원문", async (raw) => {
    answer(JSON.stringify({ error: raw }), 503);
    const e = await failed(fetchJSON("/api/x"));
    expect(e.message).toBe("서버가 응답하지 않으니 잠시 뒤 다시 시도해 주세요.");
    expect(originalMessage(e)).toBe(raw);
  });

  it("4xx 의 코드는 화면이 그것으로 판단하므로 그대로", async () => {
    answer('{"error":"no_sheet"}', 404);
    expect((await failed(fetchJSON("/api/x"))).message).toBe("no_sheet");
  });

  it.each([400, 409, 500, 503])("서버가 보낸 우리말 이유는 그대로(%i)", async (status) => {
    answer(JSON.stringify({ error: "다른 화면에서 먼저 바뀌었어요." }), status);
    const e = await failed(fetchJSON("/api/x"));
    expect(e.message).toBe("다른 화면에서 먼저 바뀌었어요.");
    expect(originalMessage(e)).toBe("다른 화면에서 먼저 바뀌었어요.");
  });

  it("성공한 응답은 그대로, 본문 없는 성공은 빈 값", async () => {
    answer('{"ok":true}', 200);
    expect(await fetchJSON("/api/x")).toEqual({ ok: true });
    answer(null, 200);
    expect(await fetchJSON("/api/x")).toEqual({});
  });
});

it("화면이 스스로 취소한 요청은 바꾸지 않는다", async () => {
  const abort = new DOMException("The operation was aborted.", "AbortError");
  vi.stubGlobal("fetch", vi.fn(async () => { throw abort; }));
  expect(await failed(apiFetch("/api/x"))).toBe(abort);
});
