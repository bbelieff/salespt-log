// @vitest-environment jsdom
/** DB관리시트 저장 실패 안내(2026-12-26) — 어느 업체가 왜 안 됐고 무엇을 누르면 되는지. 합성값. */
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveFailNotice } from "@/app/(app)/db-sheet/_components/SaveFailNotice";
import { sheetRequest } from "@/app/(app)/db-sheet/_components/recording-client";

const NAMES: Record<string, string> = { a: "예시상사", b: "샘플상사", c: "" };
function render(props: Partial<Parameters<typeof SaveFailNotice>[0]>) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div"), onRetry = vi.fn();
  act(() => createRoot(host).render(createElement(SaveFailNotice, { failed: [], name: (id: string) => NAMES[id]!, onRetry, ...props })));
  return { host, onRetry, lines: [...host.querySelectorAll("p")].map((p) => p.textContent), buttons: [...host.querySelectorAll("button")] };
}
afterEach(() => { vi.unstubAllGlobals(); });

describe("SaveFailNotice", () => {
  it("안 된 것이 없으면 아무것도 그리지 않는다", () => expect(render({}).host.innerHTML).toBe(""));

  it("같은 이유는 한 줄로 묶고, 다시 보내면 될 것이 있으면 「다시 저장」을 준다", () => {
    const down = { message: "연결 안 됨", retry: true, reload: false };
    const { host, lines, buttons, onRetry } = render({ failed: [{ id: "a", ...down }, { id: "b", ...down }] });
    expect(host.querySelector("[role=alert]")).not.toBeNull();
    expect(lines).toEqual(["예시상사 외 1곳 저장이 안 됐어요. 연결 안 됨"]);
    expect(buttons.map((b) => b.textContent)).toEqual(["다시 저장"]);
    act(() => buttons[0]!.click());
    expect(onRetry).toHaveBeenCalledTimes(1);
    const sending = render({ failed: [{ id: "a", ...down }], busy: true }).buttons[0]!;
    expect([sending.textContent, sending.disabled]).toEqual(["저장중..", true]);
  });

  it("값이 틀린 것은 단추 없이 이유만 — 고치면 저절로 저장되고, 새로고침하면 적은 글이 사라진다", () => {
    const { lines, buttons } = render({ failed: [{ id: "a", message: "날짜를 확인해 주세요.", retry: false, reload: false }] });
    expect([lines, buttons]).toEqual([["예시상사 저장이 안 됐어요. 날짜를 확인해 주세요."], []]);
  });

  it("다른 화면에서 바뀐 것은 「새로고침」, 업체 이름이 비었거나 창 안이면 그에 맞게 적는다", () => {
    const changed = { id: "c", message: "다른 화면에서 변경되었습니다.", retry: false, reload: true };
    expect(render({ failed: [changed] })).toMatchObject({ lines: ["이름 없는 업체 저장이 안 됐어요. 다른 화면에서 변경되었습니다."] });
    const inWindow = render({ failed: [changed], name: undefined });
    expect(inWindow.lines).toEqual(["저장이 안 됐어요. 다른 화면에서 변경되었습니다."]);
    expect(inWindow.buttons.map((b) => b.textContent)).toEqual(["새로고침"]);
  });
});

describe("sheetRequest", () => {
  const reply = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok: status < 400, status, json: async () => { if (body === undefined) throw new SyntaxError("Unexpected token <"); return body; } })));

  it("연결이 끊기거나 배포 중이라 JSON 이 아닌 답이면 우리말로 알리고 상태를 비워 둔다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expect(sheetRequest()).rejects.toMatchObject({ message: "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.", status: undefined });
    reply(502, undefined);
    await expect(sheetRequest()).rejects.toMatchObject({ message: "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.", status: undefined });
  });

  it("코드로 온 오류는 쉬운 말로, 우리말로 온 이유는 그대로 전한다", async () => {
    reply(401, { error: "unauthenticated" });
    await expect(sheetRequest()).rejects.toMatchObject({ message: "로그인이 풀렸어요. 새로고침해서 다시 로그인해 주세요.", status: 401 });
    await expect(sheetRequest({})).rejects.toMatchObject({ message: "로그인이 풀렸어요. 새 창에서 로그인한 뒤 다시 저장해 주세요.", status: 401 }); // 여기서 새로고침하면 적은 글이 사라진다
    reply(409, { error: "이미 등록된 업체예요.", code: "duplicate" });
    await expect(sheetRequest({})).rejects.toMatchObject({ message: "이미 등록된 업체예요.", code: "duplicate", status: 409 });
  });
});
