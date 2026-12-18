/** 공통 — 나·새소식·사서함·배지·버전. 가상 수강생 1명. */
import { register } from "./mock";
import { todayISO, addDays } from "./story";

register("GET", "/api/me", () => ({
  email: "mock@example.invalid",
  cohort: "13기",
  name: "김가상",
  courseStartISO: addDays(todayISO, -38),
  graduationISO: addDays(todayISO, 46),
  spreadsheetId: "",
  feedbackFolderId: "",
  driveLinkStatus: "",
  isAdmin: false,
  sessionEmail: "mock@example.invalid",
  sessionRole: "trainee",
  impersonating: null,
}));
register("GET", "/api/whoami", () => ({ email: "mock@example.invalid", role: "trainee" }));
register("GET", "/api/announcements", () => ({ latestPr: 0, announcements: [], notices: [], updates: [], activeAnchor: null }));
register("GET", "/api/version", () => ({ version: "mock" }));
register("GET", "/api/role-view", () => ({ canStudent: true, canTrainer: false }));
register("GET", "/api/push", () => ({ available: true, viewingOther: false, subscribed: false, enabled: false }));
register("GET", "/api/push/subscriptions", () => ({ subscriptions: [] }));

// 휴지통 — 지운 기록 3줄(가상).
const trashAt = (d: number) => `${addDays(todayISO, d)}T09:30:00+09:00`;
register("GET", "/api/trash", () => ({
  canRestore: true,
  items: [
    { kind: "meeting", id: "t-m1", name: "가온테크", detail: `${addDays(todayISO, -3)} 15:00 미팅`, deletedAt: trashAt(-2) },
    { kind: "todo", id: "t-t1", name: "누리상사", detail: "사업자등록증 받기", deletedAt: trashAt(-1) },
    { kind: "lead", id: "t-l1", name: "다솜푸드", detail: "010-0000-0000", deletedAt: trashAt(0) },
  ],
}));
register("POST", "/api/trash", () => ({ restored: 1, failed: [] }));
