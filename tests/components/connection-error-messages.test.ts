// @vitest-environment jsdom
/**
 * 연결이 끊기거나 서버가 오류 화면(502 HTML)을 보냈을 때 — 자주 저장하는 화면이 부르는 요청마다
 * 영어 원문·상태 숫자가 나오지 않는지, 앞 값과 저장 막기가 그대로인지, 오류 수집 원문은 남는지. 합성값.
 */
import * as React from "react";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const capture = vi.hoisted(() => vi.fn());
vi.mock("posthog-js", () => ({ default: { __loaded: true, capture } }));

import { trackApiError } from "@/analytics";
import { DbSheetLeadInput, type DbSheetLead } from "@/types/db-sheet";
import { EMPTY_BY_CHANNEL } from "@/app/(app)/contact/_lib/contactDefaults";
import { useRecordMove } from "@/app/(app)/contact/_lib/use-record-move";
import { bulkOutcomeText } from "@/app/(app)/db-sheet/_components/BulkBar";
import { createDbSheetStore } from "@/app/(app)/db-sheet/_components/db-sheet-store";
import { SheetRequestError, sheetRequest } from "@/app/(app)/db-sheet/_components/recording-client";
import { readCallTextFile, startCall } from "@/app/(app)/db-sheet/_components/call-client";
import { feedRequest } from "@/app/(app)/db-sheet/_components/feed-client";
import { installErrorLog, recentErrors } from "@/components/bug-report/error-log";
import DeletedMeetings from "@/components/meeting-safety/DeletedMeetings";
import { usePatchMeeting } from "@/query/contact-hooks";
import { useSaveContactScript } from "@/query/contact-script-hooks";
import { fetchMeetingLinkPreview } from "@/query/contract-link-hooks";
import { usePatchContractPayment } from "@/query/contract-payment-hooks";
import { useAppendDB, useRemoveDB } from "@/query/db-hooks";
import { usePatchTodo } from "@/query/todos-hooks";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const HTML = "<!DOCTYPE html><html><body><h1>502 Bad Gateway</h1></body></html>";
const RETRY = "다시 시도해 주세요.";
const CUT = `서버에 연결하지 못했으니 인터넷을 확인하고 ${RETRY}`;
const DOWN = `서버가 응답하지 않으니 잠시 뒤 ${RETRY}`;
const net = vi.fn<() => Promise<Response>>();
const cut = async (): Promise<Response> => { throw new TypeError("Failed to fetch"); };
const html = async () => new Response(HTML, { status: 502, headers: { "content-type": "text/html" } });
const json = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });
const failed = (run: Promise<unknown>): Promise<Error> => run.then(() => { throw new Error("실패해야 하는 요청이 성공했다"); }, (e: Error) => e);

beforeEach(() => { net.mockReset(); capture.mockReset(); vi.stubGlobal("fetch", net); });
afterEach(() => vi.unstubAllGlobals());

