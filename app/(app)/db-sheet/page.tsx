"use client";
import QueryDots from "@/components/ui/QueryDots";
import { stretchFilter } from "@/components/ui/click-motion";
import DisclosureChevron from '@/components/ui/DisclosureChevron';
import {DirectInputDialog} from './_components/DirectInputDialog';
import {RecordingDialog} from './_components/RecordingDialog';
import SupplierFilter from './_components/SupplierFilter';
import {SupplierOptions} from './_components/SupplierInput';
import ImportResultNotice from './_components/ImportResultNotice';
import React,{useState,useEffect,useRef,useMemo} from 'react';
import {useGuardedRouter} from '@/components/DirtyGuard';
import TopHeader from '@/components/TopHeader';
import DbManagementTabs,{useMissingPurchase} from '@/components/DbManagementTabs';
import PageContainer from '@/components/PageContainer';
import FirstStepTourOffer from '@/components/onboarding/FirstStepTourOffer';
import {useMe} from '@/query/me-hook';
import {InflowPeriod} from './_components/InflowPeriod';
import {inflowPeriodBounds,type InflowPeriodId} from './_components/inflow-period';
import {todayKST} from '@/util/week';
import {CHANNEL_ORDER} from '@/types/channel';
import {Row,Key,columns,defaults,blank,formatPhone} from './_components/model';
import {callFilePhone,recordedAt,type CallImportChannel} from './_components/call-import';
import {Grid} from './_components/Grid';
import {CallHourToast} from './_components/CallHour';
import {ImportDialog} from './_components/ImportDialog';
import {DbDetail} from './_components/DbDetail';
import {SaveFailNotice} from './_components/SaveFailNotice';
import {useDbSheet} from './_components/use-db-sheet';
import {useCallUi} from './_components/CallUi';
import {TodayActivity} from './_components/TodayActivity';
import {SupplierSummary} from './_components/SupplierSummary';
import {BulkBar,TrashNoticeBar,bulkOutcomeText} from './_components/BulkBar';
import {TrashDialog} from './_components/TrashDialog';
import {BulkSupplierDialog} from './_components/BulkSupplierDialog';
import {restoreVisibleColumns} from './_components/visible-columns';
import MobileViewOptions from './_components/MobileViewOptions';
import MobileFilterMenu from './_components/MobileFilterMenu';
import {Factory,Plus,SlidersHorizontal,Trash2} from 'lucide-react';
import {STATUS_FILTERS,filterDbSheetRows,hasStatusRestriction,toggleStatusFilter,type StatusFilterId} from './_components/status-filter';
import './db-sheet.css';
import './recording.css';
import './compact.css';
import './bulk.css';
import './absence-link.css';
import './feed.css';
import {FeedBar} from './_components/FeedBar';
import {FeedInflowDialog} from './_components/FeedInflowDialog';
import {useDbSheetFeeds,type FeedAction} from './_components/feed-client';
/** DB 목록이 먼저 보이도록 기본은 접힘. 공급처 바로가기 진입에서만 펼친다. */
// 탭 이동 동안만 유지한다. 브라우저 저장소나 URL에 검색어를 남기지 않는다.
type ListMemory = {accountKey:string; search:string; selectedSuppliers:string[]; selectedStatuses:StatusFilterId[];
 period:InflowPeriodId; from:string; to:string; top:number};
let lastList: ListMemory | undefined;

