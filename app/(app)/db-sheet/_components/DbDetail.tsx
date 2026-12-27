import DisclosureChevron from '@/components/ui/DisclosureChevron';
import {DbContactActions} from './DbContactActions';
import './db-detail-compact.css';
import SupplierInput from './SupplierInput';
import InflowStatusCell from './InflowStatusCell';
import {CHANNEL_ORDER} from '@/types/channel';
import React,{useState,useRef,useEffect} from 'react';
import {Row,Key,columns,showsNextContact,DATE_PICKS,meetingUnregistered} from './model';
import {DatePicks} from './DatePicks';
import {DB_SHEET_AUTO_NEXT_RESULTS,type DbSheetManualStage,type DbSheetAbsence} from '@/types/db-sheet';
import {AbsenceLog} from './AbsenceLog';
import {MeetingLinkPanel} from './MeetingLinkPanel';
import {ContactPanel,ContactDraft} from './ContactPanel';
import {LocalInput,LocalTextArea} from './LocalText';
import {memoSuggestion} from '@/lib/analytics/db-sheet-memo';
import {todayKST} from '@/util/week';
import {PortalTargetContext,useTopLayerDialog} from '@/components/ui/top-layer';
import {ScanSearch} from 'lucide-react';
import ResearchDrawer from '@/components/research/ResearchDrawer';
import {queryFromRecord} from '@/lib/analytics/research';
function PanelGrip({label,value,min,max,scale=1,readValue,onChange}:{label:string;value:number;min:number;max:number;scale?:number|(()=>number);readValue?:()=>number;onChange:(n:number)=>void}){
 const start=useRef<{x:number;value:number}|null>(null);
 const apply=(n:number)=>onChange(Math.max(min,Math.min(max,n)));
 return <div className="db-panel-grip" role="separator" aria-label={label} aria-orientation="vertical" aria-valuenow={Math.round(value)} aria-valuemin={min} aria-valuemax={max} tabIndex={0} title={`${label} · 드래그로 조절`} onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();start.current={x:e.clientX,value:readValue?readValue():value};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(start.current)apply(start.current.value+(e.clientX-start.current.x)*(typeof scale==='function'?scale():scale));}} onPointerUp={e=>{start.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}} onPointerCancel={()=>{start.current=null;}} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();apply((readValue?readValue():value)+(e.key==='ArrowLeft'?-1:1)*(max<=100?2:16));}}}/>;
}
const RIGHT_DEFAULT=680,LEGACY_RIGHT_DEFAULT=560;
/** DB정보 칸 순서(2026-10-25 belie): 업체 정보 묶음, 그 아래 원본 메모, 맨 끝 날짜 셋(유입일·최초상담일·다음 연락일). */
const INFO_ORDER_BUSINESS:Key[]=['channel','supplier','company','biz','industry','sales','funds','address','owner','phone','credit','arrears'];
const INFO_ORDER_DATES:Key[]=['date','first','next'];
export function DbDetail({onStage,onAbsence,onLink,onChannel,recordOn,row,draft,onChange,onEdit,onResult,onRegister,onClose,onDelete,onRestored,onAsInfo,onInflowChange,callBar,saveFail,sending,bookMeeting=false}:{/** 예약을 보내는 중 — 미팅예약·업체정보 칸을 잠근다. */sending?:boolean;/** 이 업체 저장이 안 됐을 때의 안내 줄 — 목록 위 안내는 이 창에 가린다. */saveFail?:React.ReactNode;/** 표에서 컨택결과 「미팅예약」을 골라 열었다 — 미팅예약 칸부터 연다(2026-11-08). */bookMeeting?:boolean;/** 통화 정리(켜진 사람만) — 전화 걸기·녹음 올리기 줄. */callBar?:React.ReactNode;onStage?:(stage:DbSheetManualStage)=>Promise<unknown>;onAbsence?:(entry:DbSheetAbsence,remove?:boolean)=>Promise<unknown>;onLink?:(meetingId:string|null)=>Promise<unknown>;/** 미팅이 잡힌 DB 의 유형 바꾸기 — 미팅·일별 숫자도 함께 옮긴다. 없으면 잠금. */onChannel?:(channel:string)=>Promise<unknown>;/** 「오늘 활동」 빠진 것에서 지난 날을 보다 열었다 — 결과 기록일을 그날로 고른 채 연다. */recordOn?:string;row:Row;draft:ContactDraft;onChange:(v:ContactDraft)=>void;onEdit:(k:Key,v:string)=>void;onResult:(v:string,date:string)=>void;onRegister:()=>void;onClose:()=>void;onDelete:()=>void;onAsInfo:(v:{asReceived?:boolean;asNote?:string})=>void;onRestored?:()=>void|Promise<void>;onInflowChange?:(value:boolean)=>Promise<void>}){
 // 이 창에서 마지막에 고른 것이 미팅예약인가(book)와 고른 횟수(picks) — 다른 것을 고르면 앞서 채운 칸으로 저절로 예약하지 않는다(ContactPanel).
 const [book,setBook]=useState(bookMeeting),[picks,setPicks]=useState(0),pick=(v:boolean)=>{setBook(v);setPicks(n=>n+1);};
 // 미팅이 잡힌 DB 의 유형 바꾸기는 한 번 더 묻는다 — 미팅·실적 숫자가 새 유형으로 함께 옮겨 간다(2026-12-07, 목업 「바꾸기」).
 const [channelTo,setChannelTo]=useState<string|null>(null),[channelBusy,setChannelBusy]=useState(false),[channelError,setChannelError]=useState('');
 const channelLocked=!!row.meetingId&&!onChannel;
 const pickChannel=(v:string)=>{setChannelError('');if(row.meetingId){setChannelTo(v===row.channel?null:v);return;}onEdit("channel",v);};
 async function confirmChannel(){if(!channelTo||!onChannel)return;setChannelBusy(true);setChannelError('');try{await onChannel(channelTo);setChannelTo(null);}catch(e){setChannelError(e instanceof Error?e.message:'바꾸지 못했어요. 다시 시도해 주세요.');}finally{setChannelBusy(false);}}
 // 맞춤검색엔진 서랍(2026-11-30 belie) — 이 업체의 기록(업체정보 + DB 칸)으로 검색 칸을 채워 연다.
 const [research,setResearch]=useState(false);
 const [contact,setContact]=useState(bookMeeting||meetingUnregistered(row));
 // 미팅예약은 결과만 따로 저장하지 않는다 — 미팅예약 칸을 열고 예약 등록이 결과까지 함께 저장한다(2026-11-08 belie).
 const pickResult=(v:string,date:string)=>{if(v==='컨택진행'&&!row.meetingId){pick(true);setContact(true);return;}pick(false);onResult(v,date);};
 const contactPane=useRef<HTMLElement>(null);
 // 폰(699px 이하)은 업체정보가 DB정보 아래에 붙는다 — 「컨택내용」을 누르면 그 시작(제목 줄)까지만 내려 준다, 맨 바닥까지는 아님(2026-11-06 belie).
 useEffect(()=>{if(!contact||window.innerWidth>=700)return;const id=requestAnimationFrame(()=>contactPane.current?.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}));return()=>cancelAnimationFrame(id);},[contact]);
 const readWidth=(key:string,fallback:number,min:number,max:number)=>{try{const n=Number(localStorage.getItem(key));return n>=min&&n<=max?n:fallback;}catch{return fallback;}};
 const [preferredLeft,setPreferredLeft]=useState(()=>readWidth('db-sheet-panel-left-width',readWidth('db-sheet-panel-closed-width',640,360,1200),360,1200));
 // 업체정보(우열) 기본 680px — 560px 에서는 업체정보 확장보기가 좁아 잘렸다(2026-10-23). 예전 기본값 560 이 그대로 저장된 경우도 새 기본으로 본다.
 const [preferredRight,setPreferredRight]=useState(()=>{const saved=readWidth('db-sheet-panel-right-width',RIGHT_DEFAULT,400,680);return saved===LEGACY_RIGHT_DEFAULT?RIGHT_DEFAULT:saved;});
 const [viewport,setViewport]=useState(()=>typeof window==='undefined'?1280:window.innerWidth),[writing,setWriting]=useState(false);
 useEffect(()=>{const update=()=>setViewport(window.innerWidth);window.addEventListener('resize',update);return()=>window.removeEventListener('resize',update);},[]);
 useEffect(()=>{try{localStorage.setItem('db-sheet-panel-left-width',String(preferredLeft));localStorage.setItem('db-sheet-panel-right-width',String(preferredRight));}catch{}},[preferredLeft,preferredRight]);
 const desktop=viewport>=1024,available=Math.max(0,viewport-24);
 const right=desktop?Math.min(preferredRight,available-361):preferredRight;
 const maxLeft=desktop?available-right-1:1200,left=desktop?Math.max(360,Math.min(preferredLeft,maxLeft)):preferredLeft;
 const maxRight=desktop?Math.min(680,available-361):680;
 const changeLeft=(value:number)=>{setPreferredRight(right);setPreferredLeft(Math.round(Math.max(360,Math.min(value,maxLeft))));};
 const changeRight=(value:number)=>{const next=Math.round(Math.max(400,Math.min(value,maxRight)));const restored=left-(next-right);setPreferredLeft(Math.max(360,Math.min(1200,restored,desktop?available-next-1:1200)));setPreferredRight(next);};
 const finishClose=()=>{if(!writing)onClose();};
 // 네이티브 <dialog>.showModal()(2026-11-12 결정 4 2차): Esc·✕·바깥 누르기 = 닫기(저장 중이면 안 닫힘), 뒤 화면 inert, 닫히면 연 줄로 초점 복귀.
 // 안의 포털 팝업(공급처 목록·문서 자동입력·업체정보 편집 등)은 PortalTargetContext 로 이 dialog 안에 그려 최상단 층 위로 보인다.
 const {ref:dialogRef,panelRef:shell,host,onCancel,onClose:onDialogClose}=useTopLayerDialog<HTMLElement>({requestClose:finishClose,initialFocus:el=>el.querySelector<HTMLElement>('.db-detail-shell')});
 const downOnBackdrop=useRef(false);
 // 부재·재통화는 다음 연락일을 컨택한 다음날로 자동으로 잡는다 — 그 칸을 노랗게 보여 주고 바꿀 수 있다고 알린다(2026-10-25 belie).
 const autoNext=DB_SHEET_AUTO_NEXT_RESULTS.includes(row.result);

 const infoField=(c:(typeof columns)[number])=><label key={c.key} className={`${c.key==='supplier'?'db-fill-row':''} ${c.key==='next'&&autoNext?'db-next-auto':''}`}>{c.key==='first'||c.key==='next'?<span className="db-date-head">{c.label}<DatePicks picks={DATE_PICKS[c.key]} value={row[c.key]} label={c.label} onPick={v=>onEdit(c.key,v)} onClear={c.key==='first'?()=>onEdit('first',''):undefined}/></span>:c.key==='date'?<span className="db-date-head">{c.label}</span>:c.label}{c.key==='channel'?<><select aria-label="DB정보 공급처 유형" aria-describedby={channelLocked?`db-channel-lock-${row.id}`:undefined} className="sheet-input" value={channelTo??row.channel} disabled={channelLocked||channelBusy} onChange={e=>pickChannel(e.target.value)}>{CHANNEL_ORDER.map(channel=><option key={channel}>{channel}</option>)}</select>{channelLocked&&<small id={`db-channel-lock-${row.id}`} className="db-lock-hint">🔒 미팅이 잡혀 있어 유형을 바꿀 수 없어요</small>}{channelTo&&<span role="group" aria-label="유형 바꾸기 확인" className="db-memo-suggest"><span className="break-keep">미팅도 함께 옮겨요 · <b className="whitespace-nowrap">{row.channel} → {channelTo}</b></span><span className="flex gap-1.5"><button type="button" className="sheet-btn" disabled={channelBusy} onClick={()=>void confirmChannel()}>{channelBusy?'바꾸는 중…':'바꾸기'}</button><button type="button" className="sheet-btn" disabled={channelBusy} onClick={()=>{setChannelTo(null);setChannelError('');}}>취소</button></span>{channelError&&<small role="alert" className="sheet-error">{channelError}</small>}</span>}</>:c.key==='supplier'?<SupplierInput aria-label="DB정보 공급처" className="sheet-input" value={row.supplier} onValueChange={v=>onEdit("supplier",v)}/>:c.key==='date'||c.key==='next'||c.key==='first'?<input aria-label={`DB정보 ${c.label}`} type={c.key==='date'||c.key==='next'||c.key==='first'?'date':'text'} className="sheet-input" value={row[c.key]} onInput={e=>onEdit(c.key,e.currentTarget.value)} onChange={e=>onEdit(c.key,e.target.value)}/>:<LocalInput aria-label={`DB정보 ${c.label}`} type="text" className="sheet-input" value={row[c.key]??''} onCommit={v=>onEdit(c.key,v)}/>}{c.key==='next'&&autoNext&&<small className="db-next-hint" role="status">{row.next?'다음날 자동 입력':'날짜를 정해 주세요'}</small>}</label>;
 // 메모에 적힌 부재·컨택결과 제안(2026-10-26 belie) — 기록은 누를 때만.
 const memo=memoSuggestion(row,todayKST());
 return <dialog ref={dialogRef} className="sheet-overlay sheet-detail-overlay top-layer-plain" aria-modal="true" aria-label="DB정보" onCancel={onCancel} onClose={onDialogClose} onPointerDown={e=>{downOnBackdrop.current=e.target===e.currentTarget;}} onClick={e=>{const onBackdrop=e.target===e.currentTarget&&downOnBackdrop.current;downOnBackdrop.current=false;if(onBackdrop)finishClose();}}><PortalTargetContext.Provider value={host}><section className={`db-detail-shell focus:outline-none ${contact?'with-contact':''}`} ref={shell} tabIndex={-1} style={{"--db-panel-width":`${contact?left+right+1:left}px`,"--db-left-width":`${left}px`,"--db-right-width":`${right}px`} as React.CSSProperties}>
  <div className="db-outer-grip"><PanelGrip label="좌열 왼쪽 바깥 테두리 너비 조절" value={left} readValue={()=>left} min={360} max={maxLeft} scale={-1} onChange={changeLeft}/></div>
  <header className="db-detail-header"><div><span className="sheet-eyebrow">DB정보</span><div className="db-detail-title"><h2>{row.company}</h2><button type="button" className="sheet-text-btn db-research-btn" onClick={()=>setResearch(true)}><ScanSearch size={15} strokeWidth={1.75} aria-hidden="true"/>사전조사</button></div></div><button className="sheet-text-btn db-width-toggle" disabled={maxLeft<=440} onClick={()=>changeLeft(left<=440?640:440)}>{left<=440?"기본 너비":"좁게 보기"}</button>{/* 유입 반영은 닫기 바로 왼쪽, 세로선으로 구분(2026-11-01 belie). */}<div className="db-title-inflow"><span>유입 반영</span><InflowStatusCell row={row} onToggle={onInflowChange} onPendingChange={setWriting}/></div><button className="sheet-btn" disabled={writing} aria-label="DB정보 닫기" onClick={finishClose}>✕</button></header>{saveFail}
  <div className="db-detail-columns"><section className="db-info-pane">{<button className="plan-jump" type="button" onClick={e=>{const m=e.currentTarget.closest('.db-detail-columns')?.querySelector('.db-contact-bottom');m?.scrollIntoView({block:'center',behavior:'instant'});m?.querySelector('textarea')?.focus({preventScroll:true})}}>{row.company} · 통화 결과 기록 ↓</button>}
   {/* 칸 순서(2026-10-25·26 belie 확정): 공급처 → 사업자 → 매출·필요자금·주소 → 대표자 → 체납 → 원본 메모 → 날짜 셋(강조, 유입 › 최초상담 › 다음 연락) → 컨택결과 묶음. */}
   <div className="db-info-fields">{INFO_ORDER_BUSINESS.map(k=>columns.find(c=>c.key===k)!).map(infoField)}</div>
   {row.memo&&<details className="db-previous-notes"><summary>받은 DB의 원본 메모 보기</summary><p>{row.memo}</p></details>}
   <div className="db-info-fields db-info-dates">{INFO_ORDER_DATES.filter(k=>k!=='next'||showsNextContact(row.result)).map(k=>columns.find(c=>c.key===k)!).map(infoField)}</div>
   {/* 날짜 아래(2026-10-26 belie): 상담메모 → 부재 기록 → 컨택결과 묶음(결과·컨택내용 →·장기관리·진행종료) → 따로 잡은 미팅. 「컨택내용」 제목·컨택일 칸은 없앰(최초상담일과 겹침). */}
   <div className="db-contact-bottom">{callBar}<label className="db-note-label db-contact-memo">상담메모<LocalTextArea aria-label="상담메모" className="sheet-input" rows={2} placeholder="통화 내용·요청사항" value={draft.note} onCommit={note=>onChange({...draft,note})}/></label>{onAbsence&&row.result==='부재'&&<AbsenceLog row={row} onAbsence={onAbsence} suggested={memo.absenceDates}/>}<DbContactActions recordOn={recordOn} suggestion={memo.result} onNext={v=>onEdit('next',v)} row={row} contact={contact} onResult={pickResult} onAsInfo={onAsInfo} onToggleContact={()=>setContact(!contact)} onStage={onStage&&(v=>{if(v!=='DB컨택중')pick(false);return onStage(v);})}/>{onLink&&<MeetingLinkPanel row={row} onLink={onLink}/>}</div>
   <div className="db-detail-bottom-actions"><button className="sheet-text-btn dbs-delete" onClick={()=>{pick(false);onDelete();}}>삭제</button></div>
  </section>{contact&&<div className="db-split-grip"><PanelGrip label="우열 중앙 경계 너비 조절" value={right} readValue={()=>right} min={400} max={maxRight} scale={-1} onChange={changeRight}/></div>}{contact&&<section ref={contactPane} id="db-contact-pane" className="db-contact-pane"><div className="db-contact-header"><div><h3>업체정보 · 미팅예약</h3></div><button className="sheet-text-btn" onClick={()=>setContact(false)}>접기 <DisclosureChevron open /></button></div><ContactPanel onRestored={onRestored} onMeetingSaved={()=>{void onRestored?.();}} showContact={false} onCompany={v=>onEdit("company",v)} row={row} draft={draft} onChange={onChange} onResult={pickResult} onRegister={onRegister} book={book} picks={picks} sending={sending}/></section>}</div>
 </section>{research&&<ResearchDrawer initial={queryFromRecord(row.company,draft.ci,row)} onClose={()=>setResearch(false)}/>}</PortalTargetContext.Provider></dialog>;
}