describe("DB 목록", () => {
  const ID = "3f2b6c1e-8d4a-4b7e-9c2d-1a2b3c4d5e6f";
  const lead: DbSheetLead = {
    ...DbSheetLeadInput.parse({ id: ID, supplier: "가상공급처", date: "2026-10-19", channel: "매입DB", company: "예시상사", owner: "가상", phone: "010-0000-0001" }),
    revision: 1, result: "미컨택", first: "", stage: "미컨택", meetingId: null,
  };
  const settle = () => new Promise((r) => setTimeout(r, 0));
  async function open(first = json({ leads: [lead] })) {
    const timers: Array<() => void> = [];
    const store = createDbSheetStore({
      transport: sheetRequest, invalidate: async () => {}, today: () => "2026-10-19", callHour: () => null, contactDraft: () => ({}) as never,
      setTimer: (fn) => timers.push(fn) as never, clearTimer: () => {},
    } as Parameters<typeof createDbSheetStore>[0]);
    net.mockImplementation(first);
    store.load(); await settle(); await settle();
    return { store, row: () => store.getState().leads[0]!, fire: async () => { timers.splice(0).forEach((f) => f()); await settle(); await settle(); } };
  }

  it.each([["연결 끊김", cut, "인터넷을 확인하고"], ["502 HTML", html, "잠시 뒤"]])("첫 불러오기 실패(%s)", async (_name, fail, first) => {
    const { store } = await open(fail);
    expect(store.getState()).toMatchObject({ loading: false, error: `DB 목록을 불러오지 못했으니 ${first} 새로고침해 주세요.` });
  });

  it.each([["연결 끊김", cut, "인터넷을 확인하고"], ["502 HTML", html, "잠시 뒤"]])("저장 실패(%s) — 앞 값·입력은 남고 이후 저장은 새로고침까지 막힌다", async (_name, fail, first) => {
    const { store, row, fire } = await open();
    net.mockImplementation(fail);
    store.edit(ID, "owner", "고친 이름"); await fire();
    expect(store.getState().error).toBe(`저장하지 못했으니 ${first} 새로고침해 주세요.`);
    const sent = net.mock.calls.length;
    net.mockImplementation(json({ leads: [{ ...lead, result: "단순거절" }] })); // 서버가 돌아와도
    await expect(store.record(ID, "단순거절", "2026-10-19")).rejects.toThrow();
    expect(net).toHaveBeenCalledTimes(sent); // 보내지 않는다
    expect(row()).toMatchObject({ owner: "고친 이름", result: "미컨택" });
  });

  it("여러 줄 공급처 바꾸기 — 저장이 막힌 실패라 까닭도 빨간 줄처럼 새로고침이라고 한다", async () => {
    const { store } = await open();
    net.mockImplementation(cut);
    const out = await store.bulkSupplier([ID], { supplier: "다른 공급처" });
    const reason = "저장하지 못했으니 인터넷을 확인하고 새로고침해 주세요.";
    expect(bulkOutcomeText("공급처 변경", out)).toBe(`0건 공급처 변경 · 1건은 바꾸지 못했어요(예시상사: ${reason})`);
    expect(store.getState().error).toBe(reason);
  });

  it.each([["연결 끊김", cut, CUT], ["502 HTML", html, DOWN]])("다시 누를 수 있는 저장(%s) — 그 자리에만 보이고 빨간 줄은 안 뜬다", async (_name, fail, message) => {
    const { store } = await open();
    net.mockImplementation(fail);
    expect((await failed(store.stage(ID, "장기관리"))).message).toBe(message);
    expect(store.getState().error).toBe("");
  });

  it("서버가 보낸 이유와 코드는 그대로", async () => {
    net.mockImplementation(json({ error: "이미 등록된 업체예요.", code: "duplicate" }, 409));
    const e = await failed(sheetRequest({ action: "add" }));
    expect(e).toBeInstanceOf(SheetRequestError);
    expect(e).toMatchObject({ message: "이미 등록된 업체예요.", code: "duplicate" });
  });

  it("휴지통·통화·자동 확인 연결 — 연결이 끊기면 우리말", async () => {
    const { store } = await open();
    net.mockImplementation(cut);
    for (const run of [store.listTrash(), startCall(ID), feedRequest({ action: "check", id: ID })]) expect((await failed(run)).message).toBe(CUT);
  });

  it.each(["@/lib/document-ocr/ocr-pdf", "pdfjs-dist", "worker"])("통화 PDF 를 읽는 코드(%s)를 못 받으면 우리말", async (missing) => {
    const parts = ["@/lib/document-ocr/ocr-pdf", "pdfjs-dist"];
    for (const part of parts) vi.doMock(part, () => {
      if (part === missing) throw new TypeError("Failed to fetch dynamically imported module");
      return { readPdfTextLayer: async () => {
        if (missing === "worker") throw new Error('Setting up fake worker failed: "Failed to fetch dynamically imported module".');
        return { text: "합성 통화", pages: [] };
      } };
    });
    const e = await failed(readCallTextFile(new File(["%PDF-1.4"], "통화.pdf")));
    parts.forEach((part) => vi.doUnmock(part));
    expect(e.message).toBe("파일을 읽지 못했으니 인터넷을 확인하고 새로고침해 주세요.");
  });
});

