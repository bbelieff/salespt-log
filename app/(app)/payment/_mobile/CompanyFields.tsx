import { useFilledLayout } from "./useFilledLayout";
import type { CSSProperties, RefObject } from "react";
import { sections, type Book, type Info, type Section } from "./useCompanyBook";
import type { EditorItem, FieldDef } from "@/components/company-info-defs";
import { useState, useRef, useLayoutEffect, useEffect } from "react";
import { Plus, Copy, Check, Trash2, Undo2, ChevronRight } from "lucide-react";
import CompanyInfoItem from "@/components/company-info/CompanyInfoItem";
import { GrantFilterPanel } from "@/components/company-info/GrantFilterPanel";
import { 대표자_ITEMS, 기업정보_ITEMS, 재무_ITEMS, 기본_대표자_ITEMS, 기본_사업자_ITEMS } from "@/components/company-info-defs";
import { salesRowView } from "@/service/company-finance";
import { itemState } from "@/components/company-info/view-filter";
import { MillionWonInput } from "@/components/company-info/CompanyInfoFinanceFields";
import { salesDefs } from "@/components/company-info-defs";
import { resolveBaseYear } from "@/util/company-sales";
import { formatTenthsDisplay } from "@/util/company-money";
type Scope = "대표자" | "업체";
type Patch = (values: Partial<Info>) => void;
type EditorProps = { book: Book; companyId: string };
type Item = EditorItem & { present?: boolean[] };
type Group = [string, EditorItem[], Scope?];
const day = new Date();
const groups: Record<Exclude<Section, "채운 항목" | "공고필터">, Group[]> = {
  기본: [
    ["대표자", 기본_대표자_ITEMS],
    ["사업자", 기본_사업자_ITEMS],
  ],
  대표자: [["대표자", 대표자_ITEMS, "대표자"]],
  기업정보: [["기업정보", 기업정보_ITEMS, "업체"]],
  재무: [["재무", 재무_ITEMS]],
};
const options = [
  ["기본", "기본", "기본 보기"],
  ["채운 항목", "채운 항목", "확장 항목 중 채워진 것만 보기"],
  ["전체", "전체", "확장 항목 전체 보기"],
] as const;
export function InfoSections({ book, companyId, main }: EditorProps & { main: RefObject<HTMLDivElement | null> }) {
  const view = book.section === "기본" || book.section === "채운 항목" ? book.section : "전체";
  function choose(target: Section | "전체") {
    const next = target === "전체" ? book.lastFull.current : target;
    book.position.current.delete(companyId + next);
    book.setSection(next);
    if (main.current) main.current.scrollTop = 0;
  }
  return (
    <div className="profileTools">
      <div className="viewBar">
        <div role="group" className="modeSwitch" aria-label="업체 정보 보기">
          {options.map(([key, name, title]) => (
            <button key={key} type="button" aria-pressed={view === key} title={title} onClick={() => choose(key)}>
              {name}
            </button>
          ))}
        </div>
        <div role="group" aria-label="업체정보 글자 크기" data-font-scale-control>
          <button
            type="button"
            disabled={!book.fontStep}
            onClick={() => book.changeFont(book.fontStep - 1)}
            aria-label="업체정보 글자 작게"
          >
            −
          </button>
          <span aria-live="polite">
            가<span className="sr-only">{book.fontStep + 1}/5단계</span>
          </span>
          <button
            type="button"
            disabled={book.fontStep === 4}
            onClick={() => book.changeFont(book.fontStep + 1)}
            aria-label="업체정보 글자 크게"
          >
            +
          </button>
        </div>
      </div>
      {view === "전체" && (
        <div className="infoNav" role="group" aria-label="업체 정보 항목">
          {sections.map((s) => (
            <button type="button" key={s} aria-pressed={book.section === s} onClick={() => choose(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function CopyValue({ title, value }: { title: string; value?: string }) {
  const [copied, setCopied] = useState("");
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(""), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  if (!value) return null;
  return (
    <button
      type="button"
      className="copyInfo"
      aria-label={title + " 복사"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied("복사됨");
        } catch {
          setCopied("길게 눌러 복사");
        }
      }}
    >
      {copied ? <span role="status">{copied}</span> : <Copy />}
    </button>
  );
}
function AdditionalFields({ scope, info, patch }: { scope: Scope; info: Info; patch: Patch }) {
  const [adding, add] = useState(false),
    [name, setName] = useState(""),
    [removed, restore] = useState<{ key: string; value: string } | null>(null);
  const label = name.trim(),
    custom = info.커스텀?.[scope] || {};
  const duplicate = Object.hasOwn(custom, label);
  function update(values: Record<string, string>) {
    patch({ 커스텀: { 업체: {}, 대표자: {}, ...info.커스텀, [scope]: values } });
  }
  function insert() {
    if (!label || duplicate) return;
    update({ ...custom, [label]: "" });
    setName("");
    add(false);
    restore(null);
    requestAnimationFrame(() => document.getElementById("extra-" + label)?.focus());
  }
  return (
    <div className="additionalFields">
      {Object.entries(custom).map(([key, value]) => (
        <div key={key}>
          <div className="row spread">
            <label htmlFor={"extra-" + key}>{key}</label>
            <button
              type="button"
              aria-label={key + " 삭제"}
              onClick={() => {
                const rest = { ...custom };
                delete rest[key];
                update(rest);
                restore({ key, value });
              }}
            >
              <Trash2 />
            </button>
          </div>
          <input
            autoComplete="off"
            id={"extra-" + key}
            value={value}
            onChange={(e) => update({ ...custom, [key]: e.target.value })}
          />
        </div>
      ))}
      {removed && (
        <button
          type="button"
          onClick={() => {
            update({ ...custom, [removed.key]: removed.value });
            restore(null);
          }}
        >
          <Undo2 />
          {removed.key} 삭제 취소
        </button>
      )}
      {adding ? (
        <div className="addField">
          <input
            aria-label="새 항목 이름"
            autoComplete="off"
            placeholder="새 항목 이름"
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) insert();
            }}
          />
          <button type="button" disabled={!label || duplicate} onClick={insert}>
            추가
          </button>
          <button
            type="button"
            onClick={() => {
              add(false);
              setName("");
            }}
          >
            닫기
          </button>
          {duplicate && <span role="status">이미 사용 중인 이름입니다.</span>}
        </div>
      ) : (
        <button type="button" onClick={() => add(true)}>
          <Plus />
          항목 추가
        </button>
      )}
    </div>
  );
}
function Row({ item, info, patch, summary = false }: { item: Item; info: Info; patch: Patch; summary?: boolean }) {
  const key = "def" in item ? item.def[0] : undefined;
  const copy =
    key === "이메일" || key === "연락처통신사" || key === "사업자등록번호"
      ? key
      : item.kind === "pair" && item.wideSecond
        ? "연락처통신사"
        : item.kind === "bizRow"
          ? "사업자등록번호"
          : null;
  return (
    <div
      className={"infoRow kind-" + item.kind}
      data-copy={copy}
      data-key={key}
      data-has={item.present
        ?.map((v, i) => (v ? i : null))
        .filter((x) => x !== null)
        .join(" ")}
    >
      <CompanyInfoItem
        it={item}
        draft={info}
        inline
        idBase="ci"
        today={day}
        onField={(field, value) => patch({ [field]: value })}
        onPatch={patch}
      />
      {summary && item.kind === "field" && key && key !== "주민등록번호" && (
        <label className="readMirror" aria-hidden="true" htmlFor={"ci-" + key}>
          {String(info[key] ?? "")}
        </label>
      )}
      {copy && <CopyValue title={copy === "연락처통신사" ? "연락처" : copy} value={info[copy]} />}
    </div>
  );
}
// Filter at field level, including compound editor rows. Never drop a live
// input when someone clears the value to replace it.
const hasValue = (v: unknown) => String(v ?? "").trim() !== "";
function populated(items: EditorItem[], snap: Info) {
  const rows: Item[] = [];
  const plain = (def: FieldDef) => {
    if (hasValue(snap[def[0]])) rows.push({ kind: "field", def });
  };
  for (const it of items) {
    switch (it.kind) {
      case "pair":
      case "row":
        it.defs.forEach(plain);
        break;
      case "bizRow":
        plain(it.open);
        if (hasValue(snap.사업자구분) || hasValue(snap.과세유형)) rows.push({ kind: "bizType" });
        plain(it.regNo);
        break;
      case "ownership": {
        const { area, key, deposit, rent } = it.spec;
        const present = [area, key, deposit, rent].map((k) => hasValue(snap[k]));
        if (present.some(Boolean)) rows.push({ ...it, present });
        break;
      }
      case "sales":
        if (itemState(it, snap).anyFilled) rows.push(it);
        break;
      case "ratio":
      case "hidden":
        break;
      default:
        if (itemState(it, snap).anyFilled) rows.push(it);
    }
  }
  return rows;
}
function RecordedSales({ snap, info, patch }: { snap: Info; info: Info; patch: Patch }) {
  const year = resolveBaseYear(info.매출기준연도, day);
  return (
    <div className="salesSummary">
      {salesDefs(year).rows.map(([first, second, total], index) => {
        const row = salesRowView(info, index);
        const fields = (
          [
            [total[0], "연매출"],
            [first[0], "상반기"],
            [second[0], "하반기"],
          ] as const
        ).filter(([key]) => hasValue(snap[key]));
        return fields.map(([key, label]) => {
          const auto = key === total[0] && row.auto && row.total !== null;
          return (
            <div className="smallLine annualLine" key={key}>
              <label htmlFor={"ci-" + key}>
                {year - index} {label}
                {auto && <small>자동</small>}
              </label>
              {auto ? (
                <div className="relative">
                  <input id={"ci-" + key} value={formatTenthsDisplay(row.total!)} className="text-right" readOnly />
                  <span aria-hidden="true">백만원</span>
                </div>
              ) : (
                <MillionWonInput
                  id={"ci-" + key}
                  value={String(info[key] ?? "")}
                  signed={false}
                  onChange={(v) => patch({ [key]: v })}
                />
              )}
            </div>
          );
        });
      })}
    </div>
  );
}
function FilledProfile({ info, patch, showGroup }: { info: Info; patch: Patch; showGroup: (s: Section) => void }) {
  const [snap] = useState(() => info);
  const cards = (["대표자", "기업정보", "재무"] as const)
    .map((name) => {
      const [title, items, scope] = groups[name][0]!;
      const records = populated(items, snap);
      const extras = scope ? Object.keys(snap.커스텀?.[scope] || {}).filter((k) => hasValue(snap.커스텀?.[scope]?.[k])) : [];
      if (!records.length && !extras.length) return null;
      return (
        <section className="filledCard" key={name} aria-label={title}>
          <h2>
            <button type="button" aria-label={title + " 전체 보기"} onClick={() => showGroup(name)}>
              <span>{title}</span>
              <span className="moreFields">
                전체 보기
                <ChevronRight />
              </span>
            </button>
          </h2>
          {records.map((item, i) =>
            item.kind === "sales" ? (
              <RecordedSales key={i} snap={snap} info={info} patch={patch} />
            ) : (
              <Row key={i} summary item={item} info={info} patch={patch} />
            ),
          )}
          {scope &&
            extras.map((k) => (
              <div className="smallLine" key={k}>
                <label htmlFor={"extra-" + k}>{k}</label>
                <input
                  autoComplete="off"
                  id={"extra-" + k}
                  value={info.커스텀?.[scope]?.[k] ?? ""}
                  onChange={(e) => patch({ 커스텀: { ...info.커스텀, [scope]: { ...info.커스텀?.[scope], [k]: e.target.value } } })}
                />
              </div>
            ))}
        </section>
      );
    })
    .filter(Boolean);
  return (
    <div className="filledDetails">
      {cards.length ? (
        cards
      ) : (
        <div className="blankInfo">
          <p>아직 채운 항목이 없어요.</p>
          <button className="inline" type="button" onClick={() => showGroup("대표자")}>
            전체 항목에서 입력하기
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
// Size against the actual Korean text. Inputs stay mounted during editing so
// a change of line never interrupts composition, selection or phone formatting.
export function InfoEditor({ book, companyId }: EditorProps) {
  if (book.failed === companyId)
    return (
      <p role="alert">
        업체 정보를 불러오지 못했어요.{" "}
        <button className="inline" onClick={book.retry}>
          다시 시도
        </button>
      </p>
    );
  if (!book.saved[companyId]) return <p role="status">업체 정보 불러오는 중…</p>;
  return <Fields book={book} companyId={companyId} />;
}
function Fields({ book, companyId }: EditorProps) {
  const section = book.section,
    info = book.pending[companyId] || book.saved[companyId]!;
  const patch: Patch = (values) => book.patch(companyId, values);
  const jump = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!jump.current) return;
    book.position.current.delete(companyId + section);
    const el = document.getElementById("ci-" + jump.current);
    jump.current = null;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center" });
  }, [section, companyId, book.position]);
  const form = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = form.current!;
    function prepare() {
      for (const e of root.querySelectorAll<HTMLInputElement>("input:not([autocomplete]),textarea:not([autocomplete])")) {
        e.autocomplete = "off";
        if (!e.name && e.id) e.name = e.id;
      }
    }
    prepare();
    const watch = new MutationObserver(prepare);
    watch.observe(root, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  function showGroup(s: Section) {
    book.position.current.delete(companyId + s);
    book.setSection(s);
    form.current?.closest(".recordBody")?.scrollTo(0, 0);
  }
  const filled = section === "채운 항목";
  useFilledLayout(form, filled, info, book.fontStep, book.revision);
  return (
    <div
      className="inlineInfo"
      data-reading={filled}
      data-font={book.fontStep}
      style={{ "--font-scale": 1 + book.fontStep / 12, "--level": book.fontStep } as CSSProperties}
      ref={form}
    >
      {book.pending[companyId] && (
        <div className="sampleInfo">
          <b>수정 중</b>
        </div>
      )}
      {filled ? (
        <FilledProfile key={book.revision} info={info} patch={patch} showGroup={showGroup} />
      ) : section === "공고필터" ? (
        <GrantFilterPanel
          id="grant-editor"
          draft={info}
          onPatch={patch}
          onFill={(key) => {
            jump.current = key;
            book.setSection("기업정보");
          }}
        />
      ) : (
        groups[section].map(([title, items, scope]) => (
          <div className="ciGroup" key={section + title} role="group" aria-label={title}>
            {section === "기본" && <h2>{title}</h2>}
            {items.map((it, i) => (
              <Row key={i} item={it} info={info} patch={patch} />
            ))}
            {scope && <AdditionalFields scope={scope} info={info} patch={patch} />}
          </div>
        ))
      )}
    </div>
  );
}
export function InfoActions({ book, id }: { book: Book; id: string }) {
  const dirty = !!book.pending[id],
    message = book.status?.id === id ? book.status.text : "";
  return dirty ? (
    <div className="infoActions">
      {book.error && <span role="alert">{book.error}</span>}
      <button className="light" disabled={book.saving} onClick={() => void book.finish(id, false)}>
        수정 취소
      </button>
      <button className="prime" disabled={book.saving} onClick={() => void book.finish(id, true).catch(() => {})}>
        <Check />
        {book.saving ? "저장중.." : "업체 정보 저장"}
      </button>
    </div>
  ) : message ? (
    <div className="infoSaved" role="status">
      <Check />
      {message}
    </div>
  ) : null;
}
