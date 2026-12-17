/**
 * /captain — 기수임원(아레나 회장) 조회 페이지 (읽기 전용).
 *
 * 회장 = registry R(captain_of) 있는 아레나 참가자. 본인은 플레이어(role=trainee)
 * 그대로이며, 추가로 자기 기수(captainOf) 멤버 통계를 **읽기만** 할 수 있다.
 * 가드: captainOf 없으면 redirect("/"). 본인 기수 외 데이터 접근 불가(범위=captainOf).
 * (트레이너 페이지 enrich 재활용. §6/ADR-0014)
 */
import TopHeader from "@/components/TopHeader";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isOrgCohortLabel } from "@/types";
import { getSessionEmail } from "@/auth/identity";
import { findUserByEmail } from "@/repo/users";
import {
  findActiveArenaRowByEmail,
  listArenaCohortMembers,
  normalizeArenaCohort,
} from "@/repo/users-arena";
import { enrichUsersWithDates, enrichUsersWithStats } from "@/service";

export const dynamic = "force-dynamic";

const STAT_LABELS: { key: "미팅예정" | "미팅완료" | "계약"; label: string }[] = [
  { key: "미팅예정", label: "미팅예정" },
  { key: "미팅완료", label: "미팅완료" },
  { key: "계약", label: "계약" },
];

export default async function CaptainPage() {
  const sessionEmail = await getSessionEmail();
  if (!sessionEmail) redirect("/");
  const me = await findUserByEmail(sessionEmail);
  // 회장(captain_of)은 아레나 행에 있다. 선호 행(수강생출신 트레이너 T 행)이
  // 비면 아레나 행에서 해석 — 안 그러면 회장이 /captain 에서 튕긴다(§B).
  let captainOf = (me?.captainOf ?? "").trim();
  if (!captainOf) {
    const arenaRow = await findActiveArenaRowByEmail(sessionEmail);
    captainOf = (arenaRow?.captainOf ?? "").trim();
  }
  if (!captainOf) redirect("/"); // 회장 아님 → 차단
  if (isOrgCohortLabel(captainOf)) redirect("/org"); // 상시형 조직 관리자는 조직 관리 화면(ADR-0046)

  const members = await listArenaCohortMembers(captainOf);
  const enriched = await enrichUsersWithDates(members);
  const withStats = await enrichUsersWithStats(enriched);
  // 이름 가나다 정렬.
  withStats.sort((a, b) => (a.name || "").localeCompare(b.name || "", "ko"));
  const meLc = sessionEmail.toLowerCase();

  return (
    <><TopHeader pageEmoji="" pageTitle="기수임원" />
    <main className="mx-auto min-h-dvh max-w-2xl bg-white px-4 py-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-black text-slate-900">기수임원</h1>
          <p className="text-xs text-slate-500">
            {normalizeArenaCohort(captainOf)}기 멤버 {withStats.length}명 · 조회
            전용
          </p>
        </div>
        <Link
          href="/contact"
          className="rounded-full border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50"
        >
          내 화면 →
        </Link>
      </div>

      {withStats.length === 0 ? (
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-6 text-center text-sm text-slate-400">
          기수 멤버가 없습니다.
        </div>
      ) : (
        <ul className="space-y-2">
          {withStats.map((m, i) => {
            const isMe = m.email.toLowerCase() === meLc;
            const s = m.stats ?? { 미팅예정: 0, 미팅완료: 0, 계약: 0 };
            return (
              <li
                key={`${m.email || m.name}-${i}`}
                className={`rounded-xl border p-3 ${
                  isMe ? "border-brand-red/30 bg-red-50/40" : "border-slate-100"
                }`}
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {m.name}
                  </span>
                  {isMe && (
                    <span className="rounded-full bg-brand-red px-1.5 py-0.5 text-px-10 font-bold text-white">
                      나
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {STAT_LABELS.map(({ key, label }) => (
                    <div
                      key={key}
                      className="rounded-lg bg-slate-50 px-2 py-1.5 text-center"
                    >
                      <div className="text-px-10 text-slate-400">{label}</div>
                      <div className="text-base font-black text-slate-900">
                        {s[key]}
                      </div>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main></>
  );
}
