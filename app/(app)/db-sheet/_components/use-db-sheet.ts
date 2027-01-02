"use client";
/**
 * DB관리시트 화면 훅 — 저장 규칙은 db-sheet-store(React 무관)에 있고, 여기서는 화면에 연결만 한다
 * (2026-10-19 구조 개선 ⑪). 반환 모양은 그대로라 화면 코드는 바뀌지 않는다.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { useDirtyEntry } from "@/components/DirtyGuard";
import { useQueryClient } from "@tanstack/react-query";
import { dbSheetCallHour } from "@/types/db-sheet";
import { hourKST, todayKST } from "@/util/week";
import { contactDraft } from "./ContactPanel";
import { sheetRequest } from "./recording-client";
import { createDbSheetStore } from "./db-sheet-store";

/** 저장 뒤 다시 불러올 다른 화면 캐시. */
const AFFECTED_QUERIES = ["day", "week", "month", "dashboard", "db-sheet", "db", "meeting-follow-ups"];

export function useDbSheet() {
  const queryClient = useQueryClient();
  const [store] = useState(() => createDbSheetStore({
    transport: sheetRequest,
    invalidate: () => Promise.all(AFFECTED_QUERIES.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
    today: todayKST,
    callHour: () => dbSheetCallHour(hourKST()),
    contactDraft,
  }));
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  // 목록을 못 불러온 것(error)은 지킬 변경이 없다 — DB 목록이 없는 기수를 일별 기록으로 보낼 때 미저장 확인을 띄우지 않는다.
  const blocking = state.failed.length > 0;
  useEffect(() => store.load(), [store]);
  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => { if (state.pending || blocking) event.preventDefault(); };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [state.pending, blocking]);
  // 삭제는 바로 휴지통으로 확정되므로(2026-10-26) 더 이상 「변경사항」이 아니다.
  useDirtyEntry("db-sheet", state.pending > 0 || blocking, store.flushAll, store.discard, "DB 목록 변경사항");
  return {
    ...state,
    clearAddition: store.clearAddition, clearNotice: store.clearNotice, clearCalled: store.clearCalled, changeCalled: store.changeCalled,
    stage: store.stage, absence: store.absence, linkMeeting: store.linkMeeting, changeChannel: store.changeChannel, bulkInflow: store.bulkInflow, scheduleDelete: store.scheduleDelete, undoDelete: store.undoDelete, commitDelete: store.commitDelete,
    bulkSupplier: store.bulkSupplier, listTrash: store.listTrash, restoreTrash: store.restoreTrash, emptyTrash: store.emptyTrash,
    edit: store.edit, asInfo: store.asInfo, contact: store.contact, record: store.record, register: store.register,
    add: store.add, flush: store.flush, flushAll: store.flushAll, recordingPreview: store.recordingPreview, configure: store.configure,
    inflowPreview: store.inflowPreview, configureInflow: store.configureInflow, reload: store.reload,
  };
}
