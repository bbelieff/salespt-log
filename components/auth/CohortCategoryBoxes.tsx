/**
 * CohortCategoryBoxes — 수강생관리(/admin/users) activeGroups 를 상위 카테고리
 * 3박스(수강생/아레나/테스트)로 묶어 표시(admin-cohort-category-boxes).
 * 데이터·정렬 불변, 표시만. 각 박스 안은 기존 CohortSection 그대로.
 * 비어있는 카테고리 박스는 렌더 안 함. AdminUserPicker 500줄 cap 분리용.
 * 트레이너 화면(/trainer, TrainerCohortView)도 같은 상자를 쓴다 — `viewOnly` + `trainerEmailLc`
 * 를 주고 onReorder·onAssignTrainers 는 주지 않는다(관리자 조작 없음, 2026-11-12).
 */
"use client";

import { cohortCategory, COHORT_CATEGORY_ORDER } from "@/types";
import { COHORT_GRID, CohortSection, type Trainee, type Trainer } from "./AdminUserPickerSections";
import ArenaSeasonGroups from "./ArenaSeasonGroups";

const STYLE: Record<(typeof COHORT_CATEGORY_ORDER)[number], [string, string]> = {
  수강생: ["border-blue-200", "text-blue-800"],
  아레나: ["border-purple-200", "text-purple-800"],
  조직: ["border-emerald-200", "text-emerald-800"], // 상시형 조직(ADR-0044) — 마스터 관리자에게만 보인다
  테스트: ["border-slate-200", "text-slate-600"],
};

export default function CohortCategoryBoxes({
  activeGroups,
  busy,
  nameByEmail,
  onPick,
  onReserve,
  onSetTeam,
  onReorder,
  onAssignTrainers,
  activeTrainers,
  linkedBySheet,
  viewOnly,
  trainerEmailLc,
  searching = false,
}: {
  activeGroups: [string, Trainee[]][];
  busy: string | null;
  nameByEmail: Map<string, string>;
  onPick: (email: string) => void;
  onReserve: (email: string) => void;
  onSetTeam: (email: string, team: string) => void;
  onReorder?: (emails: string[]) => void | Promise<void>;
  onAssignTrainers?: (traineeEmail: string, trainerEmails: string[]) => void;
  activeTrainers?: Trainer[];
  linkedBySheet?: Map<string, string[]>;
  viewOnly?: boolean;
  /** 트레이너 화면 — 본인 email(소문자). 카드의 [주간목표]·[웹앱] 노출 판단용(TraineeCard). */
  trainerEmailLc?: string;
  /** 검색 중 — 박스를 펼쳐 결과를 바로 보여 준다. */
  searching?: boolean;
}) {
  return (
    <>
      {COHORT_CATEGORY_ORDER.map((cat) => {
        const groups = activeGroups.filter(([k]) => cohortCategory(k) === cat);
        if (groups.length === 0) return null;
        const [box, head] = STYLE[cat];
        const cnt = groups.reduce((s, [, l]) => s + l.length, 0);
        return (
          <div key={cat} className={`rounded-2xl border-2 ${box} p-3`}>
            <div className={`mb-3 px-1 text-sm font-black ${head}`}>
              {cat} · {cnt}명
            </div>
            {/* 아레나만 시즌 우산으로 한 겹 더 묶는다(AR-1). 나머지는 기존 그대로. */}
            {cat === "아레나" ? (
              <ArenaSeasonGroups
                groups={groups}
                busy={busy}
                nameByEmail={nameByEmail}
                onPick={onPick}
                onReserve={onReserve}
                onSetTeam={onSetTeam}
                onReorder={onReorder}
                onAssignTrainers={onAssignTrainers}
                activeTrainers={activeTrainers}
                linkedBySheet={linkedBySheet}
                viewOnly={viewOnly}
                trainerEmailLc={trainerEmailLc}
                searching={searching}
              />
            ) : (
              <div className={COHORT_GRID}>
                {groups.map(([cohort, list]) => (
                  <CohortSection
                    key={cohort}
                    cohort={cohort}
                    list={list}
                    busy={busy}
                    nameByEmail={nameByEmail}
                    onPick={onPick}
                    onReserve={onReserve}
                    onSetTeam={onSetTeam}
                    onReorder={onReorder}
                    onAssignTrainers={onAssignTrainers}
                    activeTrainers={activeTrainers}
                    linkedBySheet={linkedBySheet}
                    viewOnly={viewOnly}
                    trainerEmailLc={trainerEmailLc}
                    collapsed
                    forceOpen={searching}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
