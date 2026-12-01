/**
 * Layer: repo — 국민연금공단 가입 사업장 내역(data.go.kr 3046071, 맞춤검색엔진 2026-11-30).
 * 업체명(+ 사업자번호 앞 6자리)으로 사업장을 찾고, 식별번호(seq)로 가입자 수·업종·등록일을 읽는다. 개인·법인 구분 없이 찾는다
 * (공개 범위는 법인 3인 이상·개인 10인 이상). 키: DATA_GO_KR_SERVICE_KEY(국세청과 같은 키). 응답 원문은 로그에 남기지 않는다.
 */
import { NPS_TIMEOUT_MS, NPS_WORKPLACE_URL } from "@/config/research";
import { dataGoKrKey } from "./nts-business";

export interface NpsBasic {
  seq: string;
  wkplNm: string;
  bzowrRgstNo: string;
  wkplStylDvcd: string;
  wkplJnngStcd: string;
  wkplRoadNmDtlAddr: string;
  dataCrtYm: string;
}
export interface NpsDetail {
  jnngpCnt: string;
  vldtVlKrnNm: string;
  adptDt: string;
  scsnDt: string;
  wkplRoadNmDtlAddr: string;
}
export type NpsList = { kind: "no_key" } | { kind: "error" } | { kind: "ok"; items: NpsBasic[] };

type Root = { header?: { resultCode?: string }; body?: { items?: { item?: unknown } | "" } };
/** data.go.kr 공통은 { response: {header, body} }, 이 서비스 명세(V2)는 {header, body} 를 바로 보인다 — 둘 다 받는다. */
type Body = Root & { response?: Root };
const rootOf = (j: Body): Root => j.response ?? j;
/** 결과 코드: 00 정상, 03 결과 없음(명세 NODATA_ERROR — 실패가 아니라 0곳). */
const OK_CODES = new Set(["00", "03"]);
/** item 이 하나면 객체, 여럿이면 배열로 온다(data.go.kr 공통) — 늘 배열로. */
function itemsOf(j: Body): Record<string, unknown>[] {
  const items = rootOf(j).body?.items;
  const raw = typeof items === "object" ? items.item : undefined;
  if (!raw) return [];
  return (Array.isArray(raw) ? raw : [raw]).filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
}
const str = (o: Record<string, unknown>, k: string) => String(o[k] ?? "").trim();

async function call(path: string, params: Record<string, string>, f: typeof fetch): Promise<Body | null> {
  const key = dataGoKrKey();
  const qs = new URLSearchParams({ ...params, dataType: "json" });
  const res = await f(`${NPS_WORKPLACE_URL}/${path}?serviceKey=${key}&${qs}`, {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(NPS_TIMEOUT_MS), cache: "no-store",
  });
  if (!res.ok) {
    // 관문 거절 사유 이름만(예: INVALID_REQUEST_PARAMETER_ERROR) — 응답 원문은 남기지 않는다.
    const reason = (await res.text().catch(() => "")).match(/"errMsg"\s*:\s*"([A-Z_]+)"|<errMsg>([A-Z_]+)</);
    console.warn("[nps] 조회 실패", path, res.status, reason?.[1] ?? reason?.[2] ?? "");
    return null;
  }
  const j = (await res.json().catch(() => null)) as Body | null;
  const code = j ? rootOf(j).header?.resultCode : undefined;
  if (!j || (code && !OK_CODES.has(code))) { console.warn("[nps] 응답 코드", path, code ?? "없음"); return null; }
  return j;
}

/** 사업장명(부분 일치)으로 — bizNo6 가 있으면 함께 좁힌다. 최대 10곳. */
export async function searchNpsWorkplaces(name: string, bizNo6 = "", f: typeof fetch = fetch): Promise<NpsList> {
  if (!dataGoKrKey()) return { kind: "no_key" };
  try {
    const j = await call("getBassInfoSearchV2", { wkplNm: name, ...(bizNo6 ? { bzowrRgstNo: bizNo6 } : {}), pageNo: "1", numOfRows: "10" }, f);
    if (!j) return { kind: "error" };
    return {
      kind: "ok",
      items: itemsOf(j).map((o) => ({
        seq: str(o, "seq"), wkplNm: str(o, "wkplNm"), bzowrRgstNo: str(o, "bzowrRgstNo"), wkplStylDvcd: str(o, "wkplStylDvcd"),
        wkplJnngStcd: str(o, "wkplJnngStcd"), wkplRoadNmDtlAddr: str(o, "wkplRoadNmDtlAddr"), dataCrtYm: str(o, "dataCrtYm"),
      })),
    };
  } catch (e) {
    console.warn("[nps] 연결 실패", e instanceof Error ? e.name : "unknown");
    return { kind: "error" };
  }
}

/** 식별번호 하나의 상세(가입자 수·업종·등록일). 못 읽으면 null. */
export async function readNpsDetail(seq: string, f: typeof fetch = fetch): Promise<NpsDetail | null> {
  if (!dataGoKrKey() || !seq) return null;
  try {
    const j = await call("getDetailInfoSearchV2", { seq }, f);
    const o = j ? itemsOf(j)[0] : undefined;
    if (!o) return null;
    return { jnngpCnt: str(o, "jnngpCnt"), vldtVlKrnNm: str(o, "vldtVlKrnNm"), adptDt: str(o, "adptDt"), scsnDt: str(o, "scsnDt"), wkplRoadNmDtlAddr: str(o, "wkplRoadNmDtlAddr") };
  } catch (e) {
    console.warn("[nps] 상세 연결 실패", e instanceof Error ? e.name : "unknown");
    return null;
  }
}
