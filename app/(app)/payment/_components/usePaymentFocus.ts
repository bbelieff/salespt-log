"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ContractPayment } from "@/types";
import { slotOf } from "@/lib/analytics/contract-slots";
import { PAYMENT_FOCUS_EVENT, paymentFocusedSlot, parsePaymentRowTarget, type PaymentRowTarget } from "@/util/payment-focus";

/** 찾아온 업체 카드 빛 = fx-glow 1.4초 × 2번. */
const ARRIVAL_GLOW_MS = 2800;

/** Resolve once after rows arrive, so a cold mobile entry selects its actual company too. */
export default function usePaymentFocus(rows: ContractPayment[] | undefined, isPc: boolean) {
  const [focusTodoId, setFocusTodoId] = useState<string | null>(null);
  const [requested, setRequested] = useState<PaymentRowTarget | null>(null);
  const [focusPayment, setFocusPayment] = useState<PaymentRowTarget | null>(null);
  // 찾아온 업체 카드를 잠깐 빛나게(방금 저장한 계약이 어디 있는지 한눈에) — 목록 카드가 arrivalRow 를 읽는다.
  const [arrivalRow, setArrivalRow] = useState<number | null>(null);
  useEffect(() => {
    const read = (search: string) => {
      setFocusTodoId(new URLSearchParams(search).get("focus"));
      setRequested(parsePaymentRowTarget(search));
    };
    read(window.location.search);
    // 이미 이 화면일 때 — 주소만 바뀌고 다시 마운트되지 않으므로 알림으로 받는다.
    const onRequest = (e: Event) => {
      const href = (e as CustomEvent<unknown>).detail;
      if (typeof href === "string") read(new URL(href, window.location.origin).search);
    };
    window.addEventListener(PAYMENT_FOCUS_EVENT, onRequest);
    return () => window.removeEventListener(PAYMENT_FOCUS_EVENT, onRequest);
  }, []);
  useEffect(() => {
    if (!requested || !rows?.some(cp => cp.row === requested.row && !cp.해지숨김)) return;
    setFocusPayment(requested);
    setRequested(null);
  }, [requested, rows]);
  const clearPaymentFocus = useCallback(() => {
    setRequested(null); setFocusPayment(null); setFocusTodoId(null); setArrivalRow(null);
  }, []);
  useEffect(() => {
    if (!focusPayment) return;
    const { row, slot } = focusPayment;
    setArrivalRow(row);
    const scroll = window.setTimeout(() => {
      // PC 는 목록 칸에서 카드를 바로 보이게 하고 상세는 진행건으로 부드럽게. 폰은 한 번만 — 진행건이 있으면 진행건, 없으면 카드 머리를 위로(아래 펼친 상세가 이어 보이게).
      const card = document.querySelector(`[data-payment-company-summary][data-row="${row}"]`);
      if (isPc) card?.scrollIntoView({ block: "nearest" });
      else if (!slot) card?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (slot) document.getElementById(`payment-slot-${row}-${slot}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 180);
    const fade = window.setTimeout(() => setArrivalRow(null), ARRIVAL_GLOW_MS);
    return () => { window.clearTimeout(scroll); window.clearTimeout(fade); };
  }, [focusPayment, isPc]);
  const companyOnlyTodoFocus = !!focusTodoId && focusPayment?.slot === null;
  const safeFocusTodoId = companyOnlyTodoFocus ? null : focusTodoId;
  return { safeFocusTodoId, companyOnlyTodoFocus, focusPayment, clearPaymentFocus, arrivalRow };
}

/** Apply a resolved entry once; data refresh and callback identity never reset user selection. */
export function usePaymentFocusSelection(target: PaymentRowTarget | null, onSelect: (target: PaymentRowTarget) => void) {
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  useEffect(() => { if (target) selectRef.current(target); }, [target]);
}

/** Header uses the same target as the open form, including company-only ambiguity. */
export function paymentCompanyDetailLabel(target: PaymentRowTarget | null, cp: ContractPayment | undefined, fallback: number | null): string {
  const slot = paymentFocusedSlot(target, cp?.row, fallback);
  const data = slot && cp ? slotOf(cp, slot) : null;
  return data
    ? `진행 ${slot} · ${data.진행기관 || "기관 미입력"}${data.진행상품 ? ` · ${data.진행상품}` : ""}`
    : target?.row === cp?.row ? "연결 진행건 확인 필요" : "진행건 미등록";
}
