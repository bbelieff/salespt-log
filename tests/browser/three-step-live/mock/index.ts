/** mock.js 진입점 — fetch 대역을 깔고 화면별 가상 응답을 붙인다. 순서: 구체적인 라우트가 먼저. */
import "./mock";
import "./fx-core";
import "./fx-pay";
import "./fx-schedule";
import "./fx-db";

// 목업에서는 「알림 켜기」 권유 띠를 미뤄 둔다(두 벌 모두 같은 조건 — 비교에 방해만 됨).
try {
  localStorage.setItem("push-prompt-snoozed-until", String(Date.now() + 365 * 86_400_000));
} catch {
  /* 저장소 막힘 */
}
