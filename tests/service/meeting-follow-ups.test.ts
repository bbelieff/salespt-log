import { beforeEach, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({user:vi.fn(),db:vi.fn(),sheet:vi.fn(),enabled:vi.fn(),capture:vi.fn()}));
vi.mock("@/repo/users",()=>({findUserByEmail:mocks.user}));
vi.mock("@/repo/db/read-daily",()=>({readMeetingsFromDb:mocks.db}));
vi.mock("@/repo/meetings",()=>({readAllMeetings:mocks.sheet}));
vi.mock("@/repo/db/client",()=>({dbEnabled:mocks.enabled}));
vi.mock("@sentry/nextjs",()=>({captureException:mocks.capture}));
import {loadFollowUpMeetings,loadFollowUpView} from "@/service/meeting-follow-ups";
import {meeting,TODAY} from "../components/follow-ups-factories";
beforeEach(()=>{vi.resetAllMocks();mocks.user.mockResolvedValue({spreadsheetId:"synthetic",cohort:"11"});mocks.enabled.mockReturnValue(true);mocks.db.mockResolvedValue([]);mocks.sheet.mockResolvedValue([]);});
it("DB source includes old and today's pending results without writes or a lower date boundary",async()=>{
 const old=meeting({미팅날짜:"2024-01-01"}),today=meeting({미팅날짜:TODAY});
 mocks.db.mockResolvedValue([old,today,meeting({미팅날짜:"2026-10-13"}),meeting({상태:"취소"}),meeting({상태:"변경"}),meeting({미팅날짜:"bad"})]);
 expect(await loadFollowUpMeetings("synthetic@example.test",TODAY)).toEqual([old,today]);expect(mocks.sheet).not.toHaveBeenCalled();
 expect(mocks.user).toHaveBeenCalledWith("synthetic@example.test",{fresh:true});expect(mocks.db).toHaveBeenCalledWith("synthetic");
});
it("legacy cohort and disabled DB use existing read-only Sheets source",async()=>{
 mocks.user.mockResolvedValue({spreadsheetId:"synthetic",cohort:"3"});await loadFollowUpMeetings("s@example.test",TODAY);expect(mocks.db).not.toHaveBeenCalled();expect(mocks.sheet).toHaveBeenCalledWith("synthetic");
});
it("DB read failure falls back once; both failing rejects instead of returning false empty",async()=>{
 mocks.db.mockRejectedValue(new Error("db failure"));const pending=meeting();mocks.sheet.mockResolvedValue([pending]);expect(await loadFollowUpMeetings("s@example.test",TODAY)).toEqual([pending]);
 mocks.sheet.mockRejectedValue(new Error("sheet failure"));await expect(loadFollowUpMeetings("s@example.test",TODAY)).rejects.toThrow("sheet failure");
});
it("missing sheet and mismatched authorized override cannot read another tenant",async()=>{
 await expect(loadFollowUpMeetings("s@example.test",TODAY,"other-sheet")).rejects.toThrow("[no-sheet]");expect(mocks.db).not.toHaveBeenCalled();expect(mocks.sheet).not.toHaveBeenCalled();
 mocks.user.mockResolvedValue(null);await expect(loadFollowUpMeetings("s@example.test",TODAY)).rejects.toThrow("[no-sheet]");
});
it("완료·취소는 고른 날이 되면 나오고, 여기서 끝·앞날·이어 잡은 미팅이 있는 것은 빠진다",async()=>{
 const due=meeting({상태:"완료",다음할일:"답 듣기",다음날짜:TODAY}),late=meeting({상태:"취소",다음할일:"다시 연락하기",다음날짜:"2026-09-01"});
 const again=meeting({상태:"완료",다음할일:"만날 날 잡기",다음날짜:TODAY});
 // 이어 잡은 미팅이 아직 먼 날이라 목록에 안 나와도, 앞 미팅은 빠져야 한다.
 mocks.db.mockResolvedValue([due,late,again,meeting({previousMeetingId:again.id,미팅날짜:"2026-12-01"}),meeting({상태:"완료",다음할일:"",다음날짜:""}),meeting({상태:"완료",다음할일:"답 듣기",다음날짜:"2026-10-13"}),meeting({상태:"계약",다음할일:"답 듣기",다음날짜:TODAY})]);
 expect(await loadFollowUpView("s@example.test",TODAY)).toEqual({meetings:[due,late],partial:false});
});
it("DB 를 못 읽어 시트로 대신했으면 덜 왔다고 알린다. 원래 시트만 쓰는 기수는 아니다",async()=>{
 mocks.db.mockRejectedValue(new Error("db failure"));expect((await loadFollowUpView("s@example.test",TODAY)).partial).toBe(true);
 mocks.user.mockResolvedValue({spreadsheetId:"synthetic",cohort:"3"});expect((await loadFollowUpView("s@example.test",TODAY)).partial).toBe(false);
});
