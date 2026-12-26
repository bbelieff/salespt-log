import { confirmDiscard } from "@/components/ui/confirm-discard";
import DisclosureChevron from '@/components/ui/DisclosureChevron';
import React,{useEffect,useRef,useState} from 'react';
import {Upload,FileSpreadsheet,ClipboardPaste,ArrowLeft,Check,AlertCircle,X,Search,Link2,PenLine} from 'lucide-react';
import {readImportFile,IMPORT_FILE_ACCEPT} from './import-file';
import {parseGoogleSheetUrl} from '@/util/google-sheet-url';
import {apiFetch} from '@/util/api-fetch';
import {type Row,blank,duplicate,validDate,validChannel,issues,SUPPLIER_GUESS_CHANNEL} from './model';
import type {DbSheetTrashItem} from '@/types/db-sheet';
import SupplierInput from './SupplierInput';
import DateInputCustom from '@/components/ui/DateInputCustom';
import {analyzeImport as analyze,resolveImportQuestion,importFields,type ImportField,type Analysis,type Item,type Rules} from './adaptive-import';
import {loadImportRules,saveImportRules,removeImportRules} from './adaptive-import-profiles';
import {SheetRequestError,type DuplicateMatch} from './recording-client';
import {DuplicateDialog} from './DuplicateDialog';
import {CHANNEL_ORDER} from '@/types/channel';
import './adaptive-import.css';
import {connectFeed} from './feed-client';
import {CALL_AUDIO_ACCEPT} from './call-client';
import {isCallImportFile,type CallImportChannel} from './call-import';
import {CallImportStep} from './CallImportStep';


/**
 * 같은 구글시트를 매번 다시 가져와도 새 DB만 잡히게(2026-10-29 belie): 목록·휴지통에 이미 있는 업체(사업자번호·이름·전화 일치)는
 * 표·확인 칸 개수에서 빼고 「이미 있는 N건 제외」로 접어 둔다. 펼쳐서 「중복 확인 → 따로 추가」로 넣을 수는 있다.
 * 「＋ DB 추가」 하나로(2026-11-07 belie): 통화 녹음·받아쓴 글을 놓으면(onCallFile) 채널만 묻고 통화 정리로, 「직접 입력」(onDirect)은 한 건 쓰기 창으로.
 */
