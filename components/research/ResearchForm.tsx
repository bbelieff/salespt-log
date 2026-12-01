"use client";
/**
 * 맞춤검색엔진 검색 조건 — 업체명 · 사업자번호 · 지역 · 개인/법인 · 업종 · 아이템 · 연매출 · 신용 · 추가 키워드(칩, 모두 AND).
 * 「DB에서 불러오기」로 채우고 「검색」 한 번. 검색 뒤에는 ResearchSummary 한 줄로 접힌다. 설명 문구 없음.
 */
import { useState } from "react";
import { Database, Search, SlidersHorizontal, X } from "lucide-react";
import { SIDO, SIGUNGU, type Sido } from "@/util/admin-regions";
import { 대분류_목록 } from "@/lib/analytics/company-grant";
import { bizDigits, isValidBizNo } from "@/lib/analytics/research";
import type { ResearchQuery } from "@/types/research";

const boxCls = "h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 aria-[invalid=true]:border-rose-400";
const inputCls = `${boxCls} w-full`;
const noAuto = { autoComplete: "off", spellCheck: false } as const;
const labelCls = "block min-w-0 space-y-1 text-xs font-bold text-slate-600";

function Field({ label, children, className = "", note }: { label: string; children: React.ReactNode; className?: string; /** 칸 옆 상태(오류) — id 는 aria-describedby 용. */ note?: { id: string; text: string } }) {
  return (
    <label className={`${labelCls} ${className}`}>
      <span className="flex items-center gap-1.5">{label}{note && <span id={note.id} className="font-bold text-rose-700">{note.text}</span>}</span>
      {children}
    </label>
  );
}

function KeywordInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    const words = text.split(/[,\s]+/).map((w) => w.trim()).filter(Boolean);
    if (words.length) onChange([...value, ...words.filter((w) => !value.includes(w))].slice(0, 8));
    setText("");
  };
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1 rounded-lg border border-slate-300 bg-white px-1.5 py-1 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/30">
      {value.map((k) => (
        <span key={k} className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 py-0.5 pl-2 pr-1 text-xs font-bold text-blue-700 ring-1 ring-blue-200">
          {k}
          <button type="button" aria-label={`키워드 ${k} 빼기`} onClick={() => onChange(value.filter((v) => v !== k))} className="rounded-full p-1 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
            <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          </button>
        </span>
      ))}
      <input aria-label="추가 키워드" value={text} maxLength={30} disabled={value.length >= 8} autoComplete="off" spellCheck={false} onChange={(e) => setText(e.target.value)} onBlur={add}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter — 칩이 두 번 생기지 않게
          if ((e.key === "Enter" || e.key === ",") && text.trim()) { e.preventDefault(); add(); }
          else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
        }}
        placeholder={value.length ? "" : "스마트공장, 수출"} className="h-7 min-w-20 flex-1 border-0 bg-transparent px-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none" />
    </div>
  );
}

