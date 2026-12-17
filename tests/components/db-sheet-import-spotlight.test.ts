// @vitest-environment jsdom
/** DB 추가 확인 화면 스포트라이트(2026-11-10 belie 「키노트하듯 음영으로」): 막힌 곳 한 곳만 밝히고, 노란 칸 답은 같은 열에 한 번에. 합성 데이터만. */
import React, {act, createElement as h} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {ImportDialog} from '@/app/(app)/db-sheet/_components/ImportDialog';
import {blank, type Row} from '@/app/(app)/db-sheet/_components/model';
import {pickDate} from './pick-date';
Object.assign(globalThis,{React,IS_REACT_ACT_ENVIRONMENT:true});
let host:HTMLDivElement,root:Root;
beforeEach(()=>{localStorage.clear();host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(()=>{act(()=>root.unmount());host.remove();});
const button=(name:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent?.trim()===name)!;
function fill(selector:string,value:string){
 const el=host.querySelector<HTMLInputElement|HTMLTextAreaElement>(selector)!;
 act(()=>{Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value')!.set!.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));});
}
async function open(raw:string,rows:Row[]=[]){
 const onApply=vi.fn(async(_rows:Row[])=>{});
 await act(async()=>root.render(h(ImportDialog,{accountKey:'synthetic-account',rows,onApply,onClose:vi.fn(),onExisting:vi.fn()})));
 fill('#ai-source',raw);act(()=>button('자동 배치').click());
 return onApply;
}
const spot=()=>host.querySelector('.ai-spot');

it('lights the common box first, marks the empty required fields, and clears once they are filled',async()=>{
 await open('사업자명\t대표자\t전화번호\n합성달빛공방\t김가상\t01000002001\n합성온유상사\t이가상\t01000002002');
 expect(quick()).toHaveLength(0);
 expect(spot()?.matches('.ai-common[role=group]')).toBe(true);
 expect(spot()!.getAttribute('aria-labelledby')).toBe('db-common-title');
 expect(host.querySelector('.ai-common #db-common-title')!.textContent).toBe('공통 정보');
 expect(host.querySelector('.ai-common[role=group]')!.textContent).not.toContain('비어 있어요');
 expect(host.querySelectorAll('.ai-common[role=group] label.need')).toHaveLength(2);
 expect(host.querySelector('footer')!.textContent).toContain('공급처 · 유입일 입력하기');
 fill('[aria-label="가져오기 공급처"]','합성 공급처');pickDate(host.querySelector('[aria-label="빈 유입일 채우기"]')!,'2026-10-21');
 expect(spot()).toBeNull();
 expect(button('선택한 2건 추가').disabled).toBe(false);
 expect(host.querySelector('footer')!.textContent).not.toContain('공급처 · 유입일 입력하기');
});

it('moves the light to the table for yellow cells and applies one answer to the same column',async()=>{
 const headings=['','','','','사업자명','대표자','전화번호','업종','지역','사업자등록번호','유입일'].join('\t');
 const row=(n:number)=>['합성 업종','샘플지역',`123450000${n}`,'2026-10-21',`합성상호${n}`,'김가상',`0100000200${n}`].join('\t');
 await open(`${headings}\n${row(1)}\n${row(2)}`);
 fill('[aria-label="가져오기 공급처"]','합성 공급처');
 expect(spot()?.classList.contains('ai-table-zone')).toBe(true);
 expect(spot()!.textContent).toContain('확인할 항목이 있는 행 2건');
 expect(button('선택한 2건 추가').disabled).toBe(true);
 act(()=>button('1234500001').click());
 expect(host.textContent).toContain('같은 열의 나머지 줄에도 똑같이 적용');
 act(()=>button('사업자번호').click());
 expect(button('1234500002')).toBeUndefined();
 expect(spot()).toBeNull();
 expect(button('선택한 2건 추가').disabled).toBe(false);
});

const past=(supplier:string,date:string)=>({...blank(),supplier,date,company:'합성기존업체'});
const quick=()=>Array.from(host.querySelectorAll<HTMLButtonElement>('.ai-recent-suppliers button'));
it('최근 공급처 두 곳을 제안하고 선택해도 저장 전까지 수정할 수 있다',async()=>{
 const apply=await open('사업자명\t대표자\t전화번호\t공급처\t유입일\n가상해솔\t김가상\t01000002008\t\t2026-12-17\n가상라온\t이가상\t01000002009\t원문공급처\t2026-12-17',[
  past('예전업체','2026-01-01'),past(' 두번째 ','2026-12-02'),past('최근업체','2026-12-03'),past('  ','2026-12-05'),past(' 최근업체 ','2026-12-04'),
 ]);
 expect(quick().map(b=>b.textContent)).toEqual(['최근업체','두번째']);
 const input=host.querySelector<HTMLInputElement>('[aria-label="가져오기 공급처"]')!;
 expect(input.value).toBe('');
 expect(button('선택한 2건 추가').disabled).toBe(true);
 act(()=>quick()[1]!.click());
 expect(input.value).toBe('두번째');
 expect(quick()).toHaveLength(0);
 expect(apply).not.toHaveBeenCalled();
 fill('[aria-label="가져오기 공급처"]','');
 expect(quick()).toHaveLength(2);
 act(()=>quick()[0]!.click());
 await act(async()=>button('선택한 2건 추가').click());
 expect(apply).toHaveBeenCalledTimes(1);
 expect(apply.mock.calls[0]![0].map(r=>r.supplier)).toEqual(['최근업체','원문공급처']);
});
it('이력이 한 곳이면 하나만 보이며 공급처 선택 후에도 유입일 검증은 남는다',async()=>{
 const apply=await open('사업자명\t대표자\t전화번호\n가상물결\t김가상\t01000002007',[past('한 곳','2026-10-12')]);
 expect(quick()).toHaveLength(1);
 act(()=>quick()[0]!.click());
 expect(host.querySelector('footer')!.textContent).toContain('유입일 입력하기');
 expect(button('선택한 1건 추가').disabled).toBe(true);
 expect(apply).not.toHaveBeenCalled();
});
it('원문에 공급처가 채워져 있으면 제안하지 않는다',async()=>{
 const data='사업자명\t대표자\t전화번호\t공급처\t유입일\n합성바다\t이가상\t01000002006\t원문공급처\t2026-12-17';
 await open(data,[past('한 곳','2026-12-16')]);
 expect(quick()).toHaveLength(0);
});
