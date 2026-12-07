import { useEffect, useState } from "react";
import { useGuardedRouter } from "@/components/DirtyGuard";
import { DAILY_RECORD_TAB_OPEN } from "@/components/DbManagementTabs";
import { useDbSheetLeads } from "@/query/db-sheet-hooks";
import { isValidISODate } from "@/util/week";

/**
 * 일별 기록 주소(/contact)를 보여 줄지 — true 면 일별 기록 화면, false 면 아무것도 안 그린다(넘기는 중).
 * 혼용 기간(belie 2026-12-07, DAILY_RECORD_TAB_OPEN)에는 누구에게나 그대로 보인다.
 * 빼는 날부터는(2026-12-06 목업 「일별 기록 탭 빼기」) DB 목록이 있는 계정을 DB 목록으로 넘긴다 —
 * ?date= 는 「오늘 활동」을 그날로 펼치는 ?day= 로. 즐겨찾기·알림·옛 링크가 그대로 산다.
 * DB 목록이 없는 기수(unsupported)와 DB 목록을 못 불러온 경우만 예전 화면을 그대로 둔다.
 */
export function useDailyRecordGate(): boolean {
  const dbSheet = useDbSheetLeads();
  const router = useGuardedRouter();
  const forward = !DAILY_RECORD_TAB_OPEN && !!dbSheet.data;
  // 한 번 못 읽었으면(DB 목록 없는 기수) 예전 화면을 붙잡아 둔다 — 화면이 열리며 같은 조회를 다시 하면
  // React Query 가 「불러오는 중」으로 되돌려, 문으로 막으면 열고 닫기를 끝없이 되풀이한다.
  const [legacy, setLegacy] = useState(false);
  if (dbSheet.error && !legacy) setLegacy(true);
  useEffect(() => {
    if (!forward) return;
    const d = new URLSearchParams(window.location.search).get("date");
    router.replace(d && isValidISODate(d) ? `/db-sheet?day=${d}` : "/db-sheet");
  }, [forward]); // eslint-disable-line react-hooks/exhaustive-deps
  if (DAILY_RECORD_TAB_OPEN) return true;
  return !forward && legacy;
}
