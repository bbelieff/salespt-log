/**
 * NextAuth 5 middleware — (app) 그룹 페이지 보호.
 *
 * 미인증 사용자가 /dashboard /contact /schedule /calendar /payment /db 접근 시
 * → /?returnTo=... 로 redirect (LoginScene 표시, 검증된 내부 목적지 보존).
 *
 * /api/* 는 로그인 확인을 하지 않는다 — 각 라우트가 자체 401 처리. 단 조직 관리자 「기록 보기」(보기 전용 쿠키,
 * ADR-0046) 중의 쓰기만 여기서 먼저 403 으로 막는다(lib/auth/org-view.ts). 쿠키 유무만 보므로 가볍다.
 *
 * dev stub: 미들웨어는 쿠키(req.auth)로만 판정하는데 server component 는 identity.ts 의
 * STUB_USER_EMAIL fallback 으로도 authed → dev 에서 두 판정이 어긋나면 / ↔ /dashboard 무한
 * 리다이렉트(2026-05-11 ERR_TOO_MANY_REDIRECTS). 그래서 identity.ts 와 **동일 가드**로
 * 미들웨어도 통과시킨다. 프로덕션은 NODE_ENV 가드로 항상 false → 동작 불변.
 */
import { auth } from "@/auth";
import { NextResponse, type NextFetchEvent, type NextMiddleware, type NextRequest } from "next/server";
import { ORG_VIEW_COOKIE, ORG_VIEW_ONLY_MESSAGE, blocksOrgViewWrite } from "@/auth/org-view";
import { isDevStubAuthed } from "@/auth/dev-stub";
import { isSensitiveRecruitmentUrl } from "@/util/recruitment-privacy";
import { safeLoginReturn } from "@/util/login-return";

const pageMiddleware = auth((req) => {
  const { pathname } = req.nextUrl;
  const isProtected =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/contact") ||
    pathname.startsWith("/schedule") ||
    pathname.startsWith("/calendar") ||
    pathname.startsWith("/payment") ||
    pathname.startsWith("/db") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/settings") ||
    pathname === "/oauth/authorize" ||
    pathname.startsWith("/inbox") ||
    pathname.startsWith("/training-log") ||
    pathname.startsWith("/work-tools") ||
    pathname === "/org" ||
    (pathname.startsWith("/trainer") && pathname !== "/trainer/invite");
  if (isProtected && !req.auth && !isDevStubAuthed()) {
    const url = new URL("/", req.url);
    const returnTo = safeLoginReturn(req.nextUrl.pathname + req.nextUrl.search);
    if (returnTo) url.searchParams.set("returnTo", returnTo);
    const response = NextResponse.redirect(url);
    if (isSensitiveRecruitmentUrl(req.url)) response.headers.set("Referrer-Policy","no-referrer");
    return response;
  }
  const response = NextResponse.next();
  if (isSensitiveRecruitmentUrl(req.url)) response.headers.set("Referrer-Policy","no-referrer");
  return response;
}) as unknown as NextMiddleware;

export default function middleware(req: NextRequest, ev: NextFetchEvent) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) {
    if (blocksOrgViewWrite(req.method, pathname, req.cookies.has(ORG_VIEW_COOKIE))) {
      return NextResponse.json({ error: "view_only", message: ORG_VIEW_ONLY_MESSAGE }, { status: 403 });
    }
    return NextResponse.next();
  }
  return pageMiddleware(req, ev);
}

export const config = {
  matcher: [
    // sw.js = 푸시 전용 서비스워커(web-push-notifications §5) — 인증 없이 그대로 서빙.
    // document-ocr = 브라우저 OCR 정적 에셋(tesseract 12MB + PaddleOCR 42MB, 공개 라이브러리·모델) — 인증 확인 없이 바로 서빙.
    "/((?!api|_next/static|_next/image|favicon.ico|salespt-logo.png|gyeongyeong-logo.svg|gyeongyeong-mark.svg|document-ocr/|sw\.js$).*)",
    // API 는 보기 전용 쓰기 차단만(위 middleware). 로그인 확인은 각 라우트.
    "/api/:path*",
  ],
};
