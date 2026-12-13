"use client";
/**
 * 동의 화면 폼(mcp-connector PR-2). 승인 목업 McpConsent 를 그대로 쓰고, 버튼은 같은 사이트 POST(/api/oauth/authorize)로 보낸다.
 * 서버가 값을 처음부터 다시 검증하므로 여기 값은 화면 표시와 전달만 한다.
 */
import { useRef, useState } from "react";
import McpConsent from "./McpConsent";

export default function McpConsentForm({ clientName, clientHost, email, params }: {
  clientName: string; clientHost: string; email: string; params: Record<string, string>;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState<"allow" | "deny" | null>(null);
  const send = (decision: "allow" | "deny") => {
    if (busy || !form.current) return;
    setBusy(decision);
    (form.current.elements.namedItem("decision") as HTMLInputElement).value = decision;
    form.current.submit();
  };
  return (
    <>
      <form ref={form} method="post" action="/api/oauth/authorize" hidden>
        {Object.entries(params).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <input type="hidden" name="decision" defaultValue="" />
      </form>
      <McpConsent clientName={clientName} clientHost={clientHost} email={email} busy={busy} onAllow={() => send("allow")} onDeny={() => send("deny")} />
    </>
  );
}
