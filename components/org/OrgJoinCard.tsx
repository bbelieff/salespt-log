/**
 * OrgJoinCard — 조직 연결 링크(/join#…)를 연 화면(새 조직 도입 3단계, ADR-0046).
 * 사람마다 한 번 쓰는 링크로만 조직 명단의 한 사람과 구글 계정을 잇는다(조직 이름 + 이름 입력으로는 남이 연결할 수 있어서).
 * 로그인 전 = 구글 로그인 단추, 로그인 뒤 = 어느 계정으로 이을지 확인. 브랜드는 늘 경영일지.
 */
"use client";

import Link from "next/link";
import { BRAND_ASSETS } from "@/config/brand";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";

export type OrgJoinState =
  /** email = 지금 로그인한 구글 계정(null = 로그인 전). */
  | { kind: "invite"; orgName: string; name: string; email: string | null }
  | { kind: "error"; reason: "invalid" | "taken" | "archived" };

const ERRORS: Record<Extract<OrgJoinState, { kind: "error" }>["reason"], { title: string; body: string }> = {
  invalid: { title: "쓸 수 없는 링크예요", body: "이미 쓰였거나 새 링크로 바뀌었어요. 조직 관리자에게 새 링크를 받아 주세요." },
  taken: { title: "이미 다른 기록에 연결된 계정이에요", body: "다른 구글 계정으로 로그인해 주세요." },
  archived: { title: "접속이 멈춘 계정이에요", body: "조직 관리자에게 문의해 주세요." },
};

const primary = "flex min-h-12 w-full items-center justify-center rounded-full bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60";
const quiet = "mt-2 min-h-11 w-full rounded-full text-sm font-bold text-slate-600 hover:bg-slate-100";

export default function OrgJoinCard({
  state,
  busy = false,
  onConnect,
  onSwitchAccount,
}: {
  state: OrgJoinState;
  busy?: boolean;
  onConnect: () => void;
  /** 로그아웃 후 다시 구글 로그인(다른 계정 고르기). */
  onSwitchAccount: () => void;
}) {
  const logo = BRAND_ASSETS.gyeongyeong;
  return (
    <section className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <img src={logo.logo} alt={logo.alt} width={208} height={68} className="mx-auto h-8 w-auto" />
      {state.kind === "invite" ? (
        <>
          <p className="mt-7 break-words text-xs font-bold text-blue-700">{state.orgName}</p>
          <h1 className="mt-1 break-words text-xl font-black text-slate-900">{state.name} 님</h1>
          {state.email === null ? (
            <GoogleSignInButton callbackUrl="/join" className="mt-7" />
          ) : (
            <>
              <p className="mt-3 break-all text-sm text-slate-600">
                <b className="font-semibold text-slate-800">{state.email}</b> 계정으로 연결할까요?
              </p>
              <button type="button" disabled={busy} onClick={onConnect} className={`${primary} mt-6`}>
                {busy ? "연결하는 중…" : "연결"}
              </button>
              <button type="button" disabled={busy} onClick={onSwitchAccount} className={quiet}>
                다른 계정으로 로그인
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <h1 className="mt-7 break-keep text-lg font-black text-slate-900">{ERRORS[state.reason].title}</h1>
          <p className="mt-2 break-keep text-sm leading-6 text-slate-600">{ERRORS[state.reason].body}</p>
          {state.reason === "taken" ? (
            <button type="button" onClick={onSwitchAccount} className={`${primary} mt-6`}>
              다른 계정으로 로그인
            </button>
          ) : (
            <Link href="/" className={`${primary} mt-6`}>
              처음 화면으로
            </Link>
          )}
        </>
      )}
    </section>
  );
}
