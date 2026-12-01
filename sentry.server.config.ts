/**
 * Sentry — Node.js 서버 런타임 초기화 (API Routes / Server Components).
 */
import * as Sentry from "@sentry/nextjs";

const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: 1.0,
    environment: process.env.NODE_ENV,
    sendDefaultPii: false,
    // 외부 호출에 붙는 추적 헤더(baggage)를 공공데이터포털 관문이 「잘못된 요청 파라미터」(HTTP 400)로 거절한다
    // (2026-12-01 운영 실측, 맞춤검색엔진 국민연금 조회). 그 주소만 빼고 나머지는 전처럼 붙인다.
    tracePropagationTargets: [/^(?!https:\/\/apis\.data\.go\.kr\/)/],
  });
}