export function ImportDialog({rows,onClose,onApply,onExisting,onListTrash,onDirect,onCallFile,accountKey='',initialUrl='',connected=false,feeds=[]}:{rows:Row[];accountKey?:string;initialUrl?:string;connected?:boolean;feeds?:{sheetUrl:string}[];onListTrash?:()=>Promise<DbSheetTrashItem[]>;onClose:()=>void;onApply:(r:Row[],allowDuplicateIds?:string[])=>Promise<void>;onExisting:(id:string)=>void;onDirect?:()=>void;onCallFile?:(file:File,channel:CallImportChannel|null,existingId:string|null)=>Promise<void>}){
 const [callFile,setCallFile]=useState<File|null>(null);
 const [text,setText]=useState(''),[review,setReview]=useState<Analysis|null>(null),[filename,setFilename]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [supplier,setSupplier]=useState(''),[date,setDate]=useState(''),[channel,setChannel]=useState('');
 const [only,setOnly]=useState(false),[active,setActive]=useState(''),[rawOpen,setRawOpen]=useState(false),[remember,setRemember]=useState(false),[learned,setLearned]=useState(false),[pendingRules,setPendingRules]=useState<Rules|null>(null),[rules,setRules]=useState<Rules>({});
 const [allowIncomplete,setAllowIncomplete]=useState(false);
 // 노란 칸 답을 같은 열 나머지 줄에도(2026-11-10 belie 스포트라이트 시안 승인) — 기본 켬.
 const [sameColumn,setSameColumn]=useState(true);
 // 구글시트 주소로 가져오면 그 시트를 07~21시 매시간 확인해 새 DB만 넣는다(2026-11-06 belie). 기본 켬.
 const [sheetUrl,setSheetUrl]=useState(''),[follow,setFollow]=useState(true),[sheetInput,setSheetInput]=useState('');
 // 이미 연결한 시트인지(2026-11-06 belie 「연결 중이면 옆에 알려 주자」) — 주소 모양이 달라도 시트 id·탭(gid, 없으면 첫 탭 0)이 같으면 같은 시트.
 const linkedTo=(url:string)=>{const a=parseGoogleSheetUrl(url.trim());return !!a&&feeds.some(f=>{const b=parseGoogleSheetUrl(f.sheetUrl);return !!b&&b.id===a.id&&(b.gid||'0')===(a.gid||'0');});};
 const linked=connected||(!!sheetUrl&&linkedTo(sheetUrl)),inputLinked=!!sheetInput.trim()&&linkedTo(sheetInput);
 const [allowed,setAllowed]=useState<string[]>([]),[duplicateRow,setDuplicateRow]=useState<Item|null>(null),[serverDuplicate,setServerDuplicate]=useState<{id:string;matches:DuplicateMatch[]}|null>(null);
 const [trash,setTrash]=useState<Row[]>([]),[showKnown,setShowKnown]=useState(false);
 const past=[...rows,...trash];
 const listTrash=useRef(onListTrash);
 // 휴지통은 창을 열 때 한 번만 읽는다(부모가 매번 새 함수를 넘겨도 다시 부르지 않게).
 useEffect(()=>{let live=true;listTrash.current?.().then(list=>{if(live)setTrash(list.map(t=>({...blank(),id:t.id,company:t.company,owner:t.owner,phone:t.phone})));}).catch(()=>{});return()=>{live=false;};},[]);
 const dialog=useRef<HTMLElement>(null),input=useRef<HTMLInputElement>(null),request=useRef(0);
 useEffect(()=>{const before=document.activeElement as HTMLElement;dialog.current?.querySelector<HTMLButtonElement>('.ai-close')?.focus({preventScroll:true});return()=>before?.focus();},[]);
 function run(raw:string,source:string,mode:'auto'|'yes'|'no'='auto'){
  try{const base=analyze(raw,mode);let saved=base.tabular?loadImportRules(accountKey,base.signature):null;let result=base;try{if(saved&&base.header)result=analyze(raw,mode,saved);}catch{saved=null;}setPendingRules(saved&&!base.header?saved:null);result.items=result.items.map((item,i)=>({...item,selected:!duplicate(item.lead,past)&&!duplicate(item.lead,result.items.slice(0,i).map(v=>v.lead))}));
   // 양식으로 알아본 공급처(메타 광고 → 직접생산, 애드프로 → 매입DB)는 추정만 한다 — 줄에 박지 않고 공통 칸에 채워 보여 줘서 다른 유형·공급처로 바꿀 수 있게(2026-10-26 belie: 매입DB로 적었는데 직접생산으로 저장됨).
   const guess=result.items[0]?.lead.supplier||'',guessChannel=SUPPLIER_GUESS_CHANNEL[guess];
   if(guessChannel&&result.items.every(x=>x.lead.supplier===guess&&x.lead.channel===guessChannel)){result.items=result.items.map(x=>({...x,lead:{...x.lead,supplier:'',channel:''}}));setChannel(c=>c||guessChannel);setSupplier(v=>v||guess);}setReview(result);setLearned(!!saved&&base.header);setText(raw);setFilename(source);setError('');setActive('');setOnly(false);setRules(base.header?saved||{}:{});setRemember(false);setAllowed([]);setShowKnown(false);}catch(e){setError((e as Error).message);}
 }
 async function file(f?:File){if(!f)return;if(onCallFile&&!review&&isCallImportFile(f.name)){setError('');setCallFile(f);return;}const id=++request.current;setBusy(true);setError('');try{if(review){setError('다시 가져오기를 누른 뒤 파일을 선택해 주세요.');return;}const raw=await readImportFile(f);if(id===request.current){run(raw,f.name);setSheetUrl('');}}catch(e){setError((e as Error).message);}finally{if(id===request.current)setBusy(false);}}
 /** 구글시트 공유 주소면 서버가 CSV 로 내려받아 붙여넣기와 똑같이 배치한다(2026-10-24). */
 async function paste(from?:string){const source=(from??text).trim();if(!parseGoogleSheetUrl(source)){if(from!==undefined){setError('구글시트 공유 주소(https://docs.google.com/spreadsheets/…)를 넣어 주세요.');return;}run(text,'입력한 텍스트');setSheetUrl('');return;}const id=++request.current;setBusy(true);setError('');try{const res=await apiFetch('/api/db-sheet/import-url',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:source})});const body=await res.json().catch(()=>({})) as {text?:string;error?:string};if(!res.ok||!body.text)throw new Error(body.error||'구글시트를 내려받지 못했어요.');if(id===request.current){run(body.text,'구글시트');setSheetUrl(source);}}catch(e){if(id===request.current)setError((e as Error).message);}finally{if(id===request.current)setBusy(false);}}
 // 「확인 대기」에서 열면 연결한 시트 주소로 바로 배치한다.
 useEffect(()=>{if(initialUrl){setSheetInput(initialUrl);void paste(initialUrl);}// eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 function update(id:string,f:(v:Item)=>Item){setReview(prev=>prev?{...prev,items:prev.items.map(x=>x.lead.id===id?f(x):x)}:null);}
 function resolve(item:Item,qid:string,key:ImportField|'keep'){
  const q=item.questions.find(x=>x.id===qid)!;
  try{const resolved=resolveImportQuestion(item,qid,key);update(item.lead.id,()=>resolved);if(sameColumn&&q.column>=0)setReview(prev=>prev?{...prev,items:prev.items.map(x=>{if(x.lead.id===item.lead.id)return x;const o=x.questions.find(v=>v.column===q.column);if(!o)return x;try{return resolveImportQuestion(x,o.id,key);}catch{return x;}})}:null);if(q.column>=0&&review?.tabular)setRules(prev=>({...prev,[q.column]:key}));setActive('');setError('');}catch(e){setError((e as Error).message);}
 }
 const items=review?.items||[],selected=items.filter(x=>x.selected);
 const corrected=(item:Item):Row=>({...item.lead,supplier:item.lead.supplier||supplier,date:item.lead.date||date,channel:channel||item.lead.channel});
 const known=(item:Item)=>!allowed.includes(item.lead.id)&&duplicate(corrected(item),past);
 const knownCount=items.filter(known).length,visible=items.filter(x=>showKnown||x.selected||!known(x)),pending=items.filter(x=>x.selected||!known(x)).reduce((n,x)=>n+x.questions.length,0);
 const missing=(item:Item)=>{const r=corrected(item);return !validChannel(r.channel)||!r.supplier.trim()||!validDate(r.date)||!r.company&&!r.owner||(!allowIncomplete&&!!issues(r));};
 const isDuplicate=(item:Item)=>!allowed.includes(item.lead.id)&&(duplicate(corrected(item),past)||duplicate(corrected(item),items.slice(0,items.indexOf(item)).map(corrected)));
 const duplicates=items.filter(x=>isDuplicate(x)&&!known(x));
 const blocked=selected.some(x=>x.questions.length||missing(x)||isDuplicate(x));
 const required=[...new Set(selected.flatMap(x=>issues(corrected(x)).split(' · ').filter(key=>key&&(key!=='전화번호'||!allowIncomplete))))];
 const blockedReason=[selected.some(x=>x.questions.length)?'노란 칸 항목 선택':'',...required,selected.some(isDuplicate)?'중복 확인':''].filter(Boolean).join(' · ');
 const inflow=selected.filter(x=>x.inflow).length;
 // 공통 필수값 → 행별 확인 → 중복 순으로 첫 조치 안내.
 const lack=(f:(r:Row)=>boolean)=>selected.filter(x=>f(corrected(x))).length;
 const lackChannel=lack(r=>!validChannel(r.channel)),lackSupplier=lack(r=>!r.supplier.trim()),lackDate=lack(r=>!validDate(r.date));
 // 전체 후보 목록은 이름순이다. 현재 DB의 유입일을 기준으로 최근 두 곳만 고른다.
 const needsSupplier=lackSupplier>0;
 const recentSuppliers=React.useMemo(()=>{
  if(!needsSupplier)return [];
  const names=new Set<string>();
  for(const row of [...rows].sort((a,b)=>b.date.localeCompare(a.date))){
   const name=row.supplier.trim();
   if(name)names.add(name);
   if(names.size===2)break;
  }
  return [...names];
 },[needsSupplier,rows]);
 const rowPending=(x:Item)=>x.questions.length>0||missing(x),reviewCount=selected.filter(x=>x.questions.length||(missing(x)&&!isDuplicate(x))).length,dupCount=selected.filter(isDuplicate).length;
 const spot:''|'common'|'review'|'dup'=!review||connectOnlyMode()?'':lackChannel||lackSupplier||lackDate?'common':reviewCount?'review':dupCount?'dup':'';
 function connectOnlyMode(){return !!review&&!!sheetUrl&&!linked&&follow&&!selected.length;}
 const spotRef=useRef<HTMLElement|null>(null);
 useEffect(()=>{
 if(!spot)return;
 const section=spotRef.current;
 const body=section?.closest('.ai-body');
 const firstCustomer=body?.querySelector('.ai-table tbody tr');
 if(spot==='common'&&section&&body&&firstCustomer&&window.innerWidth<=767&&body.scrollTop===0){
  const area=body.getBoundingClientRect();
  const lastEdge=firstCustomer.getBoundingClientRect().bottom;
  if(lastEdge>area.bottom-8)body.scrollTop=Math.max(0,section.getBoundingClientRect().top-area.top-10);
  return
 }
 section?.scrollIntoView?.({block:'nearest'});
 },[spot]);
 const missingCommon=[lackChannel?'수집 경로':'',lackSupplier?'공급처':'',lackDate?'유입일':''].filter(Boolean).join(' · ');
 const goSpot=()=>{const el=spotRef.current;if(!el)return;el.scrollIntoView?.({block:'nearest'});const target=spot==='common'?el.querySelector<HTMLElement>('label.need :is(select,input:not([type=hidden]),button:not(:disabled),[role=combobox])'):el.querySelector<HTMLElement>('select,input,button.ai-question,button');target?.focus({preventScroll:true});target?.scrollIntoView?.({block:'nearest'});};
 const spotNote=<p className="ai-spot-note" role="status">{spot==='review'?'확인할 항목이 있는 행 '+reviewCount+'건':'중복 의심 '+dupCount+'건'}</p>;
 function choose(item:Item,checked:boolean){if(checked&&isDuplicate(item)){setDuplicateRow(item);return;}update(item.lead.id,x=>({...x,selected:checked}));}
 async function submit(allow=allowed){if(selected.some(x=>x.questions.length||missing(x)||(!allow.includes(x.lead.id)&&isDuplicate(x))))return;setBusy(true);setError('');try{await onApply(selected.map(x=>({...corrected(x),recording:{inflow:x.inflow,activities:true}})),allow);if(follow&&sheetUrl&&!linked){const first=corrected(selected[0]!);void connectFeed({url:sheetUrl,supplier:first.supplier,channel:first.channel,rules:Object.fromEntries(Object.entries(rules).map(([k,v])=>[k,String(v)]))});}if(remember&&review&&accountKey&&!saveImportRules(accountKey,review.signature,rules))setError('DB는 추가됐지만 브라우저에 양식을 기억하지 못했습니다.');}catch(e){if(e instanceof SheetRequestError&&e.code==='duplicate'&&e.duplicateLeadId)setServerDuplicate({id:e.duplicateLeadId,matches:e.duplicates});else setError((e as Error).message);}finally{setBusy(false);}}
 // 새 DB가 0건이어도 자동 확인은 연결할 수 있게(2026-11-06 belie 「이미 다 가져온 시트도 미리 연결」). 연결하는 순간 지금 줄은 「이미 본 줄」이 된다.
 const connectOnly=!!review&&!!sheetUrl&&!linked&&follow&&!selected.length;
 const feedSource=items[0]?corrected(items[0]):{supplier,channel};
 const connectReady=!!feedSource.supplier.trim()&&validChannel(feedSource.channel);
 async function connectOnlyNow(){setBusy(true);await connectFeed({url:sheetUrl,supplier:feedSource.supplier,channel:feedSource.channel,rules:Object.fromEntries(Object.entries(rules).map(([k,v])=>[k,String(v)]))},false);setBusy(false);onClose();}
 const tableRows=visible.filter(x=>!only||x.questions.length||missing(x)||isDuplicate(x));
 const eligible=tableRows.filter(x=>!isDuplicate(x));
 const marked=tableRows.filter(x=>x.selected);
 const visibleSet=new Set(tableRows),markedSet=new Set(marked),rowNumbers=new Map(items.map((item,i)=>[item,i+1]));
 const markAll=(value:boolean)=>setReview({...review!,items:items.map(x=>visibleSet.has(x)?{...x,selected:value&&!isDuplicate(x)}:x)});
 const setInflow=(value:boolean)=>setReview({...review!,items:items.map(x=>markedSet.has(x)?{...x,inflow:value}:x)});
 const close=()=>{if(confirmDiscard(!!review||!!text.trim()||!!sheetInput.trim()))onClose();};
 const start=()=>void (sheetInput.trim()?paste(sheetInput):paste());
 function trap(e:React.KeyboardEvent){if(e.key==='Escape'&&!busy&&!duplicateRow&&!serverDuplicate){e.stopPropagation();close();}if(e.key!=='Tab')return;const nodes=[...dialog.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')].filter(x=>x.offsetParent!==null).sort((a,b)=>a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);const first=nodes[0],last=nodes[nodes.length-1];if(!first){e.preventDefault();dialog.current?.focus();return;}if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){e.preventDefault();last?.focus();}else if(!e.shiftKey&&(document.activeElement===last||document.activeElement===dialog.current)){e.preventDefault();first.focus();}}
 return <><div className="sheet-overlay"><section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="adaptive-title" className={`sheet-dialog adaptive-dialog${(onCallFile||onDirect)&&(!review||callFile)?' ai-add':''}`} onKeyDown={trap}>
  <header className="ai-head"><div className="ai-heading"><span className="ai-icon" aria-hidden="true"><FileSpreadsheet size={20}/></span><div><h2 id="adaptive-title">{onCallFile||onDirect?'DB 추가':'DB 가져오기'}</h2>{!callFile&&!review&&<p>{onCallFile?'엑셀·통화 녹음·복사한 글, 무엇이든 넣으세요.':'제목행 없이도, 파일이나 복사한 내용 그대로.'}</p>}</div></div><button className="ai-close" aria-label="가져오기 닫기" disabled={busy} onClick={close}><X size={20}/></button></header>
  {callFile?<CallImportStep key={callFile.name+callFile.lastModified} file={callFile} rows={rows} onPick={()=>input.current?.click()} onCancel={()=>setCallFile(null)} onStart={async(channel,existingId)=>{await onCallFile!(callFile,channel,existingId);}}/>:<><div className="ai-body sheet-file-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files.length!==1){setError('파일은 한 번에 하나씩 가져와 주세요.');return;}void file(e.dataTransfer.files[0]);}}>
   {error&&<p role="alert" className="ai-error">{error}</p>}
   <input ref={input} type="file" aria-label="가져올 파일" className="sr-only" accept={onCallFile?`${IMPORT_FILE_ACCEPT},${CALL_AUDIO_ACCEPT},audio/*`:IMPORT_FILE_ACCEPT} onChange={e=>{void file(e.target.files?.[0]);e.target.value='';}}/>
   {!review?<><div className="ai-input-grid"><button className="ai-drop" onClick={()=>input.current?.click()} disabled={busy}><Upload size={26}/><strong>{busy?'파일 읽는 중…':'파일을 놓거나 선택하세요'}</strong><span>{onCallFile?'엑셀 · 통화 녹음 · 통화 글(TXT·PDF)':'XLSX · XLS · CSV · TXT · TSV'}</span><small>제목행이 없어도 괜찮아요 · 최대 5MB</small></button><div className="ai-paste"><label htmlFor="ai-source"><ClipboardPaste size={16}/>텍스트 붙여넣기</label><textarea id="ai-source" placeholder="복사한 고객 정보를 붙여넣으세요." value={text} onChange={e=>setText(e.target.value)} disabled={busy}/><label htmlFor="ai-sheet"><Link2 size={16}/>구글시트 연동{inputLinked&&<span className="ai-linked"><Link2 size={12} aria-hidden="true"/>자동 확인 연결 중</span>}</label><input id="ai-sheet" type="url" inputMode="url" placeholder="https://docs.google.com/spreadsheets/…" value={sheetInput} onChange={e=>setSheetInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&sheetInput.trim()&&!busy)start();}} disabled={busy}/>{inputLinked&&<small className="ai-sheet-hint">이미 07~21시 매시간 확인하는 시트예요. 새 DB만 한 번 더 가져올 수 있어요.</small>}</div></div>
{onDirect&&<button type="button" className="sheet-btn ai-direct" disabled={busy} onClick={onDirect}><PenLine size={16} aria-hidden="true"/>직접 입력</button>}</>:<>
   <div className="ai-source-bar"><span><FileSpreadsheet size={15}/>{filename}</span><span className="ai-neutral">{review.header?'제목행 인식':'첫 고객부터 모두 유지'}</span><button className="sheet-text-btn" aria-expanded={rawOpen} onClick={()=>setRawOpen(!rawOpen)}>원문·열 설정 <DisclosureChevron open={rawOpen} /></button><button className="sheet-text-btn" onClick={()=>setReview(null)}><ArrowLeft size={13}/>다시 가져오기</button></div>
   {rawOpen&&<section className="ai-raw"><label>첫 줄<select aria-label="첫 줄 처리" className="sheet-input" value={review.header?'yes':'no'} onChange={e=>run(text,filename,e.target.value as 'yes'|'no')}><option value="no">고객 정보 · 포함</option><option value="yes">제목행 · 제외</option></select></label><pre>{text}</pre>{review.tabular&&<div className="ai-column-rules">{review.headings.map((h,i)=><label key={i}>{h}<select className="sheet-input" aria-label={`${i+1}열 연결`} value={rules[i]||''} onChange={e=>{const next={...rules};if(e.target.value)next[i]=e.target.value as ImportField|'keep';else delete next[i];try{setReview(analyze(text,review.header?'yes':'no',next));setRules(next);setError('');}catch(err){setError((err as Error).message);}}}><option value="">자동 인식</option><option value="keep">원문에 보관</option>{importFields.map(f=><option key={f.key} value={f.key}>{f.label}</option>)}</select></label>)}</div>}</section>}
   <div role="group" aria-labelledby="db-common-title" ref={el=>{if(spot==='common')spotRef.current=el;}} className={`ai-common${spot==='common'?' ai-spot':''}`}><h3 id="db-common-title">공통 정보</h3><div className="ai-common-fields"><label className={lackChannel?'need':''}><span>수집 경로{lackChannel?<b>필수</b>:null}</span><select aria-label="가져오기 유형" className="sheet-input" value={channel} onChange={e=>setChannel(e.target.value)}><option value="">{lackChannel?'골라 주세요':'원문 유형 유지'}</option>{CHANNEL_ORDER.map(x=><option key={x}>{x}</option>)}</select></label><label className={lackSupplier?'need':''}><span>공급처{lackSupplier?<b>필수</b>:null}</span><SupplierInput aria-label="가져오기 공급처" className="sheet-input" value={supplier} onValueChange={setSupplier}/></label><label className={lackDate?'need':''}><span>유입일{lackDate?<b>필수</b>:null}</span><DateInputCustom compact clearable ariaLabel="빈 유입일 채우기" className="sheet-input" value={date} onChange={setDate}/></label>
    {recentSuppliers.length>0&&<div className="ai-recent-suppliers" role="group" aria-label="최근에 쓴 공급처">
     <span>최근에 쓴 공급처</span>
     {recentSuppliers.map(name=><button type="button" key={name} disabled={busy} onClick={e=>{
      const dialog=e.currentTarget.closest('.adaptive-dialog');
      setSupplier(name);
      if(e.detail===0)requestAnimationFrame(()=>dialog?.querySelector<HTMLElement>('.ai-footer .ai-go-spot, .ai-footer .primary:enabled')?.focus({preventScroll:true}));
     }}>{name}</button>)}
    </div>}
   </div></div>
   <div className="ai-summary"><strong>{knownCount?`새 DB ${items.length-knownCount}건`:`고객 정보 ${items.length}건`}</strong>{knownCount>0&&<span className="ai-neutral">이미 있는 {knownCount}건 제외 <button className="sheet-text-btn" aria-pressed={showKnown} onClick={()=>setShowKnown(!showKnown)}>{showKnown?'숨기기':'보기'}</button></span>}<span role="status" className="db-ready" aria-atomic="true">{!selected.length?(!connectOnly&&visible.length>0?'추가할 고객을 선택해 주세요.':''):!blocked?<span className="ai-good"><Check size={14} aria-hidden="true"/>{selected.length===visible.length?'모두 확인됨':'선택한 고객 확인 완료'}</span>:null}</span>{duplicates.length>0&&spot!=='dup'&&<span className="ai-warning">중복 의심 {duplicates.length}건</span>}{(items.length>1||only)&&<button type="button" aria-pressed={only} className={`ai-only ${only?'on':''}`} onClick={()=>setOnly(!only)}><Search size={13}/>확인 필요한 항목만</button>}</div>
   {pendingRules&&<details className="ai-raw ai-saved-rules"><summary>기억한 열 연결 확인</summary><p>제목행이 없어 열 순서가 바뀌었을 수 있어요. 이번 값과 맞는지 확인하세요.</p><ul>{Object.entries(pendingRules).map(([column,field])=><li key={column}>{Number(column)+1}열 → {field==='keep'?'원문 보관':importFields.find(f=>f.key===field)?.label}: <strong>{review.items[0]?.raw[Number(column)]||'빈칸'}</strong></li>)}</ul><button className="sheet-btn" onClick={()=>{try{const next=analyze(text,'no',pendingRules);next.items=next.items.map((item,i)=>({...item,selected:!duplicate(item.lead,past)&&!duplicate(item.lead,next.items.slice(0,i).map(v=>v.lead))}));setReview(next);setRules(pendingRules);setPendingRules(null);setLearned(true);setError('');}catch(e){setError((e as Error).message);}}}>이 연결로 배치</button><button className="sheet-text-btn" onClick={()=>{setPendingRules(null);removeImportRules(accountKey,review.signature);}}>기억한 연결 지우기</button></details>}
   {learned&&<p className="ai-learned"><Check size={14}/>기억한 양식을 적용했어요 <button onClick={()=>{removeImportRules(accountKey,review.signature);run(text,filename,review.header?'yes':'no');}}>사용 안 함</button></p>}
   <div ref={el=>{if(spot==='review'||spot==='dup')spotRef.current=el;}} className={`ai-table-zone${spot==='review'||spot==='dup'?' ai-spot':''}`}>{(spot==='review'||spot==='dup')&&spotNote}<div className="ai-table-wrap"><table className="ai-table" aria-label="추가할 고객 정보"><thead><tr>
 <th scope="col"><label className="db-mark-all">{tableRows.length>1&&<input type="checkbox" aria-label="추가 전체 선택" disabled={!eligible.length} checked={eligible.length>0&&eligible.every(x=>x.selected)} ref={el=>{if(el)el.indeterminate=eligible.some(x=>x.selected)&&eligible.some(x=>!x.selected)}} onChange={e=>markAll(e.target.checked)}/>}DB에 추가</label></th>
 <th scope="col">사업자명</th><th scope="col">대표자</th><th scope="col">전화번호</th><th scope="col">유입일</th><th scope="col" className="db-review-head">확인</th>
 <th scope="col"><label className="db-mark-all">{tableRows.length>1&&<input type="checkbox" aria-label="일별 유입 전체 선택" disabled={!marked.length} checked={marked.length>0&&marked.every(x=>x.inflow)} ref={el=>{if(el)el.indeterminate=marked.some(x=>x.inflow)&&marked.some(x=>!x.inflow)}} onChange={e=>setInflow(e.target.checked)}/>}일별 유입 기록</label></th>
 </tr></thead><tbody>{tableRows.map((item,i)=>{const r=item.lead;return <React.Fragment key={r.id}><tr className={[!item.selected?'ai-excluded':'',(spot==='review'&&!rowPending(item))||(spot==='dup'&&!isDuplicate(item))?'ai-dim':''].filter(Boolean).join(' ')}><td className="ai-select"><label className="db-pick"><input aria-label={`${rowNumbers.get(item)}번 추가 선택`} type="checkbox" checked={item.selected} onChange={e=>choose(item,e.target.checked)}/><span className="ai-row-index">{items.length>1?(rowNumbers.get(item))+"번 ":""}DB에 추가</span></label></td>{(['company','owner','phone','date'] as const).map(key=><td className={'db-value db-'+key} data-label={{company:'사업자명',owner:'대표자',phone:'전화번호',date:'유입일'}[key]} key={key}>{key==='company'?<textarea rows={1} className="ai-cell" title={r.company||'사업자명 입력'} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.preventDefault()}} aria-label={(rowNumbers.get(item))+'번 사업자명'} value={r.company} placeholder="사업자명 입력" onChange={e=>{const company=e.target.value.replace(/[\r\n]+/g,' ');update(r.id,x=>({...x,lead:{...x.lead,company}}))}}/>:key==='date'?<DateInputCustom compact clearable ariaLabel={rowNumbers.get(item)+'번 유입일'} value={r.date||date} placeholder="날짜 선택" onChange={value=>update(r.id,x=>({...x,lead:{...x.lead,date:value}}))}/>:<input className="ai-cell" autoComplete="off" aria-label={rowNumbers.get(item)+'번 '+(key==='phone'?'전화번호':'대표자')} type={key==='phone'?'tel':'text'} value={r[key]} placeholder="입력" onChange={e=>update(r.id,x=>({...x,lead:{...x.lead,[key]:e.target.value}}))}/>}{key==='phone'&&item.adjusted&&<small className="ai-normalized">번호 종류 확인</small>}</td>)}<td className="ai-review-cell" data-label="확인">{item.questions.map(q=><button key={q.id} className="ai-question" aria-expanded={active===q.id} onClick={()=>setActive(active===q.id?'':q.id)}><AlertCircle size={13}/>{q.value}<DisclosureChevron open={active===q.id} /></button>)}{isDuplicate(item)?<button className="ai-question" onClick={()=>setDuplicateRow(item)}>중복 확인</button>:missing(item)?<span className="ai-warning">{issues(corrected(item)).split(' · ').filter(key=>spot!=='common'||!['유입일','공급처','수집경로','유형'].includes(key)).join(' · ')}</span>:null}</td><td className="db-inflow-cell" data-label="유입 기록"><label className="ai-inflow"><input type="checkbox" disabled={!item.selected} checked={item.selected&&item.inflow} aria-label={`${rowNumbers.get(item)}번 유입 기록`} onChange={e=>update(r.id,x=>({...x,inflow:e.target.checked}))}/><span className="db-inflow-label">일별 유입 기록</span></label></td></tr>{item.questions.filter(q=>q.id===active).map(q=><tr className="ai-answer-row" key={q.id}><td colSpan={7}><div className="ai-answer"><div><strong>‘{q.value}’은 어떤 항목인가요?</strong><small>{q.reason}</small></div><div className="ai-choices">{q.choices.map(c=><button key={c.key} className="sheet-btn" onClick={()=>resolve(item,q.id,c.key)}>{c.label}</button>)}</div></div>{q.column>=0&&items.some(o=>o!==item&&o.questions.some(v=>v.column===q.column))&&<label className="ai-same-col"><input type="checkbox" checked={sameColumn} onChange={e=>setSameColumn(e.target.checked)}/>같은 열의 나머지 줄에도 똑같이 적용</label>}</td></tr>)}</React.Fragment>;})}</tbody></table>{!visible.length&&<div className="ai-empty"><Check size={20}/>새 DB가 없어요 · 모두 이미 있는 업체예요</div>}{only&&visible.length>0&&!visible.some(x=>x.questions.length||missing(x)||isDuplicate(x))&&<div className="ai-empty"><Check size={20}/>확인할 항목이 없어요<button className="sheet-text-btn" onClick={()=>setOnly(false)}>전체 보기</button></div>}</div></div>
   <div className="ai-options">{items.length>1&&<label className="db-mobile-inflow-all"><input type="checkbox" aria-label="유입 기록 전체 선택" checked={selected.length>0&&selected.every(x=>x.inflow)} ref={el=>{if(el)el.indeterminate=selected.some(x=>x.inflow)&&!selected.every(x=>x.inflow);}} onChange={e=>setReview({...review,items:items.map(x=>x.selected?{...x,inflow:e.target.checked}:x)})}/>유입 기록 전체 선택</label>}{sheetUrl&&(linked?<span className="ai-follow ai-linked"><Link2 size={13} aria-hidden="true"/>자동 확인 연결 중 · 07~21시 매시간 새 DB만 추가</span>:<label className="ai-follow"><input type="checkbox" checked={follow} onChange={e=>setFollow(e.target.checked)}/>이 시트를 07~21시 매시간 확인해서 새 DB만 자동으로 추가</label>)}<label><input type="checkbox" disabled={!accountKey||!review.tabular||!Object.keys(rules).length} checked={remember} onChange={e=>setRemember(e.target.checked)}/>이 브라우저에서 양식 기억 <span title="이 계정의 열 연결 규칙만 기억합니다. 고객 원문은 저장하지 않습니다.">ⓘ</span></label></div>
   <details className="ai-extra"><summary>추가 정보 · 임시등록</summary><label><input type="checkbox" checked={allowIncomplete} onChange={e=>setAllowIncomplete(e.target.checked)}/> 연락처 미완성도 임시등록 · 이름, 공급처, 유입일은 필수</label>{visible.map(item=><details key={item.lead.id}><summary>{rowNumbers.get(item)}번 추가 정보</summary><div className="ai-extra-fields">{importFields.filter(f=>!['company','owner','phone','date'].includes(f.key)).map(f=><label key={f.key}>{f.label}{f.key==='channel'?<select className="sheet-input" value={item.lead.channel} onChange={e=>update(item.lead.id,x=>({...x,lead:{...x.lead,channel:e.target.value}}))}>{!validChannel(item.lead.channel)&&<option>{item.lead.channel}</option>}{CHANNEL_ORDER.map(c=><option key={c}>{c}</option>)}</select>:<input className="sheet-input" value={item.lead[f.key]} onChange={e=>update(item.lead.id,x=>({...x,lead:{...x.lead,[f.key]:e.target.value}}))}/>}</label>)}</div></details>)}</details>
  </>}
  </div><footer className="ai-footer"><span>{connectOnly?<><b>새 DB 0건</b> · 자동 확인만 연결할 수 있어요{!connectReady&&<small role="status">연결 전 확인: 공급처·유형</small>}</>:review?<><span className="db-total" aria-live="polite" aria-atomic="true">추가 대상 <b>{selected.length}건</b> <span aria-hidden="true">·</span> 일별 유입 <b>{inflow}건</b></span>{blocked&&<span className="db-missing-info" role="status">{spot?<button type="button" className="sheet-text-btn ai-go-spot" onClick={goSpot}>{spot==='common'?missingCommon+' 입력하기':spot==='dup'?'중복 확인하기':'빠진 항목 확인하기'} <span aria-hidden="true">↑</span></button>:<small>{blockedReason||'필수 정보를 확인해 주세요.'}</small>}</span>}</>:null}</span><button className="sheet-btn" disabled={busy} onClick={close}>취소</button>{!review&&<button className="sheet-btn primary" disabled={!(text.trim()||sheetInput.trim())||busy} onClick={start}>{busy?'불러오는 중…':'자동 배치'}</button>}{connectOnly?<button className="sheet-btn primary" disabled={!connectReady||busy} onClick={()=>void connectOnlyNow()}>{busy?'연결 중…':'자동 확인만 연결'}</button>:review&&<button className="sheet-btn primary" disabled={!selected.length||blocked||busy} onClick={()=>void submit()}>{busy?'추가 중…':!selected.length?'고객 추가':`선택한 ${selected.length}건 추가`}</button>}</footer></>}{callFile&&<input ref={input} type="file" aria-label="통화 파일 다시 고르기" className="sr-only" accept={`${CALL_AUDIO_ACCEPT},audio/*`} onChange={e=>{const f=e.target.files?.[0];if(f)setCallFile(f);e.target.value='';}}/>}
 </section></div>{duplicateRow&&<DuplicateDialog matches={[...past,...items.slice(0,items.indexOf(duplicateRow)).map(corrected)].filter(r=>duplicate(corrected(duplicateRow),[r])).map(r=>({id:r.id,company:r.company,phone:r.phone}))} onExisting={id=>{if(rows.some(r=>r.id===id))onExisting(id);else if(trash.some(r=>r.id===id)){setError('휴지통에 있는 DB예요. 휴지통에서 되살리거나 「따로 추가」를 눌러 주세요.');setDuplicateRow(null);}else{setError('이번 파일 안에 같은 DB가 있습니다. 중복 행을 해제하거나 직접 수정하세요.');setDuplicateRow(null);}}} onCancel={()=>setDuplicateRow(null)} onSeparate={()=>{setAllowed(prev=>[...prev,duplicateRow.lead.id]);update(duplicateRow.lead.id,x=>({...x,selected:true}));setDuplicateRow(null);}}/>}{serverDuplicate&&<DuplicateDialog matches={serverDuplicate.matches} onExisting={onExisting} onCancel={()=>setServerDuplicate(null)} onSeparate={()=>{const next=[...allowed,serverDuplicate.id];setAllowed(next);setServerDuplicate(null);void submit(next);}}/>}</>;
}
