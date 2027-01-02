/**
 * 서버의 답을 받지 못한 요청의 화면 문구 — 연결이 끊겼거나, JSON 대신 오류 화면(502 HTML)·빈 응답이 온 경우.
 *
 * 브라우저가 만든 영어 원문(「Failed to fetch」「Unexpected token '<' …」)과 상태 숫자(「HTTP 502」)는 화면에 내지 않고
 * cause 로 넘긴다. 오류 수집은 originalMessage() 로 바꾸기 전 원문을 그대로 남긴다.
 * 서버가 보낸 우리말 이유({ error: "…" })는 건드리지 않는다.
 */

/** message = 화면에 그대로 내는 한 문장. first = 그 가운데 「다시 해 보기 전에 할 일」, then = 맺는말(새로고침해야 이어지는 자리는 바꿔 쓴다). */
export class NoAnswerError extends Error {
  // cause 는 직접 담는다 — Error 의 { cause } 를 모르는 옛 브라우저(iOS 14 등)에서도 원문이 남게.
  constructor(what: string, public readonly first: string, public override readonly cause: unknown, then = "다시 시도해 주세요.") {
    super(`${what} ${first} ${then}`);
  }
}

/** 서버에 닿지 못했다(연결 끊김). */
export const cutOff = (cause: unknown) => new NoAnswerError("서버에 연결하지 못했으니", "인터넷을 확인하고", cause);

/** 서버가 JSON 으로 답하지 못했다. */
export const noAnswer = (cause: unknown) => new NoAnswerError("서버가 응답하지 않으니", "잠시 뒤", cause);

/** 파일을 고를 때 내려받는 읽기 코드(import())를 받지 못했다 — 끊겼거나, 배포로 옛 조각 파일이 없어졌다. 둘 다 새로고침하면 이어진다. */
export const notLoaded = (cause: unknown) => new NoAnswerError("파일을 읽지 못했으니", "인터넷을 확인하고", cause, "새로고침해 주세요.");

/** fetch 와 같다 — 서버에 닿지 못한 실패만 우리말로 바꾼다. 화면이 스스로 취소한 요청(AbortError)은 그대로 던진다. */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (e) {
    if ((e as Error | null)?.name === "AbortError") throw e;
    throw cutOff(e);
  }
}

/**
 * 실패로 답한 응답을 던질 오류로 — 서버가 보낸 이유를 쓰되, 5xx 에 우리말 이유가 없으면 noAnswer.
 * DB 가 잠깐 막히면 라우트가 영어 원문(「timeout exceeded …」)이나 코드만 보낸다.
 */
export function refused(status: number, reason: unknown): Error {
  const e = new Error(typeof reason === "string" ? reason : `HTTP ${status}`);
  return status >= 500 && !/[가-힣]/.test(e.message) ? noAnswer(e) : e;
}

/** JSON 을 주고받는 요청 — 실패하면 refused, HTML·빈 응답이면 noAnswer 로 던진다. */
export async function fetchJSON<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(input, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => undefined); // undefined = JSON 이 아닌 응답
  if (res.ok) return (data === undefined ? {} : data) as T;
  throw data === undefined ? noAnswer(new Error(`HTTP ${res.status}`)) : refused(res.status, data?.error);
}

/**
 * 저장·지우기가 실패했다고 화면에 내는 한 줄 — 「{무엇을 못 했나} {이유}」.
 * 이유는 우리말로 시작하는 것만 낸다. 서버의 코드(view_only)·개발용 문구([todos.ts] …)는 읽어도 할 일을 알 수 없다.
 */
export function failLine(what: string, e: unknown): string {
  const why = (e instanceof Error ? e.message : "").replace(/^\[auth\] /, "");
  return `${what} ${/^[가-힣]/.test(why) ? why : "잠시 뒤 다시 해 주세요."}`;
}

/** 오류 수집에 남길 원문 — 화면 문구로 바꾼 실패는 바꾸기 전 메시지, 나머지는 메시지 그대로. */
export function originalMessage(e: Error): string {
  return e instanceof NoAnswerError && e.cause instanceof Error ? e.cause.message : e.message;
}
