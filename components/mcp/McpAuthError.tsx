/** 동의 화면을 열 수 없을 때(등록 안 된 앱·돌아갈 주소 불일치·아직 안 열린 계정) — 앱으로 돌려보내지 않고 여기서 멈춘다. */
import Link from "next/link";
import { AppTile } from "./AppTile";

export default function McpAuthError({ title, message }: { title: string; message: string }) {
  return (
    <main className="flex min-h-dvh justify-center bg-gradient-to-b from-slate-50 to-slate-100 px-4 py-8 sm:items-center sm:py-12">
      <div className="w-full max-w-md break-keep">
        <section aria-labelledby="mcp-error-title" className="rounded-3xl border border-slate-200/80 bg-white px-6 pb-6 pt-8 text-center shadow-xl shadow-slate-900/5 sm:px-8">
          <div className="flex justify-center" aria-hidden><AppTile host="self" name="경영일지" /></div>
          <h1 id="mcp-error-title" className="mt-6 text-xl sm:text-2xl font-bold leading-snug tracking-tight text-slate-900 text-balance">{title}</h1>
          <p className="mt-2 text-base text-slate-600">{message}</p>
          <Link href="/dashboard" className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-slate-900 px-4 text-base font-semibold text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">
            경영일지로 가기
          </Link>
        </section>
      </div>
    </main>
  );
}
