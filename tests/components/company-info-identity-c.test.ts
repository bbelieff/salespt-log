// @vitest-environment jsdom
/**
 * Scope C2 — CompanyInfoEditor 안정 신원(identityKey) 렌더 회귀.
 *
 * txtCompanyName 은 개명 시 바뀌는 표시명이라 자동 저장 라우팅 키로 쓰면
 * 빠른 대상 전환·개명 때 다른 레코드로 필드가 전송된다. useAutosave 를
 * 스텁해 전달된 target 을 직접 고정한다:
 *  ① identityKey 가 있으면 target.key 로 사용한다.
 *  ② 개명(txtCompanyName 변경)해도 identityKey 가 같으면 target 이 안 바뀐다.
 *  ③ identityKey 없으면 기존 폴백(txtCompanyName) — A 소유 호출자 무영향.
 *  ④ 일상 입력은 pending 과 무관하게 막히지 않는다.
 *
 * C3 추가 — CompanyInfoContractSection 실제 렌더:
 *  ⑤ 섹션은 identityKey 를 그대로 에디터에 전달한다(가변 업체명 미사용).
 *  ⑥ 개명(업체명 변경) 후에도 target 신원이 유지된다.
 */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyInfo } from "@/types";
import CompanyInfoEditor from "@/components/CompanyInfoEditor";
import CompanyInfoContractSection from "@/components/CompanyInfoContractSection";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const autoMocks = vi.hoisted(() => ({
  lastTarget: null as unknown,
  syncServer: vi.fn(),
  update: vi.fn(),
  stage: vi.fn(),
  commit: vi.fn(),
  retry: vi.fn(),
  undo: vi.fn(),
  flush: vi.fn(),
}));

vi.mock("@/components/autosave/useAutosave", () => ({
  useAutosave: (opts: { target: unknown; initial: unknown }) => {
    autoMocks.lastTarget = opts.target;
    return {
      draft: opts.initial,
      saved: opts.initial,
      status: "idle",
      error: "",
      dirty: false,
      savedAt: null,
      canUndo: false,
      update: autoMocks.update,
      stage: autoMocks.stage,
      commit: autoMocks.commit,
      syncServer: autoMocks.syncServer,
      retry: autoMocks.retry,
      flush: autoMocks.flush,
      undo: autoMocks.undo,
    };
  },
}));

let root: Root | undefined;
let el: HTMLDivElement | undefined;

const ci = () => CompanyInfo.parse({ 대표자이름: "홍길동" });

function renderEditor(props: {
  txtCompanyName?: string;
  identityKey?: string;
  desktopHeading?: boolean;
  onChange?: (next: CompanyInfo) => void;
}) {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  act(() => {
    root?.render(
      h(CompanyInfoEditor, {
        value: ci(),
        onSave: () => undefined,
        txtCompanyName: props.txtCompanyName,
        identityKey: props.identityKey,
        desktopHeading: props.desktopHeading,
        onChange: props.onChange,
      }),
    );
  });
}

function rerenderEditor(props: { txtCompanyName?: string; identityKey?: string }) {
  act(() => {
    root?.render(
      h(CompanyInfoEditor, {
        value: ci(),
        onSave: () => undefined,
        txtCompanyName: props.txtCompanyName,
        identityKey: props.identityKey,
      }),
    );
  });
}

function toggleOpen() {
  const btn = [...el!.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("업체정보"),
  );
  if (!btn) throw new Error("editor toggle is missing");
  act(() => {
    btn.click();
  });
}

afterEach(() => {
  act(() => root?.unmount());
  el?.remove();
  root = undefined;
  el = undefined;
  vi.clearAllMocks();
});

