/**
 * Layer: repo. CIMD(Client ID Metadata Document) 가져오기 — client_id 가 https 주소인 AI 앱의 등록 정보(mcp-connector PR-2).
 * 남의 주소를 서버가 직접 여는 일이라 좁게 연다: https·이름 주소만, 사설·예약 IP 금지, 리다이렉트 안 따라감, 5초·16KB.
 * 내용은 JSON 으로만 읽고, 오류 메시지에 받은 내용을 싣지 않는다.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_BYTES = 16 * 1024;

/** 사설·루프백·링크로컬·예약 대역 — CIMD 주소가 이리로 풀리면 거절. */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::") return true;
    if (v.startsWith("::ffff:")) return isPrivateAddress(v.slice(7));
    return /^(fc|fd|fe8|fe9|fea|feb)/.test(v);
  }
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p as [number, number, number, number];
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19));
}

/** 주소 모양만 본다(네트워크 없음). */
export function isFetchableClientIdUrl(raw: string): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || u.hash || u.port) return false;
  if (u.pathname === "/" || isIP(u.hostname.replace(/^\[|\]$/g, ""))) return false;
  return u.hostname.includes(".") && u.hostname !== "localhost" && !u.hostname.endsWith(".localhost");
}

export async function fetchClientMetadata(clientIdUrl: string): Promise<unknown> {
  if (!isFetchableClientIdUrl(clientIdUrl)) throw new Error("cimd_bad_url");
  const host = new URL(clientIdUrl).hostname;
  const addrs = await lookup(host, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateAddress(a.address))) throw new Error("cimd_private_address");
  const res = await fetch(clientIdUrl, { redirect: "error", signal: AbortSignal.timeout(5_000), headers: { accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error("cimd_http_error");
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) throw new Error("cimd_too_large");
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("cimd_too_large");
  try { return JSON.parse(text); } catch { throw new Error("cimd_not_json"); }
}
