/**
 * ThreeStepGuide — 영업 3단계(ADR-0040) 첫 안내. 들어오면 새소식보다 먼저 한 번은 꼭 넘겨 본다(2026-12-07 belie).
 *
 * - ✕·배경 탭·Esc 로 닫히지 않는다. 「다음」으로 끝까지 넘겨 「확인했어요」를 눌러야 기록(`guideSeen:three-step`).
 * - 안내 기간(THREE_STEP_GUIDE_UNTIL)이 지나면 더 띄우지 않는다 — 처음 오는 수강생은 옛 4단계를 모른다.
 * - 띄우는 시점·통화 중 미루기는 AnnouncementsGate 가 정한다. 새소식 팝업의 「3단계 안내 다시 보기」는 이벤트로 다시 연다.
 * - 그림은 합성 데이터 화면을 잘라 둔 `public/guide/three-step/*.webp`, 표시는 비율(%)로 그림 위에 얹는다.
 */
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export const THREE_STEP_GUIDE_KEY = "guideSeen:three-step";
/**
 * 이 날(포함)까지만 자동으로 띄운다 — 기수 기간이 아니라 안내 노출 마감(belie 확인 대상).
 * 숫자로 두고 로컬 날짜 YYYY-MM-DD 로 맞춰 비교한다.
 */
const GUIDE_LAST_DAY = { year: 2026, month: 12, day: 31 } as const;
const pad = (n: number) => String(n).padStart(2, "0");
export const THREE_STEP_GUIDE_UNTIL = `${GUIDE_LAST_DAY.year}-${pad(GUIDE_LAST_DAY.month)}-${pad(GUIDE_LAST_DAY.day)}`;
export const OPEN_THREE_STEP_GUIDE_EVENT = "salespt:open-three-step-guide";

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 안내 기간 안인가(다시 보기 링크 노출). */
export function threeStepGuideActive(today = todayLocal()): boolean {
  return today <= THREE_STEP_GUIDE_UNTIL;
}

/** 자동으로 띄울 차례인가 — 기간 안 + 아직 끝까지 안 봄. 클라 전용(localStorage). */
export function threeStepGuideDue(today = todayLocal()): boolean {
  return threeStepGuideActive(today) && localStorage.getItem(THREE_STEP_GUIDE_KEY) === null;
}

type Tone = "blue" | "emerald" | "violet" | "rose";
const BADGE: Record<Tone, string> = {
  blue: "bg-blue-600",
  emerald: "bg-emerald-600",
  violet: "bg-violet-600",
  rose: "bg-rose-600",
};