describe("CompanyInfoEditor identity", () => {
  it("uses identityKey for the autosave target when provided", () => {
    renderEditor({ txtCompanyName: "가나상사", identityKey: "meeting-m1" });
    expect(autoMocks.lastTarget).toEqual({
      kind: "company-info",
      key: "meeting-m1",
    });
  });

  it("keeps the target across a rename while identityKey is stable", () => {
    renderEditor({ txtCompanyName: "가나상사", identityKey: "meeting-m1" });
    rerenderEditor({ txtCompanyName: "다라상사", identityKey: "meeting-m1" });
    expect(autoMocks.lastTarget).toEqual({
      kind: "company-info",
      key: "meeting-m1",
    });
  });

  it("falls back to txtCompanyName without identityKey (existing callers unchanged)", () => {
    renderEditor({ txtCompanyName: "가나상사" });
    expect(autoMocks.lastTarget).toEqual({
      kind: "company-info",
      key: "가나상사",
    });
  });

  it("never disables routine inputs", () => {
    renderEditor({ txtCompanyName: "가나상사", identityKey: "meeting-m1" });
    toggleOpen();
    const inputs = [...el!.querySelectorAll("input, textarea")];
    expect(inputs.length).toBeGreaterThan(0);
    for (const input of inputs) {
      expect((input as HTMLInputElement).disabled).toBe(false);
    }
  });

  it.each([
    ["요청하다 연결 끊김", async () => { throw new TypeError("Failed to fetch"); }, "서버에 연결하지 못했으니 인터넷을 확인하고 다시 시도해 주세요."],
    ["내려받는 도중 연결 끊김", async () => ({ ok: true, blob: async () => { throw new TypeError("network error"); } }), "서버에 연결하지 못했으니 인터넷을 확인하고 다시 시도해 주세요."],
    ["서버 오류 화면(502 HTML)", async () => new Response("<html>502 Bad Gateway</html>", { status: 502 }), "TXT를 만들지 못했으니 잠시 뒤 다시 시도해 주세요."],
  ])("TXT 생성 실패 — %s: 영어 원문·상태 숫자 대신 우리말 한 문장", async (_name, answer, said) => {
    vi.stubGlobal("fetch", vi.fn(answer));
    renderEditor({ txtCompanyName: "가나상사", identityKey: "meeting-m1" });
    toggleOpen();
    await act(async () => [...el!.querySelectorAll("button")].find((b) => b.textContent === "업체정보생성(TXT)")!.click());
    vi.unstubAllGlobals();
    expect(el!.textContent).toContain(said);
    expect(el!.textContent).not.toMatch(/Failed|network error|HTTP|Unexpected/);
  });

  it("업체정보생성(TXT) 버튼은 머리의 편집 바로 옆, 흰 바탕 (belie 2026-09-29)", () => {
    renderEditor({ txtCompanyName: "가나상사", identityKey: "meeting-m1" });
    toggleOpen();
    const buttons = [...el!.querySelectorAll("button")];
    const txt = buttons.find((b) => b.textContent === "업체정보생성(TXT)")!;
    const edit = buttons.find((b) => b.textContent === "팝업")!; // 편집 → 팝업 이름 변경(belie 2026-09-29)
    expect(txt).toBeTruthy();
    expect(txt.parentElement).toBe(edit.parentElement);
    // 순서: TXT → 폴더생성(ADR-0047, 목업 company-drive-folder) → 팝업
    const drive = buttons.find((b) => b.getAttribute("data-payment-ci-action") === "drive")!;
    expect(txt.nextElementSibling).toBe(drive);
    expect(drive.nextElementSibling).toBe(edit);
    expect(txt.className).toContain("bg-white");
  });

  it("글자 크기 [− 가 +] — 실무/수납 밖(컨택관리·일정·계약)에선 머리 맨 오른쪽 (belie 2026-09-29)", () => {
    renderEditor({ txtCompanyName: "가나상사", identityKey: "meeting-m1" });
    toggleOpen();
    const control = el!.querySelector("[data-font-scale-control]")!;
    expect(control).toBeTruthy();
    expect(control.nextElementSibling).toBeNull();
    expect(control.previousElementSibling?.textContent).toContain("팝업");
  });

  it("실무/수납 한 줄 헤더는 좁은 폭에서 더보기로 도구 순서를 유지하고, 헤더 제어는 자동저장을 만들지 않는다", () => {
    const onChange = vi.fn();
    renderEditor({ txtCompanyName: "가나상사", identityKey: "contract-row:7", desktopHeading: true, onChange });
    toggleOpen();
    vi.clearAllMocks();

    const header = el!.querySelector("[data-company-info-header]")!;
    const actions = el!.querySelector("[data-company-info-header-actions]")!;
    expect(header.hasAttribute("data-payment-ci-responsive")).toBe(true);
    expect(actions.querySelector("[data-ci-header-tools]")?.getAttribute("data-mode")).toBe("more");
    expect(actions.querySelector("[data-ci-tools-primary]")?.textContent).toContain("문서로 자동입력");
    expect(actions.querySelector('[aria-label="업체정보 TXT 생성"]')).toBeNull();
    const more = actions.querySelector<HTMLButtonElement>("[data-ci-more]")!;
    act(() => more.click());
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(actions.querySelector('[role="dialog"][aria-label="업체정보 도구"]')).not.toBeNull();
    const buttons = [...actions.querySelectorAll("button")];
    const documentButton = buttons.find((button) => button.querySelector(".payment-ci-action-label")?.textContent === "문서로 자동입력")!;
    const txtButton = buttons.find((button) => button.getAttribute("aria-label") === "업체정보 TXT 생성")!;
    const popupButton = buttons.find((button) => button.getAttribute("aria-label") === "업체정보 팝업")!;
    const fontDown = buttons.find((button) => button.getAttribute("aria-label") === "업체정보 글자 작게")!;
    const fontUp = buttons.find((button) => button.getAttribute("aria-label") === "업체정보 글자 크게")!;

    expect(header.firstElementChild?.textContent).toContain("업체정보");
    expect(txtButton).toBeDefined();
    expect(txtButton.querySelector(".payment-ci-action-label")?.textContent).toBe("TXT 생성");
    expect(txtButton.querySelector(".payment-ci-short")?.getAttribute("aria-hidden")).toBe("true");
    expect(documentButton.compareDocumentPosition(txtButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(txtButton.compareDocumentPosition(popupButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(popupButton.compareDocumentPosition(fontDown) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fontDown.compareDocumentPosition(fontUp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const button of [documentButton, txtButton, popupButton, fontDown, fontUp]) expect(button.type).toBe("button");

    act(() => fontUp.click());
    expect(onChange).not.toHaveBeenCalled();
    expect(autoMocks.stage).not.toHaveBeenCalled();
    expect(autoMocks.update).not.toHaveBeenCalled();
  });
});

describe("CompanyInfoContractSection stable identity (C3)", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function renderSection(업체명: string) {
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    await act(async () => {
      root?.render(
        h(CompanyInfoContractSection, {
          계약일: "2026-07-10",
          업체명,
          hideSave: true,
          identityKey: "contract-row:7",
        }),
      );
      await Promise.resolve();
    });
    // fetch effect + loaded 상태 반영을 플러시한다.
    await act(async () => {
      await Promise.resolve();
    });
  }

  it("routes the editor by identityKey, never the mutable company name", async () => {
    await renderSection("가나상사");
    expect(autoMocks.lastTarget).toEqual({
      kind: "company-info",
      key: "contract-row:7",
    });
  });

  it("keeps the identity when the company is renamed", async () => {
    await renderSection("가나상사");
    await act(async () => {
      root?.render(
        h(CompanyInfoContractSection, {
          계약일: "2026-07-10",
          업체명: "다라상사",
          hideSave: true,
          identityKey: "contract-row:7",
        }),
      );
      await Promise.resolve();
    });
    expect(autoMocks.lastTarget).toEqual({
      kind: "company-info",
      key: "contract-row:7",
    });
  });
});
