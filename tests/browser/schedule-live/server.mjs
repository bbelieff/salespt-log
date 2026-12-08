/** 일정·계약 합성 화면 서버(localhost 전용). node tests/browser/schedule-live/server.mjs — 먼저 npm run build(글꼴). 가상 업체 미팅(긴 이름·연달아·겹침·계약·취소). */
import {context} from 'esbuild';
import {mkdtempSync,readFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {spawnSync} from 'node:child_process';
const dir=mkdtempSync(join(tmpdir(),'schedule-live-'));
const nav=`import React,{useSyncExternalStore} from 'react';const subscribe=f=>{window.addEventListener('popstate',f);return()=>window.removeEventListener('popstate',f)};export const usePathname=()=>useSyncExternalStore(subscribe,()=>location.pathname);export const go=p=>{history.pushState({},'',p);window.dispatchEvent(new PopStateEvent('popstate'))};export const useRouter=()=>({push:go,replace:go,refresh:()=>{},prefetch:()=>{}});export const useSearchParams=()=>new URLSearchParams(location.search);export default function Link({href,children,...p}){return <a {...p} href={href}>{children}</a>}`;
const mocks={'next-auth/react':`export const signOut=()=>{};export const useSession=()=>({data:null});`};
const ctx=await context({entryPoints:['tests/browser/schedule-live/App.tsx'],bundle:true,outfile:join(dir,'app.js'),platform:'browser',jsx:'automatic',logLevel:'warning',external:['tesseract.js','pdfjs-dist/*'],define:{'process.env':'{}','process.env.NODE_ENV':'"development"'},plugins:[{name:'mock',setup(b){
 b.onResolve({filter:/.*/},a=>{if(mocks[a.path])return{path:a.path,namespace:'mock'};if(/^next\/(link|navigation)$/.test(a.path))return{path:'navigation',namespace:'mock'};if(a.path.endsWith('auth/RoleViewSwitch'))return{path:'role',namespace:'mock'};if(a.path.endsWith('announcements/AnnouncementsGate'))return{path:'ann',namespace:'mock'};});
 b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='navigation'?nav:a.path==='role'?`export default function RoleViewSwitch(){return null};export const useTrainerState=()=>({data:{canStudent:true,canTrainer:false}});`:a.path==='ann'?`export const ANNOUNCEMENTS_SEEN_EVENT='mock-ann';export const hasUnseenUpdates=()=>false;export default function AnnouncementsGate(){return null};`:mocks[a.path],loader:'tsx',resolveDir:process.cwd()}));
}}]});await ctx.rebuild();await ctx.watch();
const css=spawnSync(process.execPath,['node_modules/tailwindcss/lib/cli.js','-i','app/globals.css','-o',join(dir,'style.css'),'--content','app/**/*.{ts,tsx},components/**/*.{ts,tsx}'],{encoding:'utf8'});if(css.status!==0)throw new Error(css.stderr);
const built=readdirSync('.next/static/css').filter(f=>f.endsWith('.css')).map(f=>readFileSync(join('.next/static/css',f),'utf8')).join('\n');
const faces=(built.match(/@font-face\{[^}]+\}/g)||[]).filter(s=>s.includes('Noto')).join('\n');const family=faces.match(/font-family:([^;]+);/)?.[1];if(!family)throw new Error('Run npm run build first for production fonts');
const fontCss=faces.replaceAll('../media/','/media/').replaceAll('/_next/static/media/','/media/')+`:root{--font-noto-sans-kr:${family}}`;
const media=new Map(readdirSync('.next/static/media').map(f=>['/media/'+f,join('.next/static/media',f)]));
const iso=d=>d.toISOString().slice(0,10);
const plus=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return iso(d);};
// 하루 칸마다: 10·11시 연달아, 14시 둘 겹침, 16시 계약(수임비), 18시 취소, 긴 업체명. 오늘 칸은 10시 실무 할 일 둘·11시 일반 일정이 미팅과 겹친다.
const meet=(id,date,time,name,상태='예약',수임비=0,channel='매입DB')=>({id,예약일:date,예약시각:'09:00',미팅날짜:date,미팅시간:time,channel,업체명:name,장소:'가상시 가상로 1',예약비고:'',상태,계약여부:상태==='계약',수임비,미팅사유:'',계약조건:''});
const week=start=>Array.from({length:7},(_,i)=>{const d=plus(start,i);return{date:d,meetings:i===5||i===6?[]:[
 meet(`m${i}a`,d,'10:00','샘플가나식당'),meet(`m${i}b`,d,'11:00','아주긴이름의샘플다라상회주식회사','완료',0,'직접생산'),
 meet(`m${i}c`,d,'14:00','샘플마바전기',i%2?'예약':'완료'),meet(`m${i}d`,d,'14:00','샘플사아산업','예약',0,'콜·지·기·소'),
 meet(`m${i}e`,d,'16:00','샘플자차공방','계약',1100000),meet(`m${i}f`,d,'18:30','샘플카타물산','취소')]};});
const todo=(id,date,type,제목,예정시각='')=>({id,contractRef:'',institutionRef:'',업체명:'샘플파하유통',type,제목,예정일자:date,예정시각,장소:'',상세:'',showOnCalendar:true,완료여부:false,생성시각:'',분류:'',기록종류:'todo',slot:1,result:'',prevId:''});
const api=(path,q)=>{
 const wk=path.match(/^\/api\/meetings\/week\/(\d{4}-\d{2}-\d{2})$/);
 if(wk){const days=week(wk[1]);return{weekStart:wk[1],weekIndex:3,courseStart:plus(wk[1],-14),daysByMeetingDate:days,daysByReservationDate:days,weekFunnel:{생산:0,유입:0,컨택진행:0,미팅예약:0}};}
 if(path==='/api/todos'){const t=iso(new Date());return{todos:[todo('t1',t,'일반','가상 일반 일정','11:00'),todo('t2',t,'기타','가상 실무 할 일','10:00'),todo('t4',t,'기타','가상 두번째 할 일','10:30'),todo('t3',t,'기타','가상 종일 할 일')]};}
 if(path==='/api/schedule-notes')return{memos:{},issues:[]};
 if(path==='/api/me')return{name:'연습사용자',cohort:'샘플',email:'mock@example.invalid',sessionRole:'student',courseStartISO:'2026-09-01'};
 return {};
};
const html='<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>일정·계약 합성 검증</title><link rel="stylesheet" href="/font.css"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/app.css"><body class="bg-slate-50 font-sans antialiased"><div id="root"></div><script src="/app.js"></script></body></html>';
createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),path=u.pathname;
 if(path.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(req.method==='GET'?api(path,u.searchParams):{ok:true}));return;}
 const file=media.get(path)??({'/app.js':join(dir,'app.js'),'/app.css':join(dir,'app.css'),'/style.css':join(dir,'style.css')})[path];
 res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript;charset=utf-8':path.endsWith('.css')?'text/css;charset=utf-8':path.endsWith('.woff2')?'font/woff2':'text/html;charset=utf-8');
 res.end(path==='/font.css'?fontCss:file?readFileSync(file):html);
}).listen(Number(process.env.PORT||0),'127.0.0.1',function(){console.log(`SCHEDULE_LIVE http://127.0.0.1:${this.address().port}/schedule`);});
