/**
 * 「문자 남기고」「자료 보내고」 — 폰이고 업체 번호가 있으면 내 문자 양식을 채워 문자 앱을 여는 함수. 아니면 undefined(저장만 한다).
 * 번호는 대시보드 통화 단추와 같은 규칙으로 찾는다. 보내기는 본인이 누른다.
 */
"use client";

import { useMemo } from "react";
import { useContactScript } from "@/query/contact-script-hooks";
import { useDbSheetLeads } from "@/query/db-sheet-hooks";
import type { Meeting } from "@/types";
import { smsHref } from "@/util/sms-link";
import { companyKey } from "../../../dashboard/_lib/useFollowUpPhones";

const agent = () => (typeof navigator === "undefined" ? "" : navigator.userAgent);

export function useNextSms(m: Pick<Meeting, "id" | "업체명">, enabled: boolean): (() => void) | undefined {
  const on = enabled && /Android|iPhone|iPod/i.test(agent());
  const leads = useDbSheetLeads({ enabled: on, staleTime: 5 * 60_000, background: true }).data?.leads;
  const script = useContactScript(on).data;
  const phone = useMemo(() => {
    const key = companyKey(m.업체명.replace(/^\(변경\)\s*/, "")), has = (leads ?? []).filter((l) => l.phone.trim());
    return (has.find((l) => l.meetingId === m.id) ?? has.find((l) => key && companyKey(l.company) === key))?.phone;
  }, [leads, m.id, m.업체명]);
  if (!on || !phone || !script) return undefined;
  return () => {
    // 문자 앱을 여는 것은 나가는 것이 아니다 — 저장 전이라 뜨는 「사이트에서 나가시겠습니까?」를 이번만 막는다.
    const skip = (e: Event) => e.stopImmediatePropagation();
    window.addEventListener("beforeunload", skip, { capture: true });
    setTimeout(() => window.removeEventListener("beforeunload", skip, { capture: true }), 1000);
    window.location.href = smsHref(phone, script.sms, /iPhone|iPod/i.test(agent()));
  };
}