export default function DbSheetPage(){
 const router=useGuardedRouter(),data=useDbSheet(),rows=data.leads,me=useMe();
 // 3STEP 에서 DB생산이 DB관리 탭으로 들어가 — 다들 자주 누르는 「＋ DB 추가」 바로 옆에 입구를 둔다(2026-12-07 belie). 구매 기록 빈 공급처 수는 탭 배지와 같은 수.
 const missingBuy=useMissingPurchase();
 // DB 전환 전 기수는 DB 목록이 없다 — STEP 2 DB관리를 누르면 일별 기록으로 바로 보낸다(2026-11-07).
 useEffect(()=>{if(data.errorCode==='unsupported')router.replace('/contact');},[data.errorCode]);// eslint-disable-line react-hooks/exhaustive-deps
 const callUi=useCallUi(rows,data.reload);
 // 정리 기다리는 통화만 모아 보기(2026-11-07) — 다른 필터 위에 한 겹 더.
 const [callsOnly,setCallsOnly]=useState(false);
 // 연결한 DB 시트(2026-11-06): 07~21시 매시간 새 DB가 유입 「반영 안 함」으로 들어오고, 열 때 팝업으로 반영할지 묻는다.
 const feedState=useDbSheetFeeds(),[importUrl,setImportUrl]=useState(''),[inflowLater,setInflowLater]=useState(false);
 const pendingFeedIds=new Set(feedState.feeds.flatMap(f=>f.pendingInflow)),pendingFeedRows=rows.filter(r=>pendingFeedIds.has(r.id));
 async function feedAct(body:FeedAction){const out=await feedState.act(body);if(body.action==='check')await data.reload();return out;}
 const sizingRows=useMemo(()=>rows.map(r=>({...r,memo:r.contact.note.split(/\r?\n/)[0]||''})),[rows]);
 const accountKey=me.isSuccess&&me.data.email?JSON.stringify([me.data.email,me.data.cohort,me.data.spreadsheetId]):'';
 const [period,setPeriod]=useState<InflowPeriodId>('all');
 const [mounted,setMounted]=useState(false),[draft,setDraft]=useState<Row|null>(null);
 const [visible,setVisible]=useState<Key[]>(defaults);
 const [settings,setSettings]=useState(false),[importing,setImporting]=useState(false),[search,setSearch]=useState(''),[selectedSuppliers,setSelectedSuppliers]=useState<string[]>([]),[from,setFrom]=useState(''),[to,setTo]=useState(''),[selectedStatuses,setSelectedStatuses]=useState<StatusFilterId[]>([]),[detail,setDetail]=useState(''),[bookFor,setBookFor]=useState('');
 const [mobile,setMobile]=useState(false),[optionsOpen,setOptionsOpen]=useState(false),[mobileToolsTarget,setMobileToolsTarget]=useState<HTMLDivElement|null>(null);
 const [mobileFilter,setMobileFilter]=useState<'date'|'status'|null>(null),dateTrigger=useRef<HTMLButtonElement>(null),statusTrigger=useRef<HTMLButtonElement>(null);
 const [restored,setRestored]=useState('');
 const restoreTop=useRef(0);
 useEffect(()=>{
  if(!accountKey||accountKey===restored)return;
  const prev=lastList?.accountKey===accountKey?lastList:undefined;
  lastList=prev;
  // 계정 조회보다 먼저 입력한 조건을 첫 조회의 기본값으로 덮지 않는다.
  if(!restored && (!prev || search || selectedSuppliers.length || selectedStatuses.length || period!=='all')){
   setRestored(accountKey);return;
  }
  setSearch(prev?.search??'');setSelectedSuppliers(prev?.selectedSuppliers??[]);setSelectedStatuses(prev?.selectedStatuses??[]);
  setPeriod(prev?.period??'all');setFrom(prev?.from??'');setTo(prev?.to??'');
  restoreTop.current=prev?.top??0;
  setRestored(accountKey);
 },[accountKey,restored,search,selectedSuppliers,selectedStatuses,period]);
 useEffect(()=>{
  if(!accountKey||accountKey!==restored)return;
  lastList={accountKey,search,selectedSuppliers,selectedStatuses,period,from,to,top:lastList?.top??0};
 },[accountKey,restored,search,selectedSuppliers,selectedStatuses,period,from,to]);
 useEffect(()=>{
  if(!restored||restored!==accountKey||data.loading||!rows.length||!restoreTop.current)return;
  const list=document.querySelector('.sheet-mobile-list, .sheet-grid.mobile-table-on');
  if(list){list.scrollTop=restoreTop.current;restoreTop.current=0;}
 },[restored,accountKey,data.loading,rows.length,mobile]);
 const [recording,setRecording]=useState<{id:string;deleting:boolean}|null>(null);
 const [trashOpen,setTrashOpen]=useState(false),[supplierOpen,setSupplierOpen]=useState(false);
 const [picked,setPicked]=useState<ReadonlySet<string>>(()=>new Set()),[bulkBusy,setBulkBusy]=useState(false),[bulkMessage,setBulkMessage]=useState('');
 const [summaryOpen,setSummaryOpen]=useState(false),listTop=useRef<HTMLSpanElement>(null);
 // ?day=<날짜> — 옛 일별 기록 주소(/contact?date=)에서 넘어왔다(2026-12-06). 「오늘 활동」을 그날로 펼친다.
 const [openDay,setOpenDay]=useState(''),[recordDay,setRecordDay]=useState('');
 useEffect(()=>{setMounted(true);const params=new URLSearchParams(window.location.search),requested=params.get('lead');if(requested)setDetail(requested);
  // ?add=<공급처 유형> — DB생산 「DB 목록에 등록」에서 왔다(2026-12-06 3STEP). 그 유형으로 직접 입력을 바로 연다.
  // ?day= 와 함께 오면 입력 창 날짜를 그날로(직접생산 생산기간 채우기), 아니면 「오늘 활동」을 그날로 펼친다.
  const dayParam=params.get('day'),day=dayParam&&/^\d{4}-\d{2}-\d{2}$/.test(dayParam)&&dayParam<=todayKST()?dayParam:'';
  const add=params.get('add');if(add&&(CHANNEL_ORDER as readonly string[]).includes(add))setDraft({...blank(),date:day||todayKST(),channel:add});else if(day)setOpenDay(day);
  if(params.get('view')==='suppliers')setSummaryOpen(true);document.body.classList.add('db-sheet-route');try{const keys=restoreVisibleColumns(key=>localStorage.getItem(key));if(keys)setVisible(keys);}catch{}return()=>document.body.classList.remove('db-sheet-route');},[]);
 useEffect(()=>{if(mounted)localStorage.setItem('db-sheet-v7-columns',JSON.stringify(visible));},[visible,mounted]);
 useEffect(()=>{const mq=window.matchMedia('(max-width:1023px)');const change=()=>{setMobile(mq.matches);if(!mq.matches){setOptionsOpen(false);setMobileFilter(null);}};change();if(mq.matches&&new URLSearchParams(window.location.search).get('view')==='suppliers')setOptionsOpen(true);mq.addEventListener('change',change);return()=>mq.removeEventListener('change',change);},[]);
 const range=inflowPeriodBounds(period,from,to),rangeFrom=range?.[0]??'',rangeTo=range?.[1]??'';
 const filtered=filterDbSheetRows(rows,{search,selectedSuppliers,from:rangeFrom,to:rangeTo,selectedStatuses});
 const shownIds=new Set(filtered.map(r=>r.id)),chosen=new Set([...picked].filter(id=>shownIds.has(id)));
 const selected=rows.find(r=>r.id===detail),statusRestricted=hasStatusRestriction(selectedStatuses),activeFilters=!!(search||selectedSuppliers.length||period!=='all'||selectedStatuses.length);
 // DB정보가 열려 있으면 그 안의 「부재 기록」이 대신한다 — 창 뒤에 눌리지 않는 건 시각 알림을 남기지 않는다.
 useEffect(()=>{if(selected&&data.called)data.clearCalled();},[selected,data.called]);// eslint-disable-line react-hooks/exhaustive-deps
 const suppliers=[...new Set(rows.map(r=>r.supplier))];
 const restricted=!!(search||rangeFrom||rangeTo||statusRestricted||(selectedSuppliers.length&&suppliers.some(value=>!selectedSuppliers.includes(value))));
 async function changeInflow(id:string,value:boolean){const impact=await data.inflowPreview(id,value);if(impact.blockedReason)throw new Error(impact.blockedReason);await data.configureInflow(id,value);}
 function toggleSummary(open:boolean){setSummaryOpen(open);}
 function pick(ids:string[],checked:boolean){setBulkMessage('');setPicked(current=>{const next=new Set(current);for(const id of ids){if(checked)next.add(id);else next.delete(id);}return next;});}
 // 보이는(필터에 걸린) 줄 중 체크한 것만 바꾼다 — 숨은 줄이 몰래 바뀌지 않게.
 async function bulkInflow(value:boolean){setBulkBusy(true);setBulkMessage('');try{const out=await data.bulkInflow([...chosen],value);setBulkMessage(bulkOutcomeText(value?'유입 반영':'유입 미반영',out));}finally{setBulkBusy(false);}}
 async function bulkSupplier(patch:{channel?:string;supplier?:string}){setBulkBusy(true);setBulkMessage('');try{const out=await data.bulkSupplier([...chosen],patch);setBulkMessage(bulkOutcomeText('공급처 변경',out));}finally{setBulkBusy(false);}}
 async function bulkDelete(){setBulkBusy(true);setBulkMessage('');try{const ids=[...chosen];const out=await data.scheduleDelete(ids);setPicked(current=>new Set([...current].filter(id=>!ids.includes(id)||out.blocked.some(b=>b.id===id))));if(out.blocked.length)setBulkMessage(bulkOutcomeText('삭제',out));}finally{setBulkBusy(false);}}
 // 「＋ DB 추가」에 녹음·받아쓴 글을 놓으면(2026-11-07 belie): 목록에 없는 번호면 DB 줄을 먼저 만들고(유입일 = 녹음한 날), 그 줄에 통화를 올려 정리한다.
 async function callImport(file:File,channel:CallImportChannel|null,existingId:string|null){const when=recordedAt(file);let leadId=existingId;if(!leadId){if(!channel)throw new Error('어디서 온 DB인지 골라 주세요.');const row:Row={...blank(),date:when.date,channel,supplier:channel,phone:formatPhone(callFilePhone(file.name)),recording:{inflow:true,activities:true}};await data.add([row],row.id);leadId=row.id;}await callUi.uploadFile(leadId,file,when.calledAt);setImporting(false);setImportUrl('');}
 function resetFilters(){setSearch('');setSelectedSuppliers([]);setFrom('');setTo('');setPeriod('all');setSelectedStatuses([]);}
 // 공급처 줄은 같은 다중선택에 더하거나 뺀다. 합계는 전체 선택을 해제한다. 모바일은 요약 아래로 밀려난 목록 첫 줄로 내려 준다.
 function pickSupplier(value:string){setSelectedSuppliers(current=>value?(current.includes(value)?current.filter(item=>item!==value):[...current,value]):[]);if(value&&window.matchMedia?.('(max-width: 1023px)').matches)listTop.current?.scrollIntoView({block:'start'});}
 if(!mounted)return null;
 const tableTools=<div className="sheet-table-tools">
   <button className={`sheet-btn${summaryOpen?' is-on':''}`} aria-expanded={summaryOpen} aria-controls="db-supplier-summary" onClick={()=>toggleSummary(!summaryOpen)}><span className="app-header-pill sheet-toolbar-pill">공급처별 성과 <DisclosureChevron open={summaryOpen} /></span></button>
   <button className={`sheet-btn${settings?' is-on':''}`} aria-expanded={settings} aria-controls="db-visible-fields" onClick={()=>setSettings(!settings)}><span className="app-header-pill sheet-toolbar-pill">보여줄 항목 <DisclosureChevron open={settings} /></span></button>
  </div>;
 const statusText=data.loading?'불러오는 중…':data.pending?'저장중..':data.failed.length?'저장 안 됨':data.error?'오류':'저장됨';
 const retrySave=()=>{void data.flushAll().catch(()=>{});};
 const infoLine=data.notice&&<p role="alert" className="sheet-error">{data.notice} <button type="button" className="sheet-text-btn" onClick={data.clearNotice}>닫기</button></p>;
 const summary=summaryOpen&&<SupplierSummary leads={rows} from={rangeFrom} to={rangeTo} selected="" selectedSuppliers={selectedSuppliers} loading={data.loading} error={data.error} onSelect={pickSupplier} onResetRange={()=>{setFrom('');setTo('');setPeriod('all');}} onClose={()=>toggleSummary(false)}/>;
 const dateFilter=<div className="sheet-filter-group sheet-date-group rounded-xl border border-slate-200/80 bg-slate-200/65 p-2 shadow-inner shadow-white/70">
 <InflowPeriod period={period} from={from} to={to} onPeriod={setPeriod} onFrom={setFrom} onTo={setTo}/></div>;
 const statusFilter=<div className="sheet-filter-group sheet-status-group rounded-xl border border-slate-200/80 bg-slate-200/65 p-2 shadow-inner shadow-white/70"><div className="sheet-status-filter-row">
  <span className="sheet-status-filter-label">상태</span>
  <div className="sheet-status-filter-chips" onClickCapture={stretchFilter} role="group" aria-label="DB 상태 필터">
   {STATUS_FILTERS.map(filter=>{const pressed=selectedStatuses.includes(filter.id);return <button key={filter.id} type="button" className="sheet-status-chip" aria-pressed={pressed} onClick={()=>setSelectedStatuses(current=>toggleStatusFilter(current,filter.id))}>{filter.label}</button>;})}
   <SupplierFilter options={suppliers} selected={selectedSuppliers} onChange={setSelectedSuppliers}/>
  </div>
  {restricted&&<span className="sheet-status-filter-summary" aria-live="polite">{filtered.length}건 표시</span>}
 </div></div>;
 const quickFilters=<div className="sheet-quick-filters">{dateFilter}{statusFilter}</div>;
 const columnSettings=settings&&<div id="db-visible-fields" className="sheet-column-settings"><strong>목록에서 보고 싶은 항목</strong><div>{columns.map(c=><label key={c.key}><input type="checkbox" checked={visible.includes(c.key)} onChange={e=>setVisible(e.target.checked?[...visible,c.key]:visible.filter(k=>k!==c.key))}/>{c.label}</label>)}</div><button className="sheet-text-btn" onClick={()=>{setVisible([...defaults]);window.dispatchEvent(new Event('db-sheet-reset-view'));}}>기본 항목으로 되돌리기</button></div>;
 return <SupplierOptions.Provider value={data.suppliers}><div className="db-sheet-frame has-today-activity" data-db-sheet-frame><TopHeader pageEmoji="📋" pageTitle="DB관리" pageNavigation={<DbManagementTabs current="/db-sheet"/>}/><PageContainer width="fluid" className="sheet-page px-3 py-3">
 {!data.loading&&!data.error&&<FirstStepTourOffer tour="db-add" alreadyDone={rows.length>0}/>}
 {data.error&&<div role="alert" className="rounded border border-red-300 bg-red-50 p-3 mb-2 text-sm text-red-700">{data.error} <button onClick={()=>window.location.reload()}>새로고침</button></div>}
 <SaveFailNotice failed={data.failed} name={id=>rows.find(r=>r.id===id)?.company??''} busy={data.pending>0} onRetry={retrySave}/>
 <section className="sheet-panel db-sheet-panel">
 <div className="sheet-panel-head">
  <div className="sheet-list-title"><h2><span className="sr-only">DB 목록 </span>전체<span>{rows.length}</span></h2><span aria-live="polite" className={`sheet-save-status${data.error||data.failed.length?' is-error':''}`}>{data.loading?<><span className="pc:hidden">{statusText}</span><QueryDots /></>:statusText}</span></div>
  <div className="sheet-filters">
   <input aria-label="DB 검색" className="sheet-input search" placeholder={mobile?'검색':'업체·대표자·전화번호'} value={search} onChange={e=>setSearch(e.target.value)}/>
   {mobile&&<><button ref={dateTrigger} type="button" className={`sheet-btn sheet-mobile-date-trigger${period!=='all'?' is-on':''}`} aria-label={`유입일 필터${period!=='all'?' 선택됨':''}`} aria-haspopup="dialog" aria-expanded={mobileFilter==='date'} onClick={()=>setMobileFilter(mobileFilter==='date'?null:'date')}>유입일<DisclosureChevron open={mobileFilter==='date'} /></button><button ref={statusTrigger} type="button" className={`sheet-btn sheet-mobile-status-trigger${selectedStatuses.length||selectedSuppliers.length?' is-on':''}`} aria-label={`상태 필터${selectedStatuses.length||selectedSuppliers.length?' 선택됨':''}`} aria-haspopup="dialog" aria-expanded={mobileFilter==='status'} onClick={()=>setMobileFilter(mobileFilter==='status'?null:'status')}>상태<DisclosureChevron open={mobileFilter==='status'} /></button></>}

   {!mobile&&activeFilters&&<button className="sheet-text-btn" onClick={resetFilters}>초기화</button>}
  </div>
  {!mobile&&tableTools}
  <div className="sheet-add-actions">{mobile&&<button type="button" className="sheet-btn sheet-view-options-trigger" aria-label={`설정(보기 옵션)${activeFilters?' 선택됨':''}`} title="설정(보기 옵션)" aria-haspopup="dialog" aria-expanded={optionsOpen} onClick={()=>{setMobileFilter(null);setOptionsOpen(true);}}><SlidersHorizontal size={18} strokeWidth={1.75} aria-hidden="true"/></button>}{!mobile&&<button className="sheet-btn" aria-label="휴지통" title="휴지통" onClick={()=>setTrashOpen(true)}><span className="app-header-pill sheet-toolbar-pill">휴지통</span></button>}<button type="button" className="sheet-btn sheet-make-btn" aria-label={`DB생산${missingBuy>0?` — 구매 기록 없는 공급처 ${missingBuy}곳`:''}`} title="DB생산" onClick={()=>router.push('/db')}><span className="app-header-pill sheet-toolbar-pill"><Factory size={14} strokeWidth={1.75} aria-hidden="true"/>DB생산{missingBuy>0&&<span aria-hidden="true" className="grid h-4 min-w-4 place-items-center rounded-full bg-amber-700 px-1 text-px-11 font-bold tabular-nums text-white">{missingBuy}</span>}</span></button><button className="sheet-btn primary" aria-label="DB 추가" title="DB 추가 — 엑셀·통화 녹음·직접 입력" onClick={()=>setImporting(true)}><Plus className="sheet-mobile-action-icon" size={18} strokeWidth={1.75} aria-hidden="true"/><span className="app-header-pill sheet-toolbar-pill">＋ DB 추가</span></button></div>
 </div>
 {!mobile&&<>{summary}{quickFilters}{columnSettings}</>}
 {mobile&&<MobileViewOptions open={optionsOpen} count={filtered.length} onClose={()=>setOptionsOpen(false)} onReset={resetFilters}><div ref={setMobileToolsTarget}/>{tableTools}{summary}{columnSettings}<button type="button" className="sheet-btn sheet-trash-open" onClick={()=>{setOptionsOpen(false);setTrashOpen(true);}}><Trash2 size={16} aria-hidden="true"/>휴지통</button></MobileViewOptions>}
 {mobile&&mobileFilter&&(mobileFilter==='date'?dateTrigger.current:statusTrigger.current)&&<MobileFilterMenu key={mobileFilter} title={mobileFilter==='date'?'유입일':'상태'} anchor={(mobileFilter==='date'?dateTrigger.current:statusTrigger.current)!} onClose={()=>setMobileFilter(null)}>{mobileFilter==='date'?dateFilter:statusFilter}</MobileFilterMenu>}

 <span ref={listTop} aria-hidden="true" className="block scroll-mt-app-content"/>
 {callUi.strip(callsOnly,()=>setCallsOnly(!callsOnly))}
 <FeedBar feeds={feedState.feeds} message={feedState.message} readOnly={!feedState.editable} onDismiss={()=>feedState.setMessage(null)} onAct={feedAct} onReview={f=>{setImportUrl(f.sheetUrl);setImporting(true);}}/>
 {data.deleting&&<TrashNoticeBar key={JSON.stringify(data.deleting)} deleting={data.deleting} onOpen={()=>setTrashOpen(true)} onClose={data.undoDelete}/>}
 {!selected&&infoLine}
 {data.addition&&<ImportResultNotice key={JSON.stringify(data.addition)} result={data.addition} onClose={data.clearAddition}/>}
 <Grid rememberScroll={top=>{if(lastList?.accountKey===accountKey)lastList.top=top}} sizingRows={sizingRows} mobileToolsTarget={mobile?mobileToolsTarget:undefined} rows={(callsOnly?filtered.filter(r=>callUi.pending.includes(r.id)):filtered).map(r=>({...r,memo:r.contact.note.split(/\r?\n/)[0]||''}))} visible={visible} fail={!!data.error} onDetail={id=>{setBookFor('');setRecordDay('');setDetail(id);}} onChange={(id,key,value)=>{if(key==='result'&&value==='컨택진행'&&!rows.find(r=>r.id===id)?.meetingId){setBookFor(id);setDetail(id);return;}data.edit(id,key,value);}} selected={chosen} onSelect={pick} bulkBar={<BulkBar count={chosen.size} busy={bulkBusy} message={bulkMessage} onInflow={v=>void bulkInflow(v)} onSupplier={()=>setSupplierOpen(true)} onDelete={()=>void bulkDelete()} onClear={()=>{setPicked(new Set());setBulkMessage('');}}/>} callSlot={callUi.enabled?callUi.slot:undefined} loading={data.loading} total={rows.length} onAdd={()=>setImporting(true)}/>
 </section></PageContainer></div>
 {selected&&<DbDetail key={selected.id} bookMeeting={bookFor===selected.id} sending={data.booking.includes(selected.id)} recordOn={recordDay||undefined} row={selected} saveFail={<><SaveFailNotice failed={data.failed.filter(f=>f.id===selected.id)} busy={data.pending>0} onRetry={retrySave}/>{infoLine}</>} callBar={callUi.bar(selected)} onStage={v=>data.stage(selected.id,v)} onAbsence={(entry,remove)=>data.absence(selected.id,entry,remove)} onLink={id=>data.linkMeeting(selected.id,id)} onChannel={v=>data.changeChannel(selected.id,v)} draft={selected.contact} onRestored={data.reload} onAsInfo={v=>data.asInfo(selected.id,v)} onInflowChange={value=>changeInflow(selected.id,value)} onDelete={()=>setRecording({id:selected.id,deleting:true})} onChange={v=>data.contact(selected.id,v)} onEdit={(k,v)=>data.edit(selected.id,k,v)} onResult={(v,date)=>{void data.record(selected.id,v,date).catch(()=>{});}} onRegister={()=>{void data.register(selected.id).catch(()=>{});}} onClose={()=>{void data.flush(selected.id).catch(()=>{});setDetail('');}}/>}
 {draft&&<DirectInputDialog initial={draft} rows={rows} onClose={()=>setDraft(null)} onExisting={id=>{setDraft(null);setDetail(id);}} onSave={async(row,allow)=>{await data.add([row],row.id,allow?[row.id]:[]);setDraft(null);}}/>}
 {importing&&<ImportDialog key={importUrl||'new'} accountKey={accountKey} rows={rows} initialUrl={importUrl} connected={!!importUrl} feeds={feedState.feeds} onListTrash={data.listTrash} onExisting={id=>{setImporting(false);setImportUrl('');setDetail(id);}} onClose={()=>{setImporting(false);setImportUrl('');}} onApply={async(added,allow)=>{await data.add(added,added[0]!.id,allow);setImporting(false);setImportUrl('');}} onDirect={()=>{setImporting(false);setImportUrl('');setDraft({...blank(),date:todayKST()});}} onCallFile={callUi.enabled?callImport:undefined}/>}
 {feedState.editable&&!inflowLater&&!importing&&!data.loading&&pendingFeedRows.length>0&&<FeedInflowDialog key={pendingFeedRows.map(r=>r.id).join()} rows={pendingFeedRows} onReflect={async ids=>{const out=await data.bulkInflow(ids,true);if(out.blocked.length)throw new Error(`${out.blocked.length}건은 반영하지 못했어요: ${out.blocked[0]!.reason}`);}} onAnswer={async ids=>{await feedState.act({action:'answer',ids});}} onLater={()=>setInflowLater(true)}/>}
 {recording&&rows.find(r=>r.id===recording.id)&&<RecordingDialog row={rows.find(r=>r.id===recording.id)!} deleting={recording.deleting} onClose={()=>setRecording(null)} onPreview={v=>data.recordingPreview(recording.id,v,recording.deleting)} onConfirm={async v=>{await data.configure(recording.id,v,recording.deleting);if(recording.deleting)setDetail('');}}/>}
 {trashOpen&&<TrashDialog onList={data.listTrash} onRestore={data.restoreTrash} onEmpty={data.emptyTrash} onClose={()=>setTrashOpen(false)}/>}
 {/* 오늘 활동(2026-11-07 belie → 2026-12-06 일별 기록 흡수): 하루 마감 자리 — 이번 주·빠진 것·목록 밖 숫자. 닫혀도 살짝 나와 있다. DB 전환 전 기수는 이 화면에 오지 않는다. */}
 {!data.loading&&!data.errorCode&&<TodayActivity key={openDay||'today'} rows={rows} openOn={openDay||undefined} onOpenLead={(id,day)=>{setBookFor('');setRecordDay(day);setDetail(id);}}/>}
 {callUi.layer}
 {data.called&&<CallHourToast key={`called-${data.called.id}`} company={rows.find(r=>r.id===data.called!.id)?.company||'이름 없는 업체'} hour={data.called.hour} onHour={(from,to)=>data.changeCalled(data.called!,from,to)} onClose={data.clearCalled}/>}
 {supplierOpen&&<BulkSupplierDialog count={chosen.size} suppliers={data.suppliers} onApply={bulkSupplier} onClose={()=>setSupplierOpen(false)}/>}
 </SupplierOptions.Provider>;
}
