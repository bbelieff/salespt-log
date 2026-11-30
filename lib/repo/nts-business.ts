/**
 * Layer: repo — 국세청 사업자등록 상태조회(data.go.kr 15081808, 맞춤검색엔진 2026-11-30).
 * 키: DATA_GO_KR_SERVICE_KEY(공공데이터포털 일반 인증키 — Decoding 값 권장, Encoding 값도 받는다). VPS .env 에만.
 * 사업자번호만 보낸다(대표자·주소는 안 보냄). 키·응답 원문은 로그에 남기지 않는다.
 */
import { NTS_STATUS_URL, RESEARCH_TIMEOUT_MS } from "@/config/research";

export type NtsStatus =
  | { kind: "no_key" }
  | { kind: "error" }
  | { kind: "not_found" }
  | { kind: "ok"; state: string; taxType: string; closedAt: string };

const UNREGISTERED = /등록되지 않은/;

/** 공공데이터포털 인증키 — Encoding 키(%2B 등)는 그대로, Decoding 키는 인코딩해서 querystring 에. 없으면 "". */
export function dataGoKrKey(): string {
  const key = process.env.DATA_GO_KR_SERVICE_KEY?.trim();
  if (!key) return "";
  return key.includes("%") ? key : encodeURIComponent(key);
}

/** 숫자 10자리 사업자번호 하나의 상태. */
export async function readNtsStatus(bizNo: string, f: typeof fetch = fetch): Promise<NtsStatus> {
  const serviceKey = dataGoKrKey();
  if (!serviceKey) return { kind: "no_key" };
  try {
    const res = await f(`${NTS_STATUS_URL}?serviceKey=${serviceKey}&returnType=JSON`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ b_no: [bizNo] }),
      signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn("[nts] 상태조회 실패", res.status);
      return { kind: "error" };
    }
    const j = (await res.json()) as { data?: { b_stt?: string; tax_type?: string; end_dt?: string }[] };
    const d = j.data?.[0];
    if (!d) return { kind: "error" };
    if (!d.b_stt && UNREGISTERED.test(d.tax_type ?? "")) return { kind: "not_found" };
    return { kind: "ok", state: d.b_stt ?? "", taxType: d.tax_type ?? "", closedAt: d.end_dt ?? "" };
  } catch (e) {
    console.warn("[nts] 상태조회 연결 실패", e instanceof Error ? e.name : "unknown");
    return { kind: "error" };
  }
}