describe("대시보드 · 일정·계약 · 실무/수납", () => {
  let root: Root;
  beforeEach(() => { root = createRoot(document.createElement("div")); });
  afterEach(() => act(() => root.unmount()));
  async function saves() {
    const out = {} as Record<string, () => Promise<unknown>>;
    function Probe() {
      const todo = usePatchTodo(), meeting = usePatchMeeting(), contract = usePatchContractPayment(), script = useSaveContactScript(), db = useAppendDB(), removeDb = useRemoveDB();
      out.할일 = () => todo.mutateAsync({ contractRef: "2026-10-19|예시상사", id: "t1", partial: { done: true } } as never);
      out.미팅 = () => meeting.mutateAsync({ date: "2026-10-19", id: "m1", partial: { 상태: "완료" } } as never);
      out.계약 = () => contract.mutateAsync({ row: 6, data: {} } as never);
      out.대본 = () => script.mutateAsync(null);
      out.DB생산 = () => db.mutateAsync({ channel: "매입DB", data: {} } as never);
      out["DB생산 삭제"] = () => removeDb.mutateAsync({ channel: "매입DB", row: 6 } as never);
      return null;
    }
    await act(async () => root.render(h(QueryClientProvider, { client: new QueryClient() }, h(Probe))));
    out["미팅 연결"] = () => fetchMeetingLinkPreview(6, "m1");
    return out;
  }

  it("연결이 끊기면 저장마다 우리말 한 문장", async () => {
    const all = await saves();
    net.mockImplementation(cut);
    for (const [name, run] of Object.entries(all)) await act(async () => expect((await failed(run())).message, name).toBe(CUT));
  });

  it.each([["502 HTML", html], ["500 과 영어 이유", json({ error: "timeout exceeded when trying to connect" }, 500)]])("%s — 상태 숫자·영어 이유 대신 우리말", async (_name, fail) => {
    const all = await saves();
    net.mockImplementation(fail);
    for (const name of ["할일", "미팅", "계약", "미팅 연결", "DB생산", "DB생산 삭제"]) await act(async () => expect((await failed(all[name]!())).message, name).toBe(DOWN));
  });

  it("대본은 HTML 로 답하면 제 문구를 쓴다", async () => {
    const { 대본 } = await saves();
    net.mockImplementation(html);
    await act(async () => expect((await failed(대본!())).message).toBe("대본을 불러오지 못했어요."));
  });

  it("기록 옮기기 — 문장 안에 들어가도 마침표가 겹치지 않는다", async () => {
    let move!: ReturnType<typeof useRecordMove>;
    const slot = { tempId: "s1", channel: "매입DB", 미팅날짜: "2026-10-20", 미팅시간: "10:00", 업체명: "예시상사", 장소: "가상 사무실", 예약비고: "" };
    net.mockImplementation(cut);
    function Probe() {
      const patchMeeting = usePatchMeeting(), noop = () => {};
      move = useRecordMove({
        date: "2026-10-19", draft: EMPTY_BY_CHANNEL(), newSlots: [slot], savedMeetings: [{ id: "m1", 예약일: "2026-10-19", channel: "매입DB" }],
        appendMeeting: patchMeeting, patchMeeting, moveMetrics: patchMeeting, setNewSlots: noop, setDraft: noop, setActiveChannel: noop, onDone: noop, showToast: noop,
      } as never);
      return null;
    }
    await act(async () => root.render(h(QueryClientProvider, { client: new QueryClient() }, h(Probe))));
    await act(async () => move.applyMove({ key: "s1", option: "chan", to: { date: "2026-10-19", channel: "직접생산" }, deltas: {} } as never));
    expect(move.error).toBe(`저장을 완료하지 못했어요: ${CUT} 일부 기록은 반영됐을 수 있어요. 같은 내용으로 저장을 다시 눌러 마무리해주세요.`);
  });

  it("삭제한 미팅 복원 — 실패도, JSON 이 아닌 성공 응답도 복원했다고 하지 않는다", async () => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    const box = document.createElement("div"), qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(["me"], { email: "a@example.com", spreadsheetId: "s" });
    net.mockImplementation(cut);
    act(() => root.unmount()); root = createRoot(box);
    await act(async () => root.render(h(QueryClientProvider, { client: qc }, h(DeletedMeetings))));
    const press = async (text: string) => { await act(async () => [...box.querySelectorAll("button")].find((b) => b.textContent === text)!.click()); await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
    const alert = () => box.querySelector("[role=alert]")?.textContent;
    await press("삭제한 미팅");
    expect(alert()).toBe("불러오지 못했어요.다시 시도"); // 이 단추는 목록을 다시 읽는다 — 복원 실패에는 붙지 않는다
    net.mockImplementation(json({ meetings: [{ meeting: { id: "m1", 업체명: "예시상사" }, restorable: true, reason: "" }], canRestore: true }));
    await press("다시 시도");
    expect(alert()).toBeUndefined();
    for (const [fail, message] of [[cut, CUT], [html, DOWN], [async () => new Response(HTML, { status: 200 }), DOWN]] as const) {
      net.mockImplementation(fail);
      await press("미팅 복원");
      expect(alert()).toBe(message);
      expect(box.textContent).not.toContain("복원했어요");
    }
  });

  it("미팅 연결의 사용량 안내는 그대로", async () => {
    for (const busy of [json({ error: "Quota exceeded for quota metric" }, 500), async () => new Response(HTML, { status: 429 })]) {
      net.mockImplementation(busy);
      expect((await failed(fetchMeetingLinkPreview(6, "m1"))).message).toBe("지금 사용량이 많아요. 1분쯤 뒤 다시 해 주세요.");
    }
  });
});

it("오류 수집에는 바꾸기 전 원문이 남는다", async () => {
  net.mockImplementation(cut);
  const e = await failed(sheetRequest());
  trackApiError("mutation", e);
  expect(capture).toHaveBeenCalledWith("api_error", expect.objectContaining({ message: "Failed to fetch" }));

  net.mockImplementation(html);
  trackApiError("query", await failed(fetchMeetingLinkPreview(6, "m1")));
  expect(capture).toHaveBeenLastCalledWith("api_error", expect.objectContaining({ message: "HTTP 502" }));

  installErrorLog();
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: e }));
  expect(recentErrors().at(-1)).toContain("Failed to fetch");
});
