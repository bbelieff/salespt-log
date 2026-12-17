import { useLayoutEffect, useRef, type RefObject } from "react";

// 편집 취소 확인을 통과하고 실제 선택이 바뀌었을 때만 목록 번호를 전달한다.
export function useCompanyTransfer(workspace: RefObject<HTMLDivElement | null>, key?: string) {
  const pending = useRef<string | null>(null);
  useLayoutEffect(() => {
    const requested = pending.current;
    pending.current = null;
    if (!key || key !== requested) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;
    const root = workspace.current;
    const row = root?.querySelector<HTMLElement>('[data-payment-company-summary][aria-selected="true"]');
    const source = row?.querySelector<HTMLElement>("[data-company-number]");
    const target = root?.querySelector<HTMLElement>("[data-detail-number]");
    const pane = root?.querySelector(".payment-list-scroll");
    if (!row || !source || !target || !pane || !target.animate) return;

    const start = source.getBoundingClientRect();
    const end = target.getBoundingClientRect();
    const view = pane.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    const visible = start.top >= view.top && start.bottom <= view.bottom;
    const move = visible && box.top - end.top > 18 && end.left > box.right;
    const pulse = target.animate(
      [{ scale: "1" }, { scale: "1.25", boxShadow: "0 0 0 5px #3157ec32" }, { scale: "1" }],
      { delay: move ? 270 : 0, duration: 220 },
    );
    let flight: Animation | undefined;
    let dot: HTMLSpanElement | undefined;
    if (move) {
      // 선택 행 위쪽과 기존 연결선의 경계를 따라간다. 사본은 클릭을 가로채지 않는다.
      dot = document.createElement("span");
      dot.className = "company-flight";
      dot.setAttribute("aria-hidden", "true");
      dot.textContent = target.textContent;
      const x = start.left + start.width / 2, y = start.top + start.height / 2;
      const top = box.top, edge = box.right + 4, dest = end.top + end.height / 2;
      dot.style.offsetPath = `path("M${x} ${y} V${top+6} Q${x} ${top} ${x+6} ${top} H${edge-5} Q${edge} ${top} ${edge} ${top-5} V${dest+5} Q${edge} ${dest} ${edge+5} ${dest} H${end.left+end.width/2}")`;
      if (dot.style.offsetPath) {
        document.body.append(dot);
        flight = dot.animate([{ offsetDistance: "0%" }, { offsetDistance: "100%" }], {
          easing: "cubic-bezier(.32,.05,.2,1)", duration: 335,
        });
        flight.onfinish = flight.oncancel = () => dot?.remove();
      }
    }
    function stop(event?: Event) {
      // 업체 전환 뒤 상세 본문을 자동 스크롤해도 고정 제목은 그대로다.
      if (event?.target instanceof Element && event.target.closest(".payment-detail-shell")) return;
      pulse.cancel();
      flight?.cancel();
      dot?.remove();
    }
    window.addEventListener("scroll", stop, true);
    window.addEventListener("resize", stop);
    reduce.addEventListener("change", stop);
    return () => {
      stop();
      window.removeEventListener("scroll", stop, true);
      window.removeEventListener("resize", stop);
      reduce.removeEventListener("change", stop);
    };
  }, [workspace, key]);
  return (next: string) => { pending.current = key === next ? null : next; };
}
