import { phoneMotion } from "./motion-once";

// 전환 중 다시 눌러도 해당 장식만 교체한다. 화면의 기존 애니메이션은 건드리지 않는다.
const running = new WeakMap<Element, Animation>();
function animate(el: Element, frames: Keyframe[], duration: number) {
  if (!el.animate) return;
  running.get(el)?.cancel();
  const animation = el.animate(frames, { duration, easing: "cubic-bezier(.21,.82,.25,1)" });
  running.set(el, animation);
}

export function stretchFilter(event: { target: EventTarget }) {
  if (!(event.target instanceof Element) || !window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)").matches) return;
  const tab = event.target.closest("button");
  if (!tab || tab.disabled || tab.closest(".sheet-filter-popover")) return;
  animate(tab, [
    { transform: "scaleX(.85)" }, { transform: "scaleX(1.16) scaleY(.92)" },
    { transform: "scaleX(.94)" }, { transform: "none" },
  ], 330);
}

export function turnDate(row: HTMLElement | null) {
  const field = row?.querySelector(".wb-date");
  if (!phoneMotion() || !field) return;
  animate(field, [
    { transformOrigin: "top", transform: "perspective(260px) rotateX(0)" },
    { transformOrigin: "top", transform: "perspective(260px) rotateX(68deg)", offset: .38 },
    { transformOrigin: "top", transform: "perspective(260px) rotateX(0)" },
  ], 330);
}

const previousDay = new WeakMap<Element, Element>();
export function moveDayLine(button: HTMLButtonElement) {
  const group = button.parentElement;
  if (!group || !phoneMotion()) return;
  const from = previousDay.get(group) ?? group.querySelector("[data-today]") ?? button;
  previousDay.set(group, button);
  const line = button.querySelector("[data-day-line]");
  if (!line) return;
  const dx = from.isConnected ? from.getBoundingClientRect().left - button.getBoundingClientRect().left : 0;
  group.querySelectorAll("[data-day-line]").forEach(el => running.get(el)?.cancel());
  animate(line, [
    { transform: `translateX(${dx}px)`, opacity: .9 },
    { transform: "none", opacity: 1, offset: .7 },
    { opacity: 0 },
  ], 310);
}

export function snapDrop(node: HTMLElement | null, direction: number) {
  if (!node || !direction || !window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)").matches) return;
  // dnd-kit 소유의 transform 은 유지한다.
  animate(node, [
    { translate: "0 0" },
    { translate: `0 ${Math.sign(direction) * 5}px`, offset: .42 },
    { translate: `0 ${-Math.sign(direction) * 2}px`, offset: .73 },
    { translate: "0 0" },
  ], 310);
}
