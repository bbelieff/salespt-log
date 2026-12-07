import {useState} from 'react';
import {ChevronRight,MessageSquare} from 'lucide-react';
import {addDays,todayKST} from '@/util/week';
import {outcomes,outcomeLabel,type Row} from './model';
import {DAILY_CONTACT_LABEL,type DbSheetManualStage} from '@/types/db-sheet';
import {StageControls} from './StageControls';
import type {MemoSuggestion} from '@/lib/analytics/db-sheet-memo';


/**
 * 컨택결과 묶음(2026-10-26 belie): 결과 드롭다운·컨택내용 버튼(오른쪽 칸을 여는 → 화살표) → 장기관리·진행종료. DB정보 맨 아래(날짜·상담메모·부재 기록 다음).
 * 결과는 기본 오늘 날짜로 기록한다 — 예전 「컨택일」 칸(마지막 통화일이 남아 있던 값)으로 기록하면 다른 날 고친 결과가
 * 그 옛날 기록을 덮었다. date 는 하위 호환용으로만 받고 쓰지 않는다.
 * 기록일 칩(2026-12-06 목업, 일별 기록 탭을 뺀 대신): 오늘·어제·그제 중 골라 늦게 적는 결과도 그날로 센다.
 * 「오늘 활동」에서 지난 날을 보다 열면(recordOn) 그날이 골라진 채 열린다.
 */
const noon=(iso:string)=>new Date(`${iso}T12:00:00+09:00`);
const shift=(iso:string,n:number)=>addDays(noon(iso),n).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
const short=(iso:string)=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short'}).format(noon(iso));
/** 고를 수 있는 기록일 — 오늘·어제·그제, 그리고 그보다 앞선 recordOn(이번 주 안). */
function recordDays(today:string,recordOn?:string):{iso:string;label:string}[]{
 const days=[{iso:today,label:'오늘'},{iso:shift(today,-1),label:'어제'},{iso:shift(today,-2),label:'그제'}];
 if(recordOn&&recordOn<shift(today,-2)&&recordOn>=shift(today,-6))days.push({iso:recordOn,label:short(recordOn)});
 return days;
}
export function DbContactActions({row,contact,onResult,onAsInfo,onToggleContact,onStage,onNext,suggestion,recordOn}:{
 row:Row;date?:string;contact:boolean;onResult:(value:string,date:string)=>void;onStage?:(stage:DbSheetManualStage)=>Promise<unknown>;
 onAsInfo:(value:{asReceived?:boolean;asNote?:string})=>void;onToggleContact:()=>void;
 /** 장기관리 다음 연락일 1·3·6개월 뒤(StageControls). */
 onNext?:(iso:string)=>void;
 /** 메모로 본 컨택결과 제안(2026-10-26 belie 「제안만 보여 주기」) — 누를 때만 기록. 아직 결과가 없을 때만 보인다. */
 suggestion?:MemoSuggestion["result"];
 /** 처음 골라 둘 기록일(「오늘 활동」에서 연 날). */
 recordOn?:string;
}){
 const today=todayKST(),days=recordDays(today,recordOn);
 const [when,setWhen]=useState(()=>days.some(d=>d.iso===recordOn)?recordOn!:today);
 return <section className="db-contact-actions">
  <div className="db-contact-action-row">
   <label>컨택결과<select aria-label="DB정보 컨택결과" className="sheet-input" value={row.result} onChange={e=>onResult(e.target.value,when)}>
    {outcomes.map(value=><option key={value} value={value}>{outcomeLabel(value,row.recording?.activities!==false)}</option>)}
   </select></label>
   <button type="button" className="db-contact-open" aria-expanded={contact} aria-controls="db-contact-pane" onClick={onToggleContact}>
    <MessageSquare size={15}/><span>컨택내용</span><ChevronRight size={15} aria-hidden="true" className={contact?'db-contact-open-on':''}/>
   </button>
  </div>
  {suggestion&&row.result==='미컨택'&&<p className="db-memo-suggest"><span>메모로 보면 <b>{suggestion.value}</b>{suggestion.date!==todayKST()?` · ${suggestion.date.slice(5).replace('-','/')}`:''}</span><button type="button" className="sheet-btn" title={suggestion.cue} onClick={()=>onResult(suggestion.value,suggestion.date)}>이 결과로 기록</button></p>}
  <div role="group" aria-label="결과 기록일" className="db-record-day">
   <span>기록일</span>
   {days.map(d=><button key={d.iso} type="button" aria-pressed={when===d.iso} title={short(d.iso)} onClick={()=>setWhen(d.iso)}>{d.label}</button>)}
   <small className="db-contact-count">업체별 하루 1건 · 기존 기록 유지</small>
  </div>
  {onStage&&<StageControls row={row} onStage={onStage} onNext={onNext}/>}
  {row.result==='AS예정'&&<div className="db-as-box">
   <div><strong>AS 확인</strong><span>{DAILY_CONTACT_LABEL} 집계 제외</span></div>
   <label className="db-as-check"><input aria-label="AS 받았어요" type="checkbox" checked={!!row.asReceived} onChange={e=>onAsInfo({asReceived:e.target.checked})}/>{row.asReceived?'AS 받았어요':'AS 받으면 체크하세요'}</label>
   <textarea aria-label="AS 메모" className="sheet-input" placeholder="요청 내용 · 받은 내용" rows={2} maxLength={20000} value={row.asNote??''} onChange={e=>onAsInfo({asNote:e.target.value})}/>
  </div>}
 </section>;
}
