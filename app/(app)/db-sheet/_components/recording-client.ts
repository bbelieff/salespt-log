import type { DbSheetLead } from '@/types/db-sheet';
import { apiErrorMessage } from '@/util/api-error-message';
export type Recording = { inflow: boolean; activities: boolean };
export type RecordingImpact = { inflow:number;contacts:number;meetings:number;rows:{date:string;channel:string;inflow:number;contacts:number;meetings:number}[];blockedReason?:string };
export type DuplicateMatch = {id:string;company:string;phone:string};
export type SheetResponse = {leads:DbSheetLead[];suppliers?:string[];impact?:RecordingImpact;deletedId?:string};
export class SheetRequestError extends Error {
 constructor(message:string, public code?:string, public duplicates:DuplicateMatch[]=[],public duplicateLeadId?:string,/** 서버가 답한 상태. 없으면 답을 못 받은 것 — 서버에 들어갔는지 모른다. */public status?:number){super(message);}
}
/** 서버가 거절했다 — 그대로 다시 보내도 같다. 로그인이 풀린 것(401)은 다시 로그인하면 되니 여기 들지 않는다. */
export const refused=(e:unknown)=>e instanceof SheetRequestError&&!!e.status&&e.status<500&&e.status!==401;
export async function sheetRequest(body?:unknown):Promise<SheetResponse>{
 let response:Response,payload;
 // 인터넷이 끊겼거나 배포 중이라 JSON 이 아닌 답 — 브라우저의 영어 오류 대신 할 일을 알린다.
 try{
  response=await fetch('/api/db-sheet',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
  payload=await response.json();
 }catch{throw new SheetRequestError('서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.');}
 // 이 API 는 우리말로 답한다. 로그인 풀림·보기 전용처럼 코드로 오는 것만 쉬운 말로 바꾼다. 저장하다 로그인이 풀렸으면 새로고침 대신 새 창 — 적은 글이 이 화면에만 있다.
 if(!response.ok)throw new SheetRequestError(/[가-힣]/.test(payload.error??'')?payload.error:body&&response.status===401?'로그인이 풀렸어요. 새 창에서 로그인한 뒤 다시 저장해 주세요.':apiErrorMessage(payload,response.status),payload.code,payload.duplicates,payload.duplicateLeadId,response.status);
 return payload;
}
