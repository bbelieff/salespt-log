"use client";
/**
 * 미팅 삭제 확인(컨택·일정·캘린더·대시보드 공용). 함께 사라지는 것을 먼저 보여 준다 — 실무/수납 계약, 이어서 잡은 미팅, 되살릴 수 있는지.
 * 결과 없는 예약은 「날짜·시간만 바꾸기」를 먼저 권한다(지우고 다시 잡으면 일정 변경 이력이 끊긴다).
 *  - request(meeting, { reschedule }) — reschedule 을 넘긴 화면(일정·계약 탭 미팅 창)은 그 자리에서 「변경」을 고른다.
 *    안 넘기면 일정·계약 탭의 그 미팅 창으로 보낸다(「변경」이 골라진 채로).
 *  - ask(...) — 같은 자리에 띄우는 일반 확인(추가 미팅 지우기 등, use-meeting-confirm).
 * element 하나에 두 창이 다 들어 있어 쓰는 화면은 지금처럼 element 만 그리면 된다.
 */
import {useState,useRef,useEffect} from "react";
import type {Route} from "next";
import {useRouter} from "next/navigation";
import type {Meeting} from "@/types";
import {formatWon} from "@/lib/format/money";
import {useGuardedNav} from "@/components/DirtyGuard";
import MeetingSafetyDialog from "./MeetingSafetyDialog";
import {useMeetingConfirm} from "./use-meeting-confirm";
export function meetingScheduleUrl(meeting:{id:string;미팅날짜:string}){return `/schedule?date=${encodeURIComponent(meeting.미팅날짜)}&focus=${encodeURIComponent(meeting.id)}&edit=schedule` as Route;}
/** 지운 뒤 「삭제한 미팅」에서 되살릴 수 있나 — 결과 없는 첫 예약(서버 archiveSimpleMeeting 의 빠른 판정과 같은 조건). */
const restorable=(m:Meeting)=>m.상태==="예약"&&!m.previousMeetingId&&!m.계약여부;
const BTN="min-h-11 rounded-lg border px-4 py-2 text-sm";
export function useMeetingDeleteConfirm(){
 const [target,setTarget]=useState<{meeting:Meeting;reschedule?:()=>void}|null>(null),resolver=useRef<((value:boolean)=>void)|null>(null),router=useRouter(),guarded=useGuardedNav(),generic=useMeetingConfirm();
 const finish=(value:boolean)=>{resolver.current?.(value);resolver.current=null;setTarget(null);};
 useEffect(()=>()=>{resolver.current?.(false);},[]);
 const request=(item:Meeting,opts?:{reschedule?:()=>void})=>new Promise<boolean>(resolve=>{resolver.current?.(false);resolver.current=resolve;setTarget({meeting:item,reschedule:opts?.reschedule});});
 const reschedule=()=>{if(!target)return;const {meeting,reschedule:here}=target;finish(false);if(here)here();else guarded(()=>router.push(meetingScheduleUrl(meeting)));};
 const m=target?.meeting;
 const element=m?<MeetingSafetyDialog title="미팅을 지울까요?" onClose={()=>finish(false)}>
  <p className="mb-3 text-sm text-slate-600"><b className="text-slate-900">{m.업체명}</b> · {m.미팅날짜} {m.미팅시간}</p>
  {m.상태==="계약"&&<p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">실무/수납의 계약{m.수임비>0?`(${formatWon(m.수임비)})`:""}도 함께 지워져요.</p>}
  <p className="mb-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">예약 집계·캘린더에서 빠지고, 유입·컨택 기록은 남아요.<br/>{restorable(m)?"「삭제한 미팅」에서 다시 살릴 수 있어요.":"이어서 잡은 미팅이 있으면 함께 지워지고, 다시 살릴 수 없어요."}</p>
  <div className="flex flex-wrap justify-end gap-2">
   {m.상태==="예약"&&<button type="button" className={`${BTN} mr-auto border-blue-200 font-semibold text-blue-700`} onClick={reschedule}>날짜·시간만 바꾸기</button>}
   <button type="button" className={BTN} onClick={()=>finish(false)}>돌아가기</button>
   <button type="button" className={`${BTN} border-red-200 bg-red-50 font-bold text-red-700`} onClick={()=>finish(true)}>미팅 삭제</button>
  </div>
 </MeetingSafetyDialog>:null;
 return {request,ask:generic.ask,element:<>{element}{generic.element}</>};
}