export default function ResearchForm({ value, onChange, onSubmit, onLoadDb, narrow = false }: {
  value: ResearchQuery; onChange: (q: ResearchQuery) => void; onSubmit: () => void; onLoadDb?: () => void;
  /** 서랍·폰 — 두 칸씩. */
  narrow?: boolean;
}) {
  const set = <K extends keyof ResearchQuery>(k: K, v: ResearchQuery[K]) => onChange({ ...value, [k]: v });
  const sido = (SIDO as readonly string[]).includes(value.sido) ? (value.sido as Sido) : "";
  const badBiz = bizDigits(value.bizNo).length === 10 && !isValidBizNo(value.bizNo);
  const cols = narrow ? "grid-cols-2" : "grid-cols-2 pc:grid-cols-4";
  /** 업종(대분류+종목)·아이템은 두 칸 줄에서 한 줄 전체, PC 네 칸 줄에서는 한 칸. */
  const wide = narrow ? "col-span-2" : "col-span-2 pc:col-span-1";
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="space-y-3">
      <div className={`grid gap-3 ${cols}`}>
        <Field label="업체명"><input {...noAuto} name="research-company" className={inputCls} value={value.company} maxLength={100} onChange={(e) => set("company", e.target.value)} /></Field>
        <Field label="사업자번호" note={badBiz ? { id: "research-bizno-bad", text: "번호 오류" } : undefined}><input {...noAuto} name="research-bizno" className={`${inputCls} tabular-nums`} inputMode="numeric" value={value.bizNo} maxLength={20} aria-invalid={badBiz} aria-describedby={badBiz ? "research-bizno-bad" : undefined} onChange={(e) => set("bizNo", e.target.value)} placeholder="000-00-00000" /></Field>
        <Field label="지역">
          <span className="flex gap-1.5">
            <select aria-label="시·도" className={inputCls} value={sido} onChange={(e) => onChange({ ...value, sido: e.target.value, sigungu: "" })}>
              <option value="">시·도</option>
              {SIDO.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select aria-label="시·군·구" className={inputCls} value={value.sigungu} disabled={!sido} onChange={(e) => set("sigungu", e.target.value)}>
              <option value="">{sido ? "전체" : "시·군·구"}</option>
              {(sido ? SIGUNGU[sido] : []).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </span>
        </Field>
        <div className={labelCls}>
          <span>개인/법인</span>
          <span role="group" aria-label="개인/법인" className="flex h-9 gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {(["개인", "법인"] as const).map((k) => (
              <button key={k} type="button" aria-pressed={value.entity === k} onClick={() => set("entity", value.entity === k ? "" : k)}
                className={`flex-1 rounded-md text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${value.entity === k ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{k}</button>
            ))}
          </span>
        </div>
        <Field label="업종" className={wide}>
          <span className="flex gap-1.5">
            <select aria-label="업종 대분류" className={`${boxCls} w-32 shrink-0`} value={value.industry} onChange={(e) => set("industry", e.target.value)}>
              <option value="">대분류</option>
              {대분류_목록.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input {...noAuto} aria-label="업종 종목" className={inputCls} value={value.industryText} maxLength={100} onChange={(e) => set("industryText", e.target.value)} placeholder="금속 가공" />
          </span>
        </Field>
        <Field label="아이템" className={wide}><input {...noAuto} name="research-item" className={inputCls} value={value.item} maxLength={60} onChange={(e) => set("item", e.target.value)} placeholder="자동차 부품" /></Field>
        <Field label="연매출"><input {...noAuto} className={`${inputCls} tabular-nums`} value={value.sales} maxLength={60} onChange={(e) => set("sales", e.target.value)} placeholder="18억" /></Field>
        <Field label="신용점수"><input {...noAuto} className={`${inputCls} tabular-nums`} value={value.credit} maxLength={60} onChange={(e) => set("credit", e.target.value)} placeholder="NICE 820" /></Field>
        <div className={`${labelCls} ${narrow ? "col-span-2" : "col-span-2 pc:col-span-4"}`}><span>추가 키워드</span><KeywordInput value={value.keywords} onChange={(k) => set("keywords", k)} /></div>
      </div>
      <div className="flex items-center justify-end gap-2">
        {onLoadDb && (
          <button type="button" onClick={onLoadDb} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
            <Database className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />DB에서 불러오기
          </button>
        )}
        <button type="submit" className="btn-depth-blue inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">
          <Search className="h-4 w-4" strokeWidth={2} aria-hidden="true" />검색
        </button>
      </div>
    </form>
  );
}

/** 검색 뒤 접힌 조건 한 줄 — 칩 + 「조건 수정」. */
export function ResearchSummary({ value, onEdit, hideCompany = false }: { value: ResearchQuery; onEdit: () => void; /** 서랍 — 머리에 이미 업체명. */ hideCompany?: boolean }) {
  const region = [value.sido, value.sigungu].filter(Boolean).join(" ");
  const industry = [value.industry, value.industryText].filter(Boolean).join(" · ");
  const chips = ([["biz", value.bizNo], ["region", region], ["industry", industry], ["item", value.item], ["sales", value.sales && `연매출 ${value.sales}`], ["credit", value.credit], ["entity", value.entity]] as const).filter(([, v]) => v) as [string, string][];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.company && !hideCompany && <span className="mr-1 max-w-full truncate text-base font-extrabold text-slate-900" title={value.company}>{value.company}</span>}
      {chips.map(([k, c]) => <span key={k} title={c} className="max-w-full truncate rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 tabular-nums">{c}</span>)}
      {value.keywords.map((k) => <span key={k} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 ring-1 ring-blue-200">{k}</span>)}
      <button type="button" onClick={onEdit} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />조건 수정
      </button>
    </div>
  );
}
