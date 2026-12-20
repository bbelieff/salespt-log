import type { RefObject } from "react";
import { type Info } from "./useCompanyBook";
import { useLayoutEffect } from "react";

export function useFilledLayout(
  root: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  info: Info,
  step: number,
  revision: number,
) {
  useLayoutEffect(() => {
    const form = root.current!;
    if (!enabled || !form) return;
    let width = 0;
    function fit() {
      width = form.clientWidth;
      if (!width) return;
      const lines = [
        ...form.querySelectorAll(".filledDetails :is(.infoRow:not(.kind-ownership),.kind-ownership .grid>div,.smallLine)"),
      ];
      for (const row of lines) {
        row.removeAttribute("data-stack");
        row.removeAttribute("data-wrap");
      }
      const stack = lines.filter((row) => {
        const field = row.querySelector("input,select,textarea");
        if (!field?.clientWidth) return false;
        if (field.tagName === "SELECT") return row.classList.contains("kind-bizType") && field.clientWidth < 128 + step * 15;
        return field.tagName === "TEXTAREA" || field.scrollWidth > field.clientWidth + 1;
      });
      for (const row of stack) row.setAttribute("data-stack", "");
      const wrap = stack.filter((row) => {
        const field = row.querySelector("input");
        return field && row.querySelector(".readMirror") && field.scrollWidth > field.clientWidth + 1;
      });
      for (const row of wrap) row.setAttribute("data-wrap", "");
    }
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(() => {
      if (form.clientWidth !== width) fit();
    });
    obs.observe(form);
    return () => obs.disconnect();
  }, [enabled, info, step, revision, root]);
}
