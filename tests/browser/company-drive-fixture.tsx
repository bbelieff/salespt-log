/** 업체정보 「폴더생성」·자동입력 체크칸 화면 확인용 — 실제 컴포넌트 + 합성 응답만(계정·드라이브 없음). */
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import CompanyInfoEditor from '@/components/CompanyInfoEditor';
import {CompanyInfo} from '@/types';
import '@/app/(app)/payment/payment-company-compact.css';

function App() {
  const [width,setWidth]=useState(900);
  return <main className="mx-auto max-w-5xl p-3 text-slate-800">
    <div className="mb-3 flex gap-2">{[375,900].map(v=><button key={v} type="button" className="rounded border bg-white px-3 py-2 text-xs" onClick={()=>setWidth(v)}>{v}px</button>)}</div>
    <section style={{width,maxWidth:'100%'}}>
      <CompanyInfoEditor value={CompanyInfo.parse({대표자이름:'샘플 대표'})} identityKey="synthetic-drive" txtCompanyName="가상상사" defaultOpen desktopHeading={width>600} compactMobile={width<=600} defaultLayout="basic"
        onSave={async()=>{}} />
    </section>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
