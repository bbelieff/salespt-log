/**
 * followups-typology.mjs 가 esbuild 로 묶어 실행하는 본체 — 앱의 「오늘 챙길 일」 계산(loadFollowUpSources,
 * 알림 발송과 같은 경로)을 수강생마다 돌려 **유형별 건수만** 센다. 읽기 전용.
 * 출력에 이름·이메일·업체명·시트 ID 를 남기지 않는다(공개 저장소 Actions 로그) — 수강생은 기수별 인원으로만.
 */
import { listAllUsers } from "@/repo/users";
import { loadFollowUpSources } from "@/service/push";
import { followUpReasonLabels, followUpWorkKind, FOLLOW_UP_WORK_KIND_LABEL } from "@/lib/analytics/follow-up-work-kind";
import type { FollowUpItem } from "@/lib/analytics/dashboard-follow-ups";
import { todayKST } from "@/util/week";

type Counter = Map<string, number>;
const bump = (m: Counter, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
const top = (m: Counter, limit = 80) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko")).slice(0, limit);
const ageBucket = (i: FollowUpItem) => {
  const d = i.overdueDays;
  if (i.group === "upcoming") return "예정(7일 안)";
  if (d === null) return "날짜 없음";
  if (d <= 0) return "오늘";
  if (d <= 2) return "1~2일 밀림";
  if (d <= 7) return "3~7일 밀림";
  if (d <= 30) return "8~30일 밀림";
  return "30일 넘게 밀림";
};

export async function run(opts: { cohorts: string[] }): Promise<void> {
  const today = todayKST();
  const users = (await listAllUsers()).filter(u => u.role === "trainee" && u.status !== "pending"
    && (opts.cohorts.length === 0 || opts.cohorts.includes(u.cohort)));
  const byCohort: Counter = new Map(), kindAction: Counter = new Map(), kindGroup: Counter = new Map(),
    reasons: Counter = new Map(), ages: Counter = new Map(), combos: Counter = new Map(),
    deferred: Counter = new Map(), stepKind: Counter = new Map(), cohortUrgent: Counter = new Map();
  const perUser: number[] = [];
  let failed = 0, scanned = 0, urgentTotal = 0, upcomingTotal = 0;

  for (const u of users) {
    const cohort = u.cohort || "?";
    bump(byCohort, cohort);
    try {
      const { summary } = await loadFollowUpSources(u.email, today);
      scanned++;
      let urgent = 0;
      for (const item of summary.items) {
        const workKind = followUpWorkKind(item), kind = FOLLOW_UP_WORK_KIND_LABEL[workKind];
        // 직접 적은 할 일은 제목이 수강생 자유 입력이라 공개 로그에 남기지 않는다 — 건수로만 센다(2026-12-03 사고).
        const action = workKind === "todo" ? "직접 적은 할 일(제목 생략)" : item.action;
        bump(ages, ageBucket(item));
        if (item.group === "upcoming") { upcomingTotal++; continue; }
        urgent++; urgentTotal++;
        bump(kindAction, `${kind} | ${action}`);
        bump(kindGroup, `${kind} | ${item.group}`);
        bump(stepKind, `STEP ${item.step} | ${kind}`);
        if (item.deferred) bump(deferred, `${kind} | ${action}`);
        const labels = followUpReasonLabels(item);
        for (const l of labels) bump(reasons, `${kind} | ${l}`);
        bump(combos, `${kind} | ${action} | ${labels.join(" + ") || "(이유 없음)"}`);
      }
      bump(cohortUrgent, cohort, urgent);
      perUser.push(urgent);
    } catch {
      failed++;
    }
  }

  const sorted = [...perUser].sort((a, b) => a - b);
  const q = (p: number) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0;
  const print = (title: string, m: Counter, limit?: number) => {
    console.log(`\n## ${title}`);
    for (const [k, v] of top(m, limit)) console.log(`${String(v).padStart(6)}  ${k}`);
  };
  console.log(`# 오늘 챙길 일 유형 집계 — 기준일 ${today} (읽기 전용, 이름·업체명 없음)`);
  console.log(`대상 수강생 ${users.length}명 · 읽음 ${scanned} · 실패 ${failed}`);
  console.log(`기수별 인원(지금 챙길 일 합계): ${[...byCohort].map(([c, n]) => `${c}=${n}명(${cohortUrgent.get(c) ?? 0}건)`).join(", ")}`);
  console.log(`지금 챙길 일 합계 ${urgentTotal}건 · 예정(7일 안) ${upcomingTotal}건`);
  console.log(`수강생 1명당 지금 챙길 일: 0건 ${perUser.filter(n => n === 0).length}명 · 중앙값 ${q(0.5)} · 상위10% ${q(0.9)} · 최대 ${sorted.at(-1) ?? 0}`);
  print("종류 | 할 일 (지금 챙길 일)", kindAction);
  print("종류 | 급한 정도", kindGroup);
  print("단계 | 종류", stepKind);
  print("밀린 정도 (예정 포함)", ages);
  print("종류 | 이유", reasons);
  print("조건 대기·단기관리(맨 뒤로 미룬 일)", deferred);
  print("종류 | 할 일 | 이유 조합 (상위 80)", combos);
}
