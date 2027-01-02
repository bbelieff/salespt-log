/** 할 일·한 일은 종류별로 뭉치지 않고 날짜·시각 순 한 줄(belie 2026-12-12). 합성 데이터만. */
import { describe, expect, it } from "vitest";
import { Todo } from "@/types";
import { byWhen } from "@/app/(app)/payment/_components/TodoSection";

const t = (id: string, 기록종류: "todo" | "history", 예정일자: string, 예정시각: string, 생성시각: string) =>
  Todo.parse({ id, contractRef: "2026-12-01|샘플상사", 제목: id, 기록종류, 예정일자, 예정시각, 생성시각 });

describe("할 일·한 일 순서", () => {
  it("만든 순서가 종류별로 뭉쳐 있어도 날짜·시각 순으로 섞인다", () => {
    const list = [
      t("할1", "todo", "2026-12-15", "10:00", "2026-12-10T01:00:00Z"),
      t("할2", "todo", "2026-12-12", "14:00", "2026-12-10T01:01:00Z"),
      t("한1", "history", "2026-12-11", "09:00", "2026-12-10T02:00:00Z"),
      t("한2", "history", "2026-12-12", "09:00", "2026-12-10T02:01:00Z"),
    ];
    expect([...list].sort(byWhen).map((x) => x.id)).toEqual(["한1", "한2", "할2", "할1"]);
  });

  it("시각이 없으면 그날 맨 앞, 같은 때는 만든 순서", () => {
    const list = [
      t("b", "todo", "2026-12-12", "09:00", "2026-12-10T02:00:00Z"),
      t("a", "history", "2026-12-12", "09:00", "2026-12-10T01:00:00Z"),
      t("c", "history", "2026-12-12", "", "2026-12-10T03:00:00Z"),
    ];
    expect([...list].sort(byWhen).map((x) => x.id)).toEqual(["c", "a", "b"]);
  });
});

import * as React from "react";
import { createElement } from "react";
Object.assign(globalThis, { React });
import { renderToStaticMarkup } from "react-dom/server";
import TodoRow from "@/app/(app)/payment/_components/TodoRow";
import { buildStalledWork } from "@/lib/analytics/dashboard-follow-ups";
import { TODAY, contract, slot } from "./follow-ups-factories";

describe("끝난 기록은 한 모양(belie 2026-12-12)", () => {
  const row = (todo: Todo) => renderToStaticMarkup(createElement(TodoRow, { todo, onToggleDone: async () => {}, onSaveResult: async () => {}, onCreateNext: async () => {}, onRemove: () => {} }));
  const doneTodo = { ...t("완료", "todo", "2026-12-12", "09:00", "2026-12-10T01:00:00Z"), 완료여부: true };
  const history = t("한일", "history", "2026-12-12", "09:00", "2026-12-10T01:00:00Z");

  it("완료한 할 일과 한 일 — 취소선 없이 같은 글자색, 둘 다 「+ 결과」·「+ 다음」", () => {
    for (const html of [row(doneTodo), row(history)]) {
      expect(html).not.toContain("line-through");
      expect(html).toContain("text-slate-500");
      expect(html).toContain("+ 결과");
      expect(html).toContain("+ 다음");
    }
    expect(row(history)).toContain('aria-label="한 일"');
    expect(row(history)).not.toContain("bg-amber-100");
  });

  it("한 일에 적은 결과도 결과 줄로 보인다", () => {
    expect(row({ ...history, result: "서류 접수" })).toContain("서류 접수");
  });
});

describe("진행률 100% 진행건은 오늘 챙길 일(진행 정체)에서 빠진다", () => {
  it("100% 는 빠지고 80% 는 남는다", () => {
    const cp = contract({ 수납1: slot({ 진행기관: "기관A", 진행률: "100%" }), 수납2: slot({ 진행기관: "기관B", 진행률: "80%" }) });
    expect(buildStalledWork([cp], [], TODAY).map((i) => i.slot)).toEqual([2]);
  });
});