function StepChip({ n, label, tone, sub, old }: { n: number; label: string; tone: Tone; sub?: string; old?: boolean }) {
  return (
    <div
      className={`flex h-full flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-center ${
        old ? "border-slate-200 bg-white" : "border-slate-200 bg-white shadow-sm"
      }`}
    >
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-black text-white ${BADGE[tone]}`}
      >
        {n}
      </span>
      <span className={`text-xs font-bold leading-tight ${old ? "text-slate-400" : "text-slate-900"}`}>{label}</span>
      {sub && <span className="text-xs font-semibold leading-tight text-emerald-700">{sub}</span>}
    </div>
  );
}

function Down({ span }: { span: string }) {
  return (
    <div className={`${span} flex justify-center text-slate-300`} aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M7 2v9m0 0L3 7m4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** 옛 4단계 → 새 3단계. 칸을 맞춰 옛 1·2 가 새 1 로 합쳐지는 게 한눈에 보이게. */
function StepsVisual() {
  return (
    <div className="space-y-1.5 rounded-xl bg-slate-50 p-2.5" role="img" aria-label="지금까지 4단계(DB생산·DB관리·일정·계약·실무/수납)에서 3단계(DB관리·일정·계약·실무/수납)로">
      <p className="text-xs font-bold text-slate-400">지금까지</p>
      <div className="grid grid-cols-4 gap-1">
        <StepChip old n={1} label="DB생산" tone="blue" />
        <StepChip old n={2} label="DB관리" tone="emerald" />
        <StepChip old n={3} label="일정·계약" tone="violet" />
        <StepChip old n={4} label="실무/수납" tone="rose" />
      </div>
      <div className="grid grid-cols-4 gap-1">
        <Down span="col-span-2" />
        <Down span="" />
        <Down span="" />
      </div>
      <p className="text-xs font-bold text-slate-700">이제부터</p>
      <div className="grid grid-cols-4 gap-1">
        <div className="col-span-2">
          <StepChip n={1} label="DB관리" tone="emerald" sub="DB생산 + DB 목록" />
        </div>
        <StepChip n={2} label="일정·계약" tone="violet" />
        <StepChip n={3} label="실무/수납" tone="rose" />
      </div>
    </div>
  );
}

/** 그림 위 표시 — 자른 화면(CSS 390×114) 기준 비율. */
type Mark = { left: number; top: number; width: number; height: number };
const TAB_DB_PRODUCTION: Mark = { left: 76, top: 9.5, width: 93.1, height: 32 };
const BUTTON_DB_PRODUCTION: Mark = { left: 220.2, top: 63, width: 100.8, height: 44 };
const BUTTON_ADD: Mark = { left: 325, top: 63, width: 44, height: 44 };
const SHOT_W = 390;
const SHOT_H = 114;

function Shot({ src, alt, width, height, marks = [] }: { src: string; alt: string; width: number; height: number; marks?: Mark[] }) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <img src={src} alt={alt} width={width} height={height} className="block h-auto w-full" draggable={false} />
      {marks.map((m) => (
        <span
          key={`${m.left}-${m.top}`}
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full border-2 border-brand-red shadow-md"
          style={{
            left: `calc(${(m.left / SHOT_W) * 100}% - 3px)`,
            top: `calc(${(m.top / SHOT_H) * 100}% - 3px)`,
            width: `calc(${(m.width / SHOT_W) * 100}% + 6px)`,
            height: `calc(${(m.height / SHOT_H) * 100}% + 6px)`,
          }}
        />
      ))}
    </div>
  );
}

/** 그림은 함수로 — 모듈을 읽을 때 JSX 를 만들지 않는다. */
type Slide = { title: string; body: string; visual: () => ReactNode };
const SLIDES: Slide[] = [
  {
    title: "영업 단계가 3개로 줄었어요",
    body: "DB생산과 DB관리가 STEP 1 「DB관리」 하나로 합쳐졌어요.",
    visual: () => <StepsVisual />,
  },
  {
    title: "DB생산은 DB관리 첫 탭이에요",
    body: "DB 목록 위 「DB생산」 단추로도 바로 가요. 붙은 숫자는 구매 기록이 없는 공급처 수예요.",
    visual: () => (
      <Shot
        src="/guide/three-step/db-tabs.webp"
        alt="DB관리 화면 위쪽 — DB생산·DB 목록·일별 기록 탭과 DB생산 단추"
        width={780}
        height={228}
        marks={[TAB_DB_PRODUCTION, BUTTON_DB_PRODUCTION]}
      />
    ),
  },
  {
    title: "콜·지·기·소는 DB 목록에서 등록해요",
    body: "＋ 로 DB를 더하면 그날 생산에도 같이 잡혀요. DB생산의 콜·지·기·소 칸은 보기만 돼요.",
    visual: () => (
      <Shot
        src="/guide/three-step/db-tabs.webp"
        alt="DB 목록 머리줄의 ＋ DB 추가 단추"
        width={780}
        height={228}
        marks={[BUTTON_ADD]}
      />
    ),
  },
  {
    title: "적어 둔 기록은 그대로예요",
    body: "일별 기록 탭은 곧 빠져요. 같은 일은 DB 목록의 「오늘 활동」에서 해요.",
    visual: () => (
      <Shot
        src="/guide/three-step/today.webp"
        alt="DB 목록의 오늘 활동 — 생산·유입·컨택·미팅 숫자"
        width={780}
        height={264}
      />
    ),
  },
];

export default function ThreeStepGuide({ onDone }: { onDone: () => void }) {
  const [page, setPage] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const last = page === SLIDES.length - 1;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    // 초점을 안내 안에 가둔다 — 뒤 화면으로 빠져나가 안내를 건너뛰지 않게.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>("button")];
      if (items.length === 0) return;
      const first = items[0]!, end = items[items.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel.current)) { e.preventDefault(); end.focus(); }
      else if (!e.shiftKey && active === end) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus?.(); };
  }, []);

  return (
    <div className="fixed inset-0 z-[300] flex items-start justify-center overflow-y-auto bg-black/50 p-4">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="three-step-guide-title"
        tabIndex={-1}
        className="mt-8 mb-8 w-full max-w-sm rounded-2xl bg-white shadow-xl outline-none md:max-w-md"
      >
        <div className="flex items-center gap-1 px-4 pt-4" aria-hidden="true">
          {SLIDES.map((s, i) => (
            <span key={s.title} className={`h-1 flex-1 rounded-full ${i <= page ? "bg-brand-red" : "bg-slate-200"}`} />
          ))}
        </div>
        {/* 네 장을 한 칸에 겹쳐 두고 지금 장만 보인다 — 높이가 가장 긴 장에 맞춰져 「다음」 단추가 손가락 밑에서 안 움직인다. */}
        <div className="grid px-4 pt-3 pb-4">
          <p className="sr-only" aria-live="polite">{`${SLIDES.length}장 중 ${page + 1}장`}</p>
          {SLIDES.map((s, i) => (
            <div key={s.title} className={`col-start-1 row-start-1 ${i === page ? "" : "invisible"}`} aria-hidden={i !== page}>
              <h3
                id={i === page ? "three-step-guide-title" : undefined}
                className="mb-3 text-lg font-black leading-snug text-slate-900 break-keep text-balance"
              >
                {s.title}
              </h3>
              {s.visual()}
              <p className="mt-3 text-sm leading-relaxed text-slate-600 break-keep">{s.body}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-2 border-t border-slate-100 p-2.5">
          {page > 0 && (
            <button
              type="button"
              onClick={() => setPage((p) => p - 1)}
              className="h-11 w-24 shrink-0 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-600 transition-transform hover:bg-slate-50 active:scale-95"
            >
              이전
            </button>
          )}
          <button
            type="button"
            onClick={() => (last ? onDone() : setPage((p) => p + 1))}
            className="h-11 flex-1 rounded-xl bg-brand-red text-sm font-bold text-white transition-transform active:scale-95"
          >
            {last ? "확인했어요" : `다음 (${page + 1}/${SLIDES.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
