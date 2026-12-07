/** next/link · next/navigation 대역 — 주소창 대신 메모리 경로(목업 틀 iframe 안에서도 안전). 시작 경로는 #/경로. */
import React, { useSyncExternalStore } from "react";

const start = decodeURIComponent(location.hash.replace(/^#/, "")) || "/dashboard";
let url = new URL(start, "http://mock.local");
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
const stack: string[] = [];

export function go(next: string, replace = false, quiet = false) {
  const u = new URL(String(next), url);
  if (u.origin !== "http://mock.local") {
    window.open(String(next), "_blank", "noopener");
    return;
  }
  if (!replace) stack.push(url.pathname + url.search);
  url = u;
  subs.forEach((f) => f());
  try {
    // 화면 코드가 window.location.search 를 직접 읽는 곳이 있어 실제 주소의 ?쿼리도 맞춘다(같은 문서, 새로고침 없음).
    history.replaceState(null, "", location.pathname + u.search + "#" + u.pathname + u.search);
  } catch {
    /* 샌드박스 */
  }
  if (!quiet) window.parent?.postMessage({ type: "mock-route", path: u.pathname + u.search }, "*");
  window.scrollTo(0, 0);
}
window.addEventListener("message", (e) => {
  if (e.data?.type !== "mock-go" || typeof e.data.path !== "string") return;
  if (e.data.path === url.pathname + url.search) return;
  go(e.data.path, false, !!e.data.quiet);
});
try {
  history.replaceState(null, "", location.pathname + url.search + "#" + url.pathname + url.search);
} catch {
  /* 샌드박스 */
}
window.parent?.postMessage({ type: "mock-route", path: url.pathname + url.search }, "*");

export const usePathname = () => useSyncExternalStore(subscribe, () => url.pathname);
const searchOf = () => url.search;
const paramsCache = new Map<string, URLSearchParams>();
export const useSearchParams = () => {
  const s = useSyncExternalStore(subscribe, searchOf);
  if (!paramsCache.has(s)) paramsCache.set(s, new URLSearchParams(s));
  return paramsCache.get(s)!;
};
export const useParams = () => ({});
export const useRouter = () => ({
  push: (p: string) => go(p),
  replace: (p: string) => go(p, true),
  back: () => {
    const prev = stack.pop();
    if (prev) go(prev, true);
  },
  forward: () => {},
  refresh: () => {},
  prefetch: () => {},
});
export const redirect = (p: string) => go(p, true);
export const notFound = () => {};
export const useSelectedLayoutSegment = () => null;

type LinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string | { pathname?: string }; prefetch?: boolean; replace?: boolean; scroll?: boolean };
const Link = React.forwardRef<HTMLAnchorElement, LinkProps>(function Link({ href, onClick, prefetch: _p, replace, scroll: _s, children, ...rest }, ref) {
  const to = typeof href === "string" ? href : (href as { pathname?: string }).pathname ?? "/";
  return (
    <a
      {...rest}
      ref={ref}
      href={"#" + to}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        if (/^https?:/.test(to) || rest.target === "_blank") return;
        e.preventDefault();
        go(to, !!replace);
      }}
    >
      {children}
    </a>
  );
});
export default Link;
